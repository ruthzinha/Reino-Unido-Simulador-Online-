import {
  formatMonarchInitialR,
  formatMonarchRoyalSignature,
  resolveOfficialCitizenName,
} from '../utils/passport';
import { findMentionedCitizens, normalizeCitizenHandle } from '../utils/mentions';
import {
  DEVICE_ALREADY_REGISTERED_MESSAGE,
  MASTER_ADMIN_EMAIL,
  getOrCreateDeviceId,
  sanitizeDeviceId,
} from '../utils/deviceId';
import {
  POST_MAX_LENGTH,
  filterActivePosts,
  isPostExpired,
  normalizeJournalCategory,
} from '../utils/postLifecycle';
import {
  COMMONS_SEATS_CAPACITY,
  DEVOLVED_SEATS_CAPACITY,
  INSTITUTION_CAPACITIES,
  LORDS_SEATS_CAPACITY,
  MINUTA_TYPES,
  OXFORD_COURSES,
  REGIONAL_MINISTRIES,
  RESIDENTIAL_PROJECTS_CATALOG,
  UK_MINISTRIES,
  UK_NATIONS,
  UK_PARTIES,
  UK_PROPERTIES_CATALOG,
  canPartyRunInScope,
  formatGBP,
  formatRealAccessShortDate,
  formatUkPropertyLocation,
  getCitiesForNation,
  getNation,
  getNotaryFees,
  getTaxRates,
  getParty,
  getPartyCodeOrLabel,
  getSectorLabel,
  hasActiveCivilRegistry,
  hasUnifiedIdentityDoc,
  hasValidNobilityTitle,
  isDevolvedNationId,
  isLegacyRemovedCourtCase,
  isLegacyRemovedNotaryDoc,
  isMonarchCitizen,
  isPeerageTitle,
  isRealEstateSector,
  isRoyalExclusiveTitle,
  isTemporaryLordsPeerageTitle,
  isUnaffiliatedParty,
  parseFlexibleDecimal,
  type DevolvedNationId,
  type NationId,
  type RegionalMinistryId,
  type UniversityDiscipline,
} from '../data/ukData';
import type {
  AgoraPost,
  AppNotification,
  ApprovalRating,
  AuditReport,
  BankAccount,
  BankInstantKey,
  BankInstantKeyType,
  BankLoanRequest,
  BankSavingsAccount,
  BankTransaction,
  BarEthicsCase,
  BarEthicsPenalty,
  BarInstitutionalNote,
  Bill,
  BillAmendment,
  BillNominalVote,
  BirthCertificateMetadata,
  AccountabilityJurisdiction,
  AccountabilityReport,
  AccountabilityVerdict,
  BirthCertificateParentRecord,
  BudgetAuditOpinion,
  CentralBankMinute,
  ChatMessage,
  ChristmasClaim,
  Citizen,
  Company,
  CompanyInvoice,
  CompanyLegalType,
  CompanyPartner,
  CompanyRoleTemplate,
  CompanySector,
  IncorporationCertificate,
  MarketFact,
  CourtCase,
  CpsComplaint,
  DevolvedNationState,
  Election,
  ElectionCandidate,
  ElectionContestedHouseId,
  ElectionOffice,
  ElectionWinner,
  ElectoralComplaint,
  ElectoralViolationType,
  ElectronicSignature,
  ExecutiveDecree,
  FictionalPerson,
  GameSnapshot,
  JournalCategory,
  GazetteEntry,
  GovernmentBudget,
  InternalElection,
  InternalElectionBallot,
  InternalElectionCandidate,
  InternalElectionInstitutionKey,
  InternalElectionPhase,
  InternalElectionTargetRole,
  LegalArticle,
  LegislativeHouseId,
  LegislativeSession,
  LotteryDrawRecord,
  LotteryState,
  LotteryTicket,
  LotteryWinnerEntry,
  MandateDurationsConfig,
  MinisterialMinuta,
  MinutaType,
  NotaryDocument,
  NotaryFeesConfig,
  OfficeMandateRecord,
  OpinionPoll,
  OpinionPollQuestion,
  OpenContract,
  ParliamentaryCPI,
  PartyEndorsement,
  PartyRecord,
  PlenaryActiveVote,
  PlenaryDeliberationRecord,
  PlenaryInstitutionId,
  PoliceInquiry,
  PostAuthorProfileType,
  PropertyRentalListing,
  PublicTender,
  RegionalBudget,
  RegionalCabinetEntry,
  RegionalCommittee,
  RegionalMinistryActionLog,
  RegionalNoConfidenceMotion,
  RegionalSpeakerElection,
  RegionalSummon,
  RoyalSealStamp,
  SabatinaEntry,
  SeatHolder,
  SessionMinutes,
  SiblingRequest,
  TaxRatesConfig,
  UniversityDiploma,
  WorldState,
  MinisterialAppointment,
  ConstitutionalInstrumentType,
} from '../types/game';
import {
  buildMinisterialGazetteCopy,
  calculateNiDhondtQuotas,
  formatConstitutionalInstrument,
  formatCurrentGameDateLabel,
  getConstitutionalInstrument,
  getGovernmentScopeLabel,
  getMonarchForms,
  getSelectableMinistries,
  resolveMonarchCitizen,
  resolveMonarchGender,
} from '../utils/royalAppointments';
import { cleanPdfDataUrl, sanitizeExternalDocUrl } from '../utils/attachments';
import {
  buildVerificationCode,
  formatLegalDocumentText,
  sanitizeLegalArticles,
} from '../utils/legalDocument';
import {
  canAppointUniversityRector,
  ensurePublicUniversitiesInList,
  hasRequiredUniversityDiploma,
  isUniversityExecutive,
  isUniversityProfessorOrExecutive,
} from '../utils/universityHelpers';
import {
  formatUkIdNumber,
  getGenderedMinistryTitle,
  normalizeGender,
  type GenderType,
} from '../utils/gender';
import {
  buildIntelligentBirthCertificateCopy,
  getNotaryAuthority,
} from '../utils/birthCertificate';
import {
  getBarRegCode,
  isActiveBarLawyer,
} from '../utils/barAssociation';
import {
  INTERNAL_ELECTION_CATALOG,
  canManageInternalElection,
  getInternalRoleLabel,
  isEligibleForInternalElection,
} from '../utils/internalElections';
import {
  canEditMandateDurations,
  getMandateDurations,
} from '../utils/mandates';
import {
  BLANK_VOTE_CANDIDATE_ID,
  generateBallotProtocol,
} from '../utils/ballotPaper';
import {
  SAVINGS_YIELD_INTERVAL_MS,
  buildInstantKeyValue,
  filterFreshNotifications,
  formatGBPExact,
  generateAccountDigits,
  generateBranchCode,
  getCitizenCommercialAccounts,
  getCitizenInstantKeys,
  getLoanCreditTerms,
  isBrokerageCompany,
  isCommercialBankCompany,
  isNsICompany,
  isPropertyMortgagedByLoan,
  normalizeLookupKey,
  resolveTransferRecipient,
  roundGBP2,
} from '../utils/banking';
import {
  OperationType,
  handleFirestoreError,
} from './firebaseCdn';
import {
  buildCargosDocFromWorld,
  buildMundoDocFromWorld,
  citizenToFirestoreDoc,
  collectActiveOfficeUserIdsFromRawDocs,
  defaultLotteryState,
  defaultWorldState,
  docToCitizen,
  docToElection,
  getActiveBundleOrThrow,
  getLatestFirestoreSnapshot,
  getResolvedPlayerDocId,
  patchLiveElectionInCache,
  readStoredPlayerUid,
  saveLocalBarExamsCache,
  syncAllLivePartiesOntoWorld,
  updateLiveSnapshotCache,
  writeStoredPlayerUid,
} from './firestoreSync';
import {
  isValidProfileImageUrl,
  saveBrowserProfileMediaBackup,
} from '../utils/profileMedia';
import {
  buildDefaultElectionSchedule,
  buildImmediateVotingWindowPatch,
  dedupeElectionCandidates,
  getElectionStageGate,
  toDatetimeLocalInputValue,
  validateElectionSchedule,
} from '../utils/electionCalendar';
import {
  RODRIGO_WINDSOR_EMAIL,
  ROYAL_ADMIN_EMAIL,
  WILLIAM_WINDSOR_EMAIL,
  extractAllEmailsFromDoc,
  normalizePlayerEmail,
  recoverAndDeduplicatePlayer,
} from './playerRecovery';
import {
  emailToBanDocId,
  formatDateTimePtBR,
  getPrisonReasonText,
  getSuspensionReasonText,
  isCitizenCurrentlyImprisoned,
  isCitizenCurrentlySuspended,
  isCitizenPrisonExpired,
  isCitizenSuspensionExpired,
  normalizeEmailForModeration,
  type BannedEmailRecord,
} from '../utils/moderation';
import {
  COMMONS_ABSOLUTE_MAJORITY,
  DOWNING_STREET_PROPERTY_ID,
  DOWNING_STREET_PROPERTY_NAME,
  PM_GOVERNMENT_FORMATION_DURATION_MS,
  PM_LEADERSHIP_ELECTION_DURATION_MS,
  PM_MOTION_DURATION_MS,
  PM_SUCCESSION_COOLDOWN_MS,
  buildExtraordinaryElectionSchedule,
  getPartyCommonsSeats,
  getPmSuccessionCooldownRemainingMs,
  hasCommonsSeat,
  isLordsOnlyMember,
  isRulingMajorityParty,
} from '../utils/pmSuccession';
import type {
  CommonsNoConfidenceMotion,
  GovernmentFormationInvite,
  GovernmentFormationWindow,
  PartyHistoryEntry,
  PartyLeadershipElection,
  PartyRebellionMotion,
} from '../types/game';

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return `${prefix}_${rand}`;
}

function makeHandle(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 20) || 'cidadao'
  );
}

function withRecordedMandate(
  world: WorldState,
  officeKey: string,
  holderId: string | null | undefined,
  holderName: string | null | undefined,
  category: keyof MandateDurationsConfig,
  nowMs = Date.now()
): WorldState {
  const nextMandates: Record<string, OfficeMandateRecord> = { ...(world.officeMandates || {}) };
  if (!holderId) {
    delete nextMandates[officeKey];
  } else {
    const durations = getMandateDurations(world);
    const durationDays = Math.max(1, Math.round(durations[category] || 30));
    nextMandates[officeKey] = {
      officeKey,
      holderId,
      holderName: holderName || '',
      startedAt: nowMs,
      durationDays,
      endsAt: nowMs + durationDays * 86_400_000,
    };
  }
  return { ...world, officeMandates: nextMandates };
}

function assertNotImprisoned(me: Citizen): void {
  if (isCitizenCurrentlyImprisoned(me)) {
    const reason = getPrisonReasonText(me);
    const untilText = me.presoAte ? ` Liberação prevista: ${formatDateTimePtBR(me.presoAte)}.` : '';
    throw new Error(
      `Você está detido(a) na Penitenciária de Sua Majestade (${reason}).${untilText} Ações de votação, projetos de lei, discursos, publicações e chat estão bloqueadas até a soltura.`
    );
  }
}

function isSupremeJudge(world: WorldState, uid: string): boolean {
  return (
    world.supremeCourtPresidentId === uid ||
    world.supremeCourtVicePresidentId === uid ||
    (world.supremeCourt || []).some((j) => j.userId === uid)
  );
}

function isCpsMember(world: WorldState, uid: string): boolean {
  return (world.cps || []).some((s) => s.userId === uid);
}

function isScotlandYardMember(world: WorldState, uid: string): boolean {
  return (
    world.scotlandYardPresidentId === uid ||
    world.scotlandYardVicePresidentId === uid ||
    (world.scotlandYard || []).some((s) => s.userId === uid)
  );
}

function isAuditOfficeMember(world: WorldState, uid: string): boolean {
  return (world.auditOffice || []).some((s) => s.userId === uid);
}

function isProsecutorOrPolice(world: WorldState, uid: string): boolean {
  return isCpsMember(world, uid) || isScotlandYardMember(world, uid);
}

function isElectoralCommissioner(world: WorldState, uid: string): boolean {
  return (
    world.electoralCommissionPresidentId === uid ||
    world.electoralCommissionVicePresidentId === uid ||
    (world.electoralCommission || []).some((s) => s.userId === uid)
  );
}

function isCommonsMember(world: WorldState, uid: string): boolean {
  if (world.pmUserId && world.pmUserId === uid) return false;
  return (world.commonsSeats || []).some((s) => s.userId === uid);
}

function removeUserFromCommons(world: WorldState, userId?: string | null): WorldState {
  if (!userId) return world;
  const nextSeats = (world.commonsSeats || []).filter((s) => s.userId !== userId);
  const clearSpeaker = world.speakerCommonsUserId === userId;
  const clearVice = world.viceSpeakerCommonsUserId === userId;
  const nextMandates = clearSpeaker || clearVice ? { ...(world.officeMandates || {}) } : world.officeMandates;
  if (nextMandates) {
    if (clearSpeaker) delete nextMandates.speakerCommons;
    if (clearVice) delete nextMandates.viceSpeakerCommons;
  }
  return {
    ...world,
    commonsSeats: nextSeats,
    ...(clearSpeaker ? { speakerCommonsUserId: null, speakerCommonsName: null } : {}),
    ...(clearVice ? { viceSpeakerCommonsUserId: null, viceSpeakerCommonsName: null } : {}),
    ...(clearSpeaker || clearVice ? { officeMandates: nextMandates } : {}),
  };
}

function isLordsMember(world: WorldState, me: Citizen): boolean {
  return (world.lordsSeats || []).some((s) => s.userId === me.userId);
}

function getHouseMeta(world: WorldState, house: LegislativeHouseId) {
  if (house === 'commons') {
    return {
      label: 'Câmara dos Comuns',
      seats: world.commonsSeats || [],
      presidingIds: [world.speakerCommonsUserId, world.pmUserId].filter(Boolean) as string[],
    };
  }
  if (house === 'lords') {
    return {
      label: 'Casa dos Lordes',
      seats: world.lordsSeats || [],
      presidingIds: [world.lordSpeakerUserId, world.pmUserId].filter(Boolean) as string[],
    };
  }
  if (house === 'england') {
    throw new Error('A Inglaterra é administrada diretamente pelo Parlamento e Governo da União em Westminster.');
  }
  const nat = getNation(house);
  const natState = world.nations?.[house];
  const fmId = natState?.firstMinisterId;
  const presidingId = natState?.presidingOfficerId;
  return {
    label: nat.assemblyName,
    seats: world.devolvedSeats?.[house] || [],
    presidingIds: [presidingId, fmId, world.pmUserId].filter(Boolean) as string[],
  };
}

function cleanAttachmentInput(payload?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }) {
  const docUrl = sanitizeExternalDocUrl(payload?.docUrl) || '';
  const pdfDataUrl = cleanPdfDataUrl(payload?.pdfDataUrl) || '';
  const pdfName = pdfDataUrl && payload?.pdfName ? String(payload.pdfName).trim().slice(0, 120) : '';
  return {
    ...(docUrl ? { docUrl } : {}),
    ...(pdfDataUrl ? { pdfDataUrl, pdfName: pdfName || 'documento.pdf' } : {}),
  };
}

function requireSnapshotAndMe(): { snap: GameSnapshot; me: Citizen } {
  const snap = getLatestFirestoreSnapshot();
  if (!snap) throw new Error('Sincronização com o Firestore ainda em andamento.');
  const uid = readStoredPlayerUid();
  const me = (uid && snap.citizens?.find((c) => c.userId === uid)) || snap.currentUser;
  if (!me) throw new Error('Sessão não iniciada.');
  if (!me.isRoyalty && me.approvalStatus !== 'approved') {
    throw new Error(
      me.approvalStatus === 'rejected'
        ? 'Seu cadastro foi recusado pela Família Real.'
        : 'Sua conta ainda aguarda aceitação da Família Real.'
    );
  }
  if (isCitizenCurrentlySuspended(me)) {
    const reason = getSuspensionReasonText(me);
    const untilText = me.suspensoAte ? ` Liberação em: ${formatDateTimePtBR(me.suspensoAte)}.` : '';
    throw new Error(`Conta suspensa temporariamente. Motivo: ${reason}.${untilText}`);
  }
  return { snap, me };
}

async function getExtrasArray<T>(key: string): Promise<T[]> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  try {
    const d = await firestoreMod.getDoc(firestoreMod.doc(db, 'extras', key));
    if (!d.exists()) return [];
    const data = d.data() as { items?: T[] };
    return Array.isArray(data?.items) ? data.items : [];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `extras/${key}`);
  }
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

async function setExtrasArray<T>(key: string, items: T[]): Promise<void> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  try {
    const cleanItems = stripUndefinedDeep(items);
    await firestoreMod.setDoc(firestoreMod.doc(db, 'extras', key), {
      items: cleanItems,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `extras/${key}`);
  }
}

async function adjustBankTotalClientes(bankId: string, delta: 1 | -1): Promise<void> {
  if (!bankId) return;
  const { firestoreMod, db } = getActiveBundleOrThrow();
  try {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'extras', 'bank_client_counts'),
      {
        counts: {
          [bankId]: firestoreMod.increment(delta),
        },
        updatedAt: firestoreMod.serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'extras/bank_client_counts');
  }
}

async function pushGazetteDoc(entry: GazetteEntry): Promise<void> {
  const { firestoreMod, db, auth } = getActiveBundleOrThrow();
  const safeAuthorId = auth?.currentUser?.uid || entry.authorId;
  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'noticias', entry.id), {
      ...entry,
      authorId: safeAuthorId,
      createdAtMs: entry.createdAt || Date.now(),
      createdAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `noticias/${entry.id}`);
  }
}

async function pushNotificationDoc(toUserId: string, title: string, body: string, tabTarget?: string): Promise<void> {
  const rawList = await getExtrasArray<AppNotification>('notifications');
  const list = filterFreshNotifications(rawList);
  list.unshift({
    id: genId('notif'),
    toUserId,
    title,
    body,
    tabTarget,
    readBy: [],
    createdAt: Date.now(),
  });
  if (list.length > 400) list.length = 400;
  await setExtrasArray('notifications', list);
}

async function updatePartyCounts(citizens: Citizen[]): Promise<void> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  try {
    const batch = firestoreMod.writeBatch(db);
    for (const p of UK_PARTIES) {
      batch.set(
        firestoreMod.doc(db, 'partidos', p.code),
        {
          code: p.code,
          name: p.name,
          shortName: p.shortName,
          color: p.color,
          ideology: p.ideology,
          membersCount: citizens.filter((c) => c.party === p.code).length,
          updatedAt: firestoreMod.serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  } catch {
    // non-fatal party count sync
  }
}

function buildUpdatedSnapshot(patch: Partial<GameSnapshot>): GameSnapshot {
  const prev = getLatestFirestoreSnapshot();
  const base: GameSnapshot = prev || {
    adminClaimed: true,
    currentUser: null,
    world: defaultWorldState(),
    citizens: [],
    bills: [],
    cpis: [],
    elections: [],
    gazette: [],
    posts: [],
    chats: { westminster_geral: [], commons_plenario: [], royal_audience: [] },
    courtCases: [],
    companies: [],
    transactions: [],
    notaryDocs: [],
    approvals: [],
    polls: [],
    lotteryTickets: [],
    claims: [],
    notifications: [],
  };
  const next = { ...base, ...patch };
  updateLiveSnapshotCache(next);
  return next;
}

export async function fsRegisterCitizen(payload: {
  name?: string;
  email?: string;
  gender?: GenderType;
  party?: string;
  nation?: NationId;
  constituency?: string;
  avatar?: string;
  avatarUrl?: string;
  slogan?: string;
  adminPasscode?: string;
  claimRoyalAdmin?: boolean;
  deviceId?: string;
}): Promise<GameSnapshot> {
  const { firestoreMod, authMod, db, auth } = getActiveBundleOrThrow();
  const { collection, doc, getDoc, getDocs, setDoc, serverTimestamp } = firestoreMod;

  if (!auth.currentUser && typeof authMod?.signInAnonymously === 'function') {
    await authMod.signInAnonymously(auth).catch(() => {});
  }

  let rawName = (payload.name || '').trim().slice(0, 80);
  let rawEmail = normalizePlayerEmail(payload.email || '').slice(0, 120);
  if (!rawEmail && rawName.includes('@')) {
    rawEmail = normalizePlayerEmail(rawName).slice(0, 120);
    rawName = '';
  }

  // Bloqueio imediato para e-mails banidos permanentemente
  if (rawEmail && rawEmail !== ROYAL_ADMIN_EMAIL) {
    const banned = await fsCheckEmailBanned(rawEmail);
    if (banned) {
      throw new Error(`EMAIL_BANIDO:${banned.email}|${banned.motivo || 'Banimento permanente'}|${banned.banidoEm || 0}`);
    }
  }

  const effectiveDisplayName =
    rawName ||
    (rawEmail === WILLIAM_WINDSOR_EMAIL ? 'William Windsor' : '') ||
    (rawEmail === RODRIGO_WINDSOR_EMAIL ? 'Rodrigo Windsor' : '') ||
    auth.currentUser?.displayName ||
    null;

  // Antes de qualquer criação, verifica conta existente por e-mail (todas as coleções legadas)
  if (rawEmail) {
    const isRealAuthUid = Boolean(auth.currentUser && !auth.currentUser.isAnonymous);
    const recovered = await recoverAndDeduplicatePlayer({
      uid: isRealAuthUid && auth.currentUser ? auth.currentUser.uid : genId('cit'),
      email: rawEmail,
      displayName: effectiveDisplayName,
      photoURL: (payload.avatarUrl || '').trim() || auth.currentUser?.photoURL || null,
      isAnonymous: !isRealAuthUid,
    }).catch(() => null);
    if (recovered) {
      const refreshedSnap = await getDocs(collection(db, 'jogadores')).catch(() => null);
      const updatedCitizens = refreshedSnap
        ? refreshedSnap.docs.map((d) => docToCitizen(d.id, d.data() as Record<string, unknown>))
        : [recovered];
      writeStoredPlayerUid(recovered.userId);
      return buildUpdatedSnapshot({
        adminClaimed: Boolean(recovered.isRoyalty || updatedCitizens.some((c) => c.isRoyalty)),
        currentUser: recovered,
        citizens: updatedCitizens,
      });
    }
  }

  let jogadoresSnap;
  try {
    jogadoresSnap = await getDocs(collection(db, 'jogadores'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'jogadores');
  }

  const [cargosSnapForReg, mundoSnapForReg] = await Promise.all([
    getDoc(doc(db, 'cargos', 'westminster')).catch(() => null),
    getDoc(doc(db, 'mundo_estado', 'reino_unido')).catch(() => null),
  ]);
  const activeOfficeIdsForReg = collectActiveOfficeUserIdsFromRawDocs(
    cargosSnapForReg && cargosSnapForReg.exists() ? (cargosSnapForReg.data() as Record<string, unknown>) : null,
    mundoSnapForReg && mundoSnapForReg.exists() ? (mundoSnapForReg.data() as Record<string, unknown>) : null
  );

  const allCitizens = jogadoresSnap.docs
    .map((d) => docToCitizen(d.id, d.data() as Record<string, unknown>));

  // Varredura adicional em coleções legadas (citizens / citizens_private) antes de criar novo registro
  if (rawEmail) {
    let matchedLegacyCitizen: Citizen | null = null;
    const legacyCollections = ['citizens', 'citizens_private'] as const;
    for (const collName of legacyCollections) {
      if (matchedLegacyCitizen) break;
      const legacySnap = await getDocs(collection(db, collName)).catch(() => null);
      if (!legacySnap) continue;
      for (const d of legacySnap.docs) {
        const data = d.data() as Record<string, unknown>;
        const emails = extractAllEmailsFromDoc(data);
        const h = String(data.handle || data.username || '').toLowerCase().replace(/^@/, '');
        const n = String(data.politicalName || data.nome || data.name || data.displayName || '').toLowerCase();
        const isWilliamMatch =
          rawEmail === WILLIAM_WINDSOR_EMAIL &&
          (h === 'williamwindsor' || h.includes('williamwindsor') || n.includes('william windsor'));
        const isRodrigoMatch =
          rawEmail === RODRIGO_WINDSOR_EMAIL &&
          (h === 'rodrigowindsor' || h.includes('rodrigowindsor') || n.includes('rodrigo windsor'));
        if (emails.includes(rawEmail) || isWilliamMatch || isRodrigoMatch) {
          const existingInJogadores = allCitizens.find((c) => c.userId === d.id);
          if (existingInJogadores) {
            matchedLegacyCitizen = existingInJogadores;
          } else if (collName === 'citizens') {
            matchedLegacyCitizen = docToCitizen(d.id, { ...data, email: rawEmail });
            await setDoc(
              doc(db, 'jogadores', d.id),
              {
                ...citizenToFirestoreDoc(matchedLegacyCitizen, serverTimestamp()),
                email: rawEmail,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            ).catch(() => {});
            allCitizens.push(matchedLegacyCitizen);
          } else {
            const byId = allCitizens.find((c) => c.userId === d.id || (typeof data.userId === 'string' && c.userId === data.userId));
            if (byId) {
              matchedLegacyCitizen = byId;
            }
          }
          break;
        }
      }
    }
    if (matchedLegacyCitizen) {
      if (!matchedLegacyCitizen.email) {
        await setDoc(
          doc(db, 'jogadores', matchedLegacyCitizen.userId),
          { email: rawEmail, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
        matchedLegacyCitizen = { ...matchedLegacyCitizen, email: rawEmail };
      }
      writeStoredPlayerUid(matchedLegacyCitizen.userId);
      return buildUpdatedSnapshot({
        adminClaimed: Boolean(matchedLegacyCitizen.isRoyalty || allCitizens.some((c) => c.isRoyalty)),
        currentUser: matchedLegacyCitizen,
        citizens: allCitizens,
      });
    }
  }

  const royalAdmin = allCitizens
    .filter((c) => c.isRoyalty || c.politicalName.toLowerCase().includes('camila windsor'))
    .sort((a, b) => (b.balanceGBP || 0) - (a.balanceGBP || 0))[0];
  const mundoSnap = await getDoc(doc(db, 'mundo_estado', 'reino_unido')).catch(() => null);
  const mundoData = mundoSnap && mundoSnap.exists() ? (mundoSnap.data() as Record<string, unknown>) : {};
  const adminEmail = typeof mundoData.adminEmail === 'string' && mundoData.adminEmail
    ? normalizePlayerEmail(mundoData.adminEmail)
    : ROYAL_ADMIN_EMAIL;
  const wantsRoyalAdminClaim = Boolean(payload.claimRoyalAdmin) || (rawEmail !== '' && rawEmail === adminEmail);

  const nation: NationId = UK_NATIONS.some((n) => n.id === payload.nation) ? (payload.nation as NationId) : 'england';
  const gender = normalizeGender(payload.gender);
  const party = 'IND';
  const constituency = (payload.constituency || '').trim().slice(0, 80) || 'Westminster & Londres';
  const avatar = (payload.avatar || '').trim().slice(0, 16) || (!royalAdmin && wantsRoyalAdminClaim ? 'crown' : 'user');
  const avatarUrl = (payload.avatarUrl || '').trim();
  const slogan = (payload.slogan || '').trim().slice(0, 140) || 'A serviço do Reino Unido';
  const now = Date.now();

  // Only claim Royal Admin when explicitly requested via Admin flow or matching adminEmail
  if (!royalAdmin && wantsRoyalAdminClaim) {
    const displayName = rawName.length >= 2 ? rawName.slice(0, 60) : 'Rainha Camila Windsor';
    const uid = auth.currentUser?.uid || genId('royal');
    const ownerEmail = rawEmail || adminEmail;
    const royalCitizen: Citizen = {
      userId: uid,
      politicalName: displayName,
      gender,
      ukIdNumber: '',
      handle: makeHandle(displayName),
      email: ownerEmail,
      party: 'IND',
      nation,
      constituency,
      originalNation: nation,
      originalConstituency: constituency,
      avatar,
      avatarUrl,
      slogan: slogan || 'Pela Coroa, pelo Parlamento e pelos Cidadãos do Reino Unido',
      bio: 'Família Real e Administradora do Reino Unido.',
      royalTitle: 'Sua Majestade · Família Real',
      royalHouseRole: 'Monarca Soberano(a)',
      roleBadge: 'Família Real · Administradora',
      verified: true,
      isRoyalty: true,
      isRoyalMember: true,
      approvalStatus: 'approved',
      followingIds: [],
      balanceGBP: 150000,
      savingsGBP: 0,
      loanGBP: 0,
      creditScore: 999,
      popularity: 85,
      approvedBar: false,
      coursesCompleted: ['ppe'],
      universityDegree: 'Política, Filosofia e Economia (Oxford)',
      universityDiplomas: [],
      ownedProperties: ['prop_kensington'],
      lastRentDay: 1,
      suspended: false,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const existingRoyalRef = doc(db, 'jogadores', uid);
      const existingRoyalSnap = await getDoc(existingRoyalRef).catch(() => null);
      if (existingRoyalSnap && existingRoyalSnap.exists()) {
        const existingCitizen = docToCitizen(existingRoyalSnap.id, existingRoyalSnap.data() as Record<string, unknown>);
        writeStoredPlayerUid(existingCitizen.userId);
        return buildUpdatedSnapshot({
          adminClaimed: true,
          currentUser: existingCitizen,
          citizens: allCitizens.some((c) => c.userId === existingCitizen.userId)
            ? allCitizens
            : [...allCitizens, existingCitizen],
        });
      }
      await setDoc(existingRoyalRef, citizenToFirestoreDoc(royalCitizen, serverTimestamp()), { merge: true });
      await setDoc(
        doc(db, 'mundo_estado', 'reino_unido'),
        {
          ...buildMundoDocFromWorld(defaultWorldState(), {
            adminClaimed: true,
            adminUserId: uid,
            adminEmail: ownerEmail,
          }),
          monarchName: `${displayName} · Família Real do Reino Unido`,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `jogadores/${uid}`);
    }

    writeStoredPlayerUid(uid);
    return buildUpdatedSnapshot({
      adminClaimed: true,
      currentUser: royalCitizen,
      citizens: [...allCitizens, royalCitizen],
    });
  }

  // 1. Vincular conta existente por e-mail (ignorando maiúsculas e minúsculas)
  if (rawEmail) {
    // Primeiro, consultar o banco de dados buscando em todas as variantes de campo email
    for (const d of jogadoresSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const emails = extractAllEmailsFromDoc(data);
      const h = String(data.handle || data.username || '').toLowerCase().replace(/^@/, '');
      const n = String(data.politicalName || data.nome || data.name || data.displayName || '').toLowerCase();
      const isWilliamMatch =
        rawEmail === WILLIAM_WINDSOR_EMAIL &&
        (h === 'williamwindsor' || h.includes('williamwindsor') || n.includes('william windsor'));
      const isRodrigoMatch =
        rawEmail === RODRIGO_WINDSOR_EMAIL &&
        (h === 'rodrigowindsor' || h.includes('rodrigowindsor') || n.includes('rodrigo windsor'));
      if (emails.includes(rawEmail) || isWilliamMatch || isRodrigoMatch) {
        const matched = docToCitizen(d.id, data);
        if (!matched.email) {
          await setDoc(
            doc(db, 'jogadores', d.id),
            { email: rawEmail, updatedAt: serverTimestamp() },
            { merge: true }
          ).catch(() => {});
        }
        writeStoredPlayerUid(matched.userId);
        return buildUpdatedSnapshot({
          adminClaimed: Boolean(royalAdmin || matched.isRoyalty),
          currentUser: matched.email ? matched : { ...matched, email: rawEmail },
          citizens: allCitizens,
        });
      }
    }

    // Direct login for Royal Admin by email
    if (royalAdmin && (rawEmail === (royalAdmin.email || '').toLowerCase() || rawEmail === adminEmail)) {
      writeStoredPlayerUid(royalAdmin.userId);
      return buildUpdatedSnapshot({
        adminClaimed: true,
        currentUser: royalAdmin,
        citizens: allCitizens,
      });
    }

    // Re-login existing citizen by normalized email (always choosing canonical approved / office-holding record)
    const emailMatches = allCitizens
      .filter((c) => c.email && c.email.trim().toLowerCase() === rawEmail)
      .sort((a, b) => {
        const aOffice = activeOfficeIdsForReg.has(a.userId) ? 1 : 0;
        const bOffice = activeOfficeIdsForReg.has(b.userId) ? 1 : 0;
        if (bOffice !== aOffice) return bOffice - aOffice;
        const aApp = a.approvalStatus === 'approved' ? 1 : 0;
        const bApp = b.approvalStatus === 'approved' ? 1 : 0;
        if (bApp !== aApp) return bApp - aApp;
        if ((b.balanceGBP || 0) !== (a.balanceGBP || 0)) return (b.balanceGBP || 0) - (a.balanceGBP || 0);
        return (a.createdAt || Number.MAX_SAFE_INTEGER) - (b.createdAt || Number.MAX_SAFE_INTEGER);
      });
    const byEmail = emailMatches[0];
    if (byEmail) {
      writeStoredPlayerUid(byEmail.userId);
      return buildUpdatedSnapshot({
        adminClaimed: Boolean(royalAdmin),
        currentUser: byEmail,
        citizens: allCitizens,
      });
    }
  }

  const cleanName = rawName.slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error(
      rawEmail
        ? 'E-mail não cadastrado. Preencha também seu Nome Político para solicitar seu ingresso.'
        : 'Informe seu nome político (mínimo 2 caracteres) ou o e-mail cadastrado.'
    );
  }

  const byName = allCitizens.find((c) => c.politicalName.toLowerCase() === cleanName.toLowerCase());
  if (byName) {
    if (byName.isRoyalty) {
      throw new Error('Este nome pertence à Família Real. Digite o e-mail de administrador para entrar.');
    }
    const existingNameEmail = (byName.email || '').trim().toLowerCase();
    if (existingNameEmail && rawEmail && existingNameEmail !== rawEmail) {
      throw new Error(
        'Este Nome Político já pertence a outro cidadão cadastrado. Escolha outro nome político ou entre com o e-mail original.'
      );
    }
    writeStoredPlayerUid(byName.userId);
    return buildUpdatedSnapshot({
      adminClaimed: Boolean(royalAdmin),
      currentUser: byName,
      citizens: allCitizens,
    });
  }

  // Trava Anti-Fake leve (1 conta por dispositivo) — executada APENAS na criação de nova conta
  // Exceção total para conta/e-mail de Administrador (mestre ou adminEmail configurado)
  const isAdminBypass =
    wantsRoyalAdminClaim ||
    (rawEmail !== '' &&
      (rawEmail === MASTER_ADMIN_EMAIL ||
        rawEmail === adminEmail ||
        rawEmail === RODRIGO_WINDSOR_EMAIL));
  const cleanDeviceId = !isAdminBypass
    ? sanitizeDeviceId(payload.deviceId) || sanitizeDeviceId(getOrCreateDeviceId())
    : '';

  if (!isAdminBypass && cleanDeviceId) {
    try {
      const deviceSnap = await getDoc(doc(db, 'dispositivos_registrados', cleanDeviceId));
      if (deviceSnap.exists()) {
        throw new Error(`DISPOSITIVO_JA_REGISTRADO:${DEVICE_ALREADY_REGISTERED_MESSAGE}`);
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('DISPOSITIVO_JA_REGISTRADO:')) {
        throw err;
      }
      // Se houver falha de permissão antes da deploy das regras, não impede login legítimo
      console.warn('Aviso ao verificar dispositivo registrado:', err);
    }
  }

  // New player registration -> ALWAYS saved to Firestore collection `jogadores` with status: 'pendente'
  const uid = auth.currentUser?.uid || genId('cit');
  const newCitizen: Citizen = {
    userId: uid,
    politicalName: cleanName,
    gender,
    ukIdNumber: '',
    handle: makeHandle(cleanName),
    email: rawEmail || undefined,
    party,
    nation,
    constituency,
    originalNation: nation,
    originalConstituency: constituency,
    avatar,
    avatarUrl,
    slogan,
    bio: 'Cidadão(ã) ativo(a) no Parlamento, eleições e economia do Reino Unido.',
    royalTitle: '',
    royalHouseRole: '',
    roleBadge: 'Cidadão Eleitor',
    verified: false,
    isRoyalty: false,
    isRoyalMember: false,
    approvalStatus: 'pending',
    followingIds: [],
    balanceGBP: 0,
    commercialBonusClaimed: false,
    savingsGBP: 0,
    loanGBP: 0,
    creditScore: 720,
    popularity: 50,
    approvedBar: false,
    coursesCompleted: [],
    universityDegree: '',
    universityDiplomas: [],
    ownedProperties: [],
    lastRentDay: 0,
    suspended: false,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const newDocRef = doc(db, 'jogadores', uid);
    const existingNewSnap = await getDoc(newDocRef).catch(() => null);
    if (existingNewSnap && existingNewSnap.exists()) {
      // Blindagem: nunca sobrescrever um documento de jogador já existente
      const existingCitizen = docToCitizen(existingNewSnap.id, existingNewSnap.data() as Record<string, unknown>);
      writeStoredPlayerUid(existingCitizen.userId);
      return buildUpdatedSnapshot({
        adminClaimed: Boolean(royalAdmin || existingCitizen.isRoyalty),
        currentUser: existingCitizen,
        citizens: allCitizens.some((c) => c.userId === existingCitizen.userId)
          ? allCitizens
          : [...allCitizens, existingCitizen],
      });
    }
    const docPayload = {
      ...citizenToFirestoreDoc(newCitizen, serverTimestamp()),
      status: 'pendente',
      aprovado: false,
      approvalStatus: 'pending',
      dataCadastro: serverTimestamp(),
      ...(cleanDeviceId ? { deviceId: cleanDeviceId } : {}),
    };
    await setDoc(newDocRef, docPayload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `jogadores/${uid}`);
  }

  // Registra o identificador único do dispositivo após criação bem-sucedida (ignora para admin)
  if (!isAdminBypass && cleanDeviceId) {
    try {
      await setDoc(doc(db, 'dispositivos_registrados', cleanDeviceId), {
        deviceId: cleanDeviceId,
        userId: uid,
        email: rawEmail || '',
        politicalName: cleanName,
        createdAt: serverTimestamp(),
        createdAtMs: now,
      });
    } catch (err) {
      console.warn('Aviso ao salvar dispositivo registrado:', err);
    }
  }

  await updatePartyCounts([...allCitizens, newCitizen]);
  if (royalAdmin?.userId) {
    await pushNotificationDoc(
      royalAdmin.userId,
      'Novo cadastro aguardando aceitação',
      `${cleanName} (${party}) solicitou ingresso no Reino Unido.`,
      'more'
    );
  }

  writeStoredPlayerUid(uid);
  const nextSnap = buildUpdatedSnapshot({
    adminClaimed: Boolean(royalAdmin),
    currentUser: newCitizen,
    citizens: [...allCitizens, newCitizen],
  });
  // Se o sorteio gratuito estiver aberto (ex: Ano Novo 2027), emite o bilhete do novo cidadão automaticamente
  try {
    const activeLot = nextSnap.world.lotteryState || defaultLotteryState();
    if (activeLot.status === 'open' && (activeLot.isFree || activeLot.mode === 'new_year_2027')) {
      const { snap: withTicketSnap } = await fsEnsureLotteryDistribution({ onlySelf: true, citizenOverride: newCitizen });
      return withTicketSnap;
    }
  } catch {
    // non-fatal automatic ticket issuance on signup
  }
  return nextSnap;
}

export async function fsCheckPlayerApproval(userId: string, email?: string): Promise<GameSnapshot | null> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const { doc, getDoc, collection, getDocs } = firestoreMod;

  const [playerDoc, allSnap, cargosSnap, mundoSnap] = await Promise.all([
    getDoc(doc(db, 'jogadores', userId)).catch(() => null),
    getDocs(collection(db, 'jogadores')).catch(() => null),
    getDoc(doc(db, 'cargos', 'westminster')).catch(() => null),
    getDoc(doc(db, 'mundo_estado', 'reino_unido')).catch(() => null),
  ]);

  const activeOfficeIds = collectActiveOfficeUserIdsFromRawDocs(
    cargosSnap && cargosSnap.exists() ? (cargosSnap.data() as Record<string, unknown>) : null,
    mundoSnap && mundoSnap.exists() ? (mundoSnap.data() as Record<string, unknown>) : null
  );

  const cleanEmail = (email || '').trim().toLowerCase();
  const candidates: Citizen[] = [];

  if (allSnap) {
    for (const d of allSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const cit = docToCitizen(d.id, data);
      const docEmail = (cit.email || '').trim().toLowerCase();
      if (
        d.id === userId ||
        cit.userId === userId ||
        (cleanEmail && docEmail === cleanEmail)
      ) {
        candidates.push(
          !cit.isRoyalty && cit.approvalStatus === 'pending' && activeOfficeIds.has(cit.userId)
            ? { ...cit, approvalStatus: 'approved' }
            : cit
        );
      }
    }
  } else if (playerDoc && playerDoc.exists()) {
    const cit = docToCitizen(playerDoc.id, playerDoc.data() as Record<string, unknown>);
    candidates.push(
      !cit.isRoyalty && cit.approvalStatus === 'pending' && activeOfficeIds.has(cit.userId)
        ? { ...cit, approvalStatus: 'approved' }
        : cit
    );
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aOffice = activeOfficeIds.has(a.userId) ? 1 : 0;
    const bOffice = activeOfficeIds.has(b.userId) ? 1 : 0;
    if (bOffice !== aOffice) return bOffice - aOffice;
    const aApp = a.approvalStatus === 'approved' ? 1 : 0;
    const bApp = b.approvalStatus === 'approved' ? 1 : 0;
    if (bApp !== aApp) return bApp - aApp;
    return (b.balanceGBP || 0) - (a.balanceGBP || 0);
  });

  const updatedCitizen = candidates[0];
  writeStoredPlayerUid(updatedCitizen.userId);

  const snap = getLatestFirestoreSnapshot();
  const currentCitizens = ((snap && snap.citizens) || []).map((c) =>
    c.userId === updatedCitizen.userId ? updatedCitizen : c
  );
  if (!currentCitizens.some((c) => c.userId === updatedCitizen.userId)) {
    currentCitizens.push(updatedCitizen);
  }

  return buildUpdatedSnapshot({
    currentUser: updatedCitizen,
    citizens: currentCitizens,
  });
}

export async function fsRoyalApproveCitizen(
  userId: string,
  decision: 'approved' | 'rejected'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) throw new Error('Apenas a Família Real (Admin) pode aceitar contas de jogadores.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const target = snap.citizens?.find((c) => c.userId === userId);
  if (!target || target.isRoyalty) throw new Error('Jogador não encontrado.');

  const statusPt = decision === 'approved' ? 'ativo' : 'recusado';
  try {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', userId), {
      status: statusPt,
      aprovado: decision === 'approved',
      approvalStatus: decision,
      suspended: decision === 'rejected',
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `jogadores/${userId}`);
  }

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'royal_proclamation',
    title:
      decision === 'approved'
        ? `Novo Cidadão Admitido: ${target.politicalName}`
        : `Cadastro Recusado: ${target.politicalName}`,
    body:
      decision === 'approved'
        ? `A Família Real aceitou o registro político de ${target.politicalName} (${target.party}), agora habilitado para votar e disputar cargos.`
        : `A Administração Real recusou o registro de ${target.politicalName}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });

  const updatedCitizens = (snap.citizens || []).map((c) =>
    c.userId === userId ? { ...c, approvalStatus: decision, suspended: decision === 'rejected' } : c
  );
  const updatedSnap = buildUpdatedSnapshot({ citizens: updatedCitizens });
  if (decision === 'approved') {
    try {
      const approvedTarget = updatedCitizens.find((c) => c.userId === userId);
      const activeLot = updatedSnap.world.lotteryState || defaultLotteryState();
      if (approvedTarget && activeLot.status === 'open' && (activeLot.isFree || activeLot.mode === 'new_year_2027')) {
        await fsEnsureLotteryDistribution({ onlySelf: true, citizenOverride: approvedTarget });
      }
    } catch {
      // non-fatal ticket issuance upon approval
    }
  }
  return updatedSnap;
}

export async function fsUpdateMyProfile(patch: {
  politicalName: string;
  gender?: GenderType;
  handle?: string;
  party: string;
  nation: NationId;
  constituency: string;
  slogan: string;
  bio: string;
  avatar: string;
  avatarUrl?: string;
  coverUrl?: string;
  coverPosition?: 'top' | 'upper' | 'center';
  removeAvatar?: boolean;
  removeCover?: boolean;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const targetDocId = getResolvedPlayerDocId(me.userId);

  const nextAvatarUrl = patch.removeAvatar
    ? ''
    : isValidProfileImageUrl(patch.avatarUrl)
    ? patch.avatarUrl.trim()
    : me.avatarUrl || '';
  const nextCoverUrl = patch.removeCover
    ? ''
    : isValidProfileImageUrl(patch.coverUrl)
    ? patch.coverUrl.trim()
    : me.coverUrl || '';

  const updated: Citizen = {
    ...me,
    politicalName: patch.politicalName.trim().slice(0, 60) || me.politicalName,
    gender: patch.gender ? normalizeGender(patch.gender) : normalizeGender(me.gender),
    ukIdNumber: me.ukIdNumber || '',
    handle: patch.handle ? makeHandle(patch.handle) : me.handle,
    party: UK_PARTIES.some((p) => p.code === patch.party) ? patch.party : me.party,
    nation: patch.nation,
    constituency: patch.constituency.trim().slice(0, 80) || me.constituency,
    slogan: patch.slogan.trim().slice(0, 140),
    bio: patch.bio.trim().slice(0, 400),
    avatar: patch.avatar || me.avatar || 'user',
    avatarUrl: nextAvatarUrl,
    coverUrl: nextCoverUrl,
    coverPosition:
      patch.coverPosition && ['top', 'upper', 'center'].includes(patch.coverPosition)
        ? patch.coverPosition
        : me.coverPosition || 'top',
    updatedAt: Date.now(),
  };

  // Atualiza apenas os campos de perfil (nunca sobrescreve `status`, `isRoyalty` ou fotos existentes sem intenção explícita)
  const profileWritePayload: Record<string, unknown> = {
    nome: updated.politicalName,
    politicalName: updated.politicalName,
    gender: normalizeGender(updated.gender),
    handle: updated.handle || '',
    partido: updated.party,
    party: updated.party,
    nation: updated.nation,
    constituency: updated.constituency || 'Westminster & Londres',
    slogan: updated.slogan || '',
    bio: updated.bio || '',
    avatar: updated.avatar || 'user',
    ...(patch.removeAvatar || isValidProfileImageUrl(patch.avatarUrl)
      ? { avatarUrl: nextAvatarUrl }
      : {}),
    ...(patch.removeCover || isValidProfileImageUrl(patch.coverUrl)
      ? { coverUrl: nextCoverUrl }
      : {}),
    ...(patch.coverPosition && ['top', 'upper', 'center'].includes(patch.coverPosition)
      ? { coverPosition: patch.coverPosition }
      : {}),
    updatedAtMs: updated.updatedAt,
    updatedAt: firestoreMod.serverTimestamp(),
  };

  const docRef = firestoreMod.doc(db, 'jogadores', targetDocId);
  try {
    await firestoreMod.updateDoc(docRef, profileWritePayload);
  } catch (updateErr) {
    try {
      await firestoreMod.setDoc(
        docRef,
        {
          ...citizenToFirestoreDoc(updated, firestoreMod.serverTimestamp()),
          ...profileWritePayload,
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err || updateErr, OperationType.UPDATE, `jogadores/${targetDocId}`);
    }
  }

  saveBrowserProfileMediaBackup(updated, {
    allowClearAvatar: Boolean(patch.removeAvatar),
    allowClearCover: Boolean(patch.removeCover),
  });
  try {
    window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }

  const nextCitizens = (snap.citizens || []).map((c) => (c.userId === me.userId ? updated : c));
  const nextWorld = syncAllLivePartiesOntoWorld(snap.world, nextCitizens);
  await updatePartyCounts(nextCitizens);
  return buildUpdatedSnapshot({ currentUser: updated, citizens: nextCitizens, world: nextWorld });
}

function clearUserOfficesFromWorld(w: WorldState, uid: string): { world: WorldState; vacatedLabels: string[] } {
  const vacatedLabels: string[] = [];
  const next: WorldState = {
    ...w,
    cabinet: { ...(w.cabinet || {}) },
    devolvedSeats: {
      england: [...(w.devolvedSeats?.england || [])],
      scotland: [...(w.devolvedSeats?.scotland || [])],
      wales: [...(w.devolvedSeats?.wales || [])],
      northern_ireland: [...(w.devolvedSeats?.northern_ireland || [])],
    },
    nations: w.nations ? { ...w.nations } : w.nations,
    parties: w.parties ? { ...w.parties } : w.parties,
  };

  if (next.pmUserId === uid) {
    next.pmUserId = null;
    next.pmName = null;
    vacatedLabels.push('Primeiro-Ministro do Reino Unido');
  }
  if (next.deputyPmUserId === uid) {
    next.deputyPmUserId = null;
    next.deputyPmName = null;
    vacatedLabels.push('Vice-Primeiro-Ministro do Reino Unido');
  }
  if (next.pmNomination?.userId === uid) {
    next.pmNomination = null;
  }
  if (next.speakerCommonsUserId === uid) {
    next.speakerCommonsUserId = null;
    next.speakerCommonsName = null;
    vacatedLabels.push('Presidência da Câmara dos Comuns');
  }
  if (next.viceSpeakerCommonsUserId === uid) {
    next.viceSpeakerCommonsUserId = null;
    next.viceSpeakerCommonsName = null;
    vacatedLabels.push('Vice-Presidência da Câmara dos Comuns');
  }
  if (next.lordSpeakerUserId === uid) {
    next.lordSpeakerUserId = null;
    next.lordSpeakerName = null;
    vacatedLabels.push('Presidência da Casa dos Lordes');
  }
  if (next.viceLordSpeakerUserId === uid) {
    next.viceLordSpeakerUserId = null;
    next.viceLordSpeakerName = null;
    vacatedLabels.push('Vice-Presidência da Casa dos Lordes');
  }
  if (next.supremeCourtPresidentId === uid) {
    next.supremeCourtPresidentId = null;
    next.supremeCourtPresidentName = null;
    vacatedLabels.push('Presidência da Suprema Corte');
  }
  if (next.supremeCourtVicePresidentId === uid) {
    next.supremeCourtVicePresidentId = null;
    next.supremeCourtVicePresidentName = null;
    vacatedLabels.push('Vice-Presidência da Suprema Corte');
  }
  if (next.centralBankGovernorId === uid) {
    next.centralBankGovernorId = null;
    next.centralBankGovernorName = null;
    vacatedLabels.push('Presidência do Banco Central');
  }
  if (next.centralBankViceGovernorId === uid) {
    next.centralBankViceGovernorId = null;
    next.centralBankViceGovernorName = null;
    vacatedLabels.push('Vice-Presidência do Banco Central');
  }
  if (next.cpsPresidentId === uid) {
    next.cpsPresidentId = null;
    next.cpsPresidentName = null;
    vacatedLabels.push('Presidência da Promotoria da Coroa');
  }
  if (next.cpsVicePresidentId === uid) {
    next.cpsVicePresidentId = null;
    next.cpsVicePresidentName = null;
    vacatedLabels.push('Vice-Presidência da Promotoria da Coroa');
  }
  if (next.scotlandYardPresidentId === uid) {
    next.scotlandYardPresidentId = null;
    next.scotlandYardPresidentName = null;
    vacatedLabels.push('Presidência da Polícia Metropolitana');
  }
  if (next.scotlandYardVicePresidentId === uid) {
    next.scotlandYardVicePresidentId = null;
    next.scotlandYardVicePresidentName = null;
    vacatedLabels.push('Vice-Presidência da Polícia Metropolitana');
  }
  if (next.electoralCommissionPresidentId === uid) {
    next.electoralCommissionPresidentId = null;
    next.electoralCommissionPresidentName = null;
    vacatedLabels.push('Presidência da Comissão Eleitoral');
  }
  if (next.electoralCommissionVicePresidentId === uid) {
    next.electoralCommissionVicePresidentId = null;
    next.electoralCommissionVicePresidentName = null;
    vacatedLabels.push('Vice-Presidência da Comissão Eleitoral');
  }
  if (next.auditOfficePresidentId === uid) {
    next.auditOfficePresidentId = null;
    next.auditOfficePresidentName = null;
    vacatedLabels.push('Presidência do Tribunal de Contas Nacional');
  }
  if (next.auditOfficeVicePresidentId === uid) {
    next.auditOfficeVicePresidentId = null;
    next.auditOfficeVicePresidentName = null;
    vacatedLabels.push('Vice-Presidência do Tribunal de Contas Nacional');
  }
  if (next.barPresidentId === uid) {
    next.barPresidentId = null;
    next.barPresidentName = null;
    vacatedLabels.push('Presidência da Ordem dos Advogados do Reino Unido');
  }
  if (next.barVicePresidentId === uid) {
    next.barVicePresidentId = null;
    next.barVicePresidentName = null;
    vacatedLabels.push('Vice-Presidência da Ordem dos Advogados do Reino Unido');
  }
  if (next.lotteryDirectorId === uid) {
    next.lotteryDirectorId = null;
    next.lotteryDirectorName = null;
    vacatedLabels.push('Diretoria da Loteria Real');
  }
  for (const [minId, entry] of Object.entries(next.cabinet || {})) {
    if (entry?.userId === uid) {
      delete next.cabinet![minId];
      const minObj = UK_MINISTRIES.find((m) => m.id === minId);
      vacatedLabels.push(minObj?.department || minId);
    }
  }
  const filterSeat = (arr: SeatHolder[], label: string) => {
    const had = arr.some((s) => s.userId === uid);
    if (had) vacatedLabels.push(label);
    return arr.filter((s) => s.userId !== uid);
  };
  next.commonsSeats = filterSeat(next.commonsSeats || [], 'Câmara dos Comuns');
  next.lordsSeats = filterSeat(next.lordsSeats || [], 'Casa dos Lordes');
  next.supremeCourt = filterSeat(next.supremeCourt || [], 'Suprema Corte');
  next.cps = filterSeat(next.cps || [], 'Promotoria da Coroa');
  next.scotlandYard = filterSeat(next.scotlandYard || [], 'Polícia Metropolitana');
  next.auditOffice = filterSeat(next.auditOffice || [], 'Tribunal de Contas Nacional');
  next.obrOffice = filterSeat(next.obrOffice || [], 'Comitê de Responsabilidade Orçamentária');
  next.electoralCommission = filterSeat(next.electoralCommission || [], 'Comissão Eleitoral');
  next.monetaryCommittee = filterSeat(next.monetaryCommittee || [], 'Banco Central / Comitê Monetário');
  const hadNotary = (next.notaryStaff || []).some((s) => s.userId === uid) || next.notaryHeadId === uid;
  next.notaryStaff = (next.notaryStaff || []).filter((s) => s.userId !== uid);
  if (next.notaryHeadId === uid) {
    next.notaryHeadId = next.notaryStaff[0]?.userId || null;
    next.notaryHeadName = next.notaryStaff[0]?.nome || null;
  }
  if (hadNotary) vacatedLabels.push('Cartório Público');
  for (const nat of ['scotland', 'wales', 'northern_ireland'] as DevolvedNationId[]) {
    next.devolvedSeats[nat] = filterSeat(next.devolvedSeats[nat] || [], `Parlamento Regional (${getNation(nat).name})`);
    const natObj = next.nations?.[nat];
    if (natObj) {
      let updatedNat = { ...natObj };
      if (updatedNat.firstMinisterId === uid) {
        updatedNat = { ...updatedNat, firstMinisterId: null, firstMinisterName: null };
        vacatedLabels.push(`Primeiro-Ministro Regional (${getNation(nat).name})`);
      }
      if (updatedNat.deputyFirstMinisterId === uid) {
        updatedNat = { ...updatedNat, deputyFirstMinisterId: null, deputyFirstMinisterName: null };
        vacatedLabels.push(`Vice-Primeiro-Ministro Regional (${getNation(nat).name})`);
      }
      if (updatedNat.presidingOfficerId === uid) {
        updatedNat = { ...updatedNat, presidingOfficerId: null, presidingOfficerName: null };
        vacatedLabels.push(`Presidência do Parlamento Regional (${getNation(nat).name})`);
      }
      if (updatedNat.vicePresidingOfficerId === uid) {
        updatedNat = { ...updatedNat, vicePresidingOfficerId: null, vicePresidingOfficerName: null };
        vacatedLabels.push(`Vice-Presidência do Parlamento Regional (${getNation(nat).name})`);
      }
      if (updatedNat.cabinet) {
        const nextCab = { ...updatedNat.cabinet };
        for (const rm of REGIONAL_MINISTRIES) {
          if (nextCab[rm.id]?.userId === uid) {
            delete nextCab[rm.id];
            vacatedLabels.push(`${rm.department} (${getNation(nat).name})`);
          }
        }
        updatedNat = { ...updatedNat, cabinet: nextCab };
      }
      next.nations![nat] = updatedNat;
    }
  }
  if (next.parties) {
    for (const [pCode, pRec] of Object.entries(next.parties)) {
      if (pRec.presidentId === uid || pRec.vicePresidentId === uid || pRec.secretaryGeneralId === uid) {
        next.parties[pCode] = {
          ...pRec,
          presidentId: pRec.presidentId === uid ? null : pRec.presidentId,
          presidentName: pRec.presidentId === uid ? null : pRec.presidentName,
          vicePresidentId: pRec.vicePresidentId === uid ? null : pRec.vicePresidentId,
          vicePresidentName: pRec.vicePresidentId === uid ? null : pRec.vicePresidentName,
          secretaryGeneralId: pRec.secretaryGeneralId === uid ? null : pRec.secretaryGeneralId,
          secretaryGeneralName: pRec.secretaryGeneralId === uid ? null : pRec.secretaryGeneralName,
          boardValid: pRec.presidentId === uid ? false : pRec.boardValid,
        };
        vacatedLabels.push(`Mesa Diretora (${pCode})`);
      }
    }
  }
  return { world: next, vacatedLabels };
}

export async function fsResignOffice(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const { world: cleanedWorld, vacatedLabels } = clearUserOfficesFromWorld(snap.world, me.userId);
  if (
    Boolean(me.lordsMandateCycle && me.lordsMandateCycle >= snap.world.cycle) &&
    !vacatedLabels.some((l) => l.includes('Lordes'))
  ) {
    vacatedLabels.push('Casa dos Lordes');
  }
  const companies = await getExtrasArray<Company>('companies');
  let companyUpdated = false;
  const nextCompanies = companies.map((c) => {
    if (c.presidentId === me.userId) {
      companyUpdated = true;
      vacatedLabels.push(`Presidência de ${c.name}`);
      return { ...c, presidentId: null, presidentName: null };
    }
    return c;
  });

  if (vacatedLabels.length === 0) {
    throw new Error('Você não possui cargos públicos ou diretivos ativos para renunciar.');
  }

  const lostTemporaryPeerage = isPeerageTitle(me.royalTitle);
  const updatedMe: Citizen = {
    ...me,
    roleBadge: me.isRoyalty ? me.roleBadge : 'Cidadão Eleitor',
    lordsMandateCycle: undefined,
    royalTitle: lostTemporaryPeerage ? '' : me.royalTitle,
    updatedAt: Date.now(),
  };

  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(cleanedWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { ...buildMundoDocFromWorld(cleanedWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  if (companyUpdated) {
    await setExtrasArray('companies', nextCompanies);
  }
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    roleBadge: updatedMe.roleBadge,
    lordsMandateCycle: 0,
    ...(lostTemporaryPeerage ? { royalTitle: '' } : {}),
    updatedAt: firestoreMod.serverTimestamp(),
  });

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Nota Oficial de Renúncia: ${me.politicalName}`,
    body: `${me.politicalName} renunciou formalmente aos seguintes cargos: ${Array.from(new Set(vacatedLabels)).join(', ')}. As vagas encontram-se declaradas em aberto.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });

  return buildUpdatedSnapshot({
    world: cleanedWorld,
    companies: companyUpdated ? nextCompanies : snap.companies,
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
  });
}

export async function fsDeleteMyAccount(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const { world: cleanedWorld } = clearUserOfficesFromWorld(snap.world, me.userId);

  if (me.spouseId) {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.spouseId), {
      maritalStatus: 'divorciado',
      spouseId: null,
      spouseName: null,
      updatedAt: firestoreMod.serverTimestamp(),
    }).catch(() => {});
  }

  const companies = await getExtrasArray<Company>('companies');
  const nextCompanies = companies.map((c) => ({
    ...c,
    presidentId: c.presidentId === me.userId ? null : c.presidentId,
    presidentName: c.presidentId === me.userId ? null : c.presidentName,
    employees: (c.employees || []).filter((e) => e.userId !== me.userId),
    clients: (c.clients || []).filter((id) => id !== me.userId),
  }));
  await setExtrasArray('companies', nextCompanies);

  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(cleanedWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { ...buildMundoDocFromWorld(cleanedWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );

  await firestoreMod.deleteDoc(firestoreMod.doc(db, 'jogadores', me.userId));
  const nextCitizens = (snap.citizens || []).filter((c) => c.userId !== me.userId);
  await updatePartyCounts(nextCitizens);
  writeStoredPlayerUid(null);

  return buildUpdatedSnapshot({
    currentUser: null,
    world: cleanedWorld,
    companies: nextCompanies,
    citizens: nextCitizens,
    citizensCount: nextCitizens.length,
  });
}

export async function fsToggleFollowCitizen(targetId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const current = me.followingIds || [];
  const exists = current.includes(targetId);
  const nextFollowing = exists ? current.filter((id) => id !== targetId) : [...current, targetId];
  try {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
      followingIds: nextFollowing,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `jogadores/${me.userId}`);
  }
  const updatedMe = { ...me, followingIds: nextFollowing };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
  });
}

export async function fsProposeBill(payload: {
  title: string;
  summary: string;
  category: Bill['category'];
  chamber: Bill['chamber'];
  nationScope: 'uk' | NationId;
  articles?: LegalArticle[];
  formattedText?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Coroa não apresenta projetos de lei — apenas sanciona ou veta.');
  if (snap.world.parliamentDissolved) throw new Error('Parlamento dissolvido pela Coroa.');
  if (payload.nationScope === 'england' && payload.chamber === 'devolved') {
    throw new Error('A Inglaterra não possui Parlamento Regional próprio; legisle via Câmara dos Comuns em Westminster.');
  }
  if (payload.nationScope !== 'uk' && payload.nationScope !== me.nation) {
    throw new Error('Você só pode protocolar projetos regionais da região onde reside atualmente.');
  }
  if (payload.nationScope !== 'uk' && payload.category === 'justice') {
    throw new Error('As regiões devolvidas não possuem competência de Judiciário próprio.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const num = String((snap.bills?.length || 0) + 1).padStart(3, '0');
  const id = genId('bill');
  const att = cleanAttachmentInput(payload);
  const cleanTitle = payload.title.trim().slice(0, 120);
  const cleanSummary = payload.summary.trim().slice(0, 600);
  const cleanArticles = sanitizeLegalArticles(payload.articles);
  const billNumber = `Projeto ${num}/2026`;
  const scopeLabel = payload.nationScope === 'uk' ? 'Reino Unido' : getNation(payload.nationScope).name;
  const formattedText =
    cleanArticles.length > 0
      ? formatLegalDocumentText({
          kind: 'bill',
          number: billNumber,
          title: cleanTitle,
          summary: cleanSummary,
          articles: cleanArticles,
          scopeLabel,
        })
      : typeof payload.formattedText === 'string' && payload.formattedText.trim()
      ? payload.formattedText.trim().slice(0, 8000)
      : undefined;

  const bill: Bill = {
    id,
    number: billNumber,
    title: cleanTitle,
    summary: cleanSummary,
    category: payload.category,
    chamber: payload.chamber,
    nationScope: payload.nationScope,
    authorId: me.userId,
    authorName: me.politicalName,
    authorParty: me.party,
    status: 'commons_debate',
    yesVotes: 0,
    noVotes: 0,
    abstainVotes: 0,
    votedBy: [],
    ...(cleanArticles.length > 0 ? { articles: cleanArticles } : {}),
    ...(formattedText ? { formattedText } : {}),
    ...att,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'leis', id), {
      ...bill,
      createdAtMs: bill.createdAt,
      updatedAtMs: bill.updatedAt,
      createdAt: firestoreMod.serverTimestamp(),
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `leis/${id}`);
  }

  return buildUpdatedSnapshot({ bills: [bill, ...(snap.bills || [])] });
}

export async function fsVoteOnBill(
  billId: string,
  choice: 'aye' | 'no' | 'abstain'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('O Monarca não vota nas deliberações parlamentares.');
  const bill = snap.bills?.find((b) => b.id === billId);
  if (!bill) throw new Error('Projeto de lei não encontrado.');
  if (bill.votedBy?.includes(me.userId)) throw new Error('Você já registrou seu voto neste projeto.');
  if (bill.nationScope !== 'uk') {
    if (bill.nationScope === 'england') {
      throw new Error('A Inglaterra não possui Parlamento Regional; leis nacionais tramitam em Westminster.');
    }
    if (me.nation !== bill.nationScope) {
      throw new Error('Somente parlamentares e cidadãos residentes na nação deste projeto podem votar.');
    }
    const regionalSeats = snap.world.devolvedSeats?.[bill.nationScope] || [];
    const natState = snap.world.nations?.[bill.nationScope];
    const hasRegionalMandate =
      regionalSeats.length === 0 ||
      regionalSeats.some((s) => s.userId === me.userId) ||
      natState?.firstMinisterId === me.userId ||
      natState?.presidingOfficerId === me.userId;
    if (!hasRegionalMandate) {
      throw new Error(`Somente deputados eleitos do ${getNation(bill.nationScope).assemblyName} votam neste projeto regional.`);
    }
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const voteId = `lei__${billId}__${me.userId}`;
  const voteRef = firestoreMod.doc(db, 'votos', voteId);
  const existingVote = await firestoreMod.getDoc(voteRef);
  if (existingVote.exists()) throw new Error('Você já registrou seu voto neste projeto.');

  const nominalEntry: BillNominalVote = {
    userId: me.userId,
    nome: me.politicalName,
    party: me.party,
    choice,
    votedAt: Date.now(),
  };
  const nextNominalVotes = [
    ...(bill.nominalVotes || []).filter((v) => v.userId !== me.userId),
    nominalEntry,
  ];

  const batch = firestoreMod.writeBatch(db);
  batch.set(voteRef, {
    id: voteId,
    kind: 'lei',
    targetId: billId,
    userId: me.userId,
    voterName: me.politicalName,
    voterParty: me.party,
    choice,
    createdAtMs: Date.now(),
    createdAt: firestoreMod.serverTimestamp(),
  });
  batch.update(firestoreMod.doc(db, 'leis', billId), {
    yesVotes: choice === 'aye' ? firestoreMod.increment(1) : bill.yesVotes,
    noVotes: choice === 'no' ? firestoreMod.increment(1) : bill.noVotes,
    abstainVotes: choice === 'abstain' ? firestoreMod.increment(1) : bill.abstainVotes,
    votedBy: firestoreMod.arrayUnion(me.userId),
    nominalVotes: nextNominalVotes,
    updatedAtMs: Date.now(),
    updatedAt: firestoreMod.serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leis/${billId}`);
  }

  return buildUpdatedSnapshot({
    bills: (snap.bills || []).map((b) =>
      b.id === billId
        ? {
            ...b,
            yesVotes: b.yesVotes + (choice === 'aye' ? 1 : 0),
            noVotes: b.noVotes + (choice === 'no' ? 1 : 0),
            abstainVotes: b.abstainVotes + (choice === 'abstain' ? 1 : 0),
            votedBy: [...(b.votedBy || []), me.userId],
            nominalVotes: nextNominalVotes,
          }
        : b
    ),
  });
}

export async function fsUpdateBillStatus(billId: string, status: Bill['status']): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const bill = snap.bills?.find((b) => b.id === billId);
  if (!bill) throw new Error('Projeto de lei não encontrado.');

  if (bill.nationScope !== 'uk' && status === 'lords_review') {
    throw new Error('Leis regionais aprovadas no Parlamento Regional seguem diretamente para Sanção ou Veto do Executivo Regional (sem Casa dos Lordes).');
  }
  if ((status === 'royal_assent_granted' || status === 'vetoed_by_crown') && !me.isRoyalty) {
    throw new Error('Apenas a Família Real pode conceder Sanção Real ou Vetar leis.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextChamber: Bill['chamber'] =
    status === 'lords_review' ? 'lords' : bill.chamber;
  const now = Date.now();
  const isCrownDecision = status === 'royal_assent_granted' || status === 'vetoed_by_crown';
  const electronicSignature: ElectronicSignature | undefined = isCrownDecision
    ? {
        signerId: me.userId,
        signerName: me.politicalName,
        signerRole: me.royalHouseRole || 'Monarca do Reino Unido',
        signedAt: now,
        verificationCode: buildVerificationCode(status === 'royal_assent_granted' ? 'ASSENT' : 'VETO', bill.id),
      }
    : undefined;
  const royalSeal: RoyalSealStamp | undefined = isCrownDecision
    ? {
        monarchName: me.politicalName,
        titleLabel: status === 'royal_assent_granted' ? 'SANÇÃO REAL' : 'VETO REAL',
        stampedAt: now,
        actType: status === 'royal_assent_granted' ? 'royal_assent' : 'royal_veto',
        sealCode: buildVerificationCode('COROA', bill.id),
      }
    : undefined;
  const royalNote = isCrownDecision
    ? status === 'royal_assent_granted'
      ? `Sanção Real concedida por ${me.politicalName}.`
      : `Veto Real aplicado por ${me.politicalName}.`
    : undefined;

  try {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'leis', billId), {
      status,
      chamber: nextChamber,
      ...(royalNote ? { royalNote } : {}),
      ...(electronicSignature ? { electronicSignature } : {}),
      ...(royalSeal ? { royalSeal } : {}),
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leis/${billId}`);
  }

  if (isCrownDecision) {
    await pushGazetteDoc({
      id: genId('gaz'),
      type: status === 'royal_assent_granted' ? 'royal_assent' : 'royal_proclamation',
      title:
        status === 'royal_assent_granted'
          ? `Sanção Real Concedida: ${bill.number} — ${bill.title}`
          : `Veto da Coroa: ${bill.number}`,
      body:
        status === 'royal_assent_granted'
          ? `Sua Majestade sancionou e apôs o Selo Real ao projeto "${bill.title}", agora em vigor em todo o Reino.`
          : `A Família Real vetou o projeto "${bill.title}".`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });
  }

  return buildUpdatedSnapshot({
    bills: (snap.bills || []).map((b) =>
      b.id === billId
        ? {
            ...b,
            status,
            chamber: nextChamber,
            ...(royalNote ? { royalNote } : {}),
            ...(electronicSignature ? { electronicSignature } : {}),
            ...(royalSeal ? { royalSeal } : {}),
            updatedAt: now,
          }
        : b
    ),
  });
}

const CONTESTED_HOUSE_LABELS_PT: Record<ElectionContestedHouseId, string> = {
  commons: 'Câmara dos Comuns (7 cadeiras)',
  lords: 'Casa dos Lordes (7 cadeiras)',
  england: 'Assembleia da Inglaterra (7 cadeiras)',
  scotland: 'Parlamento da Escócia (7 cadeiras)',
  wales: 'Parlamento do País de Gales (7 cadeiras)',
  northern_ireland: 'Assembleia da Irlanda do Norte (7 cadeiras)',
};

function houseSeatCapacity(house: ElectionContestedHouseId): number {
  if (house === 'commons') return COMMONS_SEATS_CAPACITY;
  if (house === 'lords') return LORDS_SEATS_CAPACITY;
  return DEVOLVED_SEATS_CAPACITY;
}

function inferPrimaryHouseForElection(elec: Election): ElectionContestedHouseId {
  if (Array.isArray(elec.contestedHouses) && elec.contestedHouses.length > 0) {
    return elec.contestedHouses[0];
  }
  switch (elec.office) {
    case 'lords_peers':
      return 'lords';
    case 'fm_england':
      return 'england';
    case 'fm_scotland':
      return 'scotland';
    case 'fm_wales':
      return 'wales';
    case 'fm_ni':
      return 'northern_ireland';
    case 'commons_mps':
    case 'pm_commons':
    default:
      return 'commons';
  }
}

function getNormalizedContestedHouses(elec: Election): ElectionContestedHouseId[] {
  if (Array.isArray(elec.contestedHouses) && elec.contestedHouses.length > 0) {
    return Array.from(new Set(elec.contestedHouses));
  }
  return [inferPrimaryHouseForElection(elec)];
}

function isRegionalHouse(house: ElectionContestedHouseId): house is NationId {
  return house === 'england' || house === 'scotland' || house === 'wales' || house === 'northern_ireland';
}

function fmtStageDatePt(raw?: string): string {
  if (!raw || !raw.trim()) return 'A definir';
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (m) {
    return m[4] && m[5] ? `${m[3]}/${m[2]}/${m[1]} às ${m[4]}:${m[5]}` : `${m[3]}/${m[2]}/${m[1]}`;
  }
  return raw.trim();
}

export async function fsCreateElection(payload: {
  title: string;
  office: ElectionOffice;
  nationScope: 'uk' | NationId;
  contestedHouses?: ElectionContestedHouseId[];
  candidacyStart?: string;
  candidacyEnd?: string;
  judgmentStart?: string;
  judgmentEnd?: string;
  campaignStart?: string;
  campaignEnd?: string;
  votingStart?: string;
  votingEnd?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  if (payload.office === 'pm_commons') {
    throw new Error(
      'A eleição direta para Primeiro-Ministro foi abolida. Apenas pleitos parlamentares (Câmara dos Comuns, Casa dos Lordes e Assembleias Regionais) podem ser convocados.'
    );
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const id = genId('elec');
  const rawHouses = Array.isArray(payload.contestedHouses)
    ? payload.contestedHouses.filter((h): h is ElectionContestedHouseId => h in CONTESTED_HOUSE_LABELS_PT)
    : [];
  const inferredHouse: ElectionContestedHouseId =
    payload.office === 'lords_peers'
      ? 'lords'
      : payload.office === 'fm_england'
      ? 'england'
      : payload.office === 'fm_scotland'
      ? 'scotland'
      : payload.office === 'fm_wales'
      ? 'wales'
      : payload.office === 'fm_ni'
      ? 'northern_ireland'
      : 'commons';
  const contestedHouses: ElectionContestedHouseId[] =
    rawHouses.length > 0 ? Array.from(new Set(rawHouses)) : [inferredHouse];
  const seatsCount = contestedHouses.reduce((acc, h) => acc + houseSeatCapacity(h), 0);

  const now = Date.now();
  const defaultSchedule = buildDefaultElectionSchedule(new Date(now));
  const schedule = {
    candidacyStart: toDatetimeLocalInputValue(payload.candidacyStart) || payload.candidacyStart?.trim() || defaultSchedule.candidacyStart,
    candidacyEnd: toDatetimeLocalInputValue(payload.candidacyEnd) || payload.candidacyEnd?.trim() || defaultSchedule.candidacyEnd,
    judgmentStart: toDatetimeLocalInputValue(payload.judgmentStart) || payload.judgmentStart?.trim() || defaultSchedule.judgmentStart,
    judgmentEnd: toDatetimeLocalInputValue(payload.judgmentEnd) || payload.judgmentEnd?.trim() || defaultSchedule.judgmentEnd,
    campaignStart: toDatetimeLocalInputValue(payload.campaignStart) || payload.campaignStart?.trim() || defaultSchedule.campaignStart,
    campaignEnd: toDatetimeLocalInputValue(payload.campaignEnd) || payload.campaignEnd?.trim() || defaultSchedule.campaignEnd,
    votingStart: toDatetimeLocalInputValue(payload.votingStart) || payload.votingStart?.trim() || defaultSchedule.votingStart,
    votingEnd: toDatetimeLocalInputValue(payload.votingEnd) || payload.votingEnd?.trim() || defaultSchedule.votingEnd,
  };
  const scheduleValidation = validateElectionSchedule(schedule);
  if (!scheduleValidation.valid) {
    throw new Error(scheduleValidation.error || 'Calendário eleitoral inválido.');
  }

  const elec: Election = {
    id,
    title: payload.title.trim().slice(0, 120),
    office: payload.office,
    seatsCount,
    nationScope: payload.nationScope,
    contestedHouses,
    round: 1,
    status: 'candidacy',
    ...schedule,
    createdBy: me.userId,
    candidates: [],
    votesByHouse: {},
    totalVotesByHouse: {},
    votesByNation: {},
    winnersByHouse: {},
    hasVoted: false,
    votedHouses: [],
    createdAt: now,
    updatedAt: now,
  };

  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'eleicoes', id), {
      ...elec,
      createdAtMs: now,
      updatedAtMs: now,
      createdAt: firestoreMod.serverTimestamp(),
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `eleicoes/${id}`);
  }

  const housesText = contestedHouses.map((h) => CONTESTED_HOUSE_LABELS_PT[h]).join(', ');

  const calendarText = [
    `1. Registro de Candidaturas: ${fmtStageDatePt(elec.candidacyStart)} até ${fmtStageDatePt(elec.candidacyEnd)}`,
    `2. Julgamento de Candidaturas: ${fmtStageDatePt(elec.judgmentStart)} até ${fmtStageDatePt(elec.judgmentEnd)}`,
    `3. Campanha Eleitoral: ${fmtStageDatePt(elec.campaignStart)} até ${fmtStageDatePt(elec.campaignEnd)}`,
    `4. Votação / Urnas: ${fmtStageDatePt(elec.votingStart)} até ${fmtStageDatePt(elec.votingEnd)}`,
  ].join(' · ');

  const gazetteEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'electoral_commission',
    title: `Calendário & Convocação Eleitoral: ${elec.title}`,
    body: `A Comissão Eleitoral do Reino Unido convocou o pleito "${elec.title}" para: ${housesText}. Cronograma oficial (horário de Brasília) — ${calendarText}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  };
  await pushGazetteDoc(gazetteEntry);

  return buildUpdatedSnapshot({
    elections: [elec, ...(snap.elections || [])],
    gazette: [gazetteEntry, ...(snap.gazette || [])],
  });
}

function assertCanManageElections(world: WorldState, me: Citizen): void {
  const isComm = isElectoralCommissioner(world, me.userId);
  let authEmail = (me.email || '').trim().toLowerCase();
  try {
    const bundle = getActiveBundleOrThrow();
    if (bundle?.auth?.currentUser?.email) {
      authEmail = bundle.auth.currentUser.email.trim().toLowerCase();
    }
  } catch {
    // fallback to me.email
  }
  const isAdmin = Boolean(me.isRoyalty) || authEmail === ROYAL_ADMIN_EMAIL.toLowerCase();
  if (!isComm && !isAdmin) {
    throw new Error(
      'Apenas membros da Comissão Eleitoral do Reino Unido ou a Administração (Coroa) podem abrir eleições, editar o calendário, julgar candidaturas e apurar resultados.'
    );
  }
}

export async function fsUpdateElectionCalendar(
  electionId: string,
  payload: {
    title?: string;
    candidacyStart?: string;
    candidacyEnd?: string;
    judgmentStart?: string;
    judgmentEnd?: string;
    campaignStart?: string;
    campaignEnd?: string;
    votingStart?: string;
    votingEnd?: string;
  }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const elecRef = firestoreMod.doc(db, 'eleicoes', electionId);
  let liveDocElection: Election | undefined;
  try {
    const liveSnap = await firestoreMod.getDoc(elecRef);
    if (liveSnap.exists()) {
      liveDocElection = docToElection(liveSnap.id, liveSnap.data() as Record<string, unknown>);
    }
  } catch {
    // fallback to snapshot copy if offline
  }

  const cachedElec = snap.elections?.find((e) => e.id === electionId);
  const elec = liveDocElection || cachedElec;
  if (!elec) throw new Error('Eleição não encontrada.');

  const resolveField = (incoming: string | undefined, fallback: string | undefined): string => {
    if (incoming === undefined) return fallback ?? '';
    const trimmed = incoming.trim();
    if (!trimmed) return '';
    return toDatetimeLocalInputValue(trimmed) || trimmed;
  };

  const now = Date.now();
  const patch = {
    title: (payload.title || elec.title).trim().slice(0, 120) || elec.title,
    candidacyStart: resolveField(payload.candidacyStart, elec.candidacyStart),
    candidacyEnd: resolveField(payload.candidacyEnd, elec.candidacyEnd),
    judgmentStart: resolveField(payload.judgmentStart, elec.judgmentStart),
    judgmentEnd: resolveField(payload.judgmentEnd, elec.judgmentEnd),
    campaignStart: resolveField(payload.campaignStart, elec.campaignStart),
    campaignEnd: resolveField(payload.campaignEnd, elec.campaignEnd),
    votingStart: resolveField(payload.votingStart, elec.votingStart),
    votingEnd: resolveField(payload.votingEnd, elec.votingEnd),
    updatedAt: now,
  };
  const scheduleValidation = validateElectionSchedule(patch);
  if (!scheduleValidation.valid) {
    throw new Error(scheduleValidation.error || 'Calendário eleitoral inválido.');
  }

  try {
    await firestoreMod.updateDoc(elecRef, {
      title: patch.title,
      candidacyStart: patch.candidacyStart,
      candidacyEnd: patch.candidacyEnd,
      judgmentStart: patch.judgmentStart,
      judgmentEnd: patch.judgmentEnd,
      campaignStart: patch.campaignStart,
      campaignEnd: patch.campaignEnd,
      votingStart: patch.votingStart,
      votingEnd: patch.votingEnd,
      updatedAtMs: now,
      calendarUpdatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `eleicoes/${electionId}`);
  }

  const mergedUpdatedElec: Election = {
    ...(cachedElec || elec),
    ...patch,
  };
  patchLiveElectionInCache(mergedUpdatedElec);

  const calendarText = [
    `1. Registro de Candidaturas: ${fmtStageDatePt(patch.candidacyStart)} até ${fmtStageDatePt(patch.candidacyEnd)}`,
    `2. Julgamento de Candidaturas: ${fmtStageDatePt(patch.judgmentStart)} até ${fmtStageDatePt(patch.judgmentEnd)}`,
    `3. Campanha Eleitoral: ${fmtStageDatePt(patch.campaignStart)} até ${fmtStageDatePt(patch.campaignEnd)}`,
    `4. Votação / Urnas: ${fmtStageDatePt(patch.votingStart)} até ${fmtStageDatePt(patch.votingEnd)}`,
  ].join(' · ');

  const gazetteEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'electoral_commission',
    title: `Calendário Eleitoral Atualizado: ${patch.title}`,
    body: `A Comissão Eleitoral atualizou o calendário oficial de "${patch.title}" (horário de Brasília) — ${calendarText}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  };
  await pushGazetteDoc(gazetteEntry);

  const prevElections = snap.elections || [];
  const existsInSnap = prevElections.some((e) => e.id === electionId);
  const nextElections = existsInSnap
    ? prevElections.map((e) => (e.id === electionId ? { ...e, ...patch } : e))
    : [mergedUpdatedElec, ...prevElections];

  return buildUpdatedSnapshot({
    elections: nextElections,
    gazette: [gazetteEntry, ...(snap.gazette || [])],
  });
}

async function resolveCandidateDocRef(
  firestoreMod: ReturnType<typeof getActiveBundleOrThrow>['firestoreMod'],
  db: ReturnType<typeof getActiveBundleOrThrow>['db'],
  electionId: string,
  houseId: ElectionContestedHouseId,
  candidateUserId: string
) {
  const modernId = `${electionId}__${houseId}__${candidateUserId}`;
  const modernRef = firestoreMod.doc(db, 'candidatos', modernId);
  const modernSnap = await firestoreMod.getDoc(modernRef);
  if (modernSnap.exists()) return { ref: modernRef, id: modernId, data: modernSnap.data() };
  const legacyId = `${electionId}__${candidateUserId}`;
  const legacyRef = firestoreMod.doc(db, 'candidatos', legacyId);
  const legacySnap = await firestoreMod.getDoc(legacyRef);
  if (legacySnap.exists()) return { ref: legacyRef, id: legacyId, data: legacySnap.data() };
  return null;
}

export async function fsJudgeElectionCandidate(
  electionId: string,
  candidateUserId: string,
  decision: 'approved' | 'rejected' | 'revoked',
  reason: string,
  houseId?: ElectionContestedHouseId
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');
  const targetHouse = houseId || inferPrimaryHouseForElection(elec);
  const cand = (elec.candidates || []).find(
    (c) => c.userId === candidateUserId && (c.houseId || inferPrimaryHouseForElection(elec)) === targetHouse
  );
  if (!cand) throw new Error('Candidatura não encontrada para esta Casa.');

  const cleanReason = reason.trim().slice(0, 400);
  if ((decision === 'rejected' || decision === 'revoked') && cleanReason.length < 3) {
    throw new Error('Informe uma justificativa oficial para indeferir ou cassar a candidatura.');
  }
  const finalReason =
    cleanReason || 'Candidatura regular nos termos da legislação eleitoral do Reino Unido.';
  const now = Date.now();

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const resolved = await resolveCandidateDocRef(firestoreMod, db, electionId, targetHouse, candidateUserId);
  const candRef = resolved
    ? resolved.ref
    : firestoreMod.doc(db, 'candidatos', cand.id || `${electionId}__${targetHouse}__${candidateUserId}`);

  try {
    await firestoreMod.setDoc(
      candRef,
      {
        status: decision,
        judgmentReason: finalReason,
        judgedBy: me.politicalName,
        judgedAt: now,
        electionId,
        houseId: targetHouse,
        userId: candidateUserId,
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `candidatos/${candRef.id}`);
  }

  const nextCandidates: ElectionCandidate[] = (elec.candidates || []).map((c) => {
    const cHouse = c.houseId || inferPrimaryHouseForElection(elec);
    if (c.userId === candidateUserId && cHouse === targetHouse) {
      return {
        ...c,
        houseId: targetHouse,
        status: decision,
        judgmentReason: finalReason,
        judgedBy: me.politicalName,
        judgedAt: now,
      };
    }
    return c;
  });

  const decisionLabel =
    decision === 'approved' ? 'DEFERIDA' : decision === 'rejected' ? 'INDEFERIDA' : 'CASSADA';
  const partyTag = !cand.party || cand.party === 'IND' ? 'Sem partido' : cand.party;
  const gazetteEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'electoral_commission',
    title: `Candidatura ${decisionLabel}: ${cand.politicalName} (${partyTag})`,
    body: `Pleito: ${elec.title} · Casa: ${CONTESTED_HOUSE_LABELS_PT[targetHouse]}. Decisão da Comissão Eleitoral: Candidatura ${decisionLabel}. Justificativa: ${finalReason}`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  };
  await pushGazetteDoc(gazetteEntry);

  return buildUpdatedSnapshot({
    elections: (snap.elections || []).map((e) =>
      e.id === electionId ? { ...e, candidates: nextCandidates, updatedAt: now } : e
    ),
    gazette: [gazetteEntry, ...(snap.gazette || [])],
  });
}

export async function fsRegisterAsCandidate(
  electionId: string,
  manifesto: string,
  houseId?: ElectionContestedHouseId
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (isMonarchCitizen(me)) {
    throw new Error('O Monarca permanece suprapartidário e não concorre a cargos eletivos.');
  }
  const nowMs = Date.now();
  const activeIneligible = (snap.world.electoralComplaints || []).find(
    (c) =>
      c.status === 'ineligible' &&
      c.targetUserId === me.userId &&
      (!c.ineligibleUntilAt || c.ineligibleUntilAt > nowMs)
  );
  if (activeIneligible) {
    throw new Error(
      `Você está temporariamente inelegível por decisão da Comissão Eleitoral (${activeIneligible.number}).`
    );
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  let liveDocElection: Election | undefined;
  try {
    const liveSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'eleicoes', electionId));
    if (liveSnap.exists()) {
      liveDocElection = docToElection(liveSnap.id, liveSnap.data() as Record<string, unknown>);
    }
  } catch {
    // fallback to snapshot copy if transient read error
  }
  const cachedElec = snap.elections?.find((e) => e.id === electionId);
  const elec = liveDocElection
    ? { ...(cachedElec || {}), ...liveDocElection }
    : cachedElec;
  if (!elec) throw new Error('Eleição não encontrada.');

  const stageGate = getElectionStageGate(elec);
  if (!stageGate.candidacy.allowed) {
    throw new Error(stageGate.candidacy.reason || 'Período de candidaturas encerrado.');
  }

  const contested = getNormalizedContestedHouses(elec);
  const targetHouse: ElectionContestedHouseId =
    houseId && contested.includes(houseId) ? houseId : contested[0];
  if (!contested.includes(targetHouse)) {
    throw new Error('A Casa selecionada não faz parte deste pleito.');
  }

  // Exigência obrigatória de filiação a um Partido Político registrado (proibido candidato independente)
  if (isUnaffiliatedParty(me.party)) {
    throw new Error(
      'É obrigatório estar filiado a um Partido Político registrado para se candidatar a qualquer Casa. Candidaturas independentes não são permitidas.'
    );
  }

  // Exigência exclusiva do novo Documento Oficial de Identidade e Registro Eleitoral
  const activeNotaryDocs = (await getExtrasArray<NotaryDocument>('notaryDocs')).filter(
    (d) => !isLegacyRemovedNotaryDoc(d)
  );
  if (!hasUnifiedIdentityDoc(me, activeNotaryDocs)) {
    throw new Error(
      'É necessário emitir o Documento Oficial de Identidade e Registro Eleitoral no Cartório Real para registrar candidatura.'
    );
  }

  // Regra da Casa dos Lordes: exigência estrita de Título de Nobreza / Pariato válido
  if (targetHouse === 'lords' && !hasValidNobilityTitle(me.royalTitle)) {
    throw new Error(
      'Somente cidadãos com Título de Nobreza ou Pariato válido registrado no perfil podem se candidatar à Casa dos Lordes.'
    );
  }

  // Filtro regional apenas para parlamentos/assembleias regionais (residência vinculada àquela nação)
  // Partidos da União podem disputar eleições regionais e Partidos Regionais podem disputar a União livremente.
  if (isRegionalHouse(targetHouse) && me.nation !== targetHouse) {
    throw new Error(
      `Apenas cidadãos com Registro Civil e residência vinculada a ${getNation(targetHouse).name} podem se candidatar nesta eleição regional.`
    );
  }

  const scopeCheck = canPartyRunInScope(me.party, isRegionalHouse(targetHouse) ? targetHouse : 'uk');
  if (!scopeCheck.ok) {
    throw new Error(scopeCheck.reason || 'Seu partido não participa desta esfera eleitoral.');
  }

  const candId = `${electionId}__${targetHouse}__${me.userId}`;
  const now = Date.now();
  const candidate: ElectionCandidate = {
    id: candId,
    electionId,
    houseId: targetHouse,
    userId: me.userId,
    politicalName: me.politicalName,
    party: me.party,
    nation: me.nation,
    constituency: me.constituency || getNation(me.nation).capital,
    manifesto: manifesto.trim().slice(0, 240) || 'Compromisso com o Reino Unido.',
    votesCount: 0,
    status: 'pending',
    createdAt: now,
  };

  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'candidatos', candId), {
      ...candidate,
      createdAtMs: now,
      createdAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `candidatos/${candId}`);
  }

  const nextCandidates = [
    ...(elec.candidates || []).filter(
      (c) => !(c.userId === me.userId && (c.houseId || inferPrimaryHouseForElection(elec)) === targetHouse)
    ),
    candidate,
  ];

  return buildUpdatedSnapshot({
    elections: (snap.elections || []).map((e) =>
      e.id === electionId ? { ...e, candidates: nextCandidates } : e
    ),
  });
}

export async function fsWithdrawCandidacy(
  electionId: string,
  houseId?: ElectionContestedHouseId
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();

  let liveDocElection: Election | undefined;
  try {
    const liveSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'eleicoes', electionId));
    if (liveSnap.exists()) {
      liveDocElection = docToElection(liveSnap.id, liveSnap.data() as Record<string, unknown>);
    }
  } catch {
    // fallback to cached snapshot copy if transient read error
  }
  const cachedElec = snap.elections?.find((e) => e.id === electionId);
  const elec = liveDocElection
    ? { ...(cachedElec || {}), ...liveDocElection }
    : cachedElec;
  if (!elec) throw new Error('Eleição não encontrada.');

  if (elec.status !== 'candidacy') {
    throw new Error('Só é possível retirar a candidatura durante a fase de registro de candidaturas.');
  }

  const contested = getNormalizedContestedHouses(elec);
  const primaryHouse = inferPrimaryHouseForElection(elec);
  const targetHouse: ElectionContestedHouseId =
    houseId && contested.includes(houseId) ? houseId : contested[0];

  const matchingDocs = new Set<string>([`${electionId}__${targetHouse}__${me.userId}`]);
  for (const c of cachedElec?.candidates || []) {
    if (c.userId === me.userId && (c.houseId || primaryHouse) === targetHouse && c.id) {
      matchingDocs.add(c.id);
    }
  }

  const legacyId = `${electionId}__${me.userId}`;
  try {
    const legacySnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'candidatos', legacyId));
    if (legacySnap.exists()) {
      const legacyData = legacySnap.data() as Record<string, unknown>;
      const legacyHouse = (legacyData.houseId as ElectionContestedHouseId | undefined) || primaryHouse;
      if (legacyData.userId === me.userId && legacyHouse === targetHouse) {
        matchingDocs.add(legacyId);
      }
    }
  } catch {
    // ignore missing legacy doc lookup error
  }

  let deletedAny = false;
  for (const docId of matchingDocs) {
    const ref = firestoreMod.doc(db, 'candidatos', docId);
    try {
      const existingSnap = await firestoreMod.getDoc(ref);
      if (existingSnap.exists()) {
        await firestoreMod.deleteDoc(ref);
        deletedAny = true;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `candidatos/${docId}`);
    }
  }

  if (!deletedAny) {
    throw new Error('Nenhuma candidatura sua foi encontrada nesta casa para retirada.');
  }

  const nextCandidates = (cachedElec?.candidates || []).filter(
    (c) => !(c.userId === me.userId && (c.houseId || primaryHouse) === targetHouse)
  );

  return buildUpdatedSnapshot({
    elections: (snap.elections || []).map((e) =>
      e.id === electionId ? { ...e, candidates: nextCandidates } : e
    ),
  });
}

export async function fsAdminRegisterElectionCandidate(
  electionId: string,
  candidateUserId: string,
  houseId: ElectionContestedHouseId,
  manifesto = '',
  initialStatus: 'pending' | 'approved' = 'pending'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const { firestoreMod, db } = getActiveBundleOrThrow();

  let liveDocElection: Election | undefined;
  try {
    const liveSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'eleicoes', electionId));
    if (liveSnap.exists()) {
      liveDocElection = docToElection(liveSnap.id, liveSnap.data() as Record<string, unknown>);
    }
  } catch {
    // fallback to cached snapshot copy if transient read error
  }
  const cachedElec = snap.elections?.find((e) => e.id === electionId);
  const elec = liveDocElection
    ? { ...(cachedElec || {}), ...liveDocElection }
    : cachedElec;
  if (!elec) throw new Error('Eleição não encontrada.');
  if (elec.status === 'finished') {
    throw new Error('Não é possível adicionar candidaturas a uma eleição encerrada.');
  }

  const contested = getNormalizedContestedHouses(elec);
  const primaryHouse = inferPrimaryHouseForElection(elec);
  const targetHouse: ElectionContestedHouseId = contested.includes(houseId)
    ? houseId
    : contested[0];

  let targetCitizen = (snap.citizens || []).find((c) => c.userId === candidateUserId);
  if (!targetCitizen) {
    try {
      const citSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'jogadores', candidateUserId));
      if (citSnap.exists()) {
        targetCitizen = docToCitizen(citSnap.id, citSnap.data() as Record<string, unknown>);
      }
    } catch {
      // handled below
    }
  }
  if (!targetCitizen) {
    throw new Error('Cidadão não encontrado no registro oficial.');
  }

  const safeStatus: 'pending' | 'approved' = initialStatus === 'approved' ? 'approved' : 'pending';
  const candId = `${electionId}__${targetHouse}__${targetCitizen.userId}`;
  const now = Date.now();

  const candidate: ElectionCandidate = {
    id: candId,
    electionId,
    houseId: targetHouse,
    userId: targetCitizen.userId,
    politicalName: targetCitizen.politicalName,
    party: targetCitizen.party || 'IND',
    nation: targetCitizen.nation,
    constituency: targetCitizen.constituency || getNation(targetCitizen.nation).capital,
    manifesto: manifesto.trim().slice(0, 240) || 'Compromisso com o Reino Unido.',
    votesCount: 0,
    status: safeStatus,
    ...(safeStatus === 'approved'
      ? {
          judgedBy: me.politicalName,
          judgedAt: now,
          judgmentReason: 'Candidatura deferida.',
        }
      : {}),
    createdAt: now,
  };

  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'candidatos', candId), {
      ...candidate,
      createdAtMs: now,
      createdAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `candidatos/${candId}`);
  }

  const nextCandidates: ElectionCandidate[] = [
    ...(cachedElec?.candidates || []).filter(
      (c) => !(c.userId === targetCitizen.userId && (c.houseId || primaryHouse) === targetHouse)
    ),
    candidate,
  ];

  return buildUpdatedSnapshot({
    elections: (snap.elections || []).map((e) =>
      e.id === electionId ? { ...e, candidates: nextCandidates } : e
    ),
  });
}

export interface UnifiedBallotReceipt {
  protocol: string;
  castAtMs: number;
  round: number;
  electionId: string;
  electionTitle: string;
  nation: NationId;
  houses: ElectionContestedHouseId[];
}

export async function fsCastUnifiedBallotPaper(
  electionId: string,
  selections: Partial<Record<ElectionContestedHouseId, string>>
): Promise<{ snapshot: GameSnapshot; receipt: UnifiedBallotReceipt }> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty || isMonarchCitizen(me)) {
    throw new Error('A Coroa mantém neutralidade política e não participa de votações.');
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  let liveDocElection: Election | undefined;
  try {
    const preSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'eleicoes', electionId));
    if (preSnap.exists()) {
      liveDocElection = docToElection(preSnap.id, preSnap.data() as Record<string, unknown>);
    }
  } catch {
    // fallback to snapshot copy
  }
  const cachedElec = snap.elections?.find((e) => e.id === electionId);
  const elec = liveDocElection ? { ...(cachedElec || {}), ...liveDocElection } : cachedElec;
  if (!elec) throw new Error('Eleição não encontrada.');

  const preVoteGate = getElectionStageGate(elec);
  if (!preVoteGate.voting.allowed) {
    throw new Error(preVoteGate.voting.reason || 'As urnas ainda não estão abertas para votação.');
  }
  const activeNotaryDocs = (await getExtrasArray<NotaryDocument>('notaryDocs')).filter(
    (d) => !isLegacyRemovedNotaryDoc(d)
  );
  if (!hasUnifiedIdentityDoc(me, activeNotaryDocs)) {
    throw new Error(
      'É necessário emitir o Documento Oficial de Identidade e Registro Eleitoral no Cartório Real para votar nas eleições.'
    );
  }

  const contested = getNormalizedContestedHouses(elec);
  const selectedEntries = (Object.entries(selections) as [ElectionContestedHouseId, string | undefined][]).filter(
    ([, val]) => Boolean(val && val.trim())
  ) as [ElectionContestedHouseId, string][];

  if (selectedEntries.length === 0) {
    throw new Error('Marque ao menos uma opção na Cédula Oficial antes de depositar na urna.');
  }

  for (const [houseId] of selectedEntries) {
    if (!contested.includes(houseId)) {
      throw new Error(`A Casa "${CONTESTED_HOUSE_LABELS_PT[houseId] || houseId}" não faz parte deste pleito.`);
    }
    if (isRegionalHouse(houseId) && me.nation !== houseId) {
      throw new Error(
        `Apenas cidadãos com Registro Civil e residência vinculada a ${getNation(houseId).name} podem votar para ${CONTESTED_HOUSE_LABELS_PT[houseId]}.`
      );
    }
  }

  const elecRef = firestoreMod.doc(db, 'eleicoes', electionId);
  const now = Date.now();
  const protocol = generateBallotProtocol(now);
  let committedRound = elec.round || 1;

  try {
    await firestoreMod.runTransaction(db, async (tx) => {
      const elecSnap = await tx.get(elecRef);
      if (!elecSnap.exists()) throw new Error('Eleição não encontrada.');
      const elecData = elecSnap.data() as Record<string, unknown>;
      const liveTxElection = docToElection(electionId, elecData);
      const txVoteGate = getElectionStageGate(liveTxElection);
      if (!txVoteGate.voting.allowed) {
        throw new Error(
          txVoteGate.voting.reason || 'As urnas não estão abertas para votação neste momento.'
        );
      }

      committedRound = Number(elecData.round || 1);

      // Fase de leitura (todas as leituras devem preceder escritas na transação)
      const resolvedItems: Array<{
        houseId: ElectionContestedHouseId;
        candidateId: string;
        isBlank: boolean;
        voteRef: ReturnType<typeof firestoreMod.doc>;
        candRef: ReturnType<typeof firestoreMod.doc> | null;
      }> = [];

      for (const [houseId, rawChoice] of selectedEntries) {
        const isBlank = rawChoice === BLANK_VOTE_CANDIDATE_ID;
        const voteId = `eleicao__${electionId}__r${committedRound}__${houseId}__${me.userId}`;
        const voteRef = firestoreMod.doc(db, 'votos', voteId);
        const existingVote = await tx.get(voteRef);
        if (existingVote.exists()) {
          throw new Error(
            `Você já registrou seu voto para ${CONTESTED_HOUSE_LABELS_PT[houseId]} nesta rodada.`
          );
        }

        if (isBlank) {
          resolvedItems.push({
            houseId,
            candidateId: BLANK_VOTE_CANDIDATE_ID,
            isBlank: true,
            voteRef,
            candRef: null,
          });
          continue;
        }

        const modernCandRef = firestoreMod.doc(db, 'candidatos', `${electionId}__${houseId}__${rawChoice}`);
        const legacyCandRef = firestoreMod.doc(db, 'candidatos', `${electionId}__${rawChoice}`);
        let candRef = modernCandRef;
        let candSnap = await tx.get(modernCandRef);
        if (!candSnap.exists()) {
          candRef = legacyCandRef;
          candSnap = await tx.get(legacyCandRef);
        }
        if (!candSnap.exists()) {
          throw new Error(`Candidatura não encontrada em ${CONTESTED_HOUSE_LABELS_PT[houseId]}.`);
        }
        const candData = candSnap.data() as Record<string, unknown>;
        if (candData.status !== 'approved') {
          throw new Error(
            `Candidatura não habilitada na urna de ${CONTESTED_HOUSE_LABELS_PT[houseId]} (apenas candidatos deferidos podem receber votos).`
          );
        }
        if (isUnaffiliatedParty(String(candData.party || ''))) {
          throw new Error(
            'Candidaturas independentes não são permitidas neste pleito.'
          );
        }

        resolvedItems.push({
          houseId,
          candidateId: rawChoice,
          isBlank: false,
          voteRef,
          candRef,
        });
      }

      // Fase de gravação atômica
      const electionUpdates: Record<string, unknown> = {
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      };

      for (const item of resolvedItems) {
        tx.set(item.voteRef, {
          id: item.voteRef.id,
          kind: 'eleicao',
          targetId: electionId,
          houseId: item.houseId,
          round: committedRound,
          userId: me.userId,
          candidateId: item.candidateId,
          isBlank: item.isBlank,
          nation: me.nation,
          protocol,
          createdAtMs: now,
          createdAt: firestoreMod.serverTimestamp(),
        });

        electionUpdates[`totalVotesByHouse.${item.houseId}`] = firestoreMod.increment(1);

        if (item.isBlank) {
          electionUpdates[`blankVotesByHouse.${item.houseId}`] = firestoreMod.increment(1);
        } else if (item.candRef) {
          tx.update(item.candRef, {
            votesCount: firestoreMod.increment(1),
          });
          electionUpdates[`votesByHouse.${item.houseId}.${item.candidateId}`] = firestoreMod.increment(1);
          const nationStatsHouse = contested.includes('commons') ? 'commons' : contested[0];
          if (item.houseId === nationStatsHouse) {
            electionUpdates[`votesByNation.${me.nation}.${item.candidateId}`] = firestoreMod.increment(1);
          }
        }
      }

      tx.update(elecRef, electionUpdates);
    });
  } catch (err) {
    if (err instanceof Error && !/permission|PERMISSION_DENIED/i.test(err.message)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `votos/eleicao__${electionId}`);
  }

  // Atualização otimista local (sem revelar parciais enquanto status === 'voting')
  const votedNow = selectedEntries.map(([h]) => h);
  const nextVotedHouses = Array.from(new Set([...(elec.votedHouses || []), ...votedNow]));
  const nextTotalByHouse = { ...(elec.totalVotesByHouse || {}) };
  const nextBlankByHouse = { ...(elec.blankVotesByHouse || {}) };
  const nextVotesByHouse = { ...(elec.votesByHouse || {}) };
  const nextVotesByNation = { ...(elec.votesByNation || {}) };
  let nextCandidates = [...(elec.candidates || [])];

  for (const [h, choice] of selectedEntries) {
    nextTotalByHouse[h] = (nextTotalByHouse[h] || 0) + 1;
    if (choice === BLANK_VOTE_CANDIDATE_ID) {
      nextBlankByHouse[h] = (nextBlankByHouse[h] || 0) + 1;
    } else {
      nextVotesByHouse[h] = {
        ...(nextVotesByHouse[h] || {}),
        [choice]: ((nextVotesByHouse[h] || {})[choice] || 0) + 1,
      };
      const nationStatsHouse = contested.includes('commons') ? 'commons' : contested[0];
      if (h === nationStatsHouse) {
        nextVotesByNation[me.nation] = {
          ...(nextVotesByNation[me.nation] || {}),
          [choice]: ((nextVotesByNation[me.nation] || {})[choice] || 0) + 1,
        };
      }
      nextCandidates = nextCandidates.map((c) => {
        const cHouse = c.houseId || inferPrimaryHouseForElection(elec);
        return c.userId === choice && cHouse === h
          ? { ...c, votesCount: (c.votesCount || 0) + 1 }
          : c;
      });
    }
  }

  const snapshot = buildUpdatedSnapshot({
    elections: (snap.elections || []).map((e) =>
      e.id === electionId
        ? {
            ...e,
            round: committedRound,
            candidates: nextCandidates,
            totalVotesByHouse: nextTotalByHouse,
            blankVotesByHouse: nextBlankByHouse,
            votesByHouse: nextVotesByHouse,
            votesByNation: nextVotesByNation,
            votedHouses: nextVotedHouses,
            hasVoted: nextVotedHouses.length >= contested.length,
          }
        : e
    ),
  });

  return {
    snapshot,
    receipt: {
      protocol,
      castAtMs: now,
      round: committedRound,
      electionId,
      electionTitle: elec.title,
      nation: me.nation,
      houses: votedNow,
    },
  };
}

export async function fsCastElectionBallot(
  electionId: string,
  candidateId: string,
  houseId?: ElectionContestedHouseId
): Promise<GameSnapshot> {
  const { snap } = requireSnapshotAndMe();
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');
  const contested = getNormalizedContestedHouses(elec);
  const targetHouse: ElectionContestedHouseId =
    houseId && contested.includes(houseId) ? houseId : contested[0];
  const { snapshot } = await fsCastUnifiedBallotPaper(electionId, { [targetHouse]: candidateId });
  return snapshot;
}

function compareCandidatesWithTieBreak(
  a: ElectionCandidate,
  b: ElectionCandidate,
  citizensById: Map<string, Citizen>
): number {
  const voteDiff = (b.votesCount || 0) - (a.votesCount || 0);
  if (voteDiff !== 0) return voteDiff;

  const citA = citizensById.get(a.userId);
  const citB = citizensById.get(b.userId);
  const ptsDiff = (citB?.popularity || 0) - (citA?.popularity || 0);
  if (ptsDiff !== 0) return ptsDiff;

  const regA = citA?.createdAt || Number.MAX_SAFE_INTEGER;
  const regB = citB?.createdAt || Number.MAX_SAFE_INTEGER;
  if (regA !== regB) return regA - regB;

  const idA = citA?.ukIdNumber || a.userId;
  const idB = citB?.ukIdNumber || b.userId;
  return idA.localeCompare(idB);
}

function resolveTieBreakReason(
  winner: ElectionCandidate,
  opponent: ElectionCandidate,
  citizensById: Map<string, Citizen>
): string {
  const citW = citizensById.get(winner.userId);
  const citO = citizensById.get(opponent.userId);
  if ((citW?.popularity || 0) !== (citO?.popularity || 0)) {
    return `Desempate por pontuação de atividade (${citW?.popularity || 0} pts vs ${citO?.popularity || 0} pts)`;
  }
  return 'Desempate por antiguidade no Registro Civil';
}

export async function fsAdvanceElectionPhase(
  electionId: string,
  status: Election['status'],
  opts?: { forceOneVotePerCandidate?: boolean; applyZeroVoteFloor?: boolean }
): Promise<GameSnapshot> {
  const forceOneVote = Boolean(opts?.forceOneVotePerCandidate);
  const applyZeroVoteFloor = opts?.applyZeroVoteFloor !== false;
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const contestedHouses = getNormalizedContestedHouses(elec);
  const primaryHouse = inferPrimaryHouseForElection(elec);
  const currentRound = elec.round || 1;
  const now = Date.now();
  let updatedWorld: WorldState = { ...snap.world };
  let nextCitizens = snap.citizens || [];

  const electionPatch: Partial<Election> = {
    status,
    updatedAt: now,
  };

  if (status === 'voting') {
    const windowPatch = buildImmediateVotingWindowPatch(elec, new Date(now));
    if (windowPatch) {
      electionPatch.votingStart = windowPatch.votingStart;
      electionPatch.votingEnd = windowPatch.votingEnd;
    }
  }

  if (status === 'candidacy') {
    // Reabertura segura: incrementa a rodada (`round`) para invalidar votos antigos sem apagar documentos imutáveis,
    // zera `votesCount` nos documentos individuais de cada candidato e limpa todos os contadores agregados.
    const nextRound = currentRound + 1;
    electionPatch.round = nextRound;
    electionPatch.winnerId = '';
    electionPatch.winnerName = '';
    electionPatch.winnerParty = '';
    electionPatch.winners = [];
    electionPatch.winnersByHouse = {};
    electionPatch.votesByHouse = {};
    electionPatch.totalVotesByHouse = {};
    electionPatch.blankVotesByHouse = {};
    electionPatch.votesByNation = {};
    electionPatch.hasVoted = false;
    electionPatch.votedHouses = [];
    electionPatch.tallyReleaseByHouse = {};

    try {
      const candDocsSnap = await firestoreMod.getDocs(
        firestoreMod.query(
          firestoreMod.collection(db, 'candidatos'),
          firestoreMod.where('electionId', '==', electionId)
        )
      );
      if (candDocsSnap.docs.length > 0) {
        const batch = firestoreMod.writeBatch(db);
        for (const d of candDocsSnap.docs) {
          batch.update(d.ref, { votesCount: 0 });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `candidatos/${electionId}`);
    }

    const zeroedCands = (elec.candidates || []).map((c) => ({ ...c, votesCount: 0 }));
    try {
      await firestoreMod.updateDoc(firestoreMod.doc(db, 'eleicoes', electionId), {
        ...electionPatch,
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `eleicoes/${electionId}`);
    }

    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'electoral_commission',
      title: `Pleito Reaberto (Rodada ${nextRound}): ${elec.title}`,
      body: `A eleição foi reaberta para novas candidaturas. Todos os votos anteriores foram zerados automaticamente para iniciar a Rodada ${nextRound} sem contaminação de dados.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });

    return buildUpdatedSnapshot({
      world: updatedWorld,
      elections: (snap.elections || []).map((e) =>
        e.id === electionId ? { ...e, ...electionPatch, candidates: zeroedCands } : e
      ),
    });
  }

  if (status === 'finished') {
    const isRecount = elec.status === 'finished';
    const nationStatsHouse: ElectionContestedHouseId = contestedHouses.includes('commons')
      ? 'commons'
      : primaryHouse;

    // Fonte oficial da apuração: consolida diretamente da coleção `candidatos` (sem duplicatas)
    // e cruza com `votos` deduplicados por (rodada, casa, eleitor).
    const citizensById = new Map((snap.citizens || []).map((c) => [c.userId, c]));
    let rawCandDocs: ElectionCandidate[] = [];
    const originalVotesByDocId = new Map<string, number>();

    try {
      const candDocsSnap = await firestoreMod.getDocs(
        firestoreMod.query(
          firestoreMod.collection(db, 'candidatos'),
          firestoreMod.where('electionId', '==', electionId)
        )
      );
      rawCandDocs = candDocsSnap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const vc = Number(raw.votesCount || 0);
        originalVotesByDocId.set(d.id, vc);
        return {
          ...(raw as unknown as ElectionCandidate),
          id: d.id,
          electionId: String(raw.electionId || electionId),
          houseId: (typeof raw.houseId === 'string'
            ? raw.houseId
            : primaryHouse) as ElectionContestedHouseId,
          votesCount: vc,
          createdAt: typeof raw.createdAtMs === 'number' ? raw.createdAtMs : undefined,
        };
      });
    } catch {
      rawCandDocs = (elec.candidates || []).map((c) => {
        if (c.id) originalVotesByDocId.set(c.id, Number(c.votesCount || 0));
        return {
          ...c,
          houseId: c.houseId || primaryHouse,
        };
      });
    }

    let officialCandidates = dedupeElectionCandidates(rawCandDocs, primaryHouse, electionId);
    const canonicalDocIds = new Set(
      officialCandidates.map((c) => c.id).filter((id): id is string => Boolean(id))
    );
    const duplicateCandDocIds = rawCandDocs
      .map((c) => c.id)
      .filter((id): id is string => Boolean(id && !canonicalDocIds.has(id)));

    const approvedCandIdsByHouse = new Map<ElectionContestedHouseId, Set<string>>();
    for (const c of officialCandidates) {
      const cHouse = (c.houseId || primaryHouse) as ElectionContestedHouseId;
      if (c.status === 'approved' && !isUnaffiliatedParty(c.party)) {
        if (!approvedCandIdsByHouse.has(cHouse)) approvedCandIdsByHouse.set(cHouse, new Set());
        approvedCandIdsByHouse.get(cHouse)!.add(c.userId);
      }
    }

    // Cruza diretamente com a coleção `votos` (permitido para Admin e Comissão Eleitoral nas firestore.rules)
    // Deduplica estritamente por eleitor + casa + rodada para impedir voto contado duas vezes.
    const dedupedBallotsByVoterHouse = new Map<
      string,
      {
        houseId: ElectionContestedHouseId;
        candidateId: string;
        isBlank: boolean;
        nation?: NationId;
        isCanonicalId: boolean;
      }
    >();
    let readBallotsOk = false;
    try {
      const votosSnap = await firestoreMod.getDocs(
        firestoreMod.query(
          firestoreMod.collection(db, 'votos'),
          firestoreMod.where('targetId', '==', electionId)
        )
      );
      readBallotsOk = true;
      for (const vd of votosSnap.docs) {
        const v = vd.data() as Record<string, unknown>;
        if (v.kind !== 'eleicao') continue;
        const vRound = Number(v.round || 1);
        if (vRound !== currentRound) continue;
        const vHouse = (typeof v.houseId === 'string'
          ? v.houseId
          : primaryHouse) as ElectionContestedHouseId;
        if (!contestedHouses.includes(vHouse)) continue;
        const vUserId = typeof v.userId === 'string' ? v.userId : '';
        const vCandId = typeof v.candidateId === 'string' ? v.candidateId : '';
        const isBlank = v.isBlank === true || vCandId === BLANK_VOTE_CANDIDATE_ID;
        if (!isBlank && !vCandId) continue;
        if (!isBlank && !approvedCandIdsByHouse.get(vHouse)?.has(vCandId)) continue;
        const vNat = typeof v.nation === 'string' ? (v.nation as NationId) : undefined;
        const canonicalVoteId = `eleicao__${electionId}__r${currentRound}__${vHouse}__${vUserId}`;
        const isCanonicalId = vd.id === canonicalVoteId;
        const voterHouseKey = vUserId ? `${vRound}__${vHouse}__${vUserId}` : vd.id;
        const existing = dedupedBallotsByVoterHouse.get(voterHouseKey);
        if (!existing || (isCanonicalId && !existing.isCanonicalId)) {
          dedupedBallotsByVoterHouse.set(voterHouseKey, {
            houseId: vHouse,
            candidateId: vCandId,
            isBlank,
            nation: vNat,
            isCanonicalId,
          });
        }
      }
    } catch {
      readBallotsOk = false;
    }

    const ballotCountsByHouseCand = new Map<string, number>();
    const ballotTotalsByHouse: Partial<Record<ElectionContestedHouseId, number>> = {};
    const ballotBlankByHouse: Partial<Record<ElectionContestedHouseId, number>> = {};
    const ballotByNation: Partial<Record<NationId, Record<string, number>>> = {};
    const ballotByHouse: Partial<Record<ElectionContestedHouseId, Record<string, number>>> = {};

    if (readBallotsOk) {
      for (const b of dedupedBallotsByVoterHouse.values()) {
        ballotTotalsByHouse[b.houseId] = (ballotTotalsByHouse[b.houseId] || 0) + 1;
        if (b.isBlank) {
          ballotBlankByHouse[b.houseId] = (ballotBlankByHouse[b.houseId] || 0) + 1;
          continue;
        }
        const key = `${b.houseId}__${b.candidateId}`;
        ballotCountsByHouseCand.set(key, (ballotCountsByHouseCand.get(key) || 0) + 1);
        ballotByHouse[b.houseId] = {
          ...(ballotByHouse[b.houseId] || {}),
          [b.candidateId]: ((ballotByHouse[b.houseId] || {})[b.candidateId] || 0) + 1,
        };
        if (b.nation && b.houseId === nationStatsHouse) {
          ballotByNation[b.nation] = {
            ...(ballotByNation[b.nation] || {}),
            [b.candidateId]: ((ballotByNation[b.nation] || {})[b.candidateId] || 0) + 1,
          };
        }
      }

      officialCandidates = officialCandidates.map((c) => {
        const cHouse = (c.houseId || primaryHouse) as ElectionContestedHouseId;
        const counted = ballotCountsByHouseCand.get(`${cHouse}__${c.userId}`) || 0;
        return {
          ...c,
          votesCount: counted,
        };
      });
    }

    // Regra de piso mínimo: quando `applyZeroVoteFloor` está ativo (padrão ao encerrar urnas),
    // candidatos deferidos (filiados a partido) que ficaram com 0 votos reais recebem exatamente 1 voto.
    // Quando `applyZeroVoteFloor === false`, restaura apenas os votos reais exatos da urna (0 continua 0).
    const nextBlankByHouse: Partial<Record<ElectionContestedHouseId, number>> = {
      ...(readBallotsOk ? ballotBlankByHouse : elec.blankVotesByHouse || {}),
    };
    const nextVotesByHouse: Partial<Record<ElectionContestedHouseId, Record<string, number>>> = {};
    const nextTotalVotesByHouse: Partial<Record<ElectionContestedHouseId, number>> = {};
    const nextVotesByNation: Partial<Record<NationId, Record<string, number>>> = {};

    officialCandidates = officialCandidates.map((c) => {
      const cHouse = (c.houseId || primaryHouse) as ElectionContestedHouseId;
      const eligibleApproved =
        contestedHouses.includes(cHouse) &&
        c.status === 'approved' &&
        !isUnaffiliatedParty(c.party);
      const finalVotes = forceOneVote
        ? eligibleApproved
          ? 1
          : 0
        : applyZeroVoteFloor && eligibleApproved && (c.votesCount || 0) === 0
        ? 1
        : Math.max(0, Number(c.votesCount || 0));
      if (eligibleApproved) {
        nextVotesByHouse[cHouse] = {
          ...(nextVotesByHouse[cHouse] || {}),
          [c.userId]: finalVotes,
        };
        nextTotalVotesByHouse[cHouse] = (nextTotalVotesByHouse[cHouse] || 0) + finalVotes;
        if (cHouse === nationStatsHouse) {
          if (!forceOneVote && readBallotsOk && (c.votesCount || 0) > 0) {
            // Preserve ballot-by-nation breakdown from real ballots for this candidate
          } else if (c.nation) {
            nextVotesByNation[c.nation] = {
              ...(nextVotesByNation[c.nation] || {}),
              [c.userId]: ((nextVotesByNation[c.nation] || {})[c.userId] || 0) + finalVotes,
            };
          }
        }
      }
      return { ...c, votesCount: finalVotes };
    });

    // Inclui votos em branco no total geral por casa e mescla ballotByNation para votos reais da casa principal
    for (const hId of contestedHouses) {
      const blanks = Number(nextBlankByHouse[hId] || 0);
      if (blanks > 0 || nextTotalVotesByHouse[hId] !== undefined) {
        nextTotalVotesByHouse[hId] = (nextTotalVotesByHouse[hId] || 0) + blanks;
      }
    }
    if (readBallotsOk && !forceOneVote) {
      for (const [natKey, rec] of Object.entries(ballotByNation)) {
        const nat = natKey as NationId;
        if (!rec) continue;
        nextVotesByNation[nat] = { ...(nextVotesByNation[nat] || {}) };
        for (const [cid, count] of Object.entries(rec)) {
          nextVotesByNation[nat]![cid] = count;
        }
      }
    }

    // Sincroniza `votesCount` real em TODOS os documentos de `candidatos` divergentes (e zera duplicatas legadas)
    const candUpdates: Array<{ docId: string; votesCount: number }> = [];
    for (const c of officialCandidates) {
      const cHouse = (c.houseId || primaryHouse) as ElectionContestedHouseId;
      const candDocId = c.id || `${electionId}__${cHouse}__${c.userId}`;
      const prevVotes = originalVotesByDocId.get(candDocId);
      if (prevVotes === undefined || prevVotes !== c.votesCount) {
        candUpdates.push({ docId: candDocId, votesCount: c.votesCount });
      }
    }
    for (const dupId of duplicateCandDocIds) {
      if ((originalVotesByDocId.get(dupId) || 0) !== 0) {
        candUpdates.push({ docId: dupId, votesCount: 0 });
      }
    }
    if (candUpdates.length > 0) {
      try {
        const syncBatch = firestoreMod.writeBatch(db);
        for (const upd of candUpdates) {
          syncBatch.update(firestoreMod.doc(db, 'candidatos', upd.docId), {
            votesCount: upd.votesCount,
          });
        }
        await syncBatch.commit();
      } catch {
        for (const upd of candUpdates) {
          await firestoreMod
            .updateDoc(firestoreMod.doc(db, 'candidatos', upd.docId), {
              votesCount: upd.votesCount,
            })
            .catch(() => {});
        }
      }
    }

    electionPatch.totalVotesByHouse = nextTotalVotesByHouse;
    electionPatch.blankVotesByHouse = nextBlankByHouse;
    electionPatch.votesByHouse = nextVotesByHouse;
    electionPatch.votesByNation = nextVotesByNation;

    const winnersByHouse: Partial<Record<ElectionContestedHouseId, ElectionWinner[]>> = {};
    const allWinners: ElectionWinner[] = [];
    const gazetteSummaryLines: string[] = [];

    const toSeat = (c: ElectionCandidate, roleTitle?: string): SeatHolder => ({
      userId: c.userId,
      nome: c.politicalName,
      party: c.party,
      nation: c.nation,
      constituency: c.constituency,
      roleTitle,
      appointedDay: updatedWorld.day,
    });

    const lordsWinnerIds = new Set<string>();
    const lordsRevokeIds = new Set<string>();
    let processedLordsHouse = false;

    for (const houseId of contestedHouses) {
      // ESTRITO: apenas candidatos filiados a partido com status explícito 'approved' podem ser apurados e eleitos!
      const approvedForHouse = officialCandidates
        .filter(
          (c) =>
            (c.houseId || primaryHouse) === houseId &&
            c.status === 'approved' &&
            !isUnaffiliatedParty(c.party)
        )
        .sort((a, b) => compareCandidatesWithTieBreak(a, b, citizensById));

      const seats = houseSeatCapacity(houseId);
      const elected = approvedForHouse.slice(0, seats);
      const cutoffRejected = approvedForHouse[seats];

      const houseWinners: ElectionWinner[] = elected.map((c, idx) => {
        let tieBreakReason: string | undefined;
        // Sinaliza desempate quando há empate exato de votos com o primeiro não eleito
        if (cutoffRejected && (c.votesCount || 0) === (cutoffRejected.votesCount || 0)) {
          tieBreakReason = resolveTieBreakReason(c, cutoffRejected, citizensById);
        } else if (idx > 0 && (c.votesCount || 0) === (elected[idx - 1].votesCount || 0)) {
          tieBreakReason = `Empate resolvido por pontuação (pts) / Registro Civil`;
        }
        return {
          userId: c.userId,
          politicalName: c.politicalName,
          party: c.party,
          votesCount: c.votesCount || 0,
          houseId,
          ...(tieBreakReason ? { tieBreakReason } : {}),
        };
      });

      winnersByHouse[houseId] = houseWinners;
      allWinners.push(...houseWinners);

      const blankCountForHouse =
        (readBallotsOk ? ballotBlankByHouse[houseId] : elec.blankVotesByHouse?.[houseId]) || 0;
      const blankNote = blankCountForHouse > 0 ? ` (Votos em branco: ${blankCountForHouse})` : '';
      if (houseWinners.length === 0) {
        gazetteSummaryLines.push(`• ${CONTESTED_HOUSE_LABELS_PT[houseId]}: nenhum candidato deferido/eleito.${blankNote}`);
      } else {
        const descList = houseWinners.map((w) => {
          const tb = w.tieBreakReason ? ` [${w.tieBreakReason}]` : '';
          return `${w.politicalName} (${w.party}, ${w.votesCount}v)${tb}`;
        });
        gazetteSummaryLines.push(`• ${CONTESTED_HOUSE_LABELS_PT[houseId]}: ${descList.join('; ')}.${blankNote}`);
      }

      const top = houseWinners[0];

      // Aplicação independente dos assentos por Casa (uma casa nunca sobrescreve outra)
      if (houseId === 'commons' && elec.office === 'pm_commons' && top) {
        updatedWorld.pmUserId = null;
        updatedWorld.pmName = null;
        updatedWorld.deputyPmUserId = null;
        updatedWorld.deputyPmName = null;
        updatedWorld.parliamentDissolved = false;
        updatedWorld.pmNomination = {
          status: 'awaiting_invite',
          userId: top.userId,
          nome: top.politicalName,
          party: top.party,
          reason: `Liderança vitoriosa na eleição para a Câmara dos Comuns aguardando convite oficial da Monarca para formar governo.`,
          majoritySeats: top.votesCount || 0,
          totalSeats: COMMONS_SEATS_CAPACITY,
          invitedByCrown: false,
          nominatedAt: now,
        };
        for (const mon of (snap.citizens || []).filter((c) => c.isRoyalty)) {
          await pushNotificationDoc(
            mon.userId,
            'Convite Real Pendente para Primeiro-Ministro',
            `${top.politicalName} (${getParty(top.party).shortName}) venceu a indicação parlamentar e aguarda o convite oficial da Coroa no painel da Monarca.`,
            'powers'
          ).catch(() => {});
        }
        await pushNotificationDoc(
          top.userId,
          'Indicação Parlamentar Conquistada',
          'Você lidera a indicação para Primeiro-Ministro(a) do Reino Unido e aguarda o convite oficial de Sua Majestade.',
          'powers'
        ).catch(() => {});
      } else if (houseId === 'commons') {
        updatedWorld.commonsSeats = elected.map((c) => toSeat(c, 'Deputado(a) dos Comuns'));
        updatedWorld.parliamentDissolved = false;
        updatedWorld.pmUserId = null;
        updatedWorld.pmName = null;
        updatedWorld.deputyPmUserId = null;
        updatedWorld.deputyPmName = null;

        const partyCounts: Record<string, number> = {};
        const partyVotes: Record<string, number> = {};
        for (const s of elected) {
          if (s.party && !isUnaffiliatedParty(s.party)) {
            partyCounts[s.party] = (partyCounts[s.party] || 0) + 1;
          }
        }
        for (const c of approvedForHouse) {
          if (c.party && !isUnaffiliatedParty(c.party)) {
            partyVotes[c.party] = (partyVotes[c.party] || 0) + (c.votesCount || 0);
            if (partyCounts[c.party] === undefined) partyCounts[c.party] = 0;
          }
        }
        const totalSeats = elected.filter((s) => s.party && !isUnaffiliatedParty(s.party)).length;
        const majorityNeeded = Math.floor(totalSeats / 2) + 1;
        const sortedParties = Object.keys(partyCounts)
          .map((party) => ({
            party,
            seats: partyCounts[party] || 0,
            votes: partyVotes[party] || 0,
          }))
          .filter((entry) => entry.seats > 0 || entry.votes > 0)
          .sort((a, b) => {
            if (b.seats !== a.seats) return b.seats - a.seats;
            if (b.votes !== a.votes) return b.votes - a.votes;
            return a.party.localeCompare(b.party);
          });
        const topEntry = sortedParties[0] || null;
        const runnerUpEntry = sortedParties[1] || null;
        const topParty = topEntry?.party || '';
        const topSeats = topEntry?.seats || 0;
        const topVotes = topEntry?.votes || 0;
        const hasAbsoluteMajority = Boolean(topParty && totalSeats > 0 && topSeats >= majorityNeeded);
        const isExactTie = Boolean(
          topEntry &&
            runnerUpEntry &&
            topEntry.seats === runnerUpEntry.seats &&
            topEntry.votes === runnerUpEntry.votes
        );
        const hasCommonsWin = Boolean(
          topParty &&
            !isExactTie &&
            (hasAbsoluteMajority ||
              !runnerUpEntry ||
              topSeats > runnerUpEntry.seats ||
              topVotes > runnerUpEntry.votes)
        );
        if (hasCommonsWin && top) {
          const partyRec = updatedWorld.parties?.[topParty];
          const presCit = partyRec?.presidentId
            ? snap.citizens?.find((c) => c.userId === partyRec.presidentId)
            : undefined;
          const fallbackMp = elected.find((e) => e.party === topParty);
          const pmUid = presCit?.userId || fallbackMp?.userId || top.userId;
          const pmName = presCit?.politicalName || fallbackMp?.politicalName || top.politicalName;
          const prevNomUid = snap.world.pmNomination?.userId;
          updatedWorld.hungParliament = null;
          updatedWorld.pmNomination = {
            status: 'awaiting_invite',
            userId: pmUid,
            nome: pmName,
            party: topParty,
            reason: hasAbsoluteMajority
              ? `Maioria absoluta de ${getParty(topParty).name} (${topSeats}/${totalSeats} assentos na Câmara dos Comuns).`
              : `Maior bancada na Câmara dos Comuns: ${getParty(topParty).name} (${topSeats}/${totalSeats} assentos · ${topVotes} votos).`,
            majoritySeats: topSeats,
            totalSeats,
            invitedByCrown: false,
            nominatedAt: now,
          };
          if (!isRecount || prevNomUid !== pmUid) {
            for (const mon of (snap.citizens || []).filter((c) => c.isRoyalty)) {
              await pushNotificationDoc(
                mon.userId,
                'Maioria nos Comuns: Convide o(a) Primeiro-Ministro(a)',
                `${getParty(topParty).name} conquistou maioria na Câmara dos Comuns (${topSeats}/${totalSeats}). Convide o(a) líder ${pmName} para formar o Governo no painel da Coroa.`,
                'powers'
              ).catch(() => {});
            }
            await pushNotificationDoc(
              pmUid,
              'Maioria Parlamentar Conquistada',
              `Seu partido obteve maioria na Câmara dos Comuns. Aguarde o convite real da Monarca para assumir como Primeiro-Ministro(a) do Reino Unido.`,
              'powers'
            ).catch(() => {});
          }
        } else if (topParty) {
          updatedWorld.pmNomination = null;
          updatedWorld.hungParliament = {
            electionId: elec.id,
            leadingParty: topParty,
            leadingSeats: topSeats,
            totalSeats,
            majorityNeeded,
            deadlineAt: now + 48 * 3600 * 1000,
            proposals: [],
            coalitionParties: [topParty],
            resolved: false,
          };
        } else {
          updatedWorld.pmNomination = null;
          updatedWorld.hungParliament = null;
        }
      } else if (houseId === 'lords') {
        processedLordsHouse = true;
        const prevLordsIds = (snap.world.lordsSeats || []).map((s) => s.userId);
        updatedWorld.lordsSeats = elected.map((c) => toSeat(c, 'Par dos Lordes'));
        for (const c of elected) {
          lordsWinnerIds.add(c.userId);
          await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', c.userId), {
            lordsMandateCycle: updatedWorld.cycle,
            updatedAt: firestoreMod.serverTimestamp(),
          }).catch(() => {});
        }
        // Encerra APENAS o título temporário de Par do Reino (Barão/Baronesa) de não eleitos; preserva nobreza permanente
        for (const uid of [
          ...officialCandidates
            .filter((c) => (c.houseId || primaryHouse) === 'lords')
            .map((c) => c.userId),
          ...prevLordsIds,
        ]) {
          if (!lordsWinnerIds.has(uid)) lordsRevokeIds.add(uid);
        }
        for (const uid of lordsRevokeIds) {
          const cit = (snap.citizens || []).find((x) => x.userId === uid);
          if (cit && isTemporaryLordsPeerageTitle(cit.royalTitle)) {
            await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', uid), {
              royalTitle: '',
              lordsMandateCycle: 0,
              updatedAt: firestoreMod.serverTimestamp(),
            }).catch(() => {});
            await pushNotificationDoc(
              uid,
              'Título Temporário dos Lordes Encerrado',
              'Como você não foi eleito(a) ou seu mandato na Casa dos Lordes terminou neste pleito, o título temporário de "Par do Reino (Barão/Baronesa)" foi encerrado automaticamente.',
              'powers'
            ).catch(() => {});
          }
        }
      } else if (isRegionalHouse(houseId) && updatedWorld.nations) {
        const nat: NationId = houseId;
        updatedWorld.devolvedSeats = {
          ...updatedWorld.devolvedSeats,
          [nat]: elected.map((c) => toSeat(c, nat === 'england' ? 'Deputado Regional (Inglaterra)' : 'Deputado Regional')),
        };
        if (top) {
          updatedWorld.nations = {
            ...updatedWorld.nations,
            [nat]: {
              ...updatedWorld.nations[nat],
              firstMinisterId: top.userId,
              firstMinisterName: top.politicalName,
            },
          };
          updatedWorld = withRecordedMandate(
            updatedWorld,
            `regionalFm:${nat}`,
            top.userId,
            top.politicalName,
            'regionalExecutiveDays'
          );
        }
      }
    }

    // Define o vencedor oficial priorizando o partido com maioria na Câmara dos Comuns
    const commonsWinners = winnersByHouse.commons || [];
    if (allWinners.length > 0 || commonsWinners.length > 0) {
      const commonsPartyId =
        contestedHouses.includes('commons') && updatedWorld.pmNomination?.party
          ? updatedWorld.pmNomination.party
          : contestedHouses.includes('commons') && updatedWorld.hungParliament?.leadingParty
          ? updatedWorld.hungParliament.leadingParty
          : '';
      const commonsLeaderWinner = commonsPartyId
        ? commonsWinners.find((w) => w.party === commonsPartyId) || commonsWinners[0]
        : commonsWinners[0];
      const topOverall = commonsLeaderWinner || allWinners[0];
      electionPatch.winnerId = topOverall.userId;
      electionPatch.winnerName = topOverall.politicalName;
      electionPatch.winnerParty = commonsPartyId || topOverall.party;
      electionPatch.winners = allWinners;
      electionPatch.winnersByHouse = winnersByHouse;
    } else {
      electionPatch.winnerId = '';
      electionPatch.winnerName = '';
      electionPatch.winnerParty = '';
      electionPatch.winners = [];
      electionPatch.winnersByHouse = winnersByHouse;
    }

    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(updatedWorld), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      { ...buildMundoDocFromWorld(updatedWorld), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );

    if (processedLordsHouse) {
      nextCitizens = (snap.citizens || []).map((cit) => {
        if (lordsWinnerIds.has(cit.userId)) {
          return { ...cit, lordsMandateCycle: updatedWorld.cycle };
        }
        if (lordsRevokeIds.has(cit.userId) && isTemporaryLordsPeerageTitle(cit.royalTitle)) {
          return {
            ...cit,
            lordsMandateCycle: undefined,
            royalTitle: '',
          };
        }
        return cit;
      });
    }

    // Preserva o status de liberação existente em caso de recontagem;
    // no encerramento inicial, aguarda liberação casa por casa pela Comissão Eleitoral.
    const initialTallyRelease: NonNullable<Election['tallyReleaseByHouse']> = {};
    for (const hId of contestedHouses) {
      const prevEntry = elec.tallyReleaseByHouse?.[hId];
      initialTallyRelease[hId] = isRecount && prevEntry
        ? { ...prevEntry }
        : {
            released: false,
            releaseAt: prevEntry?.releaseAt || '',
          };
    }
    electionPatch.tallyReleaseByHouse = initialTallyRelease;

    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'electoral_commission',
      title: forceOneVote
        ? `Apuração Ajustada (1 Voto/Candidato): ${elec.title}`
        : isRecount && !applyZeroVoteFloor
        ? `Votos Reais Restaurados da Urna: ${elec.title}`
        : isRecount
        ? `Recontagem Oficial Concluída: ${elec.title}`
        : `Urnas Encerradas · Apuração Iniciada: ${elec.title}`,
      body: forceOneVote
        ? `Todos os candidatos deferidos em todas as Casas (${contestedHouses.map((h) => CONTESTED_HOUSE_LABELS_PT[h]).join(', ')}) foram ajustados para exatamente 1 voto cada, e a maioria na Câmara dos Comuns foi atualizada.`
        : isRecount && !applyZeroVoteFloor
        ? `Os resultados foram restaurados exclusivamente com os votos reais deduplicados registrados na urna eletrônica (${contestedHouses.map((h) => CONTESTED_HOUSE_LABELS_PT[h]).join(', ')}), sem adicionar votos mínimos.`
        : isRecount
        ? `Os votos foram recontados e deduplicados por Casa (${contestedHouses.map((h) => CONTESTED_HOUSE_LABELS_PT[h]).join(', ')}), aplicando o piso mínimo de 1 voto exclusivamente aos candidatos deferidos que tiveram 0 votos reais e atualizando a maioria na Câmara dos Comuns.`
        : `As urnas foram encerradas oficialmente. A Comissão Eleitoral divulgará os resultados e a posse casa por casa conforme o cronograma de apuração (${contestedHouses.map((h) => CONTESTED_HOUSE_LABELS_PT[h]).join(', ')}).`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });

    try {
      await firestoreMod.updateDoc(firestoreMod.doc(db, 'eleicoes', electionId), {
        ...electionPatch,
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `eleicoes/${electionId}`);
    }

    return buildUpdatedSnapshot({
      world: updatedWorld,
      citizens: nextCitizens,
      elections: (snap.elections || []).map((e) =>
        e.id === electionId
          ? { ...e, ...electionPatch, candidates: officialCandidates }
          : e
      ),
    });
  }

  try {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'eleicoes', electionId), {
      ...electionPatch,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `eleicoes/${electionId}`);
  }

  return buildUpdatedSnapshot({
    world: updatedWorld,
    citizens: nextCitizens,
    elections: (snap.elections || []).map((e) => (e.id === electionId ? { ...e, ...electionPatch } : e)),
  });
}

export async function fsSetElectionOneVotePerCandidate(
  electionId: string
): Promise<GameSnapshot> {
  return fsAdvanceElectionPhase(electionId, 'finished', { forceOneVotePerCandidate: true });
}

export async function fsRestoreRealElectionVotes(
  electionId: string,
  applyZeroVoteFloor: boolean
): Promise<GameSnapshot> {
  return fsAdvanceElectionPhase(electionId, 'finished', {
    forceOneVotePerCandidate: false,
    applyZeroVoteFloor,
  });
}

export interface ElectionAuditVoterEntry {
  voteDocId: string;
  userId: string;
  voterName: string;
  voterParty: string;
  nation: NationId | string;
  round: number;
  createdAtMs: number;
  isDuplicate: boolean;
}

export interface ElectionAuditCandidateRow {
  userId: string;
  politicalName: string;
  party: string;
  status: ElectionCandidate['status'];
  eligibleApproved: boolean;
  houseId: ElectionContestedHouseId;
  realBallotsCurrentRound: number;
  rawDocsCurrentRound: number;
  savedVotesCount: number;
  withZeroFloorVotes: number;
  zeroFloorApplied: boolean;
  voters: ElectionAuditVoterEntry[];
}

export interface ElectionAuditHouseReport {
  houseId: ElectionContestedHouseId;
  label: string;
  totalRealBallots: number;
  totalRawDocs: number;
  duplicateBallotDocs: number;
  blankBallots: number;
  savedBlankVotes: number;
  candidates: ElectionAuditCandidateRow[];
}

export interface ElectionBallotAuditReport {
  electionId: string;
  electionTitle: string;
  currentRound: number;
  fetchedAtMs: number;
  readBallotsOk: boolean;
  errorMessage?: string;
  totalRawBallotDocsAllRounds: number;
  otherRoundBallotsCount: number;
  orphanedBallotsCount: number;
  duplicateCandDocsCount: number;
  houses: ElectionAuditHouseReport[];
}

export async function fsAuditElectionBallots(
  electionId: string
): Promise<ElectionBallotAuditReport> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const contestedHouses = getNormalizedContestedHouses(elec);
  const primaryHouse = inferPrimaryHouseForElection(elec);
  const currentRound = elec.round || 1;
  const citizensById = new Map((snap.citizens || []).map((c) => [c.userId, c]));

  let rawCandDocs: ElectionCandidate[] = [];
  const savedCandDocVotes = new Map<string, number>();
  try {
    const candDocsSnap = await firestoreMod.getDocs(
      firestoreMod.query(
        firestoreMod.collection(db, 'candidatos'),
        firestoreMod.where('electionId', '==', electionId)
      )
    );
    rawCandDocs = candDocsSnap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const vc = Number(raw.votesCount || 0);
      savedCandDocVotes.set(d.id, vc);
      return {
        ...(raw as unknown as ElectionCandidate),
        id: d.id,
        electionId: String(raw.electionId || electionId),
        houseId: (typeof raw.houseId === 'string'
          ? raw.houseId
          : primaryHouse) as ElectionContestedHouseId,
        votesCount: vc,
        createdAt: typeof raw.createdAtMs === 'number' ? raw.createdAtMs : undefined,
      };
    });
  } catch {
    rawCandDocs = (elec.candidates || []).map((c) => ({
      ...c,
      houseId: c.houseId || primaryHouse,
    }));
  }

  const officialCandidates = dedupeElectionCandidates(rawCandDocs, primaryHouse, electionId);
  const canonicalDocIds = new Set(
    officialCandidates.map((c) => c.id).filter((id): id is string => Boolean(id))
  );
  const duplicateCandDocsCount = rawCandDocs.filter(
    (c) => Boolean(c.id && !canonicalDocIds.has(c.id))
  ).length;

  const knownCandIdsByHouse = new Map<ElectionContestedHouseId, Set<string>>();
  for (const c of officialCandidates) {
    const cHouse = (c.houseId || primaryHouse) as ElectionContestedHouseId;
    if (!knownCandIdsByHouse.has(cHouse)) knownCandIdsByHouse.set(cHouse, new Set());
    knownCandIdsByHouse.get(cHouse)!.add(c.userId);
  }

  let readBallotsOk = false;
  let errorMessage: string | undefined;
  let totalRawBallotDocsAllRounds = 0;
  let otherRoundBallotsCount = 0;
  let orphanedBallotsCount = 0;

  interface ParsedBallot {
    voteDocId: string;
    houseId: ElectionContestedHouseId;
    round: number;
    userId: string;
    candidateId: string;
    isBlank: boolean;
    nation: NationId | string;
    createdAtMs: number;
    isCanonicalId: boolean;
  }

  const currentRoundBallots: ParsedBallot[] = [];

  try {
    const votosSnap = await firestoreMod.getDocs(
      firestoreMod.query(
        firestoreMod.collection(db, 'votos'),
        firestoreMod.where('targetId', '==', electionId)
      )
    );
    readBallotsOk = true;
    for (const vd of votosSnap.docs) {
      const v = vd.data() as Record<string, unknown>;
      if (v.kind !== 'eleicao') continue;
      totalRawBallotDocsAllRounds += 1;
      const vRound = Number(v.round || 1);
      if (vRound !== currentRound) {
        otherRoundBallotsCount += 1;
        continue;
      }
      const vHouse = (typeof v.houseId === 'string'
        ? v.houseId
        : primaryHouse) as ElectionContestedHouseId;
      if (!contestedHouses.includes(vHouse)) {
        orphanedBallotsCount += 1;
        continue;
      }
      const vUserId = typeof v.userId === 'string' ? v.userId : '';
      const vCandId = typeof v.candidateId === 'string' ? v.candidateId : '';
      const isBlank = v.isBlank === true || vCandId === BLANK_VOTE_CANDIDATE_ID;
      if (!isBlank && !knownCandIdsByHouse.get(vHouse)?.has(vCandId)) {
        orphanedBallotsCount += 1;
        continue;
      }
      const canonicalVoteId = `eleicao__${electionId}__r${currentRound}__${vHouse}__${vUserId}`;
      currentRoundBallots.push({
        voteDocId: vd.id,
        houseId: vHouse,
        round: vRound,
        userId: vUserId,
        candidateId: vCandId,
        isBlank,
        nation: typeof v.nation === 'string' ? v.nation : 'england',
        createdAtMs: typeof v.createdAtMs === 'number' ? v.createdAtMs : 0,
        isCanonicalId: vd.id === canonicalVoteId,
      });
    }
  } catch (err) {
    readBallotsOk = false;
    errorMessage =
      err instanceof Error
        ? err.message
        : 'Não foi possível ler os votos originais da coleção "votos".';
  }

  const canonicalBallotByVoterHouse = new Map<string, ParsedBallot>();
  for (const b of currentRoundBallots) {
    const key = b.userId ? `${b.round}__${b.houseId}__${b.userId}` : b.voteDocId;
    const prev = canonicalBallotByVoterHouse.get(key);
    if (!prev || (b.isCanonicalId && !prev.isCanonicalId)) {
      canonicalBallotByVoterHouse.set(key, b);
    }
  }
  const canonicalVoteDocIds = new Set(
    Array.from(canonicalBallotByVoterHouse.values()).map((b) => b.voteDocId)
  );

  const houses: ElectionAuditHouseReport[] = contestedHouses.map((houseId) => {
    const houseBallots = currentRoundBallots.filter((b) => b.houseId === houseId);
    const houseCanonical = houseBallots.filter((b) => canonicalVoteDocIds.has(b.voteDocId));
    const blankBallots = houseCanonical.filter((b) => b.isBlank).length;
    const savedHouseVotesMap = elec.votesByHouse?.[houseId] || {};

    const candsForHouse = officialCandidates
      .filter((c) => (c.houseId || primaryHouse) === houseId)
      .map<ElectionAuditCandidateRow>((c) => {
        const eligibleApproved = c.status === 'approved' && !isUnaffiliatedParty(c.party);
        const rawForCand = houseBallots.filter(
          (b) => !b.isBlank && b.candidateId === c.userId
        );
        const realForCand = rawForCand.filter((b) => canonicalVoteDocIds.has(b.voteDocId));
        const savedVotesCount =
          typeof savedHouseVotesMap[c.userId] === 'number'
            ? savedHouseVotesMap[c.userId]
            : c.id && savedCandDocVotes.has(c.id)
            ? savedCandDocVotes.get(c.id)!
            : Number(c.votesCount || 0);
        const withZeroFloorVotes =
          eligibleApproved && realForCand.length === 0 ? 1 : realForCand.length;
        const voters: ElectionAuditVoterEntry[] = rawForCand
          .map((b) => {
            const cit = citizensById.get(b.userId);
            return {
              voteDocId: b.voteDocId,
              userId: b.userId,
              voterName: cit?.politicalName || b.userId || 'Eleitor desconhecido',
              voterParty: cit?.party || 'IND',
              nation: b.nation,
              round: b.round,
              createdAtMs: b.createdAtMs,
              isDuplicate: !canonicalVoteDocIds.has(b.voteDocId),
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);

        return {
          userId: c.userId,
          politicalName: c.politicalName,
          party: c.party,
          status: c.status,
          eligibleApproved,
          houseId,
          realBallotsCurrentRound: realForCand.length,
          rawDocsCurrentRound: rawForCand.length,
          savedVotesCount,
          withZeroFloorVotes,
          zeroFloorApplied: eligibleApproved && realForCand.length === 0,
          voters,
        };
      })
      .sort((a, b) => {
        if (b.realBallotsCurrentRound !== a.realBallotsCurrentRound) {
          return b.realBallotsCurrentRound - a.realBallotsCurrentRound;
        }
        return a.politicalName.localeCompare(b.politicalName);
      });

    return {
      houseId,
      label: CONTESTED_HOUSE_LABELS_PT[houseId] || houseId,
      totalRealBallots: houseCanonical.length,
      totalRawDocs: houseBallots.length,
      duplicateBallotDocs: houseBallots.length - houseCanonical.length,
      blankBallots,
      savedBlankVotes: Number(elec.blankVotesByHouse?.[houseId] || 0),
      candidates: candsForHouse,
    };
  });

  return {
    electionId,
    electionTitle: elec.title,
    currentRound,
    fetchedAtMs: Date.now(),
    readBallotsOk,
    errorMessage,
    totalRawBallotDocsAllRounds,
    otherRoundBallotsCount,
    orphanedBallotsCount,
    duplicateCandDocsCount,
    houses,
  };
}

export async function fsUpdateElectionHouseTallyRelease(
  electionId: string,
  houseId: ElectionContestedHouseId,
  payload: { released?: boolean; releaseAt?: string; announce?: boolean }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const now = Date.now();
  const currentMap = { ...(elec.tallyReleaseByHouse || {}) };
  const prevEntry = currentMap[houseId] || { released: false };
  const nextReleased =
    typeof payload.released === 'boolean' ? payload.released : prevEntry.released;
  const nextReleaseAt =
    payload.releaseAt !== undefined
      ? toDatetimeLocalInputValue(payload.releaseAt) || payload.releaseAt.trim()
      : prevEntry.releaseAt || '';

  currentMap[houseId] = {
    released: nextReleased,
    releaseAt: nextReleaseAt,
    ...(nextReleased
      ? {
          releasedAtMs: prevEntry.released && prevEntry.releasedAtMs ? prevEntry.releasedAtMs : now,
          releasedBy: prevEntry.released && prevEntry.releasedBy ? prevEntry.releasedBy : me.politicalName,
        }
      : {}),
  };

  try {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'eleicoes', electionId), {
      tallyReleaseByHouse: currentMap,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `eleicoes/${electionId}`);
  }

  if (nextReleased && !prevEntry.released && payload.announce !== false) {
    const houseWinners = elec.winnersByHouse?.[houseId] || [];
    const blankCount = elec.blankVotesByHouse?.[houseId] || 0;
    const blankNote = blankCount > 0 ? ` (Votos em branco: ${blankCount})` : '';
    const desc =
      houseWinners.length > 0
        ? houseWinners
            .map(
              (w) =>
                `${w.politicalName} (${getParty(w.party).shortName}, ${w.votesCount} voto(s))`
            )
            .join('; ')
        : 'nenhum candidato deferido/eleito.';
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'electoral_commission',
      title: `Apuração Liberada — ${CONTESTED_HOUSE_LABELS_PT[houseId]}: ${elec.title}`,
      body: `A Comissão Eleitoral liberou oficialmente o resultado de ${CONTESTED_HOUSE_LABELS_PT[houseId]}: ${desc}${blankNote}.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });
  }

  return buildUpdatedSnapshot({
    elections: (snap.elections || []).map((e) =>
      e.id === electionId
        ? { ...e, tallyReleaseByHouse: currentMap, updatedAt: now }
        : e
    ),
  });
}

export async function fsPublishGazette(
  type: GazetteEntry['type'],
  title: string,
  body: string,
  opts?: { nationScope?: 'uk' | NationId; docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const w = snap.world;
  const isCrown = Boolean(me.isRoyalty || me.isRoyalMember);
  const isPMOrMinister =
    w.pmUserId === me.userId || Object.values(w.cabinet || {}).some((m) => m.userId === me.userId);
  const isParliament =
    w.speakerCommonsUserId === me.userId ||
    w.lordSpeakerUserId === me.userId ||
    isCommonsMember(w, me.userId) ||
    isLordsMember(w, me);
  const isRegional = (['scotland', 'wales', 'northern_ireland'] as DevolvedNationId[]).some(
    (nat) =>
      w.nations?.[nat]?.firstMinisterId === me.userId ||
      w.nations?.[nat]?.presidingOfficerId === me.userId ||
      Object.values(w.nations?.[nat]?.cabinet || {}).some((entry) => entry?.userId === me.userId) ||
      (w.devolvedSeats?.[nat] || []).some((s) => s.userId === me.userId)
  );
  const isJudge = isSupremeJudge(w, me.userId);
  const isBarLeadership = w.barPresidentId === me.userId || w.barVicePresidentId === me.userId;
  const isComm = isElectoralCommissioner(w, me.userId) || Boolean(me.isRoyalty);

  if ((type === 'royal_proclamation' || type === 'royal_assent') && !isCrown) {
    throw new Error('Apenas a Família Real publica na seção da Coroa da Gazeta Oficial do Reino Unido.');
  }
  if (type === 'downing_street' && !isPMOrMinister) {
    throw new Error('Apenas o Primeiro-Ministro ou Ministros publicam na seção de 10 Downing Street da Gazeta Oficial do Reino Unido.');
  }
  if (type === 'act_of_parliament' && !isParliament) {
    throw new Error('Apenas Deputados, Lordes ou Presidentes das Casas publicam na seção do Parlamento da Gazeta Oficial do Reino Unido.');
  }
  if (type === 'regional_gazette' && !isRegional && !isCrown) {
    throw new Error('Apenas Primeiros-Ministros Regionais, Secretários Regionais, Presidentes de Assembleias ou Deputados Regionais publicam na seção Regional.');
  }
  if (type === 'supreme_court' && !isJudge) {
    throw new Error('Apenas Juízes da Suprema Corte publicam na seção da Suprema Corte da Gazeta Oficial do Reino Unido.');
  }
  if (type === 'bar_association' && !isBarLeadership && !isCrown) {
    throw new Error('Apenas a Presidência da Ordem dos Advogados ou a Coroa publicam na seção da Ordem dos Advogados da Gazeta Oficial.');
  }
  if (type === 'electoral_commission' && !isComm) {
    throw new Error('Apenas membros da Comissão Eleitoral publicam nesta seção da Gazeta Oficial do Reino Unido.');
  }

  const att = cleanAttachmentInput(opts);
  const entry: GazetteEntry = {
    id: genId('gaz'),
    type,
    title: title.trim().slice(0, 140),
    body: body.trim().slice(0, 1000),
    authorId: me.userId,
    authorName:
      type === 'bar_association' ? 'Ordem dos Advogados do Reino Unido' : me.politicalName,
    ...(opts?.nationScope ? { nationScope: opts.nationScope } : {}),
    ...att,
    createdAt: Date.now(),
  };
  await pushGazetteDoc(entry);
  return buildUpdatedSnapshot({ gazette: [entry, ...(snap.gazette || [])] });
}

export async function fsCreateAgoraPost(
  content: string,
  tag: AgoraPost['tag'],
  imageUrl?: string,
  journalCompanyId?: string,
  opts?: {
    postAsType?: PostAuthorProfileType;
    postAsId?: string;
    journalCategory?: JournalCategory;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const id = genId('post');
  const w = snap.world;
  const postAsType: PostAuthorProfileType = opts?.postAsType || (journalCompanyId ? 'journal' : 'personal');
  const postAsId = (opts?.postAsId || journalCompanyId || '').trim();

  let journal: Company | undefined;
  let postAsLabel: string | undefined;
  let postAsBadge: string | undefined;
  let isOfficialInstitutionPost = false;

  if (postAsType === 'journal' || journalCompanyId) {
    const cid = postAsId || journalCompanyId;
    journal = snap.companies?.find(
      (c) =>
        c.id === cid &&
        c.sector === 'media' &&
        c.authorized &&
        (c.ownerId === me.userId || (c.employees || []).some((e) => e.userId === me.userId))
    );
    if (!journal) {
      throw new Error('Apenas o proprietário ou jornalista contratado desta empresa de mídia publica matérias neste jornal.');
    }
    postAsLabel = journal.name;
    postAsBadge = 'Imprensa Oficial';
  } else if (postAsType === 'government') {
    if (w.pmUserId !== me.userId && w.deputyPmUserId !== me.userId) {
      throw new Error('Apenas a Chefia do Governo (Primeiro-Ministro ou Vice) pode publicar pelo Perfil Oficial do Governo.');
    }
    postAsLabel = 'Governo do Reino Unido · 10 Downing Street';
    postAsBadge = 'Poder Executivo';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'ministry') {
    const minEntry = w.cabinet?.[postAsId];
    if (!minEntry || minEntry.userId !== me.userId) {
      throw new Error('Você não titulariza esta Secretaria de Estado.');
    }
    postAsLabel = getGenderedMinistryTitle(postAsId, me.gender);
    postAsBadge = 'Secretaria / Ministério';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'crown') {
    if (!me.isRoyalty && !me.isRoyalMember) {
      throw new Error('Apenas membros da Família Real publicam pelo Perfil Oficial da Coroa.');
    }
    postAsLabel = 'Família Real do Reino Unido';
    postAsBadge = 'Coroa Real';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'supreme_court') {
    const isJudge =
      w.supremeCourtPresidentId === me.userId ||
      w.supremeCourtVicePresidentId === me.userId ||
      (w.supremeCourt || []).some((m) => m.userId === me.userId);
    if (!isJudge) {
      throw new Error('Apenas membros da Suprema Corte publicam pelo perfil oficial do Tribunal.');
    }
    postAsLabel = 'Suprema Corte do Reino Unido';
    postAsBadge = 'Poder Judiciário';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'speaker_commons') {
    if (w.speakerCommonsUserId !== me.userId && w.viceSpeakerCommonsUserId !== me.userId) {
      throw new Error('Apenas a Presidência ou Vice-Presidência da Câmara dos Comuns publica por este perfil.');
    }
    postAsLabel = 'Câmara dos Comuns · Parlamento do Reino Unido';
    postAsBadge = 'Poder Legislativo';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'speaker_lords') {
    if (w.lordSpeakerUserId !== me.userId && w.viceLordSpeakerUserId !== me.userId) {
      throw new Error('Apenas a Presidência ou Vice-Presidência da Casa dos Lordes publica por este perfil.');
    }
    postAsLabel = 'Casa dos Lordes · Parlamento do Reino Unido';
    postAsBadge = 'Poder Legislativo';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'regional_gov') {
    const natEntry = Object.entries(w.nations || {}).find(
      ([nid, n]) =>
        nid === postAsId &&
        (n.firstMinisterId === me.userId || n.deputyFirstMinisterId === me.userId)
    );
    if (!natEntry) {
      throw new Error('Você não integra a Chefia deste Governo Regional.');
    }
    postAsLabel = getNation(natEntry[0]).executiveName;
    postAsBadge = 'Executivo Regional';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'regional_ministry') {
    const [nid, minId] = postAsId.split(':');
    const natPair = Object.entries(w.nations || {}).find(([k]) => k === nid);
    const natRec = natPair?.[1];
    const minEntry = natRec?.cabinet ? Object.entries(natRec.cabinet).find(([k]) => k === minId)?.[1] : undefined;
    if (!natRec || !minEntry || minEntry.userId !== me.userId) {
      throw new Error('Você não titulariza esta Secretaria Regional.');
    }
    const natMeta = getNation(nid);
    const minMeta = REGIONAL_MINISTRIES.find((m) => m.id === minId);
    postAsLabel = `${minMeta?.department || 'Secretaria Regional'} · ${natMeta.name}`;
    postAsBadge = 'Secretaria Regional';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'regional_parliament') {
    const natEntry = Object.entries(w.nations || {}).find(
      ([nid, n]) =>
        nid === postAsId &&
        (n.presidingOfficerId === me.userId || n.vicePresidingOfficerId === me.userId)
    );
    if (!natEntry) {
      throw new Error('Apenas a Presidência ou Vice-Presidência deste Parlamento Regional publica por este perfil.');
    }
    postAsLabel = getNation(natEntry[0]).legislatureName;
    postAsBadge = 'Parlamento Regional';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'central_bank') {
    const isCb =
      w.centralBankGovernorId === me.userId ||
      (w.monetaryCommittee || []).some((m) => m.userId === me.userId);
    if (!isCb) {
      throw new Error('Apenas membros do Banco Central publicam por este perfil oficial.');
    }
    postAsLabel = 'Banco da Inglaterra · Banco Central';
    postAsBadge = 'Comitê Monetário';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'cps') {
    const isCps =
      w.cpsPresidentId === me.userId ||
      w.cpsVicePresidentId === me.userId ||
      (w.cps || []).some((m) => m.userId === me.userId);
    if (!isCps) {
      throw new Error('Apenas membros da Promotoria da Coroa publicam por este perfil.');
    }
    postAsLabel = 'Promotoria da Coroa';
    postAsBadge = 'Ministério Público';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'scotland_yard') {
    const isSy =
      w.scotlandYardPresidentId === me.userId ||
      w.scotlandYardVicePresidentId === me.userId ||
      (w.scotlandYard || []).some((m) => m.userId === me.userId);
    if (!isSy) {
      throw new Error('Apenas membros da Polícia Metropolitana publicam por este perfil.');
    }
    postAsLabel = 'Polícia Metropolitana · Scotland Yard';
    postAsBadge = 'Segurança Pública';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'electoral_commission') {
    const isEc =
      w.electoralCommissionPresidentId === me.userId ||
      w.electoralCommissionVicePresidentId === me.userId ||
      (w.electoralCommission || []).some((m) => m.userId === me.userId);
    if (!isEc) {
      throw new Error('Apenas membros da Comissão Eleitoral publicam por este perfil.');
    }
    postAsLabel = 'Comissão Eleitoral do Reino Unido';
    postAsBadge = 'Autoridade Eleitoral';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'audit_office') {
    const isAo =
      w.auditOfficePresidentId === me.userId ||
      w.auditOfficeVicePresidentId === me.userId ||
      (w.auditOffice || []).some((m) => m.userId === me.userId);
    if (!isAo) {
      throw new Error('Apenas membros do Tribunal de Contas Nacional publicam por este perfil.');
    }
    postAsLabel = 'Tribunal de Contas Nacional';
    postAsBadge = 'Controle & Orçamento';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'bar_association') {
    if (w.barPresidentId !== me.userId && w.barVicePresidentId !== me.userId) {
      throw new Error('Apenas a Presidência ou Vice-Presidência da Ordem dos Advogados publica por este perfil.');
    }
    postAsLabel = 'Ordem dos Advogados do Reino Unido';
    postAsBadge = 'Ordem dos Advogados';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'notary') {
    const isNotary =
      w.notaryHeadId === me.userId ||
      (w.notaryStaff || []).some((m) => m.userId === me.userId);
    if (!isNotary) {
      throw new Error('Apenas o responsável ou tabeliães do Cartório Público publicam por este perfil.');
    }
    postAsLabel = 'Cartório Público Civil & Família';
    postAsBadge = 'Chancelaria da Coroa';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'party') {
    const pRec = w.parties?.[postAsId];
    const isPartyLeader =
      postAsId &&
      postAsId !== 'IND' &&
      me.party === postAsId &&
      (pRec?.presidentId === me.userId || !pRec?.presidentId);
    if (!isPartyLeader) {
      throw new Error('Apenas a Presidência do partido pode publicar pelo perfil partidário oficial.');
    }
    postAsLabel = getParty(postAsId).name;
    postAsBadge = 'Direção Partidária';
    isOfficialInstitutionPost = true;
  }

  const fullContent = content.trim().slice(0, POST_MAX_LENGTH);
  const firestoreSummaryContent = fullContent.slice(0, 500);
  const att = cleanAttachmentInput(opts);
  const resolvedJournalCategory = journal
    ? normalizeJournalCategory(opts?.journalCategory)
    : undefined;
  const post: AgoraPost = {
    id,
    authorId: me.userId,
    authorName: me.politicalName,
    ...(me.handle ? { authorHandle: me.handle } : {}),
    authorParty: me.party,
    ...((me.royalTitle || me.roleBadge) ? { authorTitle: me.royalTitle || me.roleBadge } : {}),
    ...(me.avatar ? { authorAvatar: me.avatar } : {}),
    ...(me.avatarUrl ? { authorAvatarUrl: me.avatarUrl } : {}),
    authorVerified: Boolean(me.verified || me.isRoyalty || isOfficialInstitutionPost),
    postAsType,
    ...(postAsId ? { postAsId } : {}),
    ...(postAsLabel ? { postAsLabel } : {}),
    ...(postAsBadge ? { postAsBadge } : {}),
    ...(journal?.id ? { journalCompanyId: journal.id } : {}),
    ...(journal?.name ? { journalName: journal.name } : {}),
    ...(resolvedJournalCategory ? { journalCategory: resolvedJournalCategory } : {}),
    content: fullContent,
    imageUrl: imageUrl || '',
    ...att,
    tag: journal ? 'imprensa' : postAsType === 'crown' ? 'coroa' : tag,
    likesCount: 0,
    likedBy: [],
    comments: [],
    createdAt: Date.now(),
  };

  const firestorePostPayload: Record<string, unknown> = {
    ...Object.fromEntries(
      Object.entries(post).filter(([, value]) => value !== undefined)
    ),
    content: firestoreSummaryContent,
    createdAtMs: post.createdAt,
    createdAt: firestoreMod.serverTimestamp(),
  };

  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'posts', id), firestorePostPayload);
    if (fullContent.length > 500) {
      const bodiesRef = firestoreMod.doc(db, 'extras', 'post_bodies');
      const prevBodies = await firestoreMod.getDoc(bodiesRef);
      const prevMap =
        prevBodies.exists() && typeof prevBodies.data()?.map === 'object'
          ? (prevBodies.data().map as Record<string, string>)
          : {};
      const nextEntries = Object.entries({ ...prevMap, [id]: fullContent }).slice(-120);
      await firestoreMod.setDoc(bodiesRef, {
        map: Object.fromEntries(nextEntries),
        updatedAt: firestoreMod.serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `posts/${id}`);
  }

  // Notificação automática para usuários marcados com @
  const mentioned = findMentionedCitizens(fullContent, snap.citizens || [], me.userId);
  const senderHandle = normalizeCitizenHandle(me);
  for (const target of mentioned) {
    await pushNotificationDoc(
      target.userId,
      'Você foi marcado(a) na Rede Britânia',
      `@${senderHandle} marcou você em uma publicação.`,
      'comms'
    ).catch(() => {});
  }

  const activeExisting = filterActivePosts(snap.posts || []);
  return buildUpdatedSnapshot({ posts: [post, ...activeExisting] });
}

export async function fsLikeAgoraPost(postId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const post = snap.posts?.find((p) => p.id === postId);
  if (!post) throw new Error('Publicação não encontrada.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const already = post.likedBy?.includes(me.userId);
  const nextLiked = already
    ? (post.likedBy || []).filter((id) => id !== me.userId)
    : [...(post.likedBy || []), me.userId];
  const nextCount = nextLiked.length;
  try {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'posts', postId), {
      likedBy: nextLiked,
      likesCount: nextCount,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
  return buildUpdatedSnapshot({
    posts: (snap.posts || []).map((p) =>
      p.id === postId ? { ...p, likedBy: nextLiked, likesCount: nextCount } : p
    ),
  });
}

export async function fsCommentAgoraPost(postId: string, text: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const post = snap.posts?.find((p) => p.id === postId);
  if (!post) throw new Error('Publicação não encontrada.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const comment = {
    id: genId('cmt'),
    authorId: me.userId,
    authorName: me.politicalName,
    authorParty: me.party,
    authorTitle: me.royalTitle || me.roleBadge,
    authorAvatar: me.avatar,
    authorAvatarUrl: me.avatarUrl,
    text: text.trim().slice(0, 300),
    createdAt: Date.now(),
  };
  const nextComments = [...(post.comments || []), comment];
  try {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'posts', postId), { comments: nextComments });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }

  // Notificação automática para usuários marcados com @ no comentário
  const mentioned = findMentionedCitizens(comment.text, snap.citizens || [], me.userId);
  const senderHandle = normalizeCitizenHandle(me);
  for (const target of mentioned) {
    await pushNotificationDoc(
      target.userId,
      'Você foi marcado(a) em um comentário',
      `@${senderHandle} marcou você em um comentário.`,
      'comms'
    ).catch(() => {});
  }

  return buildUpdatedSnapshot({
    posts: (snap.posts || []).map((p) => (p.id === postId ? { ...p, comments: nextComments } : p)),
  });
}

export async function fsDeleteAgoraPost(postId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const post = snap.posts?.find((p) => p.id === postId);
  if (!post) throw new Error('Publicação não encontrada.');
  if (!me.isRoyalty && post.authorId !== me.userId) throw new Error('Sem permissão.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  try {
    await firestoreMod.deleteDoc(firestoreMod.doc(db, 'posts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
  }
  return buildUpdatedSnapshot({ posts: filterActivePosts((snap.posts || []).filter((p) => p.id !== postId)) });
}

export async function fsCleanupExpiredPosts(): Promise<GameSnapshot | null> {
  const snap = getLatestFirestoreSnapshot();
  if (!snap) return null;
  const now = Date.now();
  const currentPosts = snap.posts || [];
  const expiredPosts = currentPosts.filter((p) => isPostExpired(p, now));
  if (expiredPosts.length === 0) return null;

  try {
    const { firestoreMod, db } = getActiveBundleOrThrow();
    const expiredIds = new Set(expiredPosts.map((p) => p.id));
    await Promise.all(
      expiredPosts.map((p) =>
        firestoreMod.deleteDoc(firestoreMod.doc(db, 'posts', p.id)).catch(() => {
          // Ignora silenciosamente se as regras não permitirem deleção por este cliente
        })
      )
    );
    try {
      const bodiesRef = firestoreMod.doc(db, 'extras', 'post_bodies');
      const prevBodies = await firestoreMod.getDoc(bodiesRef);
      if (prevBodies.exists() && typeof prevBodies.data()?.map === 'object') {
        const prevMap = prevBodies.data().map as Record<string, string>;
        const nextEntries = Object.entries(prevMap).filter(([id]) => !expiredIds.has(id));
        if (nextEntries.length !== Object.keys(prevMap).length) {
          await firestoreMod
            .setDoc(bodiesRef, {
              map: Object.fromEntries(nextEntries),
              updatedAt: firestoreMod.serverTimestamp(),
            })
            .catch(() => {});
        }
      }
    } catch {
      // Ignora erro de limpeza secundária de corpo longo
    }
  } catch {
    // Sempre filtra localmente mesmo se a conexão oscilar
  }

  const freshPosts = currentPosts.filter((p) => !isPostExpired(p, now));
  return buildUpdatedSnapshot({ posts: freshPosts });
}

export async function fsSendChatMessage(channelId: string, text: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const id = genId('msg');
  const trimmed = text.trim().slice(0, 1000);
  if (!trimmed) throw new Error('Mensagem vazia.');
  const msg: ChatMessage = {
    id,
    channelId,
    authorId: me.userId,
    authorName: me.politicalName,
    authorParty: me.party,
    authorTitle: me.royalTitle || me.roleBadge,
    text: trimmed,
    createdAt: Date.now(),
  };
  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'mensagens', id), {
      ...msg,
      createdAtMs: msg.createdAt,
      createdAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `mensagens/${id}`);
  }
  const prevChan = snap.chats?.[channelId] || [];
  return buildUpdatedSnapshot({
    chats: { ...(snap.chats || {}), [channelId]: [...prevChan, msg].slice(-50) },
  });
}

function canModerateChatChannel(channelId: string, me: Citizen, world: WorldState): boolean {
  if (me.isRoyalty) return true;
  if (channelId === 'commons_plenario') {
    return world.speakerCommonsUserId === me.userId || world.viceSpeakerCommonsUserId === me.userId;
  }
  if (channelId === 'lords_plenario') {
    return world.lordSpeakerUserId === me.userId || world.viceLordSpeakerUserId === me.userId;
  }
  if (channelId === 'royal_audience') {
    return world.pmUserId === me.userId;
  }
  if (channelId.startsWith('party_')) {
    const code = channelId.slice(6);
    const pRec = world.parties?.[code];
    return Boolean(pRec && pRec.presidentId === me.userId);
  }
  return false;
}

export async function fsDeleteChatMessage(channelId: string, messageId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const prevChan = snap.chats?.[channelId] || [];
  const target = prevChan.find((m) => m.id === messageId);
  const canDelete =
    Boolean(me.isRoyalty) ||
    target?.authorId === me.userId ||
    canModerateChatChannel(channelId, me, snap.world);
  if (!canDelete) {
    throw new Error('Sem permissão para apagar esta mensagem.');
  }
  try {
    await firestoreMod.deleteDoc(firestoreMod.doc(db, 'mensagens', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `mensagens/${messageId}`);
  }
  return buildUpdatedSnapshot({
    chats: {
      ...(snap.chats || {}),
      [channelId]: prevChan.filter((m) => m.id !== messageId),
    },
  });
}

export async function fsClaimHouseSpeaker(
  house: 'commons' | 'lords',
  role: 'president' | 'vice' = 'president'
): Promise<GameSnapshot> {
  const houseLabel = house === 'commons' ? 'Câmara dos Comuns' : 'Casa dos Lordes';
  const roleLabel = role === 'vice' ? 'Vice-Presidência' : 'Presidência';
  throw new Error(
    `A ${roleLabel} da ${houseLabel} não pode ser assumida diretamente. No sistema parlamentarista britânico, a Mesa Diretora é definida exclusivamente por Eleição Interna da própria Casa.`
  );
}

export async function fsRemoveHouseSpeaker(
  house: 'commons' | 'lords',
  role: 'president' | 'vice' = 'president'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  let isMasterEmail = false;
  try {
    const email = (getActiveBundleOrThrow().auth?.currentUser?.email || '').trim().toLowerCase();
    isMasterEmail = email === ROYAL_ADMIN_EMAIL.toLowerCase();
  } catch {
    isMasterEmail = false;
  }
  if (!me.isRoyalty && !isMasterEmail) {
    throw new Error('Somente a Administradora / Coroa pode remover integrantes da Mesa Diretora e retorná-los à bancada.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const now = Date.now();
  const world: WorldState = {
    ...snap.world,
    officeMandates: { ...(snap.world.officeMandates || {}) },
  };

  let removedUserId: string | null = null;
  let removedUserName = '';
  const houseLabel = house === 'commons' ? 'Câmara dos Comuns' : 'Casa dos Lordes';
  const roleLabel = role === 'vice' ? 'Vice-Presidência' : 'Presidência';

  if (house === 'commons') {
    if (role === 'vice') {
      removedUserId = world.viceSpeakerCommonsUserId || null;
      removedUserName = world.viceSpeakerCommonsName || '';
      world.viceSpeakerCommonsUserId = null;
      world.viceSpeakerCommonsName = null;
      delete world.officeMandates!.viceSpeakerCommons;
    } else {
      removedUserId = world.speakerCommonsUserId || null;
      removedUserName = world.speakerCommonsName || '';
      world.speakerCommonsUserId = null;
      world.speakerCommonsName = null;
      delete world.officeMandates!.speakerCommons;
    }
  } else {
    if (role === 'vice') {
      removedUserId = world.viceLordSpeakerUserId || null;
      removedUserName = world.viceLordSpeakerName || '';
      world.viceLordSpeakerUserId = null;
      world.viceLordSpeakerName = null;
      delete world.officeMandates!.viceLordSpeaker;
    } else {
      removedUserId = world.lordSpeakerUserId || null;
      removedUserName = world.lordSpeakerName || '';
      world.lordSpeakerUserId = null;
      world.lordSpeakerName = null;
      delete world.officeMandates!.lordSpeaker;
    }
  }

  if (!removedUserId) {
    throw new Error(`A ${roleLabel} da ${houseLabel} já está vaga.`);
  }

  // Garante que a pessoa removida continue/volte às cadeiras regulares da Casa
  const cit = (snap.citizens || []).find((c) => c.userId === removedUserId);
  const resolvedName = cit?.politicalName || removedUserName || 'Parlamentar';
  if (house === 'lords') {
    const seats = [...(world.lordsSeats || [])];
    if (!seats.some((s) => s.userId === removedUserId)) {
      seats.push({
        userId: removedUserId,
        nome: resolvedName,
        party: cit?.party || 'IND',
        nation: cit?.nation || 'england',
        constituency: cit?.constituency || getNation(cit?.nation || 'england').capital,
        roleTitle: 'Par dos Lordes',
        appointedDay: world.day,
      });
    }
    world.lordsSeats = seats;
  } else {
    const seats = [...(world.commonsSeats || [])];
    if (!seats.some((s) => s.userId === removedUserId)) {
      seats.push({
        userId: removedUserId,
        nome: resolvedName,
        party: cit?.party || 'IND',
        nation: cit?.nation || 'england',
        constituency: cit?.constituency || getNation(cit?.nation || 'england').capital,
        roleTitle: 'Deputado(a) dos Comuns',
        appointedDay: world.day,
      });
    }
    world.commonsSeats = seats;
  }

  try {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      { officeMandates: world.officeMandates || {}, updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'cargos/westminster');
  }

  await pushNotificationDoc(
    removedUserId,
    `Retorno à Bancada — ${houseLabel}`,
    `Sua ocupação na ${roleLabel} da ${houseLabel} foi encerrada pela Administração porque o cargo exige eleição interna. Seu assento na Casa foi mantido.`,
    'powers'
  ).catch(() => {});

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'act_of_parliament',
    title: `Mesa Diretora Vaga — ${houseLabel}`,
    body: `${resolvedName} retornou às cadeiras regulares da ${houseLabel}. A ${roleLabel} agora aguarda Eleição Interna pelos membros da Casa, conforme a tradição parlamentar britânica.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  }).catch(() => {});

  return buildUpdatedSnapshot({ world });
}

export async function fsAppointCabinetMinister(ministryId: string, userId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty || snap.world.pmUserId !== me.userId) {
    throw new Error('Somente o(a) Primeiro-Ministro(a) eleito(a) pode nomear Secretários(as) de Estado do Gabinete.');
  }
  if (!UK_MINISTRIES.some((m) => m.id === ministryId)) {
    throw new Error('Secretaria de Estado inválida ou extinta.');
  }
  const target = snap.citizens?.find((c) => c.userId === userId);
  if (!target || target.isRoyalty) throw new Error('Jogador inválido.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  let world: WorldState = {
    ...snap.world,
    cabinet: {
      ...(snap.world.cabinet || {}),
      [ministryId]: {
        userId: target.userId,
        nome: target.politicalName,
        party: target.party,
        appointedDay: snap.world.day,
      },
    },
  };
  world = withRecordedMandate(world, `cabinet:${ministryId}`, target.userId, target.politicalName, 'unionExecutiveDays');
  try {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      { officeMandates: world.officeMandates || {}, updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'cargos/westminster');
  }
  return buildUpdatedSnapshot({ world });
}

const SABATINA_ONLY_ORGANS = new Set([
  'supremeCourt',
  'electoralCommission',
  'monetaryCommittee',
  'cps',
  'scotlandYard',
  'auditOffice',
]);

export async function fsApplyForOrgan(
  organKey: 'supremeCourt' | 'cps' | 'scotlandYard' | 'auditOffice' | 'electoralCommission' | 'monetaryCommittee'
): Promise<GameSnapshot> {
  void organKey;
  if (SABATINA_ONLY_ORGANS.size > 0) {
    throw new Error(
      'A entrada livre nos cargos do Judiciário e órgãos de Estado está bloqueada. É obrigatória indicação oficial (Primeiro-Ministro ou Coroa) e aprovação em Sabatina Parlamentar.'
    );
  }
  return requireSnapshotAndMe().snap;
}

export async function fsRoyalUpdateWorld(patch: {
  monarchName?: string;
  crownSpeech?: string;
  parliamentDissolved?: boolean;
  christmasMode?: boolean;
  day?: number;
  cycle?: number;
  companyFoundationFeeGBP?: number;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) throw new Error('Apenas a Família Real pode alterar o estado do Reino.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const world: WorldState = {
    ...snap.world,
    ...patch,
    updatedAt: Date.now(),
  };
  let nextCitizens = snap.citizens || [];
  if (typeof patch.cycle === 'number' && patch.cycle > (snap.world.cycle || 1)) {
    world.lordsSeats = [];
    for (const cit of nextCitizens) {
      if ((cit.lordsMandateCycle && cit.lordsMandateCycle < patch.cycle) || isPeerageTitle(cit.royalTitle)) {
        const nextTitle = isPeerageTitle(cit.royalTitle) ? '' : cit.royalTitle;
        await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', cit.userId), {
          lordsMandateCycle: 0,
          royalTitle: nextTitle || '',
          updatedAt: firestoreMod.serverTimestamp(),
        }).catch(() => {});
      }
    }
    nextCitizens = nextCitizens.map((cit) =>
      (cit.lordsMandateCycle && cit.lordsMandateCycle < patch.cycle!) || isPeerageTitle(cit.royalTitle)
        ? { ...cit, lordsMandateCycle: undefined, royalTitle: isPeerageTitle(cit.royalTitle) ? '' : cit.royalTitle }
        : cit
    );
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
  }
  try {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      { ...buildMundoDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'mundo_estado/reino_unido');
  }
  return buildUpdatedSnapshot({ world, citizens: nextCitizens });
}

export async function fsRoyalUpdateCitizen(payload: {
  userId: string;
  royalTitle?: string;
  isRoyalMember?: boolean;
  royalHouseRole?: string;
  revokeAllTitles?: boolean;
  verified?: boolean;
  grantGBP?: number;
  suspended?: boolean;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isViewerMonarch = Boolean(me.isRoyalty);
  if (!isViewerMonarch && !me.isRoyalMember) {
    throw new Error('Apenas a Família Real pode conceder ou revogar honrarias.');
  }
  const target = (snap.citizens || []).find((c) => c.userId === payload.userId);
  if (!target) throw new Error('Cidadão não encontrado.');
  if (!isViewerMonarch && target.isRoyalty) {
    throw new Error('Somente o Monarca administra a própria conta soberana.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const targetDocId = getResolvedPlayerDocId(target.userId);
  const updated: Citizen = { ...target, updatedAt: Date.now() };
  const world = { ...snap.world };
  let shouldUpdateCargos = false;

  const removeTemporaryLordsSeat = () => {
    updated.lordsMandateCycle = undefined;
    if ((world.lordsSeats || []).some((s) => s.userId === target.userId && s.roleTitle)) {
      world.lordsSeats = (world.lordsSeats || []).filter(
        (s) => !(s.userId === target.userId && s.roleTitle)
      );
      shouldUpdateCargos = true;
    }
  };

  if (payload.revokeAllTitles) {
    if (!isViewerMonarch) {
      throw new Error('Apenas o Monarca reinante pode revogar todos os títulos de um cidadão.');
    }
    updated.royalTitle = '';
    if (!target.isRoyalty) {
      updated.royalHouseRole = '';
      updated.isRoyalMember = false;
    }
    if (
      updated.roleBadge &&
      (updated.roleBadge === target.royalTitle ||
        updated.roleBadge === target.royalHouseRole ||
        isRoyalExclusiveTitle(updated.roleBadge) ||
        hasValidNobilityTitle(updated.roleBadge))
    ) {
      updated.roleBadge = 'Cidadão Eleitor';
    }
    removeTemporaryLordsSeat();
  }

  if (payload.royalTitle !== undefined) {
    const nextTitle = payload.royalTitle.trim();
    if (nextTitle && (isRoyalExclusiveTitle(nextTitle) || isPeerageTitle(nextTitle)) && !isViewerMonarch) {
      throw new Error('Apenas o Monarca pode conceder títulos exclusivos da Família Real ou o título temporário de Par do Reino (Barão/Baronesa).');
    }
    const prevTitle = target.royalTitle || '';
    updated.royalTitle = nextTitle;
    if (nextTitle && isRoyalExclusiveTitle(nextTitle) && !target.isRoyalty) {
      updated.isRoyalMember = true;
      updated.royalHouseRole = nextTitle;
    }
    if (!nextTitle) {
      // Se revogou o título principal e o papel da Casa Real era o mesmo ou exclusivo, limpa também
      if (!target.isRoyalty && updated.royalHouseRole && (updated.royalHouseRole === prevTitle || !payload.royalHouseRole)) {
        if (updated.royalHouseRole === prevTitle) {
          updated.royalHouseRole = '';
          updated.isRoyalMember = false;
        }
      }
      if (updated.roleBadge && updated.roleBadge === prevTitle) {
        updated.roleBadge = 'Cidadão Eleitor';
      }
      removeTemporaryLordsSeat();
    }
  }

  if (payload.isRoyalMember !== undefined) {
    if (!isViewerMonarch && !payload.isRoyalMember) {
      throw new Error('Apenas o Monarca pode remover membros da Casa Real.');
    }
    updated.isRoyalMember = target.isRoyalty ? true : payload.isRoyalMember;
    if (!payload.isRoyalMember && !target.isRoyalty) {
      updated.royalHouseRole = '';
      if (isRoyalExclusiveTitle(updated.royalTitle)) {
        updated.royalTitle = '';
      }
    }
  }

  if (payload.royalHouseRole !== undefined) {
    const nextRole = payload.royalHouseRole.trim();
    if (nextRole && !isViewerMonarch) {
      throw new Error('Apenas o Monarca define papéis oficiais da Família Real.');
    }
    const prevRole = target.royalHouseRole || '';
    updated.royalHouseRole = nextRole;
    if (nextRole && !target.isRoyalty) {
      updated.isRoyalMember = true;
      if (!updated.royalTitle || isRoyalExclusiveTitle(nextRole)) {
        updated.royalTitle = nextRole;
      }
    } else if (!nextRole && !target.isRoyalty) {
      updated.isRoyalMember = false;
      if (updated.royalTitle && (updated.royalTitle === prevRole || isRoyalExclusiveTitle(updated.royalTitle))) {
        updated.royalTitle = '';
      }
      if (updated.roleBadge && updated.roleBadge === prevRole) {
        updated.roleBadge = 'Cidadão Eleitor';
      }
    }
  }

  if (payload.verified !== undefined) updated.verified = payload.verified;
  if (payload.suspended !== undefined) updated.suspended = payload.suspended;
  if (typeof payload.grantGBP === 'number' && payload.grantGBP > 0) {
    updated.balanceGBP += payload.grantGBP;
  }

  if (shouldUpdateCargos) {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
  }

  const writePatch: Record<string, unknown> = {
    royalTitle: updated.royalTitle || '',
    royalHouseRole: updated.royalHouseRole || '',
    isRoyalMember: Boolean(updated.isRoyalMember),
    roleBadge: updated.roleBadge || 'Cidadão Eleitor',
    verified: Boolean(updated.verified),
    suspended: Boolean(updated.suspended),
    balanceGBP: updated.balanceGBP,
    updatedAtMs: updated.updatedAt,
    updatedAt: firestoreMod.serverTimestamp(),
    ...(updated.lordsMandateCycle !== undefined
      ? { lordsMandateCycle: updated.lordsMandateCycle }
      : { lordsMandateCycle: firestoreMod.deleteField() }),
  };

  const docRef = firestoreMod.doc(db, 'jogadores', targetDocId);
  try {
    await firestoreMod.updateDoc(docRef, writePatch);
  } catch {
    try {
      await firestoreMod.setDoc(
        docRef,
        citizenToFirestoreDoc(updated, firestoreMod.serverTimestamp()),
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `jogadores/${targetDocId}`);
    }
  }

  return buildUpdatedSnapshot({
    world,
    currentUser: target.userId === me.userId ? updated : me,
    citizens: (snap.citizens || []).map((c) => (c.userId === target.userId ? updated : c)),
  });
}

// Secondary domain actions persisted cleanly via Firestore `extras` & `jogadores` & `mundo_estado`
async function appendMarketFacts(world: WorldState, newFacts: MarketFact[]): Promise<WorldState> {
  if (newFacts.length === 0) return world;
  const merged = [...newFacts, ...(world.marketFacts || [])].slice(0, 40);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      marketFacts: merged,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return { ...world, marketFacts: merged };
}

async function repriceListedStocksForMacro(
  world: WorldState,
  pctDelta: number,
  ticker: string,
  factText: string
): Promise<{ nextCompanies?: Company[]; nextWorld: WorldState }> {
  const clampedPct = Math.max(-18, Math.min(18, Math.round(pctDelta * 10) / 10));
  const rawList = await getExtrasArray<Company>('companies');
  let changed = false;
  const nextCompanies = rawList.map((c) => {
    if (!c.ipoActive) return c;
    changed = true;
    const prevPrice = Math.max(0.5, Number(c.sharePriceGBP) || 10);
    const nextPrice = Math.max(0.5, Math.round(prevPrice * (1 + clampedPct / 100) * 100) / 100);
    const nextHist = [
      ...(c.priceHistory || []),
      { day: world.day, price: nextPrice, ts: Date.now() },
    ].slice(-30);
    return {
      ...c,
      sharePriceGBP: nextPrice,
      priceHistory: nextHist,
      updatedAt: Date.now(),
    };
  });
  if (changed) {
    await setExtrasArray('companies', nextCompanies);
  }
  const fact: MarketFact = {
    id: genId('mf'),
    compId: 'macro',
    ticker,
    text: factText,
    changePct: clampedPct,
    createdAt: Date.now(),
  };
  const nextWorld = await appendMarketFacts(world, [fact]);
  return { nextCompanies: changed ? nextCompanies : undefined, nextWorld };
}

export async function fsSetBankRate(bankRate: number): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isGovernor = snap.world.centralBankGovernorId === me.userId;
  const isMonetaryMember = (snap.world.monetaryCommittee || []).some((m) => m.userId === me.userId);
  if (!isGovernor && !isMonetaryMember && !me.isRoyalty) {
    throw new Error('Apenas o(a) Presidente, diretoria do Banco Central do Reino Unido ou Administrador define a Taxa Básica de Juros.');
  }
  const prevRate = snap.world.bankRate || 4.75;
  const cleanRate = Math.min(25, Math.max(0.25, Math.round(bankRate * 100) / 100));
  const delta = cleanRate - prevRate;
  const nextInflation = Math.max(0.5, Math.min(18, Math.round(((snap.world.inflation || 2.3) - delta * 0.45) * 10) / 10));
  const nextUnemployment = Math.max(2.0, Math.min(15, Math.round(((snap.world.unemployment || 4.1) + delta * 0.3) * 10) / 10));
  const nextGdp = Math.max(-3.0, Math.min(8.0, Math.round(((snap.world.gdpGrowth || 1.8) - delta * 0.25) * 10) / 10));

  const { firestoreMod, db } = getActiveBundleOrThrow();
  let world = {
    ...snap.world,
    bankRate: cleanRate,
    inflation: nextInflation,
    unemployment: nextUnemployment,
    gdpGrowth: nextGdp,
  };
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      bankRate: cleanRate,
      inflation: nextInflation,
      unemployment: nextUnemployment,
      gdpGrowth: nextGdp,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Banco Central fixa Taxa Básica em ${cleanRate.toFixed(2)}%`,
    body: `Nova taxa definida por ${me.politicalName}. Inflação estimada: ${nextInflation}% · Desemprego: ${nextUnemployment}%.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });

  // Impacto dinâmico na Bolsa de Valores de Londres (alta de juros pressiona ações; queda impulsiona)
  let nextCompanies: Company[] | undefined;
  if (Math.abs(delta) >= 0.01) {
    const stockShiftPct = Math.round(-delta * 2.2 * 10) / 10;
    const macroRes = await repriceListedStocksForMacro(
      world,
      stockShiftPct,
      'BOE',
      `Decisão de Juros: Banco da Inglaterra ajustou a taxa básica de ${prevRate.toFixed(2)}% para ${cleanRate.toFixed(2)}%, impactando o pregão em ${stockShiftPct >= 0 ? '+' : ''}${stockShiftPct}%.`
    );
    world = macroRes.nextWorld;
    nextCompanies = macroRes.nextCompanies;
  }

  return buildUpdatedSnapshot({ world, ...(nextCompanies ? { companies: nextCompanies } : {}) });
}

export async function fsCreateExecutiveDecree(payload: {
  title: string;
  body: string;
  scope: 'uk' | NationId;
  articles?: LegalArticle[];
  formattedText?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const isMonarch = Boolean(me.isRoyalty);
  const isPM = snap.world.pmUserId === me.userId;
  const isFM = payload.scope !== 'uk' && snap.world.nations?.[payload.scope]?.firstMinisterId === me.userId;
  if (!isMonarch && !isPM && !isFM) {
    throw new Error('Apenas o Monarca, Primeiro-Ministro(a) ou Chefe Regional assina decretos.');
  }
  if (!isMonarch && !isPM && payload.scope !== 'uk' && payload.scope !== me.nation) {
    throw new Error('Você só pode expedir decretos regionais da região onde reside atualmente.');
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const att = cleanAttachmentInput(payload);
  const id = genId('dec');
  const now = Date.now();
  const numSeq = (snap.world.decrees?.length || 0) + 1;
  const number = isMonarch ? `Decreto Real ${String(numSeq).padStart(3, '0')}/2026` : `Decreto ${String(numSeq).padStart(3, '0')}/2026`;
  const cleanTitle = payload.title.trim().slice(0, 120);
  const cleanBody = payload.body.trim().slice(0, 600);
  const cleanArticles = sanitizeLegalArticles(payload.articles);
  const scopeLabel = payload.scope === 'uk' ? 'Reino Unido' : getNation(payload.scope).name;
  const formattedText =
    cleanArticles.length > 0
      ? formatLegalDocumentText({
          kind: isMonarch ? 'royal_decree' : 'decree',
          number,
          title: cleanTitle,
          summary: cleanBody,
          articles: cleanArticles,
          scopeLabel,
        })
      : typeof payload.formattedText === 'string' && payload.formattedText.trim()
      ? payload.formattedText.trim().slice(0, 8000)
      : undefined;

  const signerRole = isMonarch
    ? me.royalHouseRole || 'Monarca do Reino Unido'
    : isPM
    ? 'Primeiro-Ministro do Reino Unido'
    : `Primeiro-Ministro Regional (${scopeLabel})`;

  const electronicSignature: ElectronicSignature = {
    signerId: me.userId,
    signerName: me.politicalName,
    signerRole,
    signedAt: now,
    verificationCode: buildVerificationCode(isMonarch ? 'REAL' : 'DEC', id),
  };

  const royalSeal: RoyalSealStamp | undefined = isMonarch
    ? {
        monarchName: me.politicalName,
        titleLabel: 'DECRETO REAL',
        stampedAt: now,
        actType: 'royal_decree',
        sealCode: buildVerificationCode('COROA', id),
      }
    : undefined;

  const decree: ExecutiveDecree = {
    id,
    number,
    title: cleanTitle,
    body: cleanBody,
    scope: payload.scope,
    authorId: me.userId,
    authorName: me.politicalName,
    isRoyalDecree: isMonarch,
    ...(cleanArticles.length > 0 ? { articles: cleanArticles } : {}),
    ...(formattedText ? { formattedText } : {}),
    electronicSignature,
    ...(royalSeal ? { royalSeal } : {}),
    ...att,
    createdAt: now,
  };
  const decrees = [decree, ...(snap.world.decrees || [])];
  const world = { ...snap.world, decrees };
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { decrees, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await pushGazetteDoc({
    id: genId('gaz'),
    type: isMonarch
      ? 'royal_proclamation'
      : payload.scope === 'uk'
      ? 'downing_street'
      : 'regional_gazette',
    title: `${decree.number}: ${decree.title}`,
    body: decree.body,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: now,
  });
  return buildUpdatedSnapshot({ world });
}

export async function fsRevokeExecutiveDecree(decreeId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const targetDec = (snap.world.decrees || []).find((d) => d.id === decreeId);
  if (!targetDec) throw new Error('Decreto não encontrado.');
  const isMP = isCommonsMember(snap.world, me.userId) || snap.world.speakerCommonsUserId === me.userId;
  const isOwner = me.isRoyalty || snap.world.pmUserId === me.userId || targetDec.authorId === me.userId || isMP;
  if (!isOwner) {
    throw new Error('Apenas o Parlamento ou o autor podem sustar/revogar decretos executivos.');
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const decrees = (snap.world.decrees || []).map((d) => (d.id === decreeId ? { ...d, revoked: true } : d));
  const world = { ...snap.world, decrees };
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { decrees, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await pushGazetteDoc({
    id: genId('gaz'),
    type: isMP && snap.world.pmUserId !== me.userId ? 'act_of_parliament' : 'downing_street',
    title: `Decreto Sustado/Revogado: ${targetDec.number}`,
    body: `${me.politicalName} determinou a revogação de "${targetDec.title}".`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world });
}

export async function fsCreateLegislativeSession(payload: {
  house: LegislativeHouseId;
  title: string;
  scheduledDate: string;
  scheduledTime: string;
  agendaBillIds?: string[];
  agendaNotes?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const w = snap.world;
  if (
    !me.isRoyalty &&
    (payload.house === 'scotland' || payload.house === 'wales' || payload.house === 'northern_ireland') &&
    payload.house !== me.nation
  ) {
    throw new Error('Acesso restrito ao Parlamento da região onde você reside atualmente.');
  }
  const meta = getHouseMeta(w, payload.house);
  const isPresiding =
    me.isRoyalty ||
    meta.presidingIds.includes(me.userId) ||
    (meta.presidingIds.length === 0 && meta.seats.some((s) => s.userId === me.userId));
  if (!isPresiding) {
    throw new Error(`Apenas a Presidência de ${meta.label} convoca sessões legislativas.`);
  }
  const quorumRequired = Math.max(1, Math.ceil((meta.seats.length || 1) * 0.5));
  const att = cleanAttachmentInput(payload);
  const sess: LegislativeSession = {
    id: genId('sess'),
    house: payload.house,
    houseLabel: meta.label,
    title: payload.title.trim().slice(0, 120),
    scheduledDate: payload.scheduledDate.trim(),
    scheduledTime: payload.scheduledTime.trim(),
    agendaBillIds: payload.agendaBillIds || [],
    agendaNotes: (payload.agendaNotes || '').trim().slice(0, 500),
    quorumRequired,
    attendees: [{ userId: me.userId, nome: me.politicalName, party: me.party, markedAt: Date.now() }],
    votingOpen: false,
    status: 'scheduled',
    presidingId: me.userId,
    presidingName: me.politicalName,
    ...att,
    createdAt: Date.now(),
  };
  const legislativeSessions = [sess, ...(w.legislativeSessions || [])];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { legislativeSessions, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await pushGazetteDoc({
    id: genId('gaz'),
    type: payload.house === 'commons' || payload.house === 'lords' ? 'act_of_parliament' : 'regional_gazette',
    title: `Convocação de Sessão (${meta.label}): ${sess.title}`,
    body: `Sessão marcada para ${sess.scheduledDate} às ${sess.scheduledTime}. Quórum mínimo: ${quorumRequired} membro(s).`,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world: { ...w, legislativeSessions } });
}

export async function fsMarkSessionAttendance(sessionId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Coroa não registra presença como parlamentar votante.');
  const w = snap.world;
  const sess = (w.legislativeSessions || []).find((s) => s.id === sessionId);
  if (!sess || sess.status === 'closed') throw new Error('Sessão não encontrada ou já encerrada.');
  const meta = getHouseMeta(w, sess.house);
  if (meta.seats.length > 0 && !meta.seats.some((s) => s.userId === me.userId)) {
    throw new Error(`Apenas membros com assento em ${meta.label} registram presença nesta sessão.`);
  }
  if (sess.attendees.some((a) => a.userId === me.userId)) return buildUpdatedSnapshot({});
  const legislativeSessions = (w.legislativeSessions || []).map((s) =>
    s.id === sessionId
      ? { ...s, attendees: [...s.attendees, { userId: me.userId, nome: me.politicalName, party: me.party, markedAt: Date.now() }] }
      : s
  );
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { legislativeSessions, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...w, legislativeSessions } });
}

export async function fsOpenSessionVoting(sessionId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const w = snap.world;
  const sess = (w.legislativeSessions || []).find((s) => s.id === sessionId);
  if (!sess || sess.status === 'closed') throw new Error('Sessão não encontrada ou encerrada.');
  const meta = getHouseMeta(w, sess.house);
  if (!me.isRoyalty && sess.presidingId !== me.userId && !meta.presidingIds.includes(me.userId)) {
    throw new Error('Apenas quem preside a sessão pode liberar a votação.');
  }
  if (sess.attendees.length < sess.quorumRequired) {
    throw new Error(`Quórum insuficiente (${sess.attendees.length}/${sess.quorumRequired} presentes).`);
  }
  const legislativeSessions = (w.legislativeSessions || []).map((s) =>
    s.id === sessionId ? { ...s, votingOpen: true, status: 'voting' as const } : s
  );
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { legislativeSessions, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...w, legislativeSessions } });
}

export async function fsCloseSessionAndGenerateMinutes(sessionId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const w = snap.world;
  const sess = (w.legislativeSessions || []).find((s) => s.id === sessionId);
  if (!sess || sess.status === 'closed') throw new Error('Sessão não encontrada ou já encerrada.');
  const meta = getHouseMeta(w, sess.house);
  if (!me.isRoyalty && sess.presidingId !== me.userId && !meta.presidingIds.includes(me.userId)) {
    throw new Error('Apenas quem preside a Casa encerra a sessão e lavra a Ata.');
  }
  const agendaSummary = (sess.agendaBillIds || []).map((bid) => {
    const b = (snap.bills || []).find((x) => x.id === bid);
    return b ? `${b.number} — ${b.title} (Sim: ${b.yesVotes} / Não: ${b.noVotes} / Abst.: ${b.abstainVotes})` : `Matéria ${bid}`;
  });
  if (sess.agendaNotes) agendaSummary.push(`Notas da Ordem do Dia: ${sess.agendaNotes}`);
  const minuteId = genId('ata');
  const minutesItem: SessionMinutes = {
    id: minuteId,
    sessionId: sess.id,
    house: sess.house,
    houseLabel: sess.houseLabel,
    title: `Ata da Sessão: ${sess.title}`,
    scheduledDate: sess.scheduledDate,
    scheduledTime: sess.scheduledTime,
    presidingName: sess.presidingName,
    attendees: sess.attendees.map((a) => `${a.nome} (${a.party})`),
    agendaSummary,
    ...(sess.docUrl ? { docUrl: sess.docUrl } : {}),
    ...(sess.pdfDataUrl ? { pdfDataUrl: sess.pdfDataUrl, pdfName: sess.pdfName } : {}),
    createdAt: Date.now(),
  };
  const legislativeSessions = (w.legislativeSessions || []).map((s) =>
    s.id === sessionId ? { ...s, status: 'closed' as const, votingOpen: false, minutesId: minuteId, closedAt: Date.now() } : s
  );
  const sessionMinutes = [minutesItem, ...(w.sessionMinutes || [])];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { legislativeSessions, sessionMinutes, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await pushGazetteDoc({
    id: genId('gaz'),
    type: sess.house === 'commons' || sess.house === 'lords' ? 'act_of_parliament' : 'regional_gazette',
    title: minutesItem.title,
    body: `Casa: ${sess.houseLabel} · Data: ${sess.scheduledDate} ${sess.scheduledTime} · Presentes (${minutesItem.attendees.length}): ${minutesItem.attendees.join(', ')}. ${agendaSummary.join(' | ')}`,
    authorId: me.userId,
    authorName: me.politicalName,
    ...(sess.docUrl ? { docUrl: sess.docUrl } : {}),
    ...(sess.pdfDataUrl ? { pdfDataUrl: sess.pdfDataUrl, pdfName: sess.pdfName } : {}),
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world: { ...w, legislativeSessions, sessionMinutes } });
}

export async function fsCreateMinuta(payload: {
  type: MinutaType;
  ministryId: string;
  title: string;
  body: string;
  scope?: 'uk' | NationId;
  targetUserId?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const w = snap.world;
  const cabEntry = w.cabinet?.[payload.ministryId];
  const isPM = w.pmUserId === me.userId;
  if ((!cabEntry || cabEntry.userId !== me.userId) && !isPM) {
    throw new Error('Apenas o(a) Secretário(a) de Estado titular ou o(a) Primeiro-Ministro(a) pode redigir minutas.');
  }
  if (payload.type === 'budget_finance' && w.cabinet?.treasury?.userId !== me.userId) {
    throw new Error('A Minuta de Orçamento e Finanças é de autoria exclusiva do(a) titular do Tesouro de Sua Majestade.');
  }
  const minMeta = UK_MINISTRIES.find((m) => m.id === payload.ministryId);
  const targetCit = payload.targetUserId ? snap.citizens?.find((c) => c.userId === payload.targetUserId) : undefined;
  const att = cleanAttachmentInput(payload);
  const item: MinisterialMinuta = {
    id: genId('min'),
    type: payload.type,
    ministryId: payload.ministryId,
    ministryLabel: minMeta?.department || 'Secretaria de Estado',
    title: payload.title.trim().slice(0, 120),
    body: payload.body.trim().slice(0, 800),
    scope: payload.scope || 'uk',
    targetUserId: targetCit?.userId,
    targetUserName: targetCit?.politicalName,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    status: 'pending_pm',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const minutas = [item, ...(w.minutas || [])];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { minutas, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...w, minutas } });
}

export async function fsReviewMinuta(
  minutaId: string,
  decision: 'approved' | 'rejected',
  pmNote?: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const w = snap.world;
  if (me.isRoyalty || w.pmUserId !== me.userId) {
    throw new Error('Apenas o(a) Primeiro-Ministro(a) aprova ou rejeita minutas ministeriais.');
  }
  const target = (w.minutas || []).find((m) => m.id === minutaId);
  if (!target || target.status !== 'pending_pm') {
    throw new Error('Minuta não encontrada ou já analisada.');
  }
  const minutas = (w.minutas || []).map((m) =>
    m.id === minutaId
      ? { ...m, status: decision, pmNote: (pmNote || '').trim().slice(0, 300), reviewedByName: me.politicalName, updatedAt: Date.now() }
      : m
  );
  let nextWorld: WorldState = { ...w, minutas };
  let nextBills = snap.bills || [];
  const { firestoreMod, db } = getActiveBundleOrThrow();

  if (decision === 'approved') {
    const att = {
      ...(target.docUrl ? { docUrl: target.docUrl } : {}),
      ...(target.pdfDataUrl ? { pdfDataUrl: target.pdfDataUrl, pdfName: target.pdfName } : {}),
    };
    if (target.type === 'bill_draft') {
      const id = genId('bill');
      const bill: Bill = {
        id,
        number: `Projeto ${String(nextBills.length + 1).padStart(3, '0')}/2026`,
        title: target.title,
        summary: target.body,
        category: target.ministryId === 'justice' ? 'justice' : target.ministryId === 'education' ? 'education' : 'economy',
        chamber: 'commons',
        nationScope: target.scope || 'uk',
        authorId: target.authorId,
        authorName: target.authorName,
        authorParty: snap.citizens?.find((c) => c.userId === target.authorId)?.party || me.party,
        status: 'commons_debate',
        yesVotes: 0,
        noVotes: 0,
        abstainVotes: 0,
        votedBy: [],
        ...att,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await firestoreMod.setDoc(firestoreMod.doc(db, 'leis', id), {
        ...bill,
        createdAtMs: bill.createdAt,
        updatedAtMs: bill.updatedAt,
        createdAt: firestoreMod.serverTimestamp(),
        updatedAt: firestoreMod.serverTimestamp(),
      });
      nextBills = [bill, ...nextBills];
    } else if (target.type === 'decree_draft') {
      const dec: ExecutiveDecree = {
        id: genId('dec'),
        number: `Decreto ${(nextWorld.decrees?.length || 0) + 1}/2026`,
        title: target.title,
        body: target.body,
        scope: target.scope || 'uk',
        authorId: me.userId,
        authorName: `${target.authorName} (referendado por ${me.politicalName})`,
        ...att,
        createdAt: Date.now(),
      };
      nextWorld = { ...nextWorld, decrees: [dec, ...(nextWorld.decrees || [])] };
    }
    const typeLabel = MINUTA_TYPES.find((t) => t.id === target.type)?.label || 'Ato Ministerial';
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'downing_street',
      title: `${typeLabel}: ${target.title}`,
      body: `${target.body}${target.targetUserName ? ` · Destinatário: ${target.targetUserName}` : ''} (Aprovado por ${me.politicalName}).`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    });
  }

  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      minutas: nextWorld.minutas,
      decrees: nextWorld.decrees || [],
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: nextWorld, bills: nextBills });
}

export async function fsCreateCPI(payload: { title: string; target: string; reason: string }): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (!isCommonsMember(snap.world, me.userId)) {
    throw new Error('Apenas deputados (MPs) com assento ativo na Câmara dos Comuns podem protocolar a abertura de um Comitê Seleto / Inquérito Parlamentar.');
  }
  const cleanTitle = (payload.title || '').trim().slice(0, 120);
  const cleanTarget = (payload.target || '').trim().slice(0, 120);
  const cleanReason = (payload.reason || '').trim().slice(0, 400);
  if (!cleanTitle || !cleanTarget) {
    throw new Error('Preencha o título e o alvo do inquérito parlamentar.');
  }

  const list = await getExtrasArray<ParliamentaryCPI>('cpis');
  const item: ParliamentaryCPI = {
    id: genId('cpi'),
    title: cleanTitle,
    target: cleanTarget,
    reason: cleanReason,
    authorId: me.userId,
    authorName: me.politicalName,
    supporters: [me.userId],
    status: 'collecting',
    createdAt: Date.now(),
  };
  const next = [item, ...list];
  await setExtrasArray('cpis', next);
  return buildUpdatedSnapshot({ ...snap, cpis: next });
}

export async function fsSupportCPI(cpiId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (!isCommonsMember(snap.world, me.userId)) {
    throw new Error('Apenas deputados (MPs) com assento ativo na Câmara dos Comuns podem apoiar e assinar um Inquérito Parlamentar.');
  }
  const list = await getExtrasArray<ParliamentaryCPI>('cpis');
  const next = list.map((c) => {
    if (c.id !== cpiId) return c;
    const supporters = c.supporters.includes(me.userId) ? c.supporters : [...c.supporters, me.userId];
    return { ...c, supporters, status: supporters.length >= 3 ? ('active' as const) : c.status };
  });
  await setExtrasArray('cpis', next);
  return buildUpdatedSnapshot({ cpis: next });
}

export async function fsFileCourtCase(payload: {
  title: string;
  type: CourtCase['type'];
  defendantName: string;
  targetUserId?: string;
  summary: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty) throw new Error('A Família Real não ajuíza processos nem julga ações na Suprema Corte.');
  if ((payload.type === 'criminal_cps' || payload.type === 'police_inquiry') &&
    snap.world.cps.length + snap.world.scotlandYard.length > 0 &&
    !isProsecutorOrPolice(snap.world, me.userId)) {
    throw new Error('Denúncias e inquéritos criminais são atribuição da Promotoria ou Polícia Metropolitana.');
  }
  const hasActiveBar = isActiveBarLawyer(me, snap.world);
  if (payload.type === 'habeas_corpus' && !hasActiveBar) {
    throw new Error('Apenas advogados com Carteira da Ordem ativa podem impetrar Habeas Corpus.');
  }
  const targetCit = payload.targetUserId ? snap.citizens?.find((c) => c.userId === payload.targetUserId) : undefined;
  const rawList = await getExtrasArray<CourtCase>('courtCases');
  const list = rawList.filter((c) => !isLegacyRemovedCourtCase(c));
  const att = cleanAttachmentInput(payload);
  const item: CourtCase = {
    id: genId('case'),
    number: `SC-${String(list.length + 1).padStart(3, '0')}`,
    title: payload.title.trim().slice(0, 120),
    type: payload.type,
    plaintiffId: me.userId,
    plaintiffName: me.politicalName,
    defendantName: payload.defendantName.trim().slice(0, 80) || targetCit?.politicalName || 'Governo do Reino Unido',
    targetUserId: payload.targetUserId,
    lawyerId: hasActiveBar ? me.userId : undefined,
    lawyerName: hasActiveBar ? me.politicalName : undefined,
    isHabeasCorpus: payload.type === 'habeas_corpus',
    summary: payload.summary.trim().slice(0, 600),
    ...att,
    status: 'filed',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const next = [item, ...list];
  await setExtrasArray('courtCases', next);
  return buildUpdatedSnapshot({ courtCases: next });
}

export async function fsRepresentCourtCase(caseId: string, side: 'plaintiff' | 'defense', brief?: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!isActiveBarLawyer(me, snap.world)) {
    throw new Error('Apenas advogados com Carteira da Ordem ativa e regular podem peticionar ou atuar nos tribunais.');
  }
  const rawList = await getExtrasArray<CourtCase>('courtCases');
  const list = rawList.filter((c) => !isLegacyRemovedCourtCase(c));
  const next = list.map((c) => {
    if (c.id !== caseId || c.status === 'ruled') return c;
    return {
      ...c,
      lawyerId: side === 'plaintiff' ? me.userId : c.lawyerId,
      lawyerName: side === 'plaintiff' ? me.politicalName : c.lawyerName,
      defenseLawyerId: side === 'defense' ? me.userId : c.defenseLawyerId,
      defenseLawyerName: side === 'defense' ? me.politicalName : c.defenseLawyerName,
      defenseBrief: side === 'defense' && brief ? brief.trim().slice(0, 500) : c.defenseBrief,
      status: c.status === 'filed' ? ('hearing' as const) : c.status,
      updatedAt: Date.now(),
    };
  });
  await setExtrasArray('courtCases', next);
  return buildUpdatedSnapshot({ courtCases: next });
}

export async function fsRuleCourtCase(
  caseId: string,
  ruling: string,
  opts?: {
    sentencePrisonDays?: number;
    releasePrisoner?: boolean;
    rulingDocUrl?: string;
    rulingPdfName?: string;
    rulingPdfDataUrl?: string;
  }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty || !isSupremeJudge(snap.world, me.userId)) {
    throw new Error('Apenas Juízes(as) da Suprema Corte do Reino Unido podem proferir acórdão.');
  }
  const rawList = await getExtrasArray<CourtCase>('courtCases');
  const list = rawList.filter((c) => !isLegacyRemovedCourtCase(c));
  const targetCase = list.find((c) => c.id === caseId);
  if (!targetCase) throw new Error('Processo não encontrado.');

  const sentenceDays = Math.min(3650, Math.max(0, Math.floor(Number(opts?.sentencePrisonDays) || 0)));
  const releasePrisoner = Boolean(opts?.releasePrisoner);
  const targetCit =
    (targetCase.targetUserId && snap.citizens?.find((c) => c.userId === targetCase.targetUserId)) ||
    snap.citizens?.find((c) => c.politicalName.toLowerCase() === targetCase.defendantName.toLowerCase());

  const { firestoreMod, db } = getActiveBundleOrThrow();
  let updatedCitizens = snap.citizens || [];
  if (targetCit && releasePrisoner) {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', targetCit.userId), {
      imprisoned: false,
      prisonReason: '',
      prisonUntilDay: 0,
      prisonOrderedBy: '',
      updatedAt: firestoreMod.serverTimestamp(),
    });
    updatedCitizens = updatedCitizens.map((u) =>
      u.userId === targetCit.userId ? { ...u, imprisoned: false, prisonReason: '', prisonUntilDay: undefined, prisonOrderedBy: '' } : u
    );
  } else if (targetCit && sentenceDays > 0 && !targetCit.isRoyalty) {
    const prisonReason = `${targetCase.number}: ${targetCase.title}`;
    const until = snap.world.day + sentenceDays;
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', targetCit.userId), {
      imprisoned: true,
      prisonReason,
      prisonUntilDay: until,
      prisonOrderedBy: me.politicalName,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    updatedCitizens = updatedCitizens.map((u) =>
      u.userId === targetCit.userId
        ? { ...u, imprisoned: true, prisonReason, prisonUntilDay: until, prisonOrderedBy: me.politicalName }
        : u
    );
  }

  const rDocUrl = sanitizeExternalDocUrl(opts?.rulingDocUrl) || '';
  const rPdfDataUrl = cleanPdfDataUrl(opts?.rulingPdfDataUrl) || '';
  const rPdfName = rPdfDataUrl ? (opts?.rulingPdfName || 'acordao.pdf').slice(0, 120) : '';

  const next = list.map((c) =>
    c.id === caseId
      ? {
          ...c,
          status: 'ruled' as const,
          ruling: ruling.trim().slice(0, 500),
          ...(rDocUrl ? { rulingDocUrl: rDocUrl } : {}),
          ...(rPdfDataUrl ? { rulingPdfDataUrl: rPdfDataUrl, rulingPdfName: rPdfName } : {}),
          judgeName: me.politicalName,
          prisonDays: sentenceDays || c.prisonDays,
          updatedAt: Date.now(),
        }
      : c
  );
  await setExtrasArray('courtCases', next);
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'supreme_court',
    title: `Acórdão da Suprema Corte: ${targetCase.number}`,
    body: `${targetCase.title} — Julgado por ${me.politicalName}: ${ruling.trim().slice(0, 500)}`,
    authorId: me.userId,
    authorName: me.politicalName,
    ...(rDocUrl ? { docUrl: rDocUrl } : {}),
    ...(rPdfDataUrl ? { pdfDataUrl: rPdfDataUrl, pdfName: rPdfName } : {}),
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ courtCases: next, citizens: updatedCitizens });
}

export async function fsSendBankTransfer(toIdOrKey: string, amountGBP: number, description: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const amount = Math.round(amountGBP);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Informe um valor válido em Libras (£).');
  if (me.balanceGBP < amount) throw new Error('Saldo insuficiente.');

  const allCitizens = snap.citizens || [];
  const { citizen: target, matchedVia, isSelf } = resolveTransferRecipient(toIdOrKey, allCitizens, me.userId);
  if (isSelf) {
    throw new Error('Não é possível realizar transferência para a sua própria Chave Instantânea (£).');
  }
  if (!target) {
    throw new Error('Chave Instantânea (£) não encontrada. Digite ou cole uma chave válida.');
  }
  if (target.userId === me.userId) {
    throw new Error('Não é possível realizar transferência para a própria conta.');
  }

  const companiesList = await getExtrasArray<Company>('companies');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const senderSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'jogadores', me.userId));
  const targetSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'jogadores', target.userId));
  const freshSender = senderSnap.exists()
    ? docToCitizen(senderSnap.id, senderSnap.data() as Record<string, unknown>)
    : me;
  const freshTarget = targetSnap.exists()
    ? docToCitizen(targetSnap.id, targetSnap.data() as Record<string, unknown>)
    : target;
  if (getCitizenCommercialAccounts(freshSender, companiesList).length === 0) {
    throw new Error('Abra primeiro uma Conta Comercial em um Banco Comercial autorizado para realizar transferências.');
  }
  if (getCitizenCommercialAccounts(freshTarget, companiesList).length === 0) {
    throw new Error('O destinatário precisa possuir uma Conta Comercial aberta em um Banco Comercial autorizado para receber valores.');
  }
  const freshSenderBalance = freshSender.balanceGBP;
  const freshTargetBalance = freshTarget.balanceGBP;

  if (freshSenderBalance < amount) throw new Error('Saldo insuficiente.');

  const nextSenderBalance = freshSenderBalance - amount;
  const nextTargetBalance = freshTargetBalance + amount;

  const batch = firestoreMod.writeBatch(db);
  batch.update(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextSenderBalance,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  batch.update(firestoreMod.doc(db, 'jogadores', target.userId), {
    balanceGBP: nextTargetBalance,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  await batch.commit();

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const viaSuffix = matchedVia === 'key' ? ' (via Chave Instantânea)' : '';
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: me.politicalName,
    toId: target.userId,
    toName: target.politicalName,
    amountGBP: amount,
    category: 'transfer',
    description: `${description.trim().slice(0, 140) || 'Transferência Instantânea'}${viaSuffix}`,
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTx = [tx, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTx);

  await pushNotificationDoc(
    target.userId,
    'Transferência Instantânea Recebida (£)',
    `Você recebeu ${formatGBP(amount)} de ${me.politicalName}${description.trim() ? ` · "${description.trim().slice(0, 80)}"` : ''}.`,
    'more'
  );

  const updatedMe: Citizen = { ...me, balanceGBP: nextSenderBalance };
  const updatedTarget: Citizen = { ...target, balanceGBP: nextTargetBalance };
  const nextCitizens = allCitizens.map((c) => {
    if (c.userId === updatedMe.userId) return updatedMe;
    if (c.userId === updatedTarget.userId) return updatedTarget;
    return c;
  });

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: nextCitizens,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsCreateInstantKey(keyType: BankInstantKeyType): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (keyType !== 'handle' && keyType !== 'citizen_id' && keyType !== 'random') {
    throw new Error('Tipo de chave inválido. Utilize @Usuário, Identidade Cidadã ou Chave Aleatória.');
  }

  const currentKeys = getCitizenInstantKeys(me);
  if (currentKeys.length >= 3) {
    throw new Error('Limite máximo de 3 Chaves Instantâneas (£) atingido. Exclua uma chave existente para liberar espaço.');
  }
  if (keyType !== 'random' && currentKeys.some((k) => k.type === keyType)) {
    throw new Error(
      keyType === 'handle'
        ? 'Você já possui uma chave @Usuário ativa.'
        : 'Você já possui uma chave de Identidade Cidadã ativa.'
    );
  }

  const value = buildInstantKeyValue(me, keyType);
  const normVal = normalizeLookupKey(value);
  const allCitizens = snap.citizens || [];
  const conflict = allCitizens.some(
    (c) =>
      c.userId !== me.userId &&
      getCitizenInstantKeys(c).some((k) => normalizeLookupKey(k.value) === normVal)
  );
  if (conflict) {
    throw new Error('Esta chave já está vinculada a outro cidadão. Tente gerar uma Chave Aleatória.');
  }

  const newKey: BankInstantKey = {
    id: genId('ikey'),
    type: keyType,
    value,
    createdAt: Date.now(),
  };
  const nextKeys = [newKey, ...currentKeys];

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    instantKeys: nextKeys,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const updatedMe: Citizen = { ...me, instantKeys: nextKeys };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: allCitizens.map((c) => (c.userId === me.userId ? updatedMe : c)),
  });
}

export async function fsDeleteInstantKey(keyId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const currentKeys = getCitizenInstantKeys(me);
  if (!currentKeys.some((k) => k.id === keyId)) {
    throw new Error('Chave instantânea não encontrada.');
  }
  const nextKeys = currentKeys.filter((k) => k.id !== keyId);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    instantKeys: nextKeys,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const updatedMe: Citizen = { ...me, instantKeys: nextKeys };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
  });
}

export async function fsRequestIncorporationCertificate(sector: CompanySector): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (sector === 'law_firm' && !isActiveBarLawyer(me, snap.world) && !me.isRoyalty) {
    throw new Error('Apenas advogados com Carteira da Ordem ativa podem solicitar registro de Escritório ou Associação de Advocacia.');
  }
  const taxCfg = getTaxRates(snap.world.taxRates);
  const fee = Math.max(0, Number(taxCfg.incorporationFeeGBP) || 150);
  if (me.balanceGBP < fee) throw new Error(`Saldo insuficiente para emitir Certificado de Incorporação na Companies House (${formatGBP(fee)}).`);

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: me.balanceGBP - fee,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextTreasury = (Number(snap.world.treasuryBalance) || 0) + fee;
  const txList = await getExtrasArray<BankTransaction>('transactions');
  if (fee > 0) {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      { treasuryBalance: nextTreasury, updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
    txList.unshift({
      id: genId('tx'),
      fromId: me.userId,
      fromName: me.politicalName,
      toId: 'treasury',
      toName: 'Tesouro de Sua Majestade',
      amountGBP: fee,
      category: 'tax',
      description: `Taxa de Certificado de Incorporação · ${getSectorLabel(sector)}`,
      claimed: true,
      createdAt: Date.now(),
    });
    await setExtrasArray('transactions', txList.slice(0, 120));
  }

  const certs = await getExtrasArray<IncorporationCertificate>('incorporation_certificates');
  const crn = `CRN-${Math.floor(100000 + Math.random() * 900000)}`;
  const cert: IncorporationCertificate = {
    id: genId('cert'),
    crn,
    userId: me.userId,
    userName: me.politicalName,
    sector,
    status: 'pending',
    createdAt: Date.now(),
  };

  const next = [cert, ...certs];
  await setExtrasArray('incorporation_certificates', next);

  const reviewerId =
    snap.world.cabinet?.trade?.userId ||
    snap.citizens?.find((c) => c.isRoyalty)?.userId;
  if (reviewerId && reviewerId !== me.userId) {
    await pushNotificationDoc(
      reviewerId,
      'Novo Pedido na Companies House',
      `${me.politicalName} solicitou Certificado de Incorporação (${crn}) no setor ${getSectorLabel(sector)}.`,
      'more'
    );
  }

  const updatedMe = { ...me, balanceGBP: me.balanceGBP - fee };
  return buildUpdatedSnapshot({
    world: { ...snap.world, treasuryBalance: nextTreasury },
    currentUser: updatedMe,
    incorporationCertificates: next.filter((c) => me.isRoyalty || snap.world.cabinet?.trade?.userId === me.userId || c.userId === me.userId),
    transactions: txList.slice(0, 120),
    treasuryTransactions: txList
      .filter((t) => t.fromId === 'treasury' || t.toId === 'treasury' || t.category === 'tax')
      .slice(0, 30),
  });
}

export async function fsAuthorizeIncorporationCertificate(certId: string, decision: 'approve' | 'reject'): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const tradeUserId = snap.world.cabinet?.trade?.userId;
  const isTradeMinister = tradeUserId === me.userId;
  const isPM = snap.world.pmUserId === me.userId;
  const notaryAuth = getNotaryAuthority(snap.world, me);
  const canAdminOverride = Boolean(me.isRoyalty);
  if (!notaryAuth.isStaff && !isTradeMinister && !isPM && !canAdminOverride) {
    throw new Error(
      'Apenas Tabeliães nomeados do Cartório, o(a) Secretário(a) de Negócios & Comércio, o(a) Primeiro-Ministro(a) ou Administrador pode aprovar Certificados CRN.'
    );
  }

  const certs = await getExtrasArray<IncorporationCertificate>('incorporation_certificates');
  const cert = certs.find((c) => c.id === certId);
  if (!cert) throw new Error('Certificado não encontrado.');

  const next = certs.map((c) =>
    c.id === certId
      ? {
          ...c,
          status: decision === 'approve' ? ('approved' as const) : ('rejected' as const),
          approvedBy: me.politicalName,
          approvedAt: Date.now(),
        }
      : c
  );
  await setExtrasArray('incorporation_certificates', next);

  if (decision === 'reject') {
    try {
      const { firestoreMod, db } = getActiveBundleOrThrow();
      const targetUser = (snap.citizens || []).find((ct) => ct.userId === cert.userId);
      if (targetUser) {
        await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', cert.userId), {
          balanceGBP: targetUser.balanceGBP + 150,
          updatedAt: firestoreMod.serverTimestamp(),
        });
      }
    } catch {
      // ignore
    }
    await pushNotificationDoc(
      cert.userId,
      'Certificado Companies House Recusado',
      `Seu pedido (${cert.crn}) foi recusado por ${me.politicalName}. A taxa de £150 foi estornada.`,
      'more'
    );
  } else {
    await pushNotificationDoc(
      cert.userId,
      'Certificado Companies House Aprovado',
      `Seu Certificado de Incorporação (${cert.crn}) foi emitido! Acesse a aba Empresas para fundar sua companhia.`,
      'more'
    );
  }

  return buildUpdatedSnapshot({
    incorporationCertificates: next.filter((c) => me.isRoyalty || snap.world.cabinet?.trade?.userId === me.userId || c.userId === me.userId),
  });
}

export async function fsCreateCompany(
  name: string,
  certificateId: string,
  options?: { legalType?: CompanyLegalType; partners?: CompanyPartner[]; nation?: NationId }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const certs = await getExtrasArray<IncorporationCertificate>('incorporation_certificates');
  const cert = certs.find((c) => c.id === certificateId && c.userId === me.userId && c.status === 'approved');
  if (!cert) throw new Error('Certificado Oficial de Registro Empresarial (Junta Comercial do Reino Unido) aprovado não encontrado ou inválido.');

  const sector = cert.sector;
  if (sector === 'law_firm' && !isActiveBarLawyer(me, snap.world) && !me.isRoyalty) {
    throw new Error('Apenas advogados com Carteira da Ordem ativa podem fundar Escritório / Associação de Advocacia.');
  }

  // Regra obrigatória: toda empresa recém-fundada nasce como Capital Fechado ('ltda'),
  // podendo abrir capital (IPO) posteriormente dentro da aba Ações.
  const legalType: CompanyLegalType = 'ltda';

  // Normalize & validate Quadro Societário (partners must sum to 100%)
  const rawPartners = Array.isArray(options?.partners) ? options!.partners : [];
  let normalizedPartners: CompanyPartner[] = [];
  if (rawPartners.length > 0) {
    const dedup = new Map<string, CompanyPartner>();
    for (const p of rawPartners) {
      if (!p || !p.userId) continue;
      const pct = Math.max(0, Math.min(100, Math.round(Number(p.percentage) * 100) / 100));
      if (pct <= 0) continue;
      const prev = dedup.get(p.userId);
      const partnerCit = snap.citizens?.find((c) => c.userId === p.userId);
      if (sector === 'law_firm' && partnerCit && !partnerCit.isRoyalty && !isActiveBarLawyer(partnerCit, snap.world)) {
        throw new Error(`Todos os sócios de Associação / Escritório de Advocacia precisam ter Carteira da Ordem ativa (${partnerCit.politicalName} não possui registro ativo).`);
      }
      const citName =
        partnerCit?.politicalName ||
        p.name ||
        (p.userId === me.userId ? me.politicalName : 'Sócio');
      dedup.set(p.userId, {
        userId: p.userId,
        name: citName,
        percentage: prev ? Math.round((prev.percentage + pct) * 100) / 100 : pct,
      });
    }
    normalizedPartners = Array.from(dedup.values());
    const sumPct = Math.round(normalizedPartners.reduce((s, p) => s + p.percentage, 0) * 100) / 100;
    if (Math.abs(sumPct - 100) > 0.05) {
      throw new Error(`A soma das cotas do Quadro Societário deve ser exatamente 100% (atual: ${sumPct}%).`);
    }
  } else {
    normalizedPartners = [{ userId: me.userId, name: me.politicalName, percentage: 100 }];
  }

  const configuredFee = snap.world.companyFoundationFeeGBP;
  const fee = configuredFee && configuredFee !== 500 ? configuredFee : 5000;
  if (me.balanceGBP < fee) throw new Error(`Saldo insuficiente para taxa de fundação da empresa (${formatGBP(fee)}).`);

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: me.balanceGBP - fee,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const isStateOwned = Boolean(me.isRoyalty || snap.world.pmUserId === me.userId);
  const list = await getExtrasArray<Company>('companies');
  const compId = genId('comp');
  const cleanCompName = name.trim().slice(0, 80);

  const nextCerts = certs.map((c) =>
    c.id === certificateId
      ? {
          ...c,
          legalType,
          status: 'used' as const,
          companyId: compId,
          companyName: cleanCompName,
        }
      : c
  );
  await setExtrasArray('incorporation_certificates', nextCerts);

  const initialTotalShares = 1000;
  const initialShareholders: Record<string, number> = {};
  let assignedShares = 0;
  normalizedPartners.forEach((p, idx) => {
    const shareCount =
      idx === normalizedPartners.length - 1
        ? Math.max(0, initialTotalShares - assignedShares)
        : Math.round((p.percentage / 100) * initialTotalShares);
    assignedShares += shareCount;
    initialShareholders[p.userId] = shareCount;
  });

  const chosenNation: NationId =
    options?.nation && ['england', 'scotland', 'wales', 'northern_ireland'].includes(options.nation)
      ? options.nation
      : me.nation;

  const comp: Company = {
    id: compId,
    companyNumber: cert.crn,
    name: cleanCompName,
    sector,
    legalType,
    partners: normalizedPartners,
    ownerId: me.userId,
    ownerName: me.politicalName,
    isStateOwned,
    presidentId: null,
    presidentName: null,
    authorized: true,
    cashGBP: fee,
    capitalGBP: fee,
    fiscalStatus: 'regular',
    taxPaidGBP: 0,
    taxDebtGBP: 0,
    loanDebtGBP: 0,
    invoices: [],
    customRoles: [],
    ipoActive: false,
    totalShares: initialTotalShares,
    availableShares: 0,
    sharePriceGBP: 10,
    shareholders: initialShareholders,
    costBasis: {},
    priceHistory: [{ day: snap.world.day, price: 10, ts: Date.now() }],
    clients: [],
    employees: [],
    ...(sector === 'education'
      ? {
          universityEnrollmentFeeGBP: 50,
          defaultCourseFeeGBP: 150,
          enrolledStudentIds: [],
          regulationMinuta: `Regulamento Acadêmico da ${cleanCompName}: matrícula sujeita às taxas da Reitoria e avaliação pelos professores nomeados.`,
          courses: [],
        }
      : {}),
    nation: chosenNation,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const next = [comp, ...list];
  await setExtrasArray('companies', next);

  // Notifica os demais sócios registrados no Quadro Societário
  for (const partner of normalizedPartners) {
    if (partner.userId !== me.userId) {
      await pushNotificationDoc(
        partner.userId,
        'Registro no Quadro Societário',
        `${me.politicalName} registrou você como sócio(a) (${partner.percentage}%) de ${cleanCompName} na Junta Comercial do Reino Unido.`,
        'more'
      );
    }
  }

  return buildUpdatedSnapshot({
    currentUser: { ...me, balanceGBP: me.balanceGBP - fee },
    companies: next,
    incorporationCertificates: nextCerts.filter((c) => me.isRoyalty || snap.world.cabinet?.trade?.userId === me.userId || c.userId === me.userId),
  });
}

export async function fsLaunchCompanyIPO(
  compId: string,
  payload: { ticker: string; totalShares: number; initialPriceGBP: number; sharesForSale: number }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  const isAuthorized =
    comp.ownerId === me.userId ||
    comp.presidentId === me.userId ||
    (comp.partners || []).some((p) => p.userId === me.userId) ||
    Boolean(me.isRoyalty);
  if (!isAuthorized) {
    throw new Error('Apenas o proprietário, sócio, presidente da companhia ou Administrador pode abrir capital na Bolsa.');
  }

  const ticker = (payload.ticker || comp.name.slice(0, 4)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'LSE';
  const totalShares = Math.max(10, Math.round(Number(payload.totalShares) || 1000));
  const initialPriceGBP = Math.max(0.5, Math.round((Number(payload.initialPriceGBP) || 10) * 100) / 100);
  const sharesForSale = Math.max(1, Math.min(totalShares, Math.round(Number(payload.sharesForSale) || Math.round(totalShares * 0.4))));

  const cash = Math.max(0, Number(comp.cashGBP) || 0);
  const ceiling = Math.max(1000, cash * 2);
  const totalEquityGBP = Math.round(totalShares * initialPriceGBP);
  if (!me.isRoyalty && totalEquityGBP > ceiling) {
    throw new Error(
      `Lastro insuficiente para IPO: o valor total em ações (${formatGBP(totalEquityGBP)}) ultrapassa o teto de ${formatGBP(ceiling)} (2x o caixa atual de ${formatGBP(cash)}). Deposite mais caixa ou ajuste a emissão.`
    );
  }

  // Distribui ações não ofertadas ao público proporcionalmente aos sócios atuais
  const retainedShares = Math.max(0, totalShares - sharesForSale);
  const partnersList =
    Array.isArray(comp.partners) && comp.partners.length > 0
      ? comp.partners
      : [{ userId: comp.ownerId, name: comp.ownerName, percentage: 100 }];
  const totalPct = partnersList.reduce((s, p) => s + Number(p.percentage || 0), 0) || 100;
  const shareholders: Record<string, number> = {};
  const costBasis: Record<string, number> = { ...(comp.costBasis || {}) };
  let distributed = 0;
  partnersList.forEach((p, pIdx) => {
    const qty =
      pIdx === partnersList.length - 1
        ? Math.max(0, retainedShares - distributed)
        : Math.round((Number(p.percentage || 0) / totalPct) * retainedShares);
    distributed += qty;
    if (qty > 0) {
      shareholders[p.userId] = qty;
      if (!costBasis[p.userId]) costBasis[p.userId] = initialPriceGBP;
    }
  });

  const nextComp: Company = {
    ...comp,
    legalType: 'sa',
    ticker,
    ipoActive: true,
    totalShares,
    availableShares: sharesForSale,
    sharePriceGBP: initialPriceGBP,
    shareholders,
    costBasis,
    priceHistory: [
      ...(comp.priceHistory || []),
      { day: snap.world.day, price: initialPriceGBP, ts: Date.now() },
    ].slice(-30),
    updatedAt: Date.now(),
  };
  const nextList = [...list];
  nextList[idx] = nextComp;
  await setExtrasArray('companies', nextList);

  const fact: MarketFact = {
    id: genId('mf'),
    compId: comp.id,
    ticker,
    text: `IPO na Bolsa de Londres: ${comp.name} (${ticker}) abriu capital como PLC a ${formatGBP(initialPriceGBP)}/ação ofertando ${sharesForSale} papéis.`,
    changePct: 0,
    createdAt: Date.now(),
  };
  const nextWorld = await appendMarketFacts(snap.world, [fact]);

  return buildUpdatedSnapshot({ companies: nextList, world: nextWorld });
}

export async function fsDepositCompanyCash(compId: string, amountGBP: number): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const cleanAmt = Math.round(Number(amountGBP) || 0);
  if (cleanAmt <= 0) throw new Error('Informe um valor válido para aporte.');
  if (me.balanceGBP < cleanAmt) throw new Error('Saldo insuficiente.');

  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  const isOwner = comp.ownerId === me.userId || comp.presidentId === me.userId || Boolean(me.isRoyalty);
  if (!isOwner) throw new Error('Sem permissão para aportar caixa nesta empresa.');

  const prevCash = Math.max(0, Number(comp.cashGBP) || 0);
  const nextCash = prevCash + cleanAmt;
  let nextPrice = comp.sharePriceGBP || 10;
  let priceHistory = comp.priceHistory || [];
  let nextWorld = snap.world;
  if (comp.ipoActive) {
    const ratio = prevCash > 0 ? cleanAmt / prevCash : 0.25;
    const boostPct = Math.min(12, Math.max(0.5, Math.round(ratio * 8 * 10) / 10));
    nextPrice = Math.max(0.5, Math.round(nextPrice * (1 + boostPct / 100) * 100) / 100);
    priceHistory = [...priceHistory, { day: snap.world.day, price: nextPrice, ts: Date.now() }].slice(-30);
    if (cleanAmt >= 500 || boostPct >= 2) {
      nextWorld = await appendMarketFacts(snap.world, [
        {
          id: genId('mf'),
          compId: comp.id,
          ticker: comp.ticker || comp.companyNumber,
          text: `Aporte de Lucro/Capital: ${comp.name} reforçou o caixa em ${formatGBP(cleanAmt)}. Ação reajustada para ${formatGBP(nextPrice)}.`,
          changePct: boostPct,
          createdAt: Date.now(),
        },
      ]);
    }
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: me.balanceGBP - cleanAmt,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextComp: Company = {
    ...comp,
    cashGBP: nextCash,
    capitalGBP: (comp.capitalGBP || 0) + cleanAmt,
    sharePriceGBP: nextPrice,
    priceHistory,
    updatedAt: Date.now(),
  };
  const nextList = [...list];
  nextList[idx] = nextComp;
  await setExtrasArray('companies', nextList);

  return buildUpdatedSnapshot({
    currentUser: { ...me, balanceGBP: me.balanceGBP - cleanAmt },
    companies: nextList,
    world: nextWorld,
  });
}

export async function fsDistributeCompanyDividends(compId: string, amountGBP: number): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const cleanAmt = Math.round(Number(amountGBP) || 0);
  if (cleanAmt <= 0) throw new Error('Informe um valor válido de dividendos.');

  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  const isAuthorized = comp.ownerId === me.userId || comp.presidentId === me.userId || Boolean(me.isRoyalty);
  if (!isAuthorized) {
    throw new Error('Apenas o proprietário, presidente ou Administrador pode distribuir dividendos.');
  }
  if ((comp.cashGBP || 0) < cleanAmt) {
    throw new Error('Caixa da empresa insuficiente para distribuir esse valor de dividendos.');
  }

  // Compute proportional payouts: prefer shareholders map if present & non-empty, else partners map
  const payoutMap = new Map<string, number>();
  const validHolders = Object.entries(comp.shareholders || {}).filter(
    ([uid, shares]) => uid !== 'system' && Number(shares) > 0
  );
  const totalHolderShares = validHolders.reduce((s, [, shares]) => s + Number(shares), 0);

  if (validHolders.length > 0 && totalHolderShares > 0 && comp.ipoActive) {
    let paidSoFar = 0;
    validHolders.forEach(([uid, shares], i) => {
      const share =
        i === validHolders.length - 1
          ? Math.max(0, cleanAmt - paidSoFar)
          : Math.floor((Number(shares) / totalHolderShares) * cleanAmt);
      paidSoFar += share;
      if (share > 0) payoutMap.set(uid, (payoutMap.get(uid) || 0) + share);
    });
  } else if (Array.isArray(comp.partners) && comp.partners.length > 0) {
    const totalPct = comp.partners.reduce((s, p) => s + Number(p.percentage || 0), 0) || 100;
    let paidSoFar = 0;
    comp.partners.forEach((p, i) => {
      const share =
        i === comp.partners!.length - 1
          ? Math.max(0, cleanAmt - paidSoFar)
          : Math.floor((Number(p.percentage || 0) / totalPct) * cleanAmt);
      paidSoFar += share;
      if (share > 0) payoutMap.set(p.userId, (payoutMap.get(p.userId) || 0) + share);
    });
  } else if (validHolders.length > 0 && totalHolderShares > 0) {
    let paidSoFar = 0;
    validHolders.forEach(([uid, shares], i) => {
      const share =
        i === validHolders.length - 1
          ? Math.max(0, cleanAmt - paidSoFar)
          : Math.floor((Number(shares) / totalHolderShares) * cleanAmt);
      paidSoFar += share;
      if (share > 0) payoutMap.set(uid, (payoutMap.get(uid) || 0) + share);
    });
  } else {
    payoutMap.set(comp.ownerId, cleanAmt);
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextCitizens = [...(snap.citizens || [])];
  const txList = await getExtrasArray<BankTransaction>('transactions');
  const newTxs: BankTransaction[] = [];

  for (const [uid, amount] of payoutMap.entries()) {
    const citIdx = nextCitizens.findIndex((c) => c.userId === uid);
    if (citIdx < 0) continue;
    const cit = nextCitizens[citIdx];
    const nextBalance = (cit.balanceGBP || 0) + amount;
    nextCitizens[citIdx] = { ...cit, balanceGBP: nextBalance };
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', uid), {
      balanceGBP: nextBalance,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    newTxs.push({
      id: genId('tx'),
      fromId: comp.id,
      fromName: comp.name,
      toId: uid,
      toName: cit.politicalName,
      amountGBP: amount,
      category: 'dividend',
      description: `Dividendos pagos por ${comp.name}`,
      claimed: true,
      createdAt: Date.now(),
    });
    await pushNotificationDoc(
      uid,
      'Dividendos Recebidos!',
      `Você recebeu ${formatGBP(amount)} em dividendos da empresa ${comp.name}.`,
      'more'
    );
  }

  if (newTxs.length > 0) {
    await setExtrasArray('transactions', [...newTxs, ...txList].slice(0, 150));
  }

  // Dynamic stock impact & automatic MarketFact for listed companies
  let nextPrice = comp.sharePriceGBP || 10;
  let priceHistory = comp.priceHistory || [];
  let nextWorld = snap.world;
  if (comp.ipoActive) {
    const bumpPct = Math.min(8, Math.max(1, Math.round((cleanAmt / Math.max(500, comp.cashGBP || 500)) * 6 * 10) / 10));
    nextPrice = Math.max(0.5, Math.round(nextPrice * (1 + bumpPct / 100) * 100) / 100);
    priceHistory = [...priceHistory, { day: snap.world.day, price: nextPrice, ts: Date.now() }].slice(-30);
    nextWorld = await appendMarketFacts(snap.world, [
      {
        id: genId('mf'),
        compId: comp.id,
        ticker: comp.ticker || comp.companyNumber,
        text: `Distribuição de Dividendos: ${comp.name} pagou ${formatGBP(cleanAmt)} aos acionistas e sócios (${payoutMap.size} beneficiários).`,
        changePct: bumpPct,
        createdAt: Date.now(),
      },
    ]);
  }

  const nextComp: Company = {
    ...comp,
    cashGBP: Math.max(0, (comp.cashGBP || 0) - cleanAmt),
    sharePriceGBP: nextPrice,
    priceHistory,
    lastDividendDay: snap.world.day,
    updatedAt: Date.now(),
  };
  const nextList = [...list];
  nextList[idx] = nextComp;
  await setExtrasArray('companies', nextList);

  return buildUpdatedSnapshot({
    citizens: nextCitizens,
    currentUser: nextCitizens.find((c) => c.userId === me.userId) || me,
    companies: nextList,
    transactions: [...newTxs, ...txList].slice(0, 150),
    world: nextWorld,
  });
}

export async function fsTradeStock(
  compId: string,
  side: 'buy' | 'sell',
  shares: number
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const cleanShares = Math.round(Number(shares) || 0);
  if (cleanShares <= 0) throw new Error('Informe uma quantidade válida de ações.');

  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Companhia não encontrada na Bolsa.');
  const comp = list[idx];
  if (!comp.ipoActive) throw new Error('Esta empresa não está listada na Bolsa de Valores de Londres.');

  const prevPrice = Math.max(0.5, Number(comp.sharePriceGBP) || 10);
  const total = Math.round(cleanShares * prevPrice);
  const holders = { ...(comp.shareholders || {}) };
  const costBasis = { ...(comp.costBasis || {}) };
  const myShares = Number(holders[me.userId] || 0);

  let nextAvailable = comp.availableShares;
  let nextBalance = me.balanceGBP;
  let nextCash = comp.cashGBP || 0;

  if (side === 'buy') {
    if (comp.availableShares < cleanShares) throw new Error('Quantidade de ações indisponível na oferta.');
    if (me.balanceGBP < total) throw new Error('Saldo insuficiente para comprar estas ações.');
    const prevCostTotal = myShares * (costBasis[me.userId] || prevPrice);
    const nextMyShares = myShares + cleanShares;
    holders[me.userId] = nextMyShares;
    costBasis[me.userId] = Math.round(((prevCostTotal + total) / nextMyShares) * 100) / 100;
    nextAvailable -= cleanShares;
    nextBalance -= total;
    nextCash += total;
  } else {
    if (myShares < cleanShares) throw new Error('Você não possui ações suficientes para vender.');
    holders[me.userId] = myShares - cleanShares;
    nextAvailable += cleanShares;
    nextBalance += total;
    nextCash = Math.max(0, nextCash - Math.round(total * 0.25));
  }

  // Dynamic price impact based on order size relative to total shares
  const totalFloat = Math.max(20, Number(comp.totalShares) || 100);
  const impactRatio = Math.min(0.12, (cleanShares / totalFloat) * 0.45);
  const rawPct = (side === 'buy' ? 1 : -1) * Math.max(0.4, impactRatio * 100);
  const changePct = Math.round(rawPct * 10) / 10;
  const nextPrice = Math.max(0.5, Math.round(prevPrice * (1 + changePct / 100) * 100) / 100);

  const nextComp: Company = {
    ...comp,
    availableShares: nextAvailable,
    shareholders: holders,
    costBasis,
    sharePriceGBP: nextPrice,
    cashGBP: nextCash,
    priceHistory: [
      ...(comp.priceHistory || []),
      { day: snap.world.day, price: nextPrice, ts: Date.now() },
    ].slice(-30),
    updatedAt: Date.now(),
  };

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextBalance,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextList = [...list];
  nextList[idx] = nextComp;
  await setExtrasArray('companies', nextList);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const stockTx: BankTransaction = {
    id: genId('tx'),
    fromId: side === 'buy' ? me.userId : comp.id,
    fromName: side === 'buy' ? me.politicalName : comp.name,
    toId: side === 'buy' ? comp.id : me.userId,
    toName: side === 'buy' ? comp.name : me.politicalName,
    amountGBP: total,
    category: 'stock',
    description: `${side === 'buy' ? 'Compra' : 'Venda'} de ${cleanShares} ação(ões) · ${comp.name} (${comp.ticker || comp.companyNumber})`,
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTxList = [stockTx, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTxList);

  let nextWorld = snap.world;
  if (Math.abs(changePct) >= 2 || total >= 300) {
    nextWorld = await appendMarketFacts(snap.world, [
      {
        id: genId('mf'),
        compId: comp.id,
        ticker: comp.ticker || comp.companyNumber,
        text: `${side === 'buy' ? 'Alta demanda' : 'Pressão vendedora'} em ${comp.name}: ordem de ${cleanShares} ações (${formatGBP(total)}) movimentou a cotação para ${formatGBP(nextPrice)}.`,
        changePct,
        createdAt: Date.now(),
      },
    ]);
  }

  const updatedMe: Citizen = { ...me, balanceGBP: nextBalance };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    companies: nextList,
    transactions: nextTxList.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
    world: nextWorld,
  });
}

function getCitizenBankAccounts(c: Citizen, companies?: Company[]): BankAccount[] {
  return getCitizenCommercialAccounts(c, companies);
}

function getCitizenPrimaryBankAccount(c: Citizen, companies?: Company[]): BankAccount | null {
  const accounts = getCitizenCommercialAccounts(c, companies);
  return accounts.find((a) => a.isPrimary) || accounts[0] || null;
}

export async function fsOpenBankAccount(compId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const userRef = firestoreMod.doc(db, 'jogadores', me.userId);
  const freshUserSnap = await firestoreMod.getDoc(userRef);
  const freshMe = freshUserSnap.exists()
    ? docToCitizen(freshUserSnap.id, freshUserSnap.data() as Record<string, unknown>)
    : me;

  const list = await getExtrasArray<Company>('companies');
  const bank = list.find((c) => c.id === compId && c.authorized && isCommercialBankCompany(c));
  if (!bank) throw new Error('Banco Comercial autorizado não encontrado. Corretoras devem ser acessadas na aba Investir.');
  const existingAccounts = getCitizenCommercialAccounts(freshMe, list);
  if (existingAccounts.some((a) => a.bankId === bank.id)) {
    throw new Error('Você já possui uma conta corrente aberta neste banco.');
  }

  const isFirstCommercialBonus = existingAccounts.length === 0 && !freshMe.commercialBonusClaimed;
  const INITIAL_COMMERCIAL_BONUS_GBP = 2500;
  const rawFee = bank.openingFeeGBP || 0;
  const effectiveFee = isFirstCommercialBonus ? 0 : rawFee;
  if (freshMe.balanceGBP < effectiveFee) {
    throw new Error(`Saldo insuficiente para taxa de abertura (£${effectiveFee}).`);
  }

  const now = Date.now();
  const branchCode = generateBranchCode(`${bank.id}_${freshMe.userId}`);
  const accNum = generateAccountDigits();
  const newAcc: BankAccount = {
    id: bank.id,
    bankId: bank.id,
    bankName: bank.name,
    branchCode,
    accountNumber: accNum,
    isPrimary: existingAccounts.length === 0 || !existingAccounts.some((a) => a.isPrimary),
    openedAt: now,
  };
  const nextAccounts = [...existingAccounts, newAcc];
  const primaryAcc = nextAccounts.find((a) => a.isPrimary) || newAcc;
  const bonusCredit = isFirstCommercialBonus ? INITIAL_COMMERCIAL_BONUS_GBP : 0;
  const nextBalance = freshMe.balanceGBP - effectiveFee + bonusCredit;
  const nextBonusClaimed = Boolean(freshMe.commercialBonusClaimed || isFirstCommercialBonus);

  const updatedMe: Citizen = {
    ...freshMe,
    balanceGBP: nextBalance,
    commercialBonusClaimed: nextBonusClaimed,
    bankId: primaryAcc.bankId,
    bankName: primaryAcc.bankName,
    bankAccountNumber: primaryAcc.accountNumber,
    bankAccounts: nextAccounts,
  };
  await firestoreMod.updateDoc(userRef, {
    balanceGBP: nextBalance,
    commercialBonusClaimed: nextBonusClaimed,
    bankId: primaryAcc.bankId,
    bankName: primaryAcc.bankName,
    bankAccountNumber: primaryAcc.accountNumber,
    bankAccounts: nextAccounts,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const wasAlreadyClient = (bank.clients || []).includes(freshMe.userId);
  const nextTotalClientes = wasAlreadyClient
    ? Math.max(0, bank.totalClientes ?? (bank.clients || []).length)
    : Math.max(0, bank.totalClientes ?? (bank.clients || []).length) + 1;
  const nextList = list.map((c) =>
    c.id === bank.id
      ? {
          ...c,
          cashGBP: (c.cashGBP || 0) + effectiveFee,
          clients: Array.from(new Set([...(c.clients || []), freshMe.userId])),
          totalClientes: nextTotalClientes,
          updatedAt: now,
        }
      : c
  );
  await setExtrasArray('companies', nextList);
  if (!wasAlreadyClient) {
    await adjustBankTotalClientes(bank.id, 1);
  }

  let visibleTx = snap.transactions || [];
  if (isFirstCommercialBonus || effectiveFee > 0) {
    const txList = await getExtrasArray<BankTransaction>('transactions');
    const createdTxs: BankTransaction[] = [];
    if (isFirstCommercialBonus) {
      createdTxs.push({
        id: genId('tx'),
        fromId: bank.id,
        fromName: `${bank.name} · Bônus Inicial`,
        toId: freshMe.userId,
        toName: `${freshMe.politicalName} · Cc. ${accNum}`,
        amountGBP: INITIAL_COMMERCIAL_BONUS_GBP,
        category: 'royal_grant',
        description: `Bônus Inicial de Abertura de Conta Comercial — ${bank.name} (Ag. ${branchCode} · Cc. ${accNum})`,
        claimed: true,
        createdAt: now,
      });
    }
    if (effectiveFee > 0) {
      createdTxs.push({
        id: genId('tx'),
        fromId: freshMe.userId,
        fromName: freshMe.politicalName,
        toId: bank.id,
        toName: bank.name,
        amountGBP: effectiveFee,
        category: 'company',
        description: `Abertura de conta corrente — ${bank.name}`,
        claimed: true,
        createdAt: now,
      });
    }
    const nextTx = [...createdTxs, ...txList].slice(0, 150);
    await setExtrasArray('transactions', nextTx);
    visibleTx = nextTx.filter((t) => freshMe.isRoyalty || t.fromId === freshMe.userId || t.toId === freshMe.userId);
  }

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === freshMe.userId ? updatedMe : c)),
    companies: nextList,
    transactions: visibleTx,
  });
}

export async function fsOpenBrokerageAccount(compId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const brokerage = list.find((c) => c.id === compId && c.authorized && isBrokerageCompany(c));
  if (!brokerage) {
    throw new Error('Corretora de Valores autorizada não encontrada.');
  }
  const alreadyLinked = me.brokerageId === brokerage.id && (brokerage.clients || []).includes(me.userId);
  if (alreadyLinked) {
    throw new Error('Você já possui conta de custódia ativa nesta corretora.');
  }
  const fee = brokerage.openingFeeGBP || 0;
  if (me.balanceGBP < fee) {
    throw new Error(`Saldo insuficiente para taxa de adesão na corretora (${formatGBP(fee)}).`);
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextBalance = me.balanceGBP - fee;
  const updatedMe: Citizen = {
    ...me,
    balanceGBP: nextBalance,
    brokerageId: brokerage.id,
  };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextBalance,
    brokerageId: brokerage.id,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextList = list.map((c) =>
    c.id === brokerage.id
      ? {
          ...c,
          cashGBP: (c.cashGBP || 0) + fee,
          clients: Array.from(new Set([...(c.clients || []), me.userId])),
          updatedAt: Date.now(),
        }
      : c
  );
  await setExtrasArray('companies', nextList);

  let visibleTx = snap.transactions || [];
  if (fee > 0) {
    const txList = await getExtrasArray<BankTransaction>('transactions');
    const feeTx: BankTransaction = {
      id: genId('tx'),
      fromId: me.userId,
      fromName: me.politicalName,
      toId: brokerage.id,
      toName: brokerage.name,
      amountGBP: fee,
      category: 'brokerage',
      description: `Adesão à Corretora — ${brokerage.name}`,
      claimed: true,
      createdAt: Date.now(),
    };
    const nextTx = [feeTx, ...txList].slice(0, 150);
    await setExtrasArray('transactions', nextTx);
    visibleTx = nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId);
  }

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    companies: nextList,
    transactions: visibleTx,
  });
}

export async function fsSetPrimaryBankAccount(accountId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const accounts = getCitizenBankAccounts(me, list);
  if (accounts.length === 0) throw new Error('Você ainda não possui contas em Bancos Comerciais.');
  const target = accounts.find((a) => a.id === accountId || a.bankId === accountId);
  if (!target) throw new Error('Conta bancária não encontrada.');
  const nextAccounts = accounts.map((a) => ({ ...a, isPrimary: a.id === target.id }));
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updatedMe: Citizen = {
    ...me,
    bankId: target.bankId,
    bankName: target.bankName,
    bankAccountNumber: target.accountNumber,
    bankAccounts: nextAccounts,
  };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    bankId: target.bankId,
    bankName: target.bankName,
    bankAccountNumber: target.accountNumber,
    bankAccounts: nextAccounts,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
  });
}

export async function fsCloseBankAccount(accountId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const accounts = getCitizenBankAccounts(me, list);
  const target = accounts.find((a) => a.id === accountId || a.bankId === accountId);
  if (!target) throw new Error('Conta bancária não encontrada.');
  const remaining = accounts.filter((a) => a.id !== target.id);
  const nextPrimary = remaining.find((a) => a.isPrimary) || remaining[0] || null;
  const normalizedRemaining = remaining.map((a) => ({
    ...a,
    isPrimary: nextPrimary ? a.id === nextPrimary.id : false,
  }));

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updatedMe: Citizen = {
    ...me,
    bankId: nextPrimary?.bankId || '',
    bankName: nextPrimary?.bankName || '',
    bankAccountNumber: nextPrimary?.accountNumber || '',
    bankAccounts: normalizedRemaining,
  };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    bankId: updatedMe.bankId,
    bankName: updatedMe.bankName,
    bankAccountNumber: updatedMe.bankAccountNumber,
    bankAccounts: normalizedRemaining,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const stillHasSavingsAtBank = Boolean(me.savingsAccount?.opened && me.savingsAccount.bankId === target.bankId);
  let nextList = list;
  if (!stillHasSavingsAtBank) {
    const bank = list.find((c) => c.id === target.bankId);
    const wasClient = Boolean(bank && (bank.clients || []).includes(me.userId));
    nextList = list.map((c) =>
      c.id === target.bankId
        ? {
            ...c,
            clients: (c.clients || []).filter((uid) => uid !== me.userId),
            totalClientes: Math.max(0, (c.totalClientes ?? (c.clients || []).length) - (wasClient ? 1 : 0)),
            updatedAt: Date.now(),
          }
        : c
    );
    await setExtrasArray('companies', nextList);
    if (wasClient) {
      await adjustBankTotalClientes(target.bankId, -1);
    }
  }

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    companies: nextList,
  });
}

export async function fsAuthorizeCompany(compId: string, decision: 'approve' | 'reject'): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  if (!me.isRoyalty) throw new Error('Apenas a Família Real autoriza alvarás.');
  const list = await getExtrasArray<Company>('companies');
  const next = list.map((c) =>
    c.id === compId
      ? { ...c, authorized: decision === 'approve', rejected: decision === 'reject', updatedAt: Date.now() }
      : c
  );
  await setExtrasArray('companies', next);
  return buildUpdatedSnapshot({ companies: next });
}

export async function fsClaimChristmasGift(giftKey: string, locationName: string, rewardGBP: number): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const companiesList = await getExtrasArray<Company>('companies');
  if (getCitizenCommercialAccounts(me, companiesList).length === 0) {
    throw new Error('Abra primeiro uma Conta Comercial em um Banco Comercial autorizado para receber valores e recompensas.');
  }
  const list = await getExtrasArray<ChristmasClaim>('christmasClaims');
  if (list.some((c) => c.userId === me.userId && c.day === snap.world.day && c.giftKey === giftKey)) {
    throw new Error('Presente já recolhido hoje neste local.');
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: me.balanceGBP + rewardGBP,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  const claim: ChristmasClaim = {
    userId: me.userId,
    day: snap.world.day,
    giftKey,
    locationName,
    rewardGBP,
    createdAt: Date.now(),
  };
  const next = [claim, ...list];
  await setExtrasArray('christmasClaims', next);
  return buildUpdatedSnapshot({
    currentUser: { ...me, balanceGBP: me.balanceGBP + rewardGBP },
    claims: next.filter((c) => me.isRoyalty || c.userId === me.userId),
  });
}

export async function fsCreateOpinionPoll(
  titleOrQuestion: string,
  optionsOrQuestions: string[] | Array<{ prompt: string; options: string[] }>,
  companyId?: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const companies = await getExtrasArray<Company>('companies');
  const pollingCompanies = companies.filter(
    (c) =>
      c.sector === 'polling' &&
      c.authorized &&
      (c.ownerId === me.userId ||
        c.presidentId === me.userId ||
        (c.employees || []).some((e) => e.userId === me.userId && /diretor/i.test(e.role)))
  );
  const institute = companyId ? pollingCompanies.find((c) => c.id === companyId) : pollingCompanies[0];
  if (!institute) {
    throw new Error(
      'Somente empresas registradas e autorizadas como "Instituto de Pesquisa" podem publicar pesquisas eleitorais ou de opinião pública.'
    );
  }

  let normalizedQuestions: OpinionPollQuestion[] = [];
  if (
    Array.isArray(optionsOrQuestions) &&
    optionsOrQuestions.length > 0 &&
    typeof optionsOrQuestions[0] === 'object'
  ) {
    const rawQs = optionsOrQuestions as Array<{ prompt: string; options: string[] }>;
    normalizedQuestions = rawQs
      .map((q) => {
        const prompt = String(q.prompt || '').trim().slice(0, 180);
        const options = (q.options || []).map((o) => String(o || '').trim().slice(0, 80)).filter(Boolean).slice(0, 8);
        return { id: genId('pq'), prompt, options, votes: {} };
      })
      .filter((q) => q.prompt && q.options.length >= 2)
      .slice(0, 10);
  } else {
    const options = (optionsOrQuestions as string[])
      .map((o) => String(o || '').trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 8);
    const prompt = titleOrQuestion.trim().slice(0, 180);
    if (prompt && options.length >= 2) {
      normalizedQuestions = [{ id: genId('pq'), prompt, options, votes: {} }];
    }
  }

  if (normalizedQuestions.length === 0) {
    throw new Error('Informe o título, pelo menos uma pergunta válida e ao menos 2 opções de resposta.');
  }

  const cleanTitle = titleOrQuestion.trim().slice(0, 160) || normalizedQuestions[0].prompt;
  const list = await getExtrasArray<OpinionPoll>('polls');
  const poll: OpinionPoll = {
    id: genId('poll'),
    title: cleanTitle,
    question: normalizedQuestions[0].prompt,
    options: normalizedQuestions[0].options,
    votes: {},
    questions: normalizedQuestions,
    companyId: institute.id,
    companyName: institute.name,
    votedBy: [],
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  const next = [poll, ...list];
  await setExtrasArray('polls', next);
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'act_of_parliament',
    title: `Nova Pesquisa de Opinião · ${institute.name}`,
    body: `${institute.name} publicou a pesquisa "${cleanTitle}" (${normalizedQuestions.length} pergunta(s)) aberta à participação dos cidadãos.`,
    authorId: me.userId,
    authorName: institute.name,
    createdAt: Date.now(),
  }).catch(() => {});
  return buildUpdatedSnapshot({ polls: next, world: snap.world });
}

export async function fsVoteOpinionPoll(
  pollId: string,
  optionOrAnswers: number | Record<string, number>
): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const list = await getExtrasArray<OpinionPoll>('polls');
  const next = list.map((p) => {
    if (p.id !== pollId || p.votedBy.includes(me.userId)) return p;
    if (typeof optionOrAnswers === 'number') {
      const key = String(optionOrAnswers);
      const updatedQuestions = p.questions?.map((q, idx) =>
        idx === 0 ? { ...q, votes: { ...(q.votes || {}), [key]: ((q.votes || {})[key] || 0) + 1 } } : q
      );
      return {
        ...p,
        votes: { ...p.votes, [key]: (p.votes[key] || 0) + 1 },
        ...(updatedQuestions ? { questions: updatedQuestions } : {}),
        votedBy: [...p.votedBy, me.userId],
      };
    }
    const answersMap = optionOrAnswers || {};
    const updatedQuestions = (p.questions && p.questions.length > 0
      ? p.questions
      : [{ id: 'q0', prompt: p.question, options: p.options, votes: p.votes }]
    ).map((q) => {
      const chosen = answersMap[q.id];
      if (typeof chosen !== 'number' || chosen < 0 || chosen >= q.options.length) return q;
      const key = String(chosen);
      return {
        ...q,
        votes: { ...(q.votes || {}), [key]: ((q.votes || {})[key] || 0) + 1 },
      };
    });
    const firstVotes = updatedQuestions[0]?.votes || p.votes;
    return {
      ...p,
      votes: firstVotes,
      questions: updatedQuestions,
      votedBy: [...p.votedBy, me.userId],
    };
  });
  await setExtrasArray('polls', next);
  return buildUpdatedSnapshot({ polls: next });
}

export async function fsSubmitApprovalRating(
  starsOrStance: number | 'aprovo' | 'reprovo' | 'abstenho',
  comment: string
): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const stance: ApprovalRating['stance'] =
    starsOrStance === 'aprovo' || starsOrStance === 'reprovo' || starsOrStance === 'abstenho'
      ? starsOrStance
      : starsOrStance >= 4
      ? 'aprovo'
      : starsOrStance <= 2
      ? 'reprovo'
      : 'abstenho';
  const stars = stance === 'aprovo' ? 5 : stance === 'reprovo' ? 1 : 3;
  const list = await getExtrasArray<ApprovalRating>('approvals');
  const filtered = list.filter((a) => a.userId !== me.userId);
  const next: ApprovalRating[] = [
    { userId: me.userId, stance, stars, comment: comment.trim().slice(0, 200), createdAt: Date.now() },
    ...filtered,
  ];
  await setExtrasArray('approvals', next);
  return buildUpdatedSnapshot({ approvals: next });
}

export async function fsMarkNotificationsRead(): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const rawList = await getExtrasArray<AppNotification>('notifications');
  const list = filterFreshNotifications(rawList);
  const next = list.map((n) =>
    n.readBy.includes(me.userId) ? n : { ...n, readBy: [...n.readBy, me.userId] }
  );
  await setExtrasArray('notifications', next);
  return buildUpdatedSnapshot({
    notifications: next.filter((n) => n.toUserId === 'all' || n.toUserId === me.userId),
  });
}

export async function fsCleanupExpiredNotifications(): Promise<GameSnapshot | null> {
  const snap = getLatestFirestoreSnapshot();
  const me = snap?.currentUser || null;
  const rawList = await getExtrasArray<AppNotification>('notifications');
  const freshList = filterFreshNotifications(rawList);
  if (freshList.length === rawList.length) return null;
  await setExtrasArray('notifications', freshList);
  return buildUpdatedSnapshot({
    notifications: me
      ? freshList.filter((n) => n.toUserId === 'all' || n.toUserId === me.userId)
      : [],
  });
}

export async function fsCompleteCourseOrBar(kind: 'course' | 'bar', courseId?: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const now = Date.now();
  let updated = { ...me };
  if (kind === 'course' && courseId) {
    const course = OXFORD_COURSES.find((c) => c.id === courseId);
    if (!course) throw new Error('Curso não encontrado.');
    if (me.coursesCompleted.includes(courseId)) throw new Error('Curso já concluído.');
    if (me.balanceGBP < course.costGBP) throw new Error('Saldo insuficiente.');
    const diploma: UniversityDiploma = {
      id: genId('dip'),
      universityId: course.universityId,
      universityName: course.universityName,
      courseId: course.id,
      courseTitle: course.title,
      graduatedAt: now,
    };
    updated = {
      ...updated,
      balanceGBP: me.balanceGBP - course.costGBP,
      popularity: me.popularity + course.bonusPopularity,
      coursesCompleted: [...me.coursesCompleted, courseId],
      universityDegree: course.title,
      universityDiplomas: [diploma, ...(me.universityDiplomas || [])],
      updatedAt: now,
    };
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'jogadores', me.userId),
      {
        balanceGBP: updated.balanceGBP,
        popularity: updated.popularity,
        coursesCompleted: updated.coursesCompleted,
        universityDegree: updated.universityDegree,
        universityDiplomas: updated.universityDiplomas,
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      },
      { merge: true }
    );
  } else {
    updated = { ...updated, approvedBar: true, barApprovedAt: me.barApprovedAt || now, updatedAt: now };
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'jogadores', me.userId),
      {
        approvedBar: true,
        barApprovedAt: updated.barApprovedAt,
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      },
      { merge: true }
    );
  }
  const nextCitizens = (snap.citizens || []).map((c) => (c.userId === me.userId ? updated : c));
  return buildUpdatedSnapshot({ currentUser: updated, citizens: nextCitizens });
}

export async function fsBuyProperty(propertyId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const prop = UK_PROPERTIES_CATALOG.find((p) => p.id === propertyId);
  if (!prop) throw new Error('Imóvel não encontrado.');

  const compList = await getExtrasArray<Company>('companies');
  const buyerPrimaryAcc = getCitizenPrimaryBankAccount(me, compList);
  if (!buyerPrimaryAcc) {
    throw new Error('É necessário abrir uma conta no banco para comprar imóveis.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const buyerDocId = getResolvedPlayerDocId(me.userId);
  const userRef = firestoreMod.doc(db, 'jogadores', buyerDocId);
  const userSnap = await firestoreMod.getDoc(userRef);
  const freshMe = userSnap.exists()
    ? docToCitizen(userSnap.id, userSnap.data() as Record<string, unknown>)
    : me;

  if ((freshMe.ownedProperties || []).includes(propertyId)) {
    throw new Error('Você já possui este imóvel.');
  }
  const exactPrice = Math.round(Number(prop.priceGBP) || 0);
  if (freshMe.balanceGBP < exactPrice) {
    throw new Error('Saldo insuficiente na sua conta bancária.');
  }

  const now = Date.now();
  const updated: Citizen = {
    ...freshMe,
    balanceGBP: freshMe.balanceGBP - exactPrice,
    ownedProperties: [...(freshMe.ownedProperties || []), propertyId],
    updatedAt: now,
  };
  await firestoreMod.updateDoc(userRef, {
    balanceGBP: updated.balanceGBP,
    ownedProperties: updated.ownedProperties,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  // Garante que o registro do imóvel já nasça salvo com o ownerId correto do comprador
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listingId = `${me.userId}__${propertyId}`;
  const existing = rentals.find((r) => r.id === listingId);
  const ownershipRecord: PropertyRentalListing = {
    id: listingId,
    propertyId: prop.id,
    propertyName: prop.name,
    location: prop.location,
    nation: prop.nation,
    tier: prop.tier,
    ownerId: me.userId,
    ownerName: me.politicalName,
    forRent: Boolean(existing?.forRent),
    rentPriceGBP: existing?.rentPriceGBP ?? Math.max(50, Math.round(exactPrice * 0.05)),
    rentIntervalDays: existing?.rentIntervalDays ?? 20,
    tenantId: existing?.tenantId ?? null,
    tenantName: existing?.tenantName ?? null,
    rentedAt: existing?.rentedAt ?? null,
    lastRentChargedAt: existing?.lastRentChargedAt ?? null,
    forSale: false,
    salePriceGBP: existing?.salePriceGBP ?? exactPrice,
    updatedAt: now,
  };
  const nextRentals = existing
    ? rentals.map((r) => (r.id === listingId ? ownershipRecord : r))
    : [ownershipRecord, ...rentals];
  await setExtrasArray('propertyRentals', nextRentals);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: `${me.politicalName} · ${buyerPrimaryAcc.bankName}`,
    toId: 'treasury',
    toName: 'Registro de Imóveis UK',
    amountGBP: exactPrice,
    category: 'property',
    description: `Aquisição de ${prop.name} debitada da conta ${buyerPrimaryAcc.bankName} (${buyerPrimaryAcc.accountNumber})`,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList];
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    currentUser: updated,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updated : c)),
    propertyRentals: nextRentals,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsClaimDailyIncome(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const userRef = firestoreMod.doc(db, 'jogadores', me.userId);
  const freshSnap = await firestoreMod.getDoc(userRef);
  const freshMe = freshSnap.exists()
    ? docToCitizen(freshSnap.id, freshSnap.data() as Record<string, unknown>)
    : me;

  const companiesList = await getExtrasArray<Company>('companies');
  const commercialAccounts = getCitizenCommercialAccounts(freshMe, companiesList);
  if (commercialAccounts.length === 0) {
    throw new Error(
      'É obrigatório abrir uma Conta Comercial em um Banco Comercial autorizado antes de resgatar a renda diária.'
    );
  }
  const primaryAcc = commercialAccounts.find((a) => a.isPrimary) || commercialAccounts[0];

  const DAILY_INCOME_GBP = 500;
  const MAX_BALANCE_GBP = 10_000;
  const COOLDOWN_MS = 86_400_000; // 24 horas

  if (freshMe.balanceGBP >= MAX_BALANCE_GBP) {
    throw new Error(
      'Renda diária disponível apenas para contas com saldo inferior a £10.000.'
    );
  }

  const now = Date.now();
  const lastClaim = Number(freshMe.lastDailyIncomeAt || 0);
  if (lastClaim > 0 && now - lastClaim < COOLDOWN_MS) {
    const remainingMs = COOLDOWN_MS - (now - lastClaim);
    const hours = Math.floor(remainingMs / 3_600_000);
    const minutes = Math.ceil((remainingMs % 3_600_000) / 60_000);
    throw new Error(
      `Você já resgatou sua renda diária hoje. Próximo resgate em ${hours}h ${minutes}m.`
    );
  }

  const nextBalance = freshMe.balanceGBP + DAILY_INCOME_GBP;
  const updatedMe: Citizen = {
    ...freshMe,
    balanceGBP: nextBalance,
    lastDailyIncomeAt: now,
    updatedAt: now,
  };

  await firestoreMod.updateDoc(userRef, {
    balanceGBP: nextBalance,
    lastDailyIncomeAt: now,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: 'tesouro_uk',
    fromName: 'Tesouro do Reino Unido',
    toId: freshMe.userId,
    toName: `${freshMe.politicalName} · ${primaryAcc.bankName}`,
    amountGBP: DAILY_INCOME_GBP,
    category: 'royal_grant',
    description: `Renda Diária (£500) depositada em ${primaryAcc.bankName} (Ag. ${primaryAcc.branchCode || '0001'} · Cc. ${primaryAcc.accountNumber})`,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList].slice(0, 200);
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === freshMe.userId ? updatedMe : c)),
    transactions: nextTx.filter(
      (t) => freshMe.isRoyalty || t.fromId === freshMe.userId || t.toId === freshMe.userId
    ),
  });
}

export async function fsCollectPropertyRent(): Promise<GameSnapshot> {
  throw new Error('Renda passiva diária desativada. Imóveis só geram receita através de venda ou aluguel para outro jogador.');
}

function resolveOriginalRegion(citizen: Citizen): { nation: NationId; constituency: string } {
  const validNations: NationId[] = ['england', 'scotland', 'wales', 'northern_ireland'];
  const origNation: NationId =
    citizen.originalNation && validNations.includes(citizen.originalNation)
      ? citizen.originalNation
      : citizen.nation;
  const natObj = getNation(origNation);
  const origConstituency =
    citizen.originalConstituency && citizen.originalConstituency.trim()
      ? citizen.originalConstituency.trim()
      : citizen.nation === origNation && citizen.constituency
      ? citizen.constituency
      : natObj.defaultConstituencies[0] || 'Westminster & Londres';
  return { nation: origNation, constituency: origConstituency };
}

export async function fsMoveIntoProperty(propertyId: string, listingId?: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const catalogProp = UK_PROPERTIES_CATALOG.find((p) => p.id === propertyId);
  const rentalMatch = rentals.find(
    (r) => (listingId && r.id === listingId) || r.propertyId === propertyId
  );
  const propMeta = catalogProp
    ? { id: catalogProp.id, name: catalogProp.name, nation: catalogProp.nation, city: undefined as string | undefined }
    : rentalMatch
    ? { id: rentalMatch.propertyId, name: rentalMatch.propertyName, nation: rentalMatch.nation, city: rentalMatch.city }
    : null;
  if (!propMeta) throw new Error('Imóvel não encontrado.');

  const isOwner = (me.ownedProperties || []).includes(propertyId);
  const rentedListing = rentals.find(
    (r) => r.tenantId === me.userId && (listingId ? r.id === listingId : r.propertyId === propertyId)
  );
  if (!isOwner && !rentedListing) {
    throw new Error('Você precisa possuir ou alugar este imóvel antes de morar nele.');
  }

  const residenceKey = rentedListing && !isOwner ? rentedListing.id : propertyId;
  const targetNation = propMeta.nation;
  const natObj = getNation(targetNation);
  const nextConstituency = propMeta.city
    ? propMeta.city
    : me.nation === targetNation && me.constituency
    ? me.constituency
    : natObj.defaultConstituencies[0] || me.constituency;
  const orig = resolveOriginalRegion(me);

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updatedMe: Citizen = {
    ...me,
    originalNation: orig.nation,
    originalConstituency: orig.constituency,
    residencePropertyId: residenceKey,
    residencePropertyName: propMeta.name,
    nation: targetNation,
    constituency: nextConstituency,
    updatedAt: Date.now(),
  };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(me.userId)), {
    originalNation: orig.nation,
    originalConstituency: orig.constituency,
    residencePropertyId: residenceKey,
    residencePropertyName: propMeta.name,
    nation: targetNation,
    constituency: nextConstituency,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
  });
}

export async function fsLeaveOfficialResidence(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.residencePropertyId) {
    throw new Error('Você não está morando em nenhuma residência oficial no momento.');
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const myRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(me.userId));
  const mySnap = await firestoreMod.getDoc(myRef);
  const freshMe = mySnap.exists()
    ? docToCitizen(mySnap.id, mySnap.data() as Record<string, unknown>)
    : me;
  const orig = resolveOriginalRegion(freshMe);

  const updatedMe: Citizen = {
    ...freshMe,
    residencePropertyId: undefined,
    residencePropertyName: undefined,
    nation: orig.nation,
    constituency: orig.constituency,
    originalNation: orig.nation,
    originalConstituency: orig.constituency,
    updatedAt: Date.now(),
  };
  await firestoreMod.updateDoc(myRef, {
    residencePropertyId: '',
    residencePropertyName: '',
    nation: orig.nation,
    constituency: orig.constituency,
    originalNation: orig.nation,
    originalConstituency: orig.constituency,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
  });
}

export async function fsManagePropertyRental(
  propertyId: string,
  payload: { forRent: boolean; rentPriceGBP: number; rentIntervalDays?: number }
): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listingId = `${me.userId}__${propertyId}`;
  const existing = rentals.find(
    (r) => r.id === listingId || (r.propertyId === propertyId && r.ownerId === me.userId && !r.ownerCompanyId)
  );
  const catalogProp = UK_PROPERTIES_CATALOG.find((p) => p.id === propertyId);
  if (!catalogProp && !existing) throw new Error('Imóvel não encontrado.');

  const ownsInProfile = (me.ownedProperties || []).includes(propertyId);
  const ownsInListing = Boolean(existing && existing.ownerId === me.userId && !existing.ownerCompanyId);
  if (!ownsInProfile && !ownsInListing) {
    throw new Error('Você não é o proprietário deste imóvel.');
  }

  const rentPriceGBP = Math.round(Number(payload.rentPriceGBP) || existing?.rentPriceGBP || 50);
  if (rentPriceGBP < 10 || rentPriceGBP > 1_000_000) {
    throw new Error('Defina um valor de aluguel válido entre £10 e £1.000.000.');
  }
  const rentIntervalDays = Math.max(
    1,
    Math.min(365, Math.round(Number(payload.rentIntervalDays) || existing?.rentIntervalDays || 20))
  );

  const isForRent = Boolean(payload.forRent);
  const nextListing: PropertyRentalListing = {
    ...(existing || {}),
    id: existing?.id || listingId,
    propertyId: catalogProp?.id || existing!.propertyId,
    propertyName: catalogProp?.name || existing!.propertyName,
    location: catalogProp?.location || existing!.location,
    nation: catalogProp?.nation || existing!.nation,
    tier: catalogProp?.tier || existing!.tier,
    ownerId: me.userId,
    ownerName: me.politicalName,
    forRent: isForRent,
    rentPriceGBP,
    rentIntervalDays,
    tenantId: isForRent ? (existing?.tenantId ?? null) : null,
    tenantName: isForRent ? (existing?.tenantName ?? null) : null,
    rentedAt: isForRent ? (existing?.rentedAt ?? null) : null,
    lastRentChargedAt: isForRent ? (existing?.lastRentChargedAt ?? null) : null,
    forSale: Boolean(existing?.forSale),
    salePriceGBP: existing?.salePriceGBP ?? catalogProp?.priceGBP ?? existing?.estimatedValueGBP ?? 1000,
    updatedAt: Date.now(),
  };

  const nextRentals = existing
    ? rentals.map((r) => (r.id === existing.id ? nextListing : r))
    : [nextListing, ...rentals];
  await setExtrasArray('propertyRentals', nextRentals);
  return buildUpdatedSnapshot({ propertyRentals: nextRentals });
}

export async function fsRentListedProperty(listingId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const compList = await getExtrasArray<Company>('companies');
  const tenantPrimaryAcc = getCitizenPrimaryBankAccount(me, compList);
  if (!tenantPrimaryAcc) {
    throw new Error('É necessário abrir uma conta no banco para alugar imóveis.');
  }
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listing = rentals.find((r) => r.id === listingId);
  if (!listing || !listing.forRent) {
    throw new Error('Este imóvel não está mais disponível para aluguel.');
  }
  if (!listing.ownerCompanyId && listing.ownerId === me.userId) {
    throw new Error('Você já é o proprietário deste imóvel.');
  }
  if (listing.tenantId) {
    throw new Error('Esta casa já está alugada por outro cidadão.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const tenantRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(me.userId));
  const tenantSnap = await firestoreMod.getDoc(tenantRef);
  const freshMe = tenantSnap.exists()
    ? docToCitizen(tenantSnap.id, tenantSnap.data() as Record<string, unknown>)
    : me;

  if (freshMe.balanceGBP < listing.rentPriceGBP) {
    throw new Error(`Saldo insuficiente na sua conta bancária principal para pagar o aluguel (${formatGBP(listing.rentPriceGBP)}).`);
  }

  const now = Date.now();
  const orig = resolveOriginalRegion(freshMe);
  const natObj = getNation(listing.nation);
  const nextConstituency = listing.city
    ? listing.city
    : freshMe.nation === listing.nation && freshMe.constituency
    ? freshMe.constituency
    : natObj.defaultConstituencies[0] || freshMe.constituency;

  const updatedMe: Citizen = {
    ...freshMe,
    balanceGBP: freshMe.balanceGBP - listing.rentPriceGBP,
    originalNation: orig.nation,
    originalConstituency: orig.constituency,
    residencePropertyId: listing.id,
    residencePropertyName: listing.propertyName,
    nation: listing.nation,
    constituency: nextConstituency,
    updatedAt: now,
  };

  let nextCompanies = snap.companies;
  let nextCitizens = (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c));
  let txToId = listing.ownerId;
  let txToName = listing.ownerName;
  let txDesc = `Aluguel de entrada (${listing.propertyName})`;

  if (listing.ownerCompanyId) {
    const compIdx = compList.findIndex((c) => c.id === listing.ownerCompanyId);
    if (compIdx === -1) throw new Error('Imobiliária proprietária não encontrada.');
    const comp = compList[compIdx];

    await firestoreMod.updateDoc(tenantRef, {
      balanceGBP: updatedMe.balanceGBP,
      originalNation: orig.nation,
      originalConstituency: orig.constituency,
      residencePropertyId: listing.id,
      residencePropertyName: listing.propertyName,
      nation: listing.nation,
      constituency: nextConstituency,
      updatedAt: firestoreMod.serverTimestamp(),
    });

    const nextComp: Company = {
      ...comp,
      cashGBP: (comp.cashGBP || 0) + listing.rentPriceGBP,
      serviceLogs: [
        {
          id: genId('svc'),
          actorId: me.userId,
          actorName: me.politicalName,
          title: `Aluguel recebido: ${listing.propertyName}`,
          amountGBP: listing.rentPriceGBP,
          createdAt: now,
        },
        ...(comp.serviceLogs || []),
      ].slice(0, 30),
      updatedAt: now,
    };
    nextCompanies = compList.map((c, i) => (i === compIdx ? nextComp : c));
    await setExtrasArray('companies', nextCompanies);

    txToId = comp.id;
    txToName = comp.name;
    txDesc = `Aluguel de entrada (${listing.propertyName}) debitado de ${tenantPrimaryAcc.bankName} e creditado no caixa da imobiliária ${comp.name}`;

    if (comp.ownerId && comp.ownerId !== me.userId) {
      await pushNotificationDoc(
        comp.ownerId,
        'Imóvel da Imobiliária Alugado',
        `${me.politicalName} alugou "${listing.propertyName}" por ${formatGBP(listing.rentPriceGBP)}. O valor entrou no caixa de ${comp.name}.`,
        'more'
      );
    }
  } else {
    const ownerRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(listing.ownerId));
    const ownerSnap = await firestoreMod.getDoc(ownerRef);
    const owner = ownerSnap.exists()
      ? docToCitizen(ownerSnap.id, ownerSnap.data() as Record<string, unknown>)
      : (snap.citizens || []).find((c) => c.userId === listing.ownerId);
    if (!owner) throw new Error('Proprietário do imóvel não localizado.');
    const ownerPrimaryAcc = getCitizenPrimaryBankAccount(owner, compList);
    if (!ownerPrimaryAcc) {
      throw new Error('O proprietário deste imóvel ainda não definiu uma Conta Bancária Principal para receber o aluguel.');
    }
    const ownerAccLabel = `${ownerPrimaryAcc.bankName} · ${ownerPrimaryAcc.accountNumber}`;

    const updatedOwner: Citizen = {
      ...owner,
      balanceGBP: owner.balanceGBP + listing.rentPriceGBP,
      updatedAt: now,
    };

    const batch = firestoreMod.writeBatch(db);
    batch.update(tenantRef, {
      balanceGBP: updatedMe.balanceGBP,
      originalNation: orig.nation,
      originalConstituency: orig.constituency,
      residencePropertyId: listing.id,
      residencePropertyName: listing.propertyName,
      nation: listing.nation,
      constituency: nextConstituency,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    batch.update(ownerRef, {
      balanceGBP: updatedOwner.balanceGBP,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    await batch.commit();

    txToId = owner.userId;
    txToName = `${owner.politicalName} · ${ownerPrimaryAcc.bankName}`;
    txDesc = `Aluguel de entrada (${listing.propertyName}) debitado de ${tenantPrimaryAcc.bankName} e creditado na conta principal (${ownerAccLabel})`;
    nextCitizens = nextCitizens.map((c) => (c.userId === owner.userId ? updatedOwner : c));

    await pushNotificationDoc(
      owner.userId,
      'Aluguel Recebido',
      `${me.politicalName} alugou "${listing.propertyName}" por ${formatGBP(listing.rentPriceGBP)} (ciclo de ${Math.max(1, Math.min(365, Math.round(listing.rentIntervalDays || 20)))} dias). O valor foi creditado na sua conta (${ownerAccLabel}).`,
      'more'
    );
  }

  const updatedListing: PropertyRentalListing = {
    ...listing,
    rentIntervalDays: Math.max(1, Math.min(365, Math.round(listing.rentIntervalDays || 20))),
    tenantId: me.userId,
    tenantName: me.politicalName,
    rentedAt: now,
    lastRentChargedAt: now,
    updatedAt: now,
  };
  const nextRentals = rentals.map((r) => (r.id === listingId ? updatedListing : r));
  await setExtrasArray('propertyRentals', nextRentals);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: `${me.politicalName} · ${tenantPrimaryAcc.bankName}`,
    toId: txToId,
    toName: txToName,
    amountGBP: listing.rentPriceGBP,
    category: 'property',
    description: txDesc,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList];
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: nextCitizens,
    companies: nextCompanies,
    propertyRentals: nextRentals,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsChargePropertyRent(listingId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listing = rentals.find((r) => r.id === listingId);
  if (!listing || listing.ownerId !== me.userId) {
    throw new Error('Imóvel não localizado na sua posse.');
  }
  if (!listing.tenantId) {
    throw new Error('Este imóvel não possui inquilino ativo para cobrança.');
  }
  const compList = await getExtrasArray<Company>('companies');
  const ownerPrimaryAcc = getCitizenPrimaryBankAccount(me, compList);
  if (!ownerPrimaryAcc) {
    throw new Error('Configure uma Conta Bancária Principal antes de cobrar o aluguel.');
  }

  const intervalDays = Math.max(1, Math.min(365, Math.round(listing.rentIntervalDays || 20)));
  const lastCharged = listing.lastRentChargedAt || listing.rentedAt || 0;
  const nextDueAt = lastCharged + intervalDays * 86_400_000;
  const now = Date.now();
  if (now < nextDueAt) {
    const remainingMs = nextDueAt - now;
    const remainingDays = Math.ceil(remainingMs / 86_400_000);
    throw new Error(
      `A cobrança de aluguel ainda está em contagem regressiva. Faltam ${remainingDays} dia(s) para liberar.`
    );
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const tenantRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(listing.tenantId));
  const tenantSnap = await firestoreMod.getDoc(tenantRef);
  const tenant = tenantSnap.exists()
    ? docToCitizen(tenantSnap.id, tenantSnap.data() as Record<string, unknown>)
    : (snap.citizens || []).find((c) => c.userId === listing.tenantId);
  if (!tenant) throw new Error('Inquilino não localizado.');

  // Se o inquilino não tiver saldo na renovação, encerra o aluguel automaticamente e reverte à região original
  if (tenant.balanceGBP < listing.rentPriceGBP) {
    const orig = resolveOriginalRegion(tenant);
    const tenantWasLivingHere = tenant.residencePropertyId === listing.id;
    const evictedTenant: Citizen = {
      ...tenant,
      ...(tenantWasLivingHere
        ? {
            residencePropertyId: undefined,
            residencePropertyName: undefined,
            nation: orig.nation,
            constituency: orig.constituency,
            originalNation: orig.nation,
            originalConstituency: orig.constituency,
          }
        : {}),
      updatedAt: now,
    };
    if (tenantWasLivingHere) {
      await firestoreMod.updateDoc(tenantRef, {
        residencePropertyId: '',
        residencePropertyName: '',
        nation: orig.nation,
        constituency: orig.constituency,
        originalNation: orig.nation,
        originalConstituency: orig.constituency,
        updatedAt: firestoreMod.serverTimestamp(),
      });
    }
    const nextRentals = rentals.map((r) =>
      r.id === listingId
        ? {
            ...r,
            tenantId: null,
            tenantName: null,
            rentedAt: null,
            lastRentChargedAt: null,
            updatedAt: now,
          }
        : r
    );
    await setExtrasArray('propertyRentals', nextRentals);
    const origNationName = getNation(orig.nation).name;
    await pushNotificationDoc(
      tenant.userId,
      'Contrato de Aluguel Encerrado por Falta de Saldo',
      `Você não possuía saldo suficiente (${formatGBP(listing.rentPriceGBP)}) para renovar o aluguel de "${listing.propertyName}". O contrato foi encerrado${tenantWasLivingHere ? ` e sua região ativa voltou para ${origNationName}` : ''}.`,
      'more'
    );
    return buildUpdatedSnapshot({
      citizens: (snap.citizens || []).map((c) => (c.userId === tenant.userId ? evictedTenant : c)),
      propertyRentals: nextRentals,
    });
  }

  const ownerRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(me.userId));
  const ownerSnap = await firestoreMod.getDoc(ownerRef);
  const freshOwner = ownerSnap.exists()
    ? docToCitizen(ownerSnap.id, ownerSnap.data() as Record<string, unknown>)
    : me;

  const nextTenantBalance = tenant.balanceGBP - listing.rentPriceGBP;
  const nextOwnerBalance = freshOwner.balanceGBP + listing.rentPriceGBP;
  const updatedMe: Citizen = { ...freshOwner, balanceGBP: nextOwnerBalance, updatedAt: now };
  const updatedTenant: Citizen = { ...tenant, balanceGBP: nextTenantBalance, updatedAt: now };

  const batch = firestoreMod.writeBatch(db);
  batch.update(tenantRef, {
    balanceGBP: nextTenantBalance,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  batch.update(ownerRef, {
    balanceGBP: nextOwnerBalance,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  await batch.commit();

  const updatedListing: PropertyRentalListing = {
    ...listing,
    lastRentChargedAt: now,
    updatedAt: now,
  };
  const nextRentals = rentals.map((r) => (r.id === listingId ? updatedListing : r));
  await setExtrasArray('propertyRentals', nextRentals);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: tenant.userId,
    fromName: tenant.politicalName,
    toId: me.userId,
    toName: `${me.politicalName} · ${ownerPrimaryAcc.bankName}`,
    amountGBP: listing.rentPriceGBP,
    category: 'property',
    description: `Cobrança periódica de aluguel (${listing.propertyName}) creditada na Conta Principal ${ownerPrimaryAcc.bankName}`,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList];
  await setExtrasArray('transactions', nextTx);

  await pushNotificationDoc(
    tenant.userId,
    'Aluguel Cobrado pelo Proprietário',
    `Foi cobrado ${formatGBP(listing.rentPriceGBP)} referente ao ciclo de ${intervalDays} dia(s) da casa "${listing.propertyName}" por ${me.politicalName}.`,
    'more'
  );

  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === me.userId ? updatedMe : c.userId === tenant.userId ? updatedTenant : c
  );
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: nextCitizens,
    propertyRentals: nextRentals,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsEvictPropertyTenant(listingId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listing = rentals.find((r) => r.id === listingId);
  if (!listing || !listing.tenantId) {
    throw new Error('Este imóvel não possui inquilino ativo.');
  }
  const compList = await getExtrasArray<Company>('companies');
  const ownerComp = listing.ownerCompanyId
    ? compList.find((c) => c.id === listing.ownerCompanyId)
    : undefined;
  const isAuthorized =
    listing.ownerId === me.userId ||
    Boolean(ownerComp && ownerComp.ownerId === me.userId) ||
    Boolean(me.isRoyalty);
  if (!isAuthorized) {
    throw new Error('Apenas o proprietário do imóvel pode expulsar o inquilino.');
  }

  const now = Date.now();
  const tenantId = listing.tenantId;
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const tenantRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(tenantId));
  const tenantSnap = await firestoreMod.getDoc(tenantRef).catch(() => null);
  const tenant =
    tenantSnap && tenantSnap.exists()
      ? docToCitizen(tenantSnap.id, tenantSnap.data() as Record<string, unknown>)
      : (snap.citizens || []).find((c) => c.userId === tenantId);

  let nextCitizens = snap.citizens || [];
  let revertedNote = '';
  if (tenant && tenant.residencePropertyId === listing.id) {
    const orig = resolveOriginalRegion(tenant);
    const updatedTenant: Citizen = {
      ...tenant,
      residencePropertyId: undefined,
      residencePropertyName: undefined,
      nation: orig.nation,
      constituency: orig.constituency,
      originalNation: orig.nation,
      originalConstituency: orig.constituency,
      updatedAt: now,
    };
    await firestoreMod.updateDoc(tenantRef, {
      residencePropertyId: '',
      residencePropertyName: '',
      nation: orig.nation,
      constituency: orig.constituency,
      originalNation: orig.nation,
      originalConstituency: orig.constituency,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    nextCitizens = nextCitizens.map((c) => (c.userId === tenant.userId ? updatedTenant : c));
    revertedNote = ` Sua região ativa nos Poderes voltou para ${getNation(orig.nation).name}.`;
  }

  const nextRentals = rentals.map((r) =>
    r.id === listingId
      ? {
          ...r,
          tenantId: null,
          tenantName: null,
          rentedAt: null,
          lastRentChargedAt: null,
          updatedAt: now,
        }
      : r
  );
  await setExtrasArray('propertyRentals', nextRentals);

  await pushNotificationDoc(
    tenantId,
    'Contrato de Aluguel Encerrado pelo Proprietário',
    `${me.politicalName} encerrou seu aluguel no imóvel "${listing.propertyName}".${revertedNote}`,
    'more'
  );

  return buildUpdatedSnapshot({
    citizens: nextCitizens,
    propertyRentals: nextRentals,
  });
}

export async function fsManagePropertySale(
  propertyId: string,
  payload: { forSale: boolean; salePriceGBP: number }
): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listingId = `${me.userId}__${propertyId}`;
  const existing = rentals.find(
    (r) => r.id === listingId || (r.propertyId === propertyId && r.ownerId === me.userId && !r.ownerCompanyId)
  );
  if (existing && (existing.ownerId !== me.userId || Boolean(existing.ownerCompanyId))) {
    throw new Error('Apenas o atual proprietário deste imóvel pode gerenciar o anúncio de venda.');
  }
  const catalogProp = UK_PROPERTIES_CATALOG.find((p) => p.id === propertyId);
  if (!catalogProp && !existing) throw new Error('Imóvel não encontrado.');
  if (!(me.ownedProperties || []).includes(propertyId)) {
    throw new Error('Apenas o atual proprietário pode colocar este imóvel à venda ou editar o anúncio.');
  }
  const rawPrice = Number(payload.salePriceGBP);
  const salePriceGBP = Number.isFinite(rawPrice) ? Math.round(rawPrice) : 0;
  if (salePriceGBP < 100 || salePriceGBP > 50_000_000) {
    throw new Error('Defina um preço de venda válido entre £100 e £50.000.000.');
  }
  if (payload.forSale) {
    if (me.residencePropertyId === propertyId) {
      throw new Error(
        'Você não pode colocar à venda um imóvel onde está morando. Clique em "Sair da Casa" primeiro para desocupar sua residência oficial.'
      );
    }
    const compList = await getExtrasArray<Company>('companies');
    const mortgagedLoan = isPropertyMortgagedByLoan(me.userId, propertyId, compList);
    if (mortgagedLoan) {
      throw new Error(
        `Este imóvel está vinculado como garantia (hipoteca) de um empréstimo ativo no ${mortgagedLoan.bankName} e não pode ser vendido ou transferido até a quitação da dívida.`
      );
    }
    const primaryAcc = getCitizenPrimaryBankAccount(me, compList);
    if (!primaryAcc) {
      throw new Error(
        'Abra e defina uma Conta Bancária Principal na aba Banco antes de colocar sua casa à venda.'
      );
    }
  }

  const nextListing: PropertyRentalListing = {
    ...(existing || {}),
    id: existing?.id || listingId,
    propertyId: catalogProp?.id || existing!.propertyId,
    propertyName: catalogProp?.name || existing!.propertyName,
    location: catalogProp?.location || existing!.location,
    nation: catalogProp?.nation || existing!.nation,
    tier: catalogProp?.tier || existing!.tier,
    ownerId: me.userId,
    ownerName: me.politicalName,
    forRent: Boolean(existing?.forRent),
    rentPriceGBP: existing?.rentPriceGBP ?? 50,
    rentIntervalDays: existing?.rentIntervalDays ?? 20,
    tenantId: existing?.tenantId ?? null,
    tenantName: existing?.tenantName ?? null,
    rentedAt: existing?.rentedAt ?? null,
    lastRentChargedAt: existing?.lastRentChargedAt ?? null,
    forSale: Boolean(payload.forSale),
    salePriceGBP,
    updatedAt: Date.now(),
  };

  const nextRentals = existing
    ? rentals.map((r) => (r.id === existing.id ? nextListing : r))
    : [nextListing, ...rentals];
  await setExtrasArray('propertyRentals', nextRentals);
  return buildUpdatedSnapshot({ propertyRentals: nextRentals });
}

export async function fsBuyListedProperty(listingId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);

  const compList = await getExtrasArray<Company>('companies');
  const buyerPrimaryAcc = getCitizenPrimaryBankAccount(me, compList);
  if (!buyerPrimaryAcc) {
    throw new Error('É necessário abrir uma conta no banco para comprar imóveis.');
  }

  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listing = rentals.find((r) => r.id === listingId);
  const exactSalePrice = Math.round(Number(listing?.salePriceGBP) || 0);
  if (!listing || !listing.forSale || exactSalePrice < 100) {
    throw new Error('Este imóvel não está mais disponível para venda.');
  }
  if (listing.ownerId === me.userId) {
    throw new Error('Você já é o proprietário deste imóvel e não pode comprá-lo.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const buyerRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(me.userId));
  const buyerSnap = await firestoreMod.getDoc(buyerRef);
  const freshMe = buyerSnap.exists()
    ? docToCitizen(buyerSnap.id, buyerSnap.data() as Record<string, unknown>)
    : me;

  if ((freshMe.ownedProperties || []).includes(listing.propertyId)) {
    throw new Error('Você já possui este imóvel em seu patrimônio.');
  }
  if (freshMe.balanceGBP < exactSalePrice) {
    throw new Error(
      `Saldo insuficiente na sua conta bancária para comprar este imóvel (${formatGBP(exactSalePrice)}).`
    );
  }

  const now = Date.now();
  const nextBuyerBalance = freshMe.balanceGBP - exactSalePrice;
  const nextBuyerOwned = [...(freshMe.ownedProperties || []), listing.propertyId];
  const updatedMe: Citizen = {
    ...freshMe,
    balanceGBP: nextBuyerBalance,
    ownedProperties: nextBuyerOwned,
    updatedAt: now,
  };

  let nextCompanies = snap.companies;
  let nextRentals: PropertyRentalListing[];
  let nextCitizens = (snap.citizens || []).map((c) => {
    if (c.userId === me.userId) return updatedMe;
    if (listing.tenantId && c.userId === listing.tenantId && c.residencePropertyId === listing.id) {
      const orig = resolveOriginalRegion(c);
      return {
        ...c,
        residencePropertyId: undefined,
        residencePropertyName: undefined,
        nation: orig.nation,
        constituency: orig.constituency,
      };
    }
    return c;
  });
  let txToId = listing.ownerId;
  let txToName = listing.ownerName;
  let txDesc = `Compra definitiva de ${listing.propertyName}`;

  if (listing.ownerCompanyId) {
    const compIdx = compList.findIndex((c) => c.id === listing.ownerCompanyId);
    if (compIdx === -1) throw new Error('Empresa vendedora não localizada.');
    const comp = compList[compIdx];
    if (comp.ownerId === me.userId) {
      throw new Error('Você já é o proprietário deste imóvel e não pode comprá-lo.');
    }

    const batch = firestoreMod.writeBatch(db);
    batch.update(buyerRef, {
      balanceGBP: nextBuyerBalance,
      ownedProperties: nextBuyerOwned,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    if (listing.tenantId && listing.tenantId !== me.userId) {
      const tenant = (snap.citizens || []).find((c) => c.userId === listing.tenantId);
      if (tenant && tenant.residencePropertyId === listing.id) {
        const orig = resolveOriginalRegion(tenant);
        batch.update(firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(tenant.userId)), {
          residencePropertyId: '',
          residencePropertyName: '',
          nation: orig.nation,
          constituency: orig.constituency,
          updatedAt: firestoreMod.serverTimestamp(),
        });
      }
    }
    await batch.commit();

    const nextComp: Company = {
      ...comp,
      cashGBP: (comp.cashGBP || 0) + exactSalePrice,
      serviceLogs: [
        {
          id: genId('svc'),
          actorId: me.userId,
          actorName: me.politicalName,
          title: `Venda de imóvel: ${listing.propertyName}`,
          amountGBP: exactSalePrice,
          createdAt: now,
        },
        ...(comp.serviceLogs || []),
      ].slice(0, 30),
      updatedAt: now,
    };
    nextCompanies = compList.map((c, i) => (i === compIdx ? nextComp : c));
    await setExtrasArray('companies', nextCompanies);

    // Transfere o registro completo da casa para o comprador (preservando endereço, cidade e metadados)
    const transferredRecord: PropertyRentalListing = {
      ...listing,
      id: `${me.userId}__${listing.propertyId}`,
      ownerId: me.userId,
      ownerName: me.politicalName,
      ownerCompanyId: null,
      ownerCompanyName: null,
      forRent: false,
      forSale: false,
      salePriceGBP: exactSalePrice,
      tenantId: null,
      tenantName: null,
      rentedAt: null,
      lastRentChargedAt: null,
      mortgagedLoanId: null,
      mortgagedBankId: null,
      mortgagedBankName: null,
      seizedFromUserId: null,
      seizedFromName: null,
      seizedAt: null,
      updatedAt: now,
    };
    nextRentals = rentals.map((r) => (r.id === listing.id ? transferredRecord : r));
    await setExtrasArray('propertyRentals', nextRentals);

    txToId = comp.id;
    txToName = comp.name;
    txDesc = `Compra definitiva de ${listing.propertyName} debitada da conta ${buyerPrimaryAcc.bankName} e creditada no caixa de ${comp.name}`;

    if (comp.ownerId && comp.ownerId !== me.userId) {
      await pushNotificationDoc(
        comp.ownerId,
        isCommercialBankCompany(comp) ? 'Imóvel Retomado Vendido pelo Banco!' : 'Imóvel Vendido pela Imobiliária!',
        `${me.politicalName} comprou "${listing.propertyName}" por ${formatGBP(exactSalePrice)}. O valor foi creditado no caixa de ${comp.name}.`,
        'more'
      );
    }
  } else {
    const sellerRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(listing.ownerId));
    const sellerSnap = await firestoreMod.getDoc(sellerRef);
    const seller = sellerSnap.exists()
      ? docToCitizen(sellerSnap.id, sellerSnap.data() as Record<string, unknown>)
      : (snap.citizens || []).find((c) => c.userId === listing.ownerId);
    if (!seller) {
      throw new Error('Proprietário vendedor não localizado.');
    }
    if (!(seller.ownedProperties || []).includes(listing.propertyId)) {
      throw new Error('Este imóvel não pertence mais ao vendedor.');
    }
    const sellerPrimaryAcc = getCitizenPrimaryBankAccount(seller, compList);
    if (!sellerPrimaryAcc) {
      throw new Error(
        'O vendedor ainda não definiu uma Conta Bancária Principal para receber o pagamento.'
      );
    }

    const nextSellerBalance = seller.balanceGBP + exactSalePrice;
    const nextSellerOwned = (seller.ownedProperties || []).filter((id) => id !== listing.propertyId);
    const sellerWasLivingHere = seller.residencePropertyId === listing.propertyId;
    const sellerOrig = resolveOriginalRegion(seller);
    const updatedSeller: Citizen = {
      ...seller,
      balanceGBP: nextSellerBalance,
      ownedProperties: nextSellerOwned,
      residencePropertyId: sellerWasLivingHere ? undefined : seller.residencePropertyId,
      residencePropertyName: sellerWasLivingHere ? undefined : seller.residencePropertyName,
      nation: sellerWasLivingHere ? sellerOrig.nation : seller.nation,
      constituency: sellerWasLivingHere ? sellerOrig.constituency : seller.constituency,
      updatedAt: now,
    };

    const batch = firestoreMod.writeBatch(db);
    batch.update(buyerRef, {
      balanceGBP: nextBuyerBalance,
      ownedProperties: nextBuyerOwned,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    const sellerUpdate: Record<string, unknown> = {
      balanceGBP: nextSellerBalance,
      ownedProperties: nextSellerOwned,
      updatedAt: firestoreMod.serverTimestamp(),
    };
    if (sellerWasLivingHere) {
      sellerUpdate.residencePropertyId = '';
      sellerUpdate.residencePropertyName = '';
      sellerUpdate.nation = sellerOrig.nation;
      sellerUpdate.constituency = sellerOrig.constituency;
    }
    batch.update(sellerRef, sellerUpdate);
    if (listing.tenantId && listing.tenantId !== me.userId) {
      const tenant = (snap.citizens || []).find((c) => c.userId === listing.tenantId);
      if (tenant && tenant.residencePropertyId === listing.id) {
        const tenantOrig = resolveOriginalRegion(tenant);
        batch.update(firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(tenant.userId)), {
          residencePropertyId: '',
          residencePropertyName: '',
          nation: tenantOrig.nation,
          constituency: tenantOrig.constituency,
          updatedAt: firestoreMod.serverTimestamp(),
        });
      }
    }
    await batch.commit();

    const transferredRecord: PropertyRentalListing = {
      ...listing,
      id: `${me.userId}__${listing.propertyId}`,
      ownerId: me.userId,
      ownerName: me.politicalName,
      ownerCompanyId: null,
      forRent: false,
      forSale: false,
      salePriceGBP: exactSalePrice,
      tenantId: null,
      tenantName: null,
      rentedAt: null,
      lastRentChargedAt: null,
      updatedAt: now,
    };
    nextRentals = rentals.map((r) => (r.id === listing.id ? transferredRecord : r));
    await setExtrasArray('propertyRentals', nextRentals);

    txToId = seller.userId;
    txToName = `${seller.politicalName} · ${sellerPrimaryAcc.bankName}`;
    txDesc = `Compra definitiva de ${listing.propertyName} debitada de ${buyerPrimaryAcc.bankName} e creditada na Conta Principal ${sellerPrimaryAcc.bankName} (${sellerPrimaryAcc.accountNumber})`;
    nextCitizens = nextCitizens.map((c) => (c.userId === seller.userId ? updatedSeller : c));

    await pushNotificationDoc(
      seller.userId,
      'Imóvel Vendido!',
      `${me.politicalName} comprou sua casa "${listing.propertyName}" por ${formatGBP(exactSalePrice)}. O valor foi depositado na sua conta principal (${sellerPrimaryAcc.bankName} · ${sellerPrimaryAcc.accountNumber}).`,
      'more'
    );
  }

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: `${me.politicalName} · ${buyerPrimaryAcc.bankName}`,
    toId: txToId,
    toName: txToName,
    amountGBP: exactSalePrice,
    category: 'property',
    description: txDesc,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList];
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: nextCitizens,
    companies: nextCompanies,
    propertyRentals: nextRentals,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsLeaveRentedProperty(listingId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listing = rentals.find((r) => r.id === listingId);
  if (!listing || listing.tenantId !== me.userId) {
    throw new Error('Contrato de aluguel não encontrado para sua conta.');
  }
  const nextRentals = rentals.map((r) =>
    r.id === listingId
      ? {
          ...r,
          tenantId: null,
          tenantName: null,
          rentedAt: null,
          lastRentChargedAt: null,
          updatedAt: Date.now(),
        }
      : r
  );
  await setExtrasArray('propertyRentals', nextRentals);

  let updatedMe = me;
  if (me.residencePropertyId === listing.id) {
    const { firestoreMod, db } = getActiveBundleOrThrow();
    const myRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(me.userId));
    const mySnap = await firestoreMod.getDoc(myRef).catch(() => null);
    const freshMe =
      mySnap && mySnap.exists()
        ? docToCitizen(mySnap.id, mySnap.data() as Record<string, unknown>)
        : me;
    const orig = resolveOriginalRegion(freshMe);
    updatedMe = {
      ...freshMe,
      residencePropertyId: undefined,
      residencePropertyName: undefined,
      nation: orig.nation,
      constituency: orig.constituency,
      originalNation: orig.nation,
      originalConstituency: orig.constituency,
      updatedAt: Date.now(),
    };
    await firestoreMod.updateDoc(myRef, {
      residencePropertyId: '',
      residencePropertyName: '',
      nation: orig.nation,
      constituency: orig.constituency,
      originalNation: orig.nation,
      originalConstituency: orig.constituency,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  }
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    propertyRentals: nextRentals,
  });
}

function buildCrownOfficeNumber(
  existingDocsOrCount: NotaryDocument[] | number,
  categoryType?: NotaryDocument['type'],
  refTimestamp?: number
): string {
  const year = new Date(refTimestamp || Date.now()).getFullYear();
  if (typeof existingDocsOrCount === 'number') {
    return `HMG-CO-${year}-${String(existingDocsOrCount + 1).padStart(5, '0')}`;
  }
  const sameCategory = categoryType
    ? existingDocsOrCount.filter((d) => d.type === categoryType)
    : existingDocsOrCount;
  // Usa o próximo número sequencial independente da categoria (passaportes começam em 00001)
  if (categoryType === 'passaporte') {
    return `HMG-CO-${year}-${String(sameCategory.length + 1).padStart(5, '0')}`;
  }
  return `HMG-CO-${year}-${String(sameCategory.length + 1).padStart(5, '0')}`;
}

function resolvePassportSequentialNumber(
  docs: NotaryDocument[],
  targetDoc: NotaryDocument
): string {
  const year = new Date(targetDoc.createdAt || Date.now()).getFullYear();
  const passports = docs
    .filter((d) => d.type === 'passaporte')
    .slice()
    .sort((a, b) => {
      const diff = (a.createdAt || 0) - (b.createdAt || 0);
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });
  const idx = passports.findIndex((d) => d.id === targetDoc.id);
  const seq = idx >= 0 ? idx + 1 : passports.length + 1;
  return `HMG-CO-${year}-${String(seq).padStart(5, '0')}`;
}

export async function fsCreateNotaryDoc(payload: {
  type: NotaryDocument['type'];
  title: string;
  parties: string;
  body: string;
  holderUserId?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  involvedUserIds?: string[];
  birthDetails?: BirthCertificateMetadata;
  skipFee?: boolean;
  feePaidGBP?: number;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (isLegacyRemovedNotaryDoc({ type: payload.type })) {
    throw new Error(
      'Os modelos antigos de Identidade, Cidadania e Título Eleitoral foram descontinuados. Utilize a opção "Emitir Documento Oficial de Identidade e Registro Eleitoral".'
    );
  }

  const rawList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const list = rawList.filter((d) => !isLegacyRemovedNotaryDoc(d));
  const holderUid = payload.holderUserId || payload.involvedUserIds?.[0] || me.userId;
  const holderCitizen =
    (snap.citizens || []).find((c) => c.userId === holderUid) ||
    (holderUid === me.userId ? me : undefined);

  if (payload.type === 'identidade_eleitoral') {
    const existingDoc = list.find(
      (d) =>
        d.type === 'identidade_eleitoral' &&
        (d.holderUserId === holderUid ||
          (!d.holderUserId && (d.involvedUserIds?.includes(holderUid) || d.authorId === holderUid)))
    );
    if (existingDoc) {
      throw new Error(
        `Este perfil já possui o Documento Oficial de Identidade e Registro Eleitoral emitido (${existingDoc.crownNumber || existingDoc.protocol}).`
      );
    }
  }

  const fees = getNotaryFees(snap.world.notaryFees);
  const autoFee =
    payload.type === 'procuracao'
      ? fees.procuracaoGBP
      : payload.type === 'certidao' ||
        payload.type === 'identidade_eleitoral' ||
        payload.type === 'passaporte'
      ? fees.certidaoGBP
      : payload.type === 'contrato'
      ? fees.contratoGBP
      : 0;
  const feeToCharge = payload.skipFee ? 0 : autoFee;
  const chargeRes = await chargeNotaryFee(
    snap,
    me,
    feeToCharge,
    payload.type === 'identidade_eleitoral'
      ? `Emolumento Cartorário · Emissão de Identidade e Registro Eleitoral (${holderCitizen?.politicalName || me.politicalName})`
      : `Emolumento / Taxa Cartorária · ${payload.title.trim().slice(0, 72)}`
  );

  let uniqueOfficialCode = buildCrownOfficeNumber(list, payload.type);
  let nextCitizens = chargeRes.nextCitizens;
  let nextMe = chargeRes.nextMe;

  if (payload.type === 'identidade_eleitoral') {
    const usedCodes = new Set<string>([
      ...list.map((d) => (d.crownNumber || '').trim().toUpperCase()),
      ...nextCitizens.map((c) => (c.ukIdNumber || '').trim().toUpperCase()),
    ]);
    const year = new Date().getFullYear();
    let candidate = '';
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const rand = String(Math.floor(100000 + Math.random() * 900000));
      const tryCode = `UK-ID-${year}-${rand}`;
      if (!usedCodes.has(tryCode.toUpperCase())) {
        candidate = tryCode;
        break;
      }
    }
    if (!candidate) {
      candidate = `UK-ID-${year}-${String(Date.now()).slice(-6)}`;
    }
    uniqueOfficialCode = candidate;

    const { firestoreMod, db } = getActiveBundleOrThrow();
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', holderUid), {
      ukIdNumber: uniqueOfficialCode,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    nextCitizens = nextCitizens.map((c) =>
      c.userId === holderUid ? { ...c, ukIdNumber: uniqueOfficialCode } : c
    );
    if (holderUid === nextMe.userId) {
      nextMe = { ...nextMe, ukIdNumber: uniqueOfficialCode };
    }
  }

  const att = cleanAttachmentInput(payload);
  const involved = Array.from(
    new Set([holderUid, me.userId, ...(payload.involvedUserIds || [])].filter(Boolean))
  );
  const resolvedTitle =
    payload.type === 'identidade_eleitoral'
      ? `Documento Oficial de Identidade e Registro Eleitoral · ${holderCitizen?.politicalName || me.politicalName}`
      : payload.title.trim().slice(0, 120);
  const resolvedParties =
    payload.type === 'identidade_eleitoral'
      ? holderCitizen?.politicalName || payload.parties.trim().slice(0, 160)
      : payload.parties.trim().slice(0, 160);
  const resolvedBody =
    payload.type === 'identidade_eleitoral'
      ? `Documento Oficial Unificado de Identidade Civil e Registro Eleitoral emitido perante a Chancelaria da Coroa do Reino Unido. Registro Oficial nº ${uniqueOfficialCode}. Circunscrição eleitoral: ${holderCitizen?.constituency || getNation(holderCitizen?.nation || me.nation).capital} (${getNation(holderCitizen?.nation || me.nation).name}).`
      : payload.body.trim().slice(0, 1400);

  const item: NotaryDocument = {
    id: genId('not'),
    protocol: `RU-CART-${String(list.length + 1).padStart(4, '0')}`,
    crownNumber: uniqueOfficialCode,
    type: payload.type,
    title: resolvedTitle,
    parties: resolvedParties,
    body: resolvedBody,
    holderUserId: holderUid,
    ...att,
    involvedUserIds: involved,
    feePaidGBP: payload.feePaidGBP ?? chargeRes.feePaid,
    signatureStatus: 'pending_royal',
    ...(payload.birthDetails ? { birthDetails: payload.birthDetails } : {}),
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  const next = [item, ...list];
  await setExtrasArray('notaryDocs', next);
  return buildUpdatedSnapshot({
    currentUser: nextMe,
    citizens: nextCitizens,
    world: chargeRes.nextWorld,
    notaryDocs: next,
    transactions: chargeRes.nextTransactions,
  });
}

function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    while (true) {
      crypto.getRandomValues(buf);
      if (buf[0] < limit) return buf[0] % maxExclusive;
    }
  }
  return Math.floor(Math.random() * maxExclusive);
}

function drawUniqueLotteryNumbers(count = 6, maxNum = 59): number[] {
  const picked = new Set<number>();
  while (picked.size < count) {
    picked.add(cryptoRandomInt(maxNum) + 1);
  }
  return Array.from(picked).sort((a, b) => a - b);
}

function generateLotterySealHash(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join('');
  }
  return (
    Math.random().toString(16).slice(2, 10).toUpperCase().padStart(8, '0') +
    Math.random().toString(16).slice(2, 10).toUpperCase().padStart(8, '0')
  );
}

function formatLotteryGBPAmount(amount: number): string {
  const rounded = Math.max(0, Math.round(amount || 0));
  return `£ ${rounded.toLocaleString('pt-BR')}`;
}

function formatLotteryNumberList(nums: number[]): string {
  return nums.map((n) => String(n).padStart(2, '0')).join(' ');
}

function buildCitizenLotteryUsername(citizen: Pick<Citizen, 'handle' | 'politicalName'>): string {
  const cleanHandle = (citizen.handle || '').trim().replace(/^@+/, '');
  return cleanHandle || makeHandle(citizen.politicalName || 'cidadao');
}

function buildLotteryTicketNotification(ticket: LotteryTicket, lotState: LotteryState): AppNotification {
  const numsText = formatLotteryNumberList(ticket.numbers);
  const firstPrizeText = formatLotteryGBPAmount(lotState.firstPrizeGBP);
  const secondPrizeText = formatLotteryGBPAmount(lotState.secondPrizeGBP);
  const body =
    lotState.mode === 'new_year_2027'
      ? `Você recebeu o bilhete nº ${ticket.ticketNumber} para a Edição Especial de Ano Novo 2027, com as dezenas ${numsText} (1º prêmio de ${firstPrizeText} e 2º de ${secondPrizeText}). É gratuito e o sorteio verificável ocorre hoje às 21:58 (Londres).`
      : `Você recebeu o bilhete nº ${ticket.ticketNumber} para ${lotState.editionTitle}, com as dezenas ${numsText} (1º prêmio de ${firstPrizeText} e 2º de ${secondPrizeText}). ${lotState.isFree ? 'É gratuito' : `Valor: ${formatLotteryGBPAmount(lotState.ticketPriceGBP)}`} e o sorteio verificável ocorre em: ${lotState.drawDateLabel}.`;

  return {
    id: `lot_notif_${lotState.editionId}_${ticket.userId}`,
    toUserId: ticket.userId,
    title: 'Seu bilhete da Loteria Real do Reino Unido',
    body,
    tabTarget: 'more:lottery',
    readBy: [],
    createdAt: ticket.createdAt || Date.now(),
  };
}

function getVisibleLotteryTicketsForUser(
  allTickets: LotteryTicket[],
  viewer: Citizen | null | undefined,
  lotState: LotteryState
): LotteryTicket[] {
  if (!viewer) return [];
  const drawOpen = (lotState.status || 'open') === 'open';
  return allTickets.filter((t) => {
    if (t.userId === viewer.userId) return true;
    if (!drawOpen && t.editionId === lotState.editionId) return true;
    return false;
  });
}

export async function fsEnsureLotteryDistribution(options?: {
  onlySelf?: boolean;
  citizenOverride?: Citizen;
}): Promise<{ snap: GameSnapshot; issuedCount: number }> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const baseSnap = getLatestFirestoreSnapshot();
  const me = options?.citizenOverride || baseSnap?.currentUser || null;
  const world = baseSnap?.world || defaultWorldState();

  const [mundoDocSnap, playersSnap, existingTickets, existingRawNotifs] = await Promise.all([
    firestoreMod.getDoc(firestoreMod.doc(db, 'mundo_estado', 'reino_unido')).catch(() => null),
    options?.onlySelf
      ? Promise.resolve(null)
      : firestoreMod.getDocs(firestoreMod.collection(db, 'jogadores')).catch(() => null),
    getExtrasArray<LotteryTicket>('lotteryTickets'),
    getExtrasArray<AppNotification>('notifications'),
  ]);

  const rawMundo = mundoDocSnap && mundoDocSnap.exists() ? (mundoDocSnap.data() as Record<string, unknown>) : null;
  const lotState: LotteryState =
    rawMundo?.lotteryState && typeof rawMundo.lotteryState === 'object' && typeof (rawMundo.lotteryState as LotteryState).editionId === 'string'
      ? {
          ...defaultLotteryState(),
          ...(rawMundo.lotteryState as Partial<LotteryState>),
        }
      : world.lotteryState || defaultLotteryState();

  if (lotState.status !== 'open') {
    const updatedWorld: WorldState = { ...world, lotteryState: lotState };
    const snap = buildUpdatedSnapshot({
      world: updatedWorld,
      lotteryTickets: getVisibleLotteryTicketsForUser(existingTickets, me, lotState),
    });
    return { snap, issuedCount: 0 };
  }

  if (!lotState.isFree && lotState.mode !== 'new_year_2027') {
    const updatedWorld: WorldState = { ...world, lotteryState: lotState };
    const snap = buildUpdatedSnapshot({
      world: updatedWorld,
      lotteryTickets: getVisibleLotteryTicketsForUser(existingTickets, me, lotState),
    });
    return { snap, issuedCount: 0 };
  }

  let targetCitizens: Citizen[] = [];
  if (options?.onlySelf && me) {
    targetCitizens = me.approvalStatus !== 'rejected' ? [me] : [];
  } else if (playersSnap) {
    const map = new Map<string, Citizen>();
    for (const d of playersSnap.docs) {
      const cit = docToCitizen(d.id, d.data() as Record<string, unknown>);
      if (cit.approvalStatus !== 'rejected') {
        map.set(cit.userId, cit);
      }
    }
    for (const c of baseSnap?.citizens || []) {
      if (c.approvalStatus !== 'rejected' && !map.has(c.userId)) {
        map.set(c.userId, c);
      }
    }
    targetCitizens = Array.from(map.values());
  } else {
    targetCitizens = (baseSnap?.citizens || []).filter((c) => c.approvalStatus !== 'rejected');
  }

  const editionTickets = existingTickets.filter((t) => t.editionId === lotState.editionId);
  const ticketByUser = new Map<string, LotteryTicket>();
  let maxSeq = 0;
  for (const t of editionTickets) {
    if (t.userId && !ticketByUser.has(t.userId)) {
      ticketByUser.set(t.userId, t);
    }
    const seqNum = Number.parseInt(String(t.ticketNumber || '0'), 10);
    if (Number.isFinite(seqNum) && seqNum > maxSeq) maxSeq = seqNum;
  }

  const freshNotifs = filterFreshNotifications(existingRawNotifs);
  const existingNotifIds = new Set(freshNotifs.map((n) => n.id));
  const newlyCreatedTickets: LotteryTicket[] = [];
  const newlyCreatedNotifs: AppNotification[] = [];
  const now = Date.now();

  for (const citizen of targetCitizens) {
    if (!citizen.userId) continue;
    let ticket = ticketByUser.get(citizen.userId);
    if (!ticket) {
      maxSeq += 1;
      const ticketNumber = String(maxSeq).padStart(4, '0');
      ticket = {
        id: `lot_${lotState.editionId}_${citizen.userId}`,
        userId: citizen.userId,
        playerName: citizen.politicalName,
        username: buildCitizenLotteryUsername(citizen),
        ticketNumber,
        sealHash: generateLotterySealHash(),
        editionId: lotState.editionId,
        editionTitle: lotState.editionTitle,
        numbers: drawUniqueLotteryNumbers(6, 59),
        isFree: true,
        pricePaidGBP: 0,
        day: world.day,
        createdAt: now + newlyCreatedTickets.length,
      };
      newlyCreatedTickets.push(ticket);
      ticketByUser.set(citizen.userId, ticket);
    }

    const expectedNotifId = `lot_notif_${lotState.editionId}_${citizen.userId}`;
    if (!existingNotifIds.has(expectedNotifId)) {
      newlyCreatedNotifs.push(buildLotteryTicketNotification(ticket, lotState));
      existingNotifIds.add(expectedNotifId);
    }
  }

  const nextTickets =
    newlyCreatedTickets.length > 0 ? [...newlyCreatedTickets, ...existingTickets] : existingTickets;
  const totalForEdition = ticketByUser.size;
  const nextLotState: LotteryState = {
    ...lotState,
    totalTicketsIssued: totalForEdition,
    nextSequence: maxSeq + 1,
  };
  const nextWorld: WorldState = {
    ...world,
    lotteryJackpotGBP: nextLotState.firstPrizeGBP,
    lotteryState: nextLotState,
  };

  if (newlyCreatedTickets.length > 0) {
    await setExtrasArray('lotteryTickets', nextTickets);
  }
  let finalNotifs = freshNotifs;
  if (newlyCreatedNotifs.length > 0) {
    finalNotifs = [...newlyCreatedNotifs, ...freshNotifs];
    if (finalNotifs.length > 400) finalNotifs.length = 400;
    await setExtrasArray('notifications', finalNotifs);
  }

  if (
    newlyCreatedTickets.length > 0 ||
    !rawMundo?.lotteryState ||
    lotState.totalTicketsIssued !== totalForEdition
  ) {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      {
        lotteryJackpotGBP: nextWorld.lotteryJackpotGBP,
        lotteryState: nextLotState,
        updatedAtMs: Date.now(),
        updatedAt: firestoreMod.serverTimestamp(),
      },
      { merge: true }
    );
  }

  const viewer = baseSnap?.currentUser || me;
  const snap = buildUpdatedSnapshot({
    world: nextWorld,
    lotteryTickets: getVisibleLotteryTicketsForUser(nextTickets, viewer, nextLotState),
    notifications: viewer
      ? finalNotifs.filter((n) => n.toUserId === 'all' || n.toUserId === viewer.userId)
      : baseSnap?.notifications || [],
  });
  return { snap, issuedCount: newlyCreatedTickets.length };
}

export async function fsPlaceLotteryBet(numbers: number[]): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const lotState = snap.world.lotteryState || defaultLotteryState();

  if (lotState.status !== 'open') {
    throw new Error('Esta edição da Loteria Real já foi sorteada. Aguarde a abertura do próximo sorteio.');
  }

  const existingTickets = await getExtrasArray<LotteryTicket>('lotteryTickets');
  const alreadyHasInEdition = existingTickets.some(
    (t) => t.editionId === lotState.editionId && t.userId === me.userId
  );
  if (alreadyHasInEdition) {
    throw new Error('Cada cidadão tem direito a apenas 1 bilhete nesta edição/mandato.');
  }

  const price = lotState.isFree ? 0 : Math.max(0, Math.round(lotState.ticketPriceGBP || 0));
  if (price > 0 && me.balanceGBP < price) {
    throw new Error(`Saldo insuficiente (${formatLotteryGBPAmount(price)}).`);
  }

  let chosenNumbers: number[];
  if (lotState.allowCustomNumbers && Array.isArray(numbers) && numbers.length === 6) {
    const clean = Array.from(
      new Set(numbers.map((n) => Math.min(59, Math.max(1, Math.floor(Number(n) || 1)))))
    ).sort((a, b) => a - b);
    if (clean.length !== 6) {
      throw new Error('Escolha 6 dezenas distintas entre 01 e 59.');
    }
    chosenNumbers = clean;
  } else {
    chosenNumbers = drawUniqueLotteryNumbers(6, 59);
  }

  const editionTickets = existingTickets.filter((t) => t.editionId === lotState.editionId);
  let maxSeq = 0;
  for (const t of editionTickets) {
    const seqNum = Number.parseInt(String(t.ticketNumber || '0'), 10);
    if (Number.isFinite(seqNum) && seqNum > maxSeq) maxSeq = seqNum;
  }
  const ticketNumber = String(maxSeq + 1).padStart(4, '0');
  const now = Date.now();

  const ticket: LotteryTicket = {
    id: `lot_${lotState.editionId}_${me.userId}`,
    userId: me.userId,
    playerName: me.politicalName,
    username: buildCitizenLotteryUsername(me),
    ticketNumber,
    sealHash: generateLotterySealHash(),
    editionId: lotState.editionId,
    editionTitle: lotState.editionTitle,
    numbers: chosenNumbers,
    isFree: price === 0,
    pricePaidGBP: price,
    day: snap.world.day,
    createdAt: now,
  };

  let nextBalance = me.balanceGBP;
  if (price > 0) {
    nextBalance = Math.max(0, me.balanceGBP - price);
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
      balanceGBP: nextBalance,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  }

  const nextTickets = [ticket, ...existingTickets];
  await setExtrasArray('lotteryTickets', nextTickets);

  const nextFirstPrize = lotState.firstPrizeGBP + (price > 0 ? Math.round(price * 0.8) : 0);
  const nextLotState: LotteryState = {
    ...lotState,
    firstPrizeGBP: nextFirstPrize,
    totalTicketsIssued: editionTickets.length + 1,
    nextSequence: maxSeq + 2,
  };
  const nextWorld: WorldState = {
    ...snap.world,
    lotteryJackpotGBP: nextFirstPrize,
    lotteryState: nextLotState,
  };
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      lotteryJackpotGBP: nextFirstPrize,
      lotteryState: nextLotState,
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  const rawNotifs = await getExtrasArray<AppNotification>('notifications');
  const freshNotifs = filterFreshNotifications(rawNotifs);
  const notif = buildLotteryTicketNotification(ticket, nextLotState);
  const nextNotifs = [notif, ...freshNotifs.filter((n) => n.id !== notif.id)];
  if (nextNotifs.length > 400) nextNotifs.length = 400;
  await setExtrasArray('notifications', nextNotifs);

  const updatedMe = { ...me, balanceGBP: nextBalance };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    world: nextWorld,
    lotteryTickets: getVisibleLotteryTicketsForUser(nextTickets, updatedMe, nextLotState),
    notifications: nextNotifs.filter((n) => n.toUserId === 'all' || n.toUserId === me.userId),
  });
}

export async function fsDrawOfficialLottery(options?: {
  guaranteedSpecialPayout?: boolean;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isDirectorOrAdmin =
    me.isRoyalty || snap.world.pmUserId === me.userId || snap.world.lotteryDirectorId === me.userId;
  if (!isDirectorOrAdmin) {
    throw new Error('Apenas o Diretor da Loteria Real, Chefe de Governo ou Administrador pode realizar o sorteio.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const lotState = snap.world.lotteryState || defaultLotteryState();
  if (lotState.status !== 'open') {
    throw new Error('O sorteio desta edição já foi realizado e auditado.');
  }

  const allTickets = await getExtrasArray<LotteryTicket>('lotteryTickets');
  const editionTickets = allTickets.filter((t) => t.editionId === lotState.editionId);
  if (editionTickets.length === 0) {
    throw new Error('Nenhum bilhete registrado nesta edição para realizar o sorteio.');
  }

  const winningNumbers = drawUniqueLotteryNumbers(6, 59);
  const winSet = new Set(winningNumbers);

  const scored = editionTickets.map((ticket) => ({
    ticket,
    matches: (ticket.numbers || []).filter((n) => winSet.has(n)).length,
  }));

  const guaranteed =
    options?.guaranteedSpecialPayout !== undefined
      ? Boolean(options.guaranteedSpecialPayout)
      : lotState.mode === 'new_year_2027';

  let firstMatchTarget = 6;
  let secondMatchTarget = 5;

  let firstTickets = scored.filter((s) => s.matches === 6);
  let secondTickets = scored.filter((s) => s.matches === 5);

  if (guaranteed && firstTickets.length === 0) {
    const distinctDesc = Array.from(new Set(scored.map((s) => s.matches).filter((m) => m >= 1))).sort(
      (a, b) => b - a
    );
    if (distinctDesc.length > 0) {
      firstMatchTarget = distinctDesc[0];
      firstTickets = scored.filter((s) => s.matches === firstMatchTarget);
      if (distinctDesc.length > 1) {
        secondMatchTarget = distinctDesc[1];
        secondTickets = scored.filter((s) => s.matches === secondMatchTarget);
      } else {
        secondTickets = [];
      }
    }
  } else if (guaranteed && secondTickets.length === 0) {
    const distinctLower = Array.from(
      new Set(scored.map((s) => s.matches).filter((m) => m >= 1 && m < firstMatchTarget))
    ).sort((a, b) => b - a);
    if (distinctLower.length > 0) {
      secondMatchTarget = distinctLower[0];
      secondTickets = scored.filter((s) => s.matches === secondMatchTarget);
    }
  }

  const now = Date.now();
  const citizenMap = new Map<string, Citizen>((snap.citizens || []).map((c) => [c.userId, c]));
  const extraTxList = await getExtrasArray<BankTransaction>('transactions');
  const nextTxList = [...extraTxList];
  const updatedBalanceByUid = new Map<string, number>();

  const creditWinner = async (
    item: { ticket: LotteryTicket; matches: number },
    tier: 1 | 2,
    prizeAmount: number
  ): Promise<LotteryWinnerEntry> => {
    const cit = citizenMap.get(item.ticket.userId);
    const primaryAcc = cit?.bankAccounts?.find((a) => a.isPrimary) || cit?.bankAccounts?.[0];
    const bankLabel = primaryAcc?.bankName || cit?.bankName || 'Conta Principal';
    const currentBal = updatedBalanceByUid.get(item.ticket.userId) ?? cit?.balanceGBP ?? 0;
    const nextBal = currentBal + prizeAmount;
    updatedBalanceByUid.set(item.ticket.userId, nextBal);

    await firestoreMod.updateDoc(
      firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(item.ticket.userId)),
      {
        balanceGBP: nextBal,
        updatedAt: firestoreMod.serverTimestamp(),
      }
    ).catch(() => {});

    nextTxList.unshift({
      id: genId('tx'),
      fromId: 'royal_lottery',
      fromName: 'Loteria Real do Reino Unido',
      toId: item.ticket.userId,
      toName: item.ticket.playerName,
      amountGBP: prizeAmount,
      category: 'royal_grant',
      description: `Prêmio ${tier}º Lugar · Loteria Real (${lotState.editionTitle}) · Bilhete nº ${item.ticket.ticketNumber} (${bankLabel})`,
      claimed: true,
      createdAt: now,
    });

    return {
      userId: item.ticket.userId,
      playerName: item.ticket.playerName,
      username: item.ticket.username,
      ticketId: item.ticket.id,
      ticketNumber: item.ticket.ticketNumber,
      sealHash: item.ticket.sealHash,
      numbers: item.ticket.numbers,
      matchedCount: item.matches,
      prizeTier: tier,
      prizeGBP: prizeAmount,
      bankName: bankLabel,
    };
  };

  const firstWinners: LotteryWinnerEntry[] = [];
  if (firstTickets.length > 0) {
    const eachFirst = Math.floor(lotState.firstPrizeGBP / firstTickets.length);
    for (const ft of firstTickets) {
      firstWinners.push(await creditWinner(ft, 1, eachFirst));
    }
  }

  const secondWinners: LotteryWinnerEntry[] = [];
  if (secondTickets.length > 0) {
    const eachSecond = Math.floor(lotState.secondPrizeGBP / secondTickets.length);
    for (const st of secondTickets) {
      secondWinners.push(await creditWinner(st, 2, eachSecond));
    }
  }

  if (nextTxList.length !== extraTxList.length) {
    await setExtrasArray('transactions', nextTxList);
  }

  const drawRecord: LotteryDrawRecord = {
    editionId: lotState.editionId,
    editionTitle: lotState.editionTitle,
    mode: lotState.mode,
    winningNumbers,
    firstPrizeGBP: lotState.firstPrizeGBP,
    secondPrizeGBP: lotState.secondPrizeGBP,
    totalTickets: editionTickets.length,
    guaranteedSpecialPayout: guaranteed,
    firstWinners,
    secondWinners,
    drawnById: me.userId,
    drawnByName: me.politicalName,
    drawnAt: now,
  };

  const nextLotState: LotteryState = {
    ...lotState,
    status: 'drawn',
    sealed: false,
    winningNumbers,
    lastDraw: drawRecord,
    history: [drawRecord, ...(lotState.history || [])].slice(0, 15),
  };

  const nextWorld: WorldState = {
    ...snap.world,
    lotteryJackpotGBP: firstWinners.length > 0 ? 500_000 : lotState.firstPrizeGBP,
    lotteryState: nextLotState,
  };

  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      lotteryJackpotGBP: nextWorld.lotteryJackpotGBP,
      lotteryState: nextLotState,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  const winNumsStr = formatLotteryNumberList(winningNumbers);
  const firstSummary =
    firstWinners.length > 0
      ? firstWinners
          .map(
            (w) =>
              `${w.playerName} (Bilhete nº ${w.ticketNumber} • ${w.matchedCount} acertos • ${formatLotteryGBPAmount(w.prizeGBP)})`
          )
          .join('; ')
      : 'Sem acertadores — prêmio acumulado.';
  const secondSummary =
    secondWinners.length > 0
      ? secondWinners
          .map(
            (w) =>
              `${w.playerName} (Bilhete nº ${w.ticketNumber} • ${w.matchedCount} acertos • ${formatLotteryGBPAmount(w.prizeGBP)})`
          )
          .join('; ')
      : 'Sem ganhadores na 2ª faixa.';

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Resultado Oficial da Loteria Real: ${lotState.editionTitle}`,
    body: `Dezenas sorteadas: [${winNumsStr}] (${editionTickets.length} bilhetes lacrados auditados). 1º Prêmio (${formatLotteryGBPAmount(lotState.firstPrizeGBP)}): ${firstSummary} 2º Prêmio (${formatLotteryGBPAmount(lotState.secondPrizeGBP)}): ${secondSummary} Sorteio auditado por ${me.politicalName}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });

  const rawNotifs = await getExtrasArray<AppNotification>('notifications');
  const freshNotifs = filterFreshNotifications(rawNotifs);
  const drawNotifs: AppNotification[] = [
    {
      id: genId('notif'),
      toUserId: 'all',
      title: `Sorteio Oficial Realizado — ${lotState.editionTitle}`,
      body: `Dezenas vencedoras: ${winNumsStr}. Confira seu bilhete e os ganhadores auditados na Loteria Real do Reino Unido.`,
      tabTarget: 'more:lottery',
      readBy: [],
      createdAt: now,
    },
    ...firstWinners.map((w) => ({
      id: genId('notif'),
      toUserId: w.userId,
      title: 'Você ganhou o 1º Prêmio da Loteria Real!',
      body: `Parabéns! Seu bilhete nº ${w.ticketNumber} acertou ${w.matchedCount} dezenas (${winNumsStr}) e você recebeu ${formatLotteryGBPAmount(w.prizeGBP)} em sua conta (${w.bankName || 'Conta Principal'}).`,
      tabTarget: 'more:lottery',
      readBy: [],
      createdAt: now + 1,
    })),
    ...secondWinners.map((w) => ({
      id: genId('notif'),
      toUserId: w.userId,
      title: 'Você ganhou o 2º Prêmio da Loteria Real!',
      body: `Parabéns! Seu bilhete nº ${w.ticketNumber} acertou ${w.matchedCount} dezenas (${winNumsStr}) e você recebeu ${formatLotteryGBPAmount(w.prizeGBP)} em sua conta (${w.bankName || 'Conta Principal'}).`,
      tabTarget: 'more:lottery',
      readBy: [],
      createdAt: now + 2,
    })),
  ];

  const nextNotifs = [...drawNotifs, ...freshNotifs];
  if (nextNotifs.length > 400) nextNotifs.length = 400;
  await setExtrasArray('notifications', nextNotifs);

  const nextCitizens = (snap.citizens || []).map((c) =>
    updatedBalanceByUid.has(c.userId)
      ? { ...c, balanceGBP: updatedBalanceByUid.get(c.userId)! }
      : c
  );
  const nextMe = updatedBalanceByUid.has(me.userId)
    ? { ...me, balanceGBP: updatedBalanceByUid.get(me.userId)! }
    : me;

  return buildUpdatedSnapshot({
    world: nextWorld,
    currentUser: nextMe,
    citizens: nextCitizens,
    transactions: nextTxList.filter(
      (t) => nextMe.isRoyalty || t.fromId === nextMe.userId || t.toId === nextMe.userId
    ),
    lotteryTickets: getVisibleLotteryTicketsForUser(allTickets, nextMe, nextLotState),
    notifications: nextNotifs.filter((n) => n.toUserId === 'all' || n.toUserId === nextMe.userId),
  });
}

export async function fsManageLotteryBoard(payload: {
  action: 'appoint_director' | 'dismiss_director' | 'configure_regular' | 'issue_all';
  targetUserId?: string;
  salaryGBP?: number;
  editionTitle?: string;
  firstPrizeGBP?: number;
  secondPrizeGBP?: number;
  ticketPriceGBP?: number;
  drawDateLabel?: string;
  allowCustomNumbers?: boolean;
}): Promise<{ snap: GameSnapshot; issuedCount?: number }> {
  const { snap, me } = requireSnapshotAndMe();
  const isDirector = snap.world.lotteryDirectorId === me.userId;
  const isGovOrAdmin = me.isRoyalty || snap.world.pmUserId === me.userId;

  if (!isDirector && !isGovOrAdmin) {
    throw new Error('Acesso restrito ao Diretor da Loteria, Chefe de Governo ou Administrador.');
  }

  if (payload.action === 'issue_all') {
    return fsEnsureLotteryDistribution({ onlySelf: false });
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const now = Date.now();

  if (payload.action === 'appoint_director' || payload.action === 'dismiss_director') {
    if (!isGovOrAdmin) {
      throw new Error('Apenas o Chefe de Governo ou Administrador pode nomear ou exonerar o Diretor da Loteria.');
    }

    if (payload.action === 'dismiss_director') {
      const prevName = snap.world.lotteryDirectorName || 'Diretor';
      const nextWorld: WorldState = {
        ...snap.world,
        lotteryDirectorId: null,
        lotteryDirectorName: null,
      };
      await firestoreMod.setDoc(
        firestoreMod.doc(db, 'cargos', 'westminster'),
        {
          lotteryDirectorId: null,
          lotteryDirectorName: null,
          updatedAtMs: now,
          updatedAt: firestoreMod.serverTimestamp(),
        },
        { merge: true }
      );
      await pushGazetteDoc({
        id: genId('gaz'),
        type: 'downing_street',
        title: 'Exoneração na Diretoria da Loteria Real',
        body: `${prevName} deixou o cargo de Diretor(a) da Loteria Real do Reino Unido por ato de ${me.politicalName}.`,
        authorId: me.userId,
        authorName: me.politicalName,
        createdAt: now,
      });
      return { snap: buildUpdatedSnapshot({ world: nextWorld }) };
    }

    const target = (snap.citizens || []).find((c) => c.userId === payload.targetUserId);
    if (!target) throw new Error('Selecione um cidadão válido para o cargo.');
    const salary = Math.max(0, Math.round(payload.salaryGBP ?? snap.world.lotteryDirectorSalaryGBP ?? 3500));

    const nextWorld: WorldState = {
      ...snap.world,
      lotteryDirectorId: target.userId,
      lotteryDirectorName: target.politicalName,
      lotteryDirectorSalaryGBP: salary,
    };
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      {
        lotteryDirectorId: target.userId,
        lotteryDirectorName: target.politicalName,
        lotteryDirectorSalaryGBP: salary,
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      },
      { merge: true }
    );
    await pushNotificationDoc(
      target.userId,
      'Nomeação Oficial: Diretor da Loteria Real',
      `Você foi nomeado(a) Diretor(a) da Loteria Real do Reino Unido (remuneração de ${formatLotteryGBPAmount(salary)}/ciclo) por ${me.politicalName}.`,
      'more:lottery'
    );
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'downing_street',
      title: `Nomeação na Loteria Real: ${target.politicalName}`,
      body: `${target.politicalName} assumiu a Diretoria da Loteria Real do Reino Unido com remuneração de ${formatLotteryGBPAmount(salary)} por ciclo.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });
    return { snap: buildUpdatedSnapshot({ world: nextWorld }) };
  }

  // configure_regular: launch regular 1-per-mandate edition
  const firstPrize = Math.max(1000, Math.round(payload.firstPrizeGBP || 250_000));
  const secondPrize = Math.max(500, Math.round(payload.secondPrizeGBP || 100_000));
  const ticketPrice = Math.max(0, Math.round(payload.ticketPriceGBP ?? 25));
  const cleanTitle = (payload.editionTitle || `SORTEIO REGULAR • MANDATO #${snap.world.cycle}`)
    .trim()
    .slice(0, 80)
    .toUpperCase();
  const drawDateLabel = (payload.drawDateLabel || 'Fim do Mandato às 21:00 Londres').trim().slice(0, 80);

  const prevHistory = snap.world.lotteryState?.history || [];
  const nextLotState: LotteryState = {
    editionId: `reg_c${snap.world.cycle}_${now.toString(36)}`,
    editionTitle: cleanTitle,
    badgeLabel: 'Sorteio Regular (1x Mandato)',
    mode: 'regular',
    status: 'open',
    firstPrizeGBP: firstPrize,
    secondPrizeGBP: secondPrize,
    ticketPriceGBP: ticketPrice,
    isFree: ticketPrice === 0,
    drawDateLabel,
    maxTicketsPerMandate: 1,
    mandateCycle: snap.world.cycle,
    sealed: true,
    allowCustomNumbers: Boolean(payload.allowCustomNumbers),
    totalTicketsIssued: 0,
    nextSequence: 1,
    winningNumbers: undefined,
    lastDraw: null,
    history: prevHistory,
  };

  const nextWorld: WorldState = {
    ...snap.world,
    lotteryJackpotGBP: firstPrize,
    lotteryState: nextLotState,
  };

  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      lotteryJackpotGBP: firstPrize,
      lotteryState: nextLotState,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Nova Edição da Loteria Real: ${cleanTitle}`,
    body: `Aberto o sorteio regular de 1 bilhete por mandato (${cleanTitle}). 1º Prêmio: ${formatLotteryGBPAmount(firstPrize)}, 2º Prêmio: ${formatLotteryGBPAmount(secondPrize)}, Bilhete: ${ticketPrice === 0 ? 'Gratuito' : formatLotteryGBPAmount(ticketPrice)}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });

  if (nextLotState.isFree) {
    return fsEnsureLotteryDistribution({ onlySelf: false });
  }

  return {
    snap: buildUpdatedSnapshot({
      world: nextWorld,
      lotteryTickets: [],
    }),
    issuedCount: 0,
  };
}

export async function fsCreatePublicTender(payload: {
  title: string;
  description: string;
  budgetGBP: number;
  scope: 'uk' | NationId;
}): Promise<GameSnapshot> {
  const { snap } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const tender: PublicTender = {
    id: genId('tend'),
    title: payload.title.trim().slice(0, 120),
    description: payload.description.trim().slice(0, 600),
    budgetGBP: Math.max(100, Math.round(payload.budgetGBP)),
    scope: payload.scope,
    status: 'open',
    proposals: [],
    createdAt: Date.now(),
  };
  const tenders = [tender, ...(snap.world.tenders || [])];
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { tenders, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, tenders } });
}

export async function fsSubmitTenderProposal(
  tenderId: string,
  payload: { companyId: string; bidGBP: number; note: string }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const comp = snap.companies?.find((c) => c.id === payload.companyId);
  if (!comp) throw new Error('Empresa não encontrada.');
  const tenders = (snap.world.tenders || []).map((t) =>
    t.id === tenderId
      ? {
          ...t,
          proposals: [
            ...t.proposals,
            {
              id: genId('prop'),
              companyId: comp.id,
              companyName: comp.name,
              ownerId: me.userId,
              bidGBP: Math.round(payload.bidGBP),
              note: payload.note.trim().slice(0, 240),
              createdAt: Date.now(),
            },
          ],
        }
      : t
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { tenders, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, tenders } });
}

export async function fsAwardPublicTender(tenderId: string, proposalId: string): Promise<GameSnapshot> {
  const { snap } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const tenders = (snap.world.tenders || []).map((t) => {
    if (t.id !== tenderId) return t;
    const winner = t.proposals.find((p) => p.id === proposalId);
    if (!winner) return t;
    return {
      ...t,
      status: 'awarded' as const,
      winnerCompanyId: winner.companyId,
      winnerCompanyName: winner.companyName,
    };
  });
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { tenders, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, tenders } });
}

export async function fsMoveSavingsGilts(deltaSavings: number): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const delta = Math.round(deltaSavings);
  if (!Number.isFinite(delta) || delta === 0) throw new Error('Informe um valor válido.');
  if (delta > 0 && me.balanceGBP < delta) throw new Error('Saldo insuficiente.');
  if (delta < 0 && me.savingsGBP < Math.abs(delta)) throw new Error('Saldo em Títulos Públicos insuficiente.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updated: Citizen = {
    ...me,
    balanceGBP: me.balanceGBP - delta,
    savingsGBP: me.savingsGBP + delta,
  };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: updated.balanceGBP,
    savingsGBP: updated.savingsGBP,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const giltsTx: BankTransaction = {
    id: genId('tx'),
    fromId: delta > 0 ? me.userId : 'treasury_gilts',
    fromName: delta > 0 ? me.politicalName : 'Tesouro Real (Títulos Públicos)',
    toId: delta > 0 ? 'treasury_gilts' : me.userId,
    toName: delta > 0 ? 'Tesouro Real (Títulos Públicos)' : me.politicalName,
    amountGBP: Math.abs(delta),
    category: 'gilts',
    description: delta > 0 ? 'Aplicação em Títulos Públicos do Tesouro' : 'Resgate de Títulos Públicos do Tesouro',
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTx = [giltsTx, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    currentUser: updated,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updated : c)),
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsOpenSavingsAccount(bankId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.savingsAccount?.opened) {
    throw new Error('Você já possui uma Conta Poupança aberta.');
  }
  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const bank = list.find(
    (c) => c.id === bankId && c.authorized && (isCommercialBankCompany(c) || isNsICompany(c))
  );
  if (!bank) {
    throw new Error('Instituição financeira ou NS&I não encontrada para abertura da Conta Poupança.');
  }
  if (!isNsICompany(bank) && bank.bankLicenseStatus === 'suspended') {
    throw new Error('As operações deste banco estão temporariamente suspensas pelo Banco da Inglaterra.');
  }

  const now = Date.now();
  const existingAccounts = getCitizenBankAccounts(me, list);
  const matchedAcc = existingAccounts.find((a) => a.bankId === bank.id);
  const branchCode = isNsICompany(bank)
    ? '00-00-01'
    : matchedAcc?.branchCode || generateBranchCode(`${bank.id}_${me.userId}_poup`);
  const accountNumber = isNsICompany(bank)
    ? `NSI-${generateAccountDigits(`${bank.id}_${me.userId}_poup_${now}`).slice(0, 6)}`
    : `P-${generateAccountDigits(`${bank.id}_${me.userId}_poup_${now}`).slice(0, 6)}`;
  const interestRatePct =
    typeof bank.savingsInterestRatePct === 'number' && bank.savingsInterestRatePct > 0
      ? bank.savingsInterestRatePct
      : isNsICompany(bank)
      ? 4.25
      : 4.0;

  const savingsAccount: BankSavingsAccount = {
    opened: true,
    bankId: bank.id,
    bankName: bank.name,
    branchCode,
    accountNumber,
    balanceGBP: 0,
    totalYieldGBP: 0,
    interestRatePct,
    openedAt: now,
    lastYieldAt: now,
  };

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    savingsAccount,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const wasAlreadyClient = (bank.clients || []).includes(me.userId);
  const nextTotalClientes = wasAlreadyClient
    ? Math.max(0, bank.totalClientes ?? (bank.clients || []).length)
    : Math.max(0, bank.totalClientes ?? (bank.clients || []).length) + 1;
  const nextList = list.map((c) =>
    c.id === bank.id
      ? {
          ...c,
          clients: Array.from(new Set([...(c.clients || []), me.userId])),
          totalClientes: nextTotalClientes,
          updatedAt: now,
        }
      : c
  );
  await setExtrasArray('companies', nextList);
  if (!wasAlreadyClient) {
    await adjustBankTotalClientes(bank.id, 1);
  }

  const updatedMe: Citizen = { ...me, savingsAccount };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    companies: nextList,
  });
}

export async function fsCloseSavingsAccount(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const sa = me.savingsAccount;
  if (!sa || !sa.opened) {
    throw new Error('Você não possui Conta Poupança aberta.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const userSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'jogadores', me.userId));
  const rawUser = userSnap.exists() ? (userSnap.data() as Partial<Citizen>) : {};
  const freshChecking =
    typeof rawUser.balanceGBP === 'number' && Number.isFinite(rawUser.balanceGBP)
      ? rawUser.balanceGBP
      : me.balanceGBP;
  const freshSa: BankSavingsAccount =
    rawUser.savingsAccount && rawUser.savingsAccount.opened ? rawUser.savingsAccount : sa;

  const refundGBP = roundGBP2(Math.max(0, freshSa.balanceGBP || 0));
  const nextChecking = roundGBP2(freshChecking + refundGBP);
  const closedSa: BankSavingsAccount = {
    ...freshSa,
    opened: false,
    balanceGBP: 0,
  };

  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextChecking,
    savingsAccount: closedSa,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const hasCheckingAtBank = getCitizenBankAccounts(me, list).some((a) => a.bankId === freshSa.bankId);
  let nextList = list;
  if (!hasCheckingAtBank) {
    const bank = list.find((c) => c.id === freshSa.bankId);
    const wasClient = Boolean(bank && (bank.clients || []).includes(me.userId));
    nextList = list.map((c) =>
      c.id === freshSa.bankId
        ? {
            ...c,
            clients: (c.clients || []).filter((uid) => uid !== me.userId),
            totalClientes: Math.max(0, (c.totalClientes ?? (c.clients || []).length) - (wasClient ? 1 : 0)),
            updatedAt: Date.now(),
          }
        : c
    );
    await setExtrasArray('companies', nextList);
    if (wasClient) {
      await adjustBankTotalClientes(freshSa.bankId, -1);
    }
  }

  let visibleTx = snap.transactions || [];
  if (refundGBP > 0) {
    const txList = await getExtrasArray<BankTransaction>('transactions');
    const refundTx: BankTransaction = {
      id: genId('tx'),
      fromId: freshSa.bankId,
      fromName: `${freshSa.bankName} (Poupança)`,
      toId: me.userId,
      toName: me.politicalName,
      amountGBP: refundGBP,
      category: 'savings',
      description: `Encerramento e resgate integral da Conta Poupança — ${freshSa.bankName}`,
      claimed: true,
      createdAt: Date.now(),
    };
    const nextTx = [refundTx, ...txList].slice(0, 150);
    await setExtrasArray('transactions', nextTx);
    visibleTx = nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId);
  }

  const updatedMe: Citizen = {
    ...me,
    balanceGBP: nextChecking,
    savingsAccount: closedSa,
  };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    companies: nextList,
    transactions: visibleTx,
  });
}

export async function fsMoveBankSavings(
  action: 'deposit' | 'withdraw',
  amountGBP: number
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const amt = roundGBP2(Number(amountGBP));
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error('Informe um valor válido em Libras (£).');
  }
  const sa = me.savingsAccount;
  if (!sa || !sa.opened) {
    throw new Error('Abra primeiro uma Conta Poupança em um Banco Comercial.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const userSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'jogadores', me.userId));
  const rawUser = userSnap.exists() ? (userSnap.data() as Record<string, unknown>) : null;
  const freshChecking =
    rawUser && typeof rawUser.balanceGBP === 'number' && Number.isFinite(rawUser.balanceGBP)
      ? rawUser.balanceGBP
      : me.balanceGBP;
  const freshSa: BankSavingsAccount =
    rawUser?.savingsAccount && typeof rawUser.savingsAccount === 'object'
      ? {
          ...sa,
          ...(rawUser.savingsAccount as Partial<BankSavingsAccount>),
          balanceGBP:
            typeof (rawUser.savingsAccount as Partial<BankSavingsAccount>).balanceGBP === 'number'
              ? Math.max(0, Number((rawUser.savingsAccount as Partial<BankSavingsAccount>).balanceGBP))
              : sa.balanceGBP,
        }
      : sa;

  if (action === 'deposit' && freshChecking < amt) {
    throw new Error('Saldo insuficiente na Conta Corrente para depositar na Poupança.');
  }
  if (action === 'withdraw' && freshSa.balanceGBP < amt) {
    throw new Error('Saldo insuficiente na Conta Poupança para este resgate.');
  }

  const now = Date.now();
  const nextChecking = roundGBP2(action === 'deposit' ? freshChecking - amt : freshChecking + amt);
  const nextSavingsBal = roundGBP2(action === 'deposit' ? freshSa.balanceGBP + amt : freshSa.balanceGBP - amt);
  const nextSa: BankSavingsAccount = {
    ...freshSa,
    balanceGBP: nextSavingsBal,
    lastYieldAt: freshSa.balanceGBP <= 0 && action === 'deposit' ? now : (freshSa.lastYieldAt || now),
  };

  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextChecking,
    savingsAccount: nextSa,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: action === 'deposit' ? me.userId : freshSa.bankId,
    fromName: action === 'deposit' ? me.politicalName : `${freshSa.bankName} (Poupança)`,
    toId: action === 'deposit' ? freshSa.bankId : me.userId,
    toName: action === 'deposit' ? `${freshSa.bankName} (Poupança)` : me.politicalName,
    amountGBP: amt,
    category: 'savings',
    description:
      action === 'deposit'
        ? `Depósito em Conta Poupança — ${freshSa.bankName}`
        : `Resgate da Conta Poupança — ${freshSa.bankName}`,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTx);

  const updatedMe: Citizen = {
    ...me,
    balanceGBP: nextChecking,
    savingsAccount: nextSa,
  };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsApplySavingsYield(): Promise<{
  snapshot: GameSnapshot;
  yieldAdded: number;
} | null> {
  const { snap, me } = requireSnapshotAndMe();
  const sa = me.savingsAccount;
  if (!sa || !sa.opened || sa.balanceGBP <= 0) return null;

  const now = Date.now();
  const lastYieldAt = sa.lastYieldAt || sa.openedAt || now;
  const elapsedMs = now - lastYieldAt;
  if (elapsedMs < SAVINGS_YIELD_INTERVAL_MS) return null;

  const periods = Math.min(72, Math.floor(elapsedMs / SAVINGS_YIELD_INTERVAL_MS));
  if (periods <= 0) return null;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const userSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'jogadores', me.userId));
  const rawUser = userSnap.exists() ? (userSnap.data() as Partial<Citizen>) : {};
  const freshSa: BankSavingsAccount | undefined =
    rawUser.savingsAccount && rawUser.savingsAccount.opened ? rawUser.savingsAccount : sa;
  if (!freshSa || freshSa.balanceGBP <= 0) return null;

  const freshLastYield = freshSa.lastYieldAt || freshSa.openedAt || now;
  const freshPeriods = Math.min(72, Math.floor((now - freshLastYield) / SAVINGS_YIELD_INTERVAL_MS));
  if (freshPeriods <= 0) return null;

  const companies = await getExtrasArray<Company>('companies');
  const linkedBank = companies.find((c) => c.id === freshSa.bankId);
  const effectiveAnnualRate =
    typeof linkedBank?.savingsInterestRatePct === 'number' && linkedBank.savingsInterestRatePct > 0
      ? linkedBank.savingsInterestRatePct
      : freshSa.interestRatePct || 4.0;

  // Taxa periódica por ciclo horário proporcional à taxa configurada no banco
  const periodRate = Math.max(0.0005, effectiveAnnualRate / 100 / 24);
  let simBalance = freshSa.balanceGBP;
  for (let i = 0; i < freshPeriods; i++) {
    simBalance = simBalance * (1 + periodRate);
  }
  const yieldAdded = roundGBP2(Math.min(25000, Math.max(0, simBalance - freshSa.balanceGBP)));
  const advancedLastYieldAt = freshLastYield + freshPeriods * SAVINGS_YIELD_INTERVAL_MS;

  const nextSa: BankSavingsAccount = {
    ...freshSa,
    balanceGBP: roundGBP2(freshSa.balanceGBP + yieldAdded),
    totalYieldGBP: roundGBP2((freshSa.totalYieldGBP || 0) + yieldAdded),
    interestRatePct: effectiveAnnualRate,
    lastYieldAt: advancedLastYieldAt,
    lastYieldAmountGBP: yieldAdded > 0 ? yieldAdded : freshSa.lastYieldAmountGBP,
  };

  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    savingsAccount: nextSa,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  let visibleTx = snap.transactions || [];
  if (yieldAdded > 0) {
    const txList = await getExtrasArray<BankTransaction>('transactions');
    const yieldTx: BankTransaction = {
      id: genId('tx'),
      fromId: freshSa.bankId,
      fromName: `${freshSa.bankName} (Poupança)`,
      toId: me.userId,
      toName: me.politicalName,
      amountGBP: yieldAdded,
      category: 'savings_yield',
      description: `Rendimento automático da Conta Poupança (${freshPeriods} ciclo(s) · ${effectiveAnnualRate.toFixed(1)}% a.a.)`,
      claimed: true,
      createdAt: now,
    };
    const nextTx = [yieldTx, ...txList].slice(0, 150);
    await setExtrasArray('transactions', nextTx);
    visibleTx = nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId);

    await pushNotificationDoc(
      me.userId,
      `Rendimento da Poupança · ${freshSa.bankName}`,
      `Sua Conta Poupança rendeu ${formatGBPExact(yieldAdded)} automaticamente (${effectiveAnnualRate.toFixed(1)}% a.a.). Novo saldo: ${formatGBPExact(nextSa.balanceGBP)}.`,
      'more'
    );
  }

  const updatedMe: Citizen = {
    ...me,
    savingsAccount: nextSa,
  };
  const updatedSnap = buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    transactions: visibleTx,
  });
  return { snapshot: updatedSnap, yieldAdded };
}

export async function fsBankLoanAction(action: 'borrow' | 'repay', amountGBP: number): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const amt = Math.round(amountGBP);
  if (amt <= 0) throw new Error('Valor inválido.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  let updated: Citizen;
  let actualAmt = amt;
  if (action === 'borrow') {
    updated = { ...me, balanceGBP: me.balanceGBP + amt, loanGBP: me.loanGBP + amt };
  } else {
    if (me.balanceGBP < amt) throw new Error('Saldo insuficiente.');
    actualAmt = Math.min(amt, me.loanGBP);
    if (actualAmt <= 0) throw new Error('Você não possui saldo devedor de empréstimo.');
    updated = { ...me, balanceGBP: me.balanceGBP - actualAmt, loanGBP: me.loanGBP - actualAmt };
  }
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: updated.balanceGBP,
    loanGBP: updated.loanGBP,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  let nextCompanies = snap.companies;
  let nextRentals = snap.propertyRentals;

  if (action === 'repay') {
    const compList = await getExtrasArray<Company>('companies');
    const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
    let remainingPay = actualAmt;
    const releasedLoanIds = new Set<string>();
    let anyCompUpdated = false;

    const updatedCompanies = compList.map((comp) => {
      if (remainingPay <= 0 || !Array.isArray(comp.loanRequests) || comp.loanRequests.length === 0) {
        return comp;
      }
      let bankReceived = 0;
      const nextReqs = comp.loanRequests.map((req) => {
        if (
          remainingPay <= 0 ||
          req.borrowerId !== me.userId ||
          req.status !== 'approved' ||
          req.loanLifecycleStatus === 'paid' ||
          req.loanLifecycleStatus === 'seized'
        ) {
          return req;
        }
        const remDebt = typeof req.remainingDebtGBP === 'number' ? req.remainingDebtGBP : req.amountGBP;
        if (remDebt <= 0) return req;
        const payHere = Math.min(remainingPay, remDebt);
        remainingPay -= payHere;
        bankReceived += payHere;
        const nextRem = Math.max(0, remDebt - payHere);
        const fullyPaid = nextRem <= 0;
        if (fullyPaid && req.collateralPropertyId) {
          releasedLoanIds.add(req.id);
        }
        return {
          ...req,
          paidAmountGBP: (req.paidAmountGBP || 0) + payHere,
          remainingDebtGBP: nextRem,
          loanLifecycleStatus: fullyPaid ? ('paid' as const) : ('active' as const),
          collateralStatus:
            fullyPaid && req.collateralPropertyId
              ? ('released' as const)
              : req.collateralStatus,
        };
      });
      if (bankReceived > 0) {
        anyCompUpdated = true;
        return {
          ...comp,
          cashGBP: (comp.cashGBP || 0) + bankReceived,
          loanRequests: nextReqs,
          updatedAt: Date.now(),
        };
      }
      return comp;
    });

    if (anyCompUpdated) {
      await setExtrasArray('companies', updatedCompanies);
      nextCompanies = updatedCompanies;
    }
    if (releasedLoanIds.size > 0) {
      const updatedRentals = rentals.map((r) =>
        r.mortgagedLoanId && releasedLoanIds.has(r.mortgagedLoanId)
          ? {
              ...r,
              mortgagedLoanId: null,
              mortgagedBankId: null,
              mortgagedBankName: null,
              updatedAt: Date.now(),
            }
          : r
      );
      await setExtrasArray('propertyRentals', updatedRentals);
      nextRentals = updatedRentals;
    }
  }

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const loanTx: BankTransaction = {
    id: genId('tx'),
    fromId: action === 'borrow' ? 'bank_loan' : me.userId,
    fromName: action === 'borrow' ? 'Operação de Crédito' : me.politicalName,
    toId: action === 'borrow' ? me.userId : 'bank_loan',
    toName: action === 'borrow' ? me.politicalName : 'Quitação de Empréstimo',
    amountGBP: actualAmt,
    category: 'loan',
    description: action === 'borrow' ? 'Crédito de Empréstimo Bancário' : 'Pagamento / Amortização de Empréstimo',
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTx = [loanTx, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    currentUser: updated,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updated : c)),
    companies: nextCompanies,
    propertyRentals: nextRentals,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsConfigureBankParameters(
  bankId: string,
  params: {
    loanInterestRatePct?: number;
    savingsInterestRatePct?: number;
    transferFeeGBP?: number;
    openingFeeGBP?: number;
    commissionPct?: number;
  }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const bank = list.find((c) => c.id === bankId);
  if (!bank) throw new Error('Banco ou instituição financeira não encontrada.');
  const isOwner = bank.ownerId === me.userId;
  const isPres = bank.presidentId === me.userId;
  const isNsiExecAuthorized =
    isNsICompany(bank) && (snap.world.pmUserId === me.userId || isPres || me.isRoyalty);
  if (!isOwner && !isPres && !me.isRoyalty && !isNsiExecAuthorized) {
    throw new Error('Apenas o proprietário, diretor-executivo ou administrador pode configurar as taxas.');
  }

  const baseRate = Number(snap.world.bankRate ?? 4.75);
  const maxSavingsRate = Math.round((baseRate + 2) * 100) / 100;

  let nextLoanRate = bank.loanInterestRatePct ?? 8.5;
  if (typeof params.loanInterestRatePct === 'number') {
    if (!Number.isFinite(params.loanInterestRatePct) || params.loanInterestRatePct < 0) {
      throw new Error('Informe uma taxa de juros de empréstimo válida (maior ou igual a 0%).');
    }
    nextLoanRate = Math.round(params.loanInterestRatePct * 100) / 100;
  }

  let nextSavingsRate = bank.savingsInterestRatePct ?? (isNsICompany(bank) ? 4.25 : 4.0);
  if (typeof params.savingsInterestRatePct === 'number') {
    if (!Number.isFinite(params.savingsInterestRatePct) || params.savingsInterestRatePct < 0) {
      throw new Error('Informe uma taxa de rendimento da poupança válida (maior ou igual a 0%).');
    }
    const roundedSavings = Math.round(params.savingsInterestRatePct * 100) / 100;
    if (isCommercialBankCompany(bank) && roundedSavings > maxSavingsRate) {
      throw new Error(
        `A taxa de rendimento da poupança não pode exceder ${maxSavingsRate.toFixed(2)}% (Taxa Básica do Banco Central ${baseRate.toFixed(2)}% + 2%).`
      );
    }
    nextSavingsRate = roundedSavings;
  }

  let nextTransferFee = bank.transferFeeGBP ?? 5;
  if (typeof params.transferFeeGBP === 'number') {
    if (!Number.isFinite(params.transferFeeGBP) || params.transferFeeGBP < 0) {
      throw new Error('Informe uma tarifa de manutenção/transferência válida (maior ou igual a £0).');
    }
    nextTransferFee = Math.round(params.transferFeeGBP * 100) / 100;
  }

  const updatedBank: Company = {
    ...bank,
    loanInterestRatePct: nextLoanRate,
    savingsInterestRatePct: nextSavingsRate,
    transferFeeGBP: nextTransferFee,
    openingFeeGBP:
      typeof params.openingFeeGBP === 'number' && Number.isFinite(params.openingFeeGBP)
        ? Math.max(0, Math.min(500, Math.round(params.openingFeeGBP)))
        : (bank.openingFeeGBP ?? 25),
    commissionPct:
      typeof params.commissionPct === 'number' && Number.isFinite(params.commissionPct)
        ? Math.max(0.1, Math.min(20, Math.round(params.commissionPct * 10) / 10))
        : (bank.commissionPct ?? 1.5),
    updatedAt: Date.now(),
  };

  const nextList = list.map((c) => (c.id === bankId ? updatedBank : c));
  await setExtrasArray('companies', nextList);
  return buildUpdatedSnapshot({
    companies: nextList,
  });
}

export async function fsRequestBankLoan(
  bankId: string,
  amountGBP: number,
  reason: string,
  options?: {
    collateralPropertyId?: string;
    termDays?: number;
  }
): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const amt = Math.round(amountGBP);
  if (amt <= 0) throw new Error('Valor do empréstimo deve ser maior que £0.');
  if (!reason.trim()) throw new Error('Informe o motivo do pedido de empréstimo.');

  const list = await getExtrasArray<Company>('companies');
  const bank = list.find(
    (c) => c.id === bankId && c.authorized && isCommercialBankCompany(c)
  );
  if (!bank) throw new Error('Banco Comercial autorizado não encontrado. Empréstimos só podem ser solicitados em Bancos Comerciais.');
  if (bank.bankLicenseStatus === 'suspended') {
    throw new Error('As operações de crédito deste banco estão temporariamente suspensas pelo Banco da Inglaterra.');
  }

  const existingRequests = bank.loanRequests || [];
  const pendingMine = existingRequests.find((r) => r.borrowerId === me.userId && r.status === 'pending');
  if (pendingMine) {
    throw new Error('Você já possui uma solicitação de empréstimo pendente de análise neste banco.');
  }

  const termDays = Math.max(1, Math.min(90, Math.round(Number(options?.termDays) || 7)));
  const cleanCollateralId = (options?.collateralPropertyId || '').trim();
  let collateralPropertyId: string | null = null;
  let collateralPropertyName: string | null = null;
  let collateralValueGBP: number | null = null;
  let collateralListingId: string | null = null;

  if (cleanCollateralId) {
    if (!(me.ownedProperties || []).includes(cleanCollateralId)) {
      throw new Error('Você só pode oferecer como garantia uma casa de sua propriedade.');
    }
    const alreadyMortgaged = isPropertyMortgagedByLoan(me.userId, cleanCollateralId, list);
    if (alreadyMortgaged) {
      throw new Error(
        `Este imóvel já está vinculado como garantia de um empréstimo no ${alreadyMortgaged.bankName}.`
      );
    }
    const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
    const listing = rentals.find(
      (r) => r.propertyId === cleanCollateralId && r.ownerId === me.userId && !r.ownerCompanyId
    );
    if (listing?.forSale) {
      throw new Error('Retire este imóvel da venda antes de vinculá-lo como garantia de empréstimo.');
    }
    const catalogProp = UK_PROPERTIES_CATALOG.find((p) => p.id === cleanCollateralId);
    if (!listing && !catalogProp) {
      throw new Error('Imóvel selecionado para garantia não foi encontrado.');
    }
    collateralPropertyId = cleanCollateralId;
    collateralPropertyName = catalogProp?.name || listing!.propertyName;
    collateralValueGBP = Math.max(
      100,
      Math.round(listing?.estimatedValueGBP || listing?.salePriceGBP || catalogProp?.priceGBP || 1500)
    );
    collateralListingId = listing?.id || `${me.userId}__${cleanCollateralId}`;
  }

  const terms = getLoanCreditTerms(bank, Boolean(collateralPropertyId), collateralValueGBP || 0);
  if (amt > terms.maxAmountGBP) {
    throw new Error(
      collateralPropertyId
        ? `Valor máximo com esta garantia imobiliária é de ${formatGBP(terms.maxAmountGBP)}.`
        : `Valor máximo por solicitação sem garantia é de ${formatGBP(terms.maxAmountGBP)}. Ofereça uma casa como garantia para liberar valores maiores.`
    );
  }

  const newRequest: BankLoanRequest = {
    id: genId('loan_req'),
    bankId: bank.id,
    bankName: bank.name,
    borrowerId: me.userId,
    borrowerName: me.politicalName,
    borrowerCreditScore: me.creditScore || 500,
    amountGBP: amt,
    interestRatePct: terms.effectiveRatePct,
    remainingDebtGBP: amt,
    paidAmountGBP: 0,
    termDays,
    collateralPropertyId,
    collateralPropertyName,
    collateralValueGBP,
    collateralListingId,
    collateralStatus: collateralPropertyId ? 'pledged' : 'none',
    loanLifecycleStatus: 'pending',
    reason: reason.trim().slice(0, 300),
    status: 'pending',
    requestedAt: Date.now(),
  };

  const updatedRequests = [newRequest, ...existingRequests];
  const updatedBank: Company = {
    ...bank,
    loanRequests: updatedRequests,
    updatedAt: Date.now(),
  };

  const nextList = list.map((c) => (c.id === bank.id ? updatedBank : c));
  await setExtrasArray('companies', nextList);

  if (bank.ownerId && bank.ownerId !== me.userId) {
    await pushNotificationDoc(
      bank.ownerId,
      `Nova Solicitação de Empréstimo · ${bank.name}`,
      `${me.politicalName} solicitou empréstimo de ${formatGBP(amt)}${collateralPropertyName ? ` com garantia do imóvel "${collateralPropertyName}"` : ''} (Score: ${me.creditScore} pts).`,
      'more'
    );
  }

  return buildUpdatedSnapshot({
    companies: nextList,
  });
}

export async function fsReviewBankLoanRequest(
  bankId: string,
  requestId: string,
  decision: 'approved' | 'rejected',
  rejectionReason?: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const bank = list.find((c) => c.id === bankId);
  if (!bank) throw new Error('Banco não encontrado.');

  const isOwner = bank.ownerId === me.userId;
  const isPres = bank.presidentId === me.userId;
  if (!isOwner && !isPres && !me.isRoyalty) {
    throw new Error('Apenas a diretoria ou o proprietário do banco pode avaliar solicitações de crédito.');
  }

  const requests = bank.loanRequests || [];
  const reqIndex = requests.findIndex((r) => r.id === requestId);
  if (reqIndex === -1) throw new Error('Solicitação de empréstimo não encontrada.');
  const targetReq = requests[reqIndex];
  if (targetReq.status !== 'pending') {
    throw new Error(`Esta solicitação já foi ${targetReq.status === 'approved' ? 'aprovada' : 'recusada'}.`);
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const now = Date.now();
  const termDays = Math.max(1, Math.min(90, Math.round(targetReq.termDays || 7)));

  let nextBankCash = bank.cashGBP || 0;
  let updatedMe = { ...me };
  let updatedBorrower: Citizen | null = null;
  let nextRentals = snap.propertyRentals;
  let newTx: BankTransaction | null = null;

  if (decision === 'approved') {
    if (nextBankCash < targetReq.amountGBP) {
      throw new Error(`O banco não possui liquidez em caixa suficiente (${formatGBP(nextBankCash)}) para liberar este empréstimo de ${formatGBP(targetReq.amountGBP)}.`);
    }
    nextBankCash -= targetReq.amountGBP;

    if (targetReq.borrowerType === 'company' && targetReq.borrowerCompanyId) {
      const bCompIdx = list.findIndex((c) => c.id === targetReq.borrowerCompanyId);
      if (bCompIdx === -1) throw new Error('Empresa solicitante não encontrada.');
      const bComp = list[bCompIdx];
      list[bCompIdx] = {
        ...bComp,
        cashGBP: (bComp.cashGBP || 0) + targetReq.amountGBP,
        loanDebtGBP: (bComp.loanDebtGBP || 0) + targetReq.amountGBP,
        updatedAt: now,
      };
      newTx = {
        id: genId('tx'),
        fromId: bank.id,
        fromName: bank.name,
        toId: bComp.id,
        toName: bComp.name,
        amountGBP: targetReq.amountGBP,
        category: 'loan',
        description: `Crédito Empresarial Aprovado (${bank.name} · Taxa ${targetReq.interestRatePct}% · ${targetReq.reason})`,
        claimed: true,
        createdAt: now,
      };
      const txList = await getExtrasArray<BankTransaction>('transactions');
      await setExtrasArray('transactions', [newTx, ...txList].slice(0, 150));

      await pushNotificationDoc(
        bComp.ownerId,
        `Crédito Empresarial Aprovado · ${bank.name}`,
        `O crédito de ${formatGBP(targetReq.amountGBP)} para ${bComp.name} foi aprovado por ${me.politicalName}! O valor entrou no caixa da empresa.`,
        'more'
      );
    } else {
      const borrowerSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'jogadores', targetReq.borrowerId));
      if (!borrowerSnap.exists()) throw new Error('Correntista solicitante não encontrado no cadastro.');
      const borrowerData = docToCitizen(borrowerSnap.id, borrowerSnap.data() as Record<string, unknown>);

      if (targetReq.collateralPropertyId && !(borrowerData.ownedProperties || []).includes(targetReq.collateralPropertyId)) {
        throw new Error('O solicitante não possui mais o imóvel oferecido em garantia.');
      }

      const newBorrowerBalance = (borrowerData.balanceGBP || 0) + targetReq.amountGBP;
      const newBorrowerLoan = (borrowerData.loanGBP || 0) + targetReq.amountGBP;
      const newCreditScore = Math.min(1000, (borrowerData.creditScore || 500) + 15);

      await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', targetReq.borrowerId), {
        balanceGBP: newBorrowerBalance,
        loanGBP: newBorrowerLoan,
        creditScore: newCreditScore,
        updatedAt: firestoreMod.serverTimestamp(),
      });

      updatedBorrower = {
        ...borrowerData,
        balanceGBP: newBorrowerBalance,
        loanGBP: newBorrowerLoan,
        creditScore: newCreditScore,
      };
      if (updatedBorrower.userId === me.userId) {
        updatedMe = updatedBorrower;
      }

      if (targetReq.collateralPropertyId) {
        const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
        const listingIdx = rentals.findIndex(
          (r) =>
            (targetReq.collateralListingId && r.id === targetReq.collateralListingId) ||
            (r.propertyId === targetReq.collateralPropertyId && r.ownerId === borrowerData.userId && !r.ownerCompanyId)
        );
        const catalogProp = UK_PROPERTIES_CATALOG.find((p) => p.id === targetReq.collateralPropertyId);
        if (listingIdx >= 0) {
          const updatedListing: PropertyRentalListing = {
            ...rentals[listingIdx],
            forSale: false,
            mortgagedLoanId: targetReq.id,
            mortgagedBankId: bank.id,
            mortgagedBankName: bank.name,
            updatedAt: now,
          };
          nextRentals = rentals.map((r, idx) => (idx === listingIdx ? updatedListing : r));
        } else if (catalogProp) {
          const newListing: PropertyRentalListing = {
            id: `${borrowerData.userId}__${catalogProp.id}`,
            propertyId: catalogProp.id,
            propertyName: catalogProp.name,
            location: catalogProp.location,
            nation: catalogProp.nation,
            tier: catalogProp.tier,
            estimatedValueGBP: catalogProp.priceGBP,
            ownerId: borrowerData.userId,
            ownerName: borrowerData.politicalName,
            forRent: false,
            rentPriceGBP: Math.max(50, Math.round(catalogProp.priceGBP * 0.05)),
            rentIntervalDays: 20,
            tenantId: null,
            tenantName: null,
            rentedAt: null,
            lastRentChargedAt: null,
            forSale: false,
            salePriceGBP: catalogProp.priceGBP,
            mortgagedLoanId: targetReq.id,
            mortgagedBankId: bank.id,
            mortgagedBankName: bank.name,
            updatedAt: now,
          };
          nextRentals = [newListing, ...rentals];
        }
        await setExtrasArray('propertyRentals', nextRentals || rentals);
      }

      newTx = {
        id: genId('tx'),
        fromId: bank.id,
        fromName: bank.name,
        toId: targetReq.borrowerId,
        toName: targetReq.borrowerName,
        amountGBP: targetReq.amountGBP,
        category: 'loan',
        description: `Empréstimo Comercial Aprovado (${bank.name} · Taxa ${targetReq.interestRatePct}%${targetReq.collateralPropertyName ? ` · Garantia: ${targetReq.collateralPropertyName}` : ''} · ${targetReq.reason})`,
        claimed: true,
        createdAt: now,
      };
      const txList = await getExtrasArray<BankTransaction>('transactions');
      await setExtrasArray('transactions', [newTx, ...txList].slice(0, 150));

      await pushNotificationDoc(
        targetReq.borrowerId,
        `Empréstimo Aprovado · ${bank.name}`,
        `Seu pedido de empréstimo de ${formatGBP(targetReq.amountGBP)} foi aprovado por ${me.politicalName}! Prazo de quitação: ${termDays} dia(s).`,
        'more'
      );
    }
  } else {
    await pushNotificationDoc(
      targetReq.borrowerId,
      `Empréstimo Recusado · ${bank.name}`,
      `Sua solicitação de empréstimo de ${formatGBP(targetReq.amountGBP)} foi recusada por ${me.politicalName}.${rejectionReason ? ` Motivo: ${rejectionReason}` : ''}`,
      'more'
    );
  }

  const updatedReq: BankLoanRequest = {
    ...targetReq,
    status: decision,
    remainingDebtGBP: decision === 'approved' ? targetReq.amountGBP : 0,
    paidAmountGBP: 0,
    termDays,
    dueAt: decision === 'approved' ? now + termDays * 86_400_000 : undefined,
    loanLifecycleStatus: decision === 'approved' ? 'active' : 'rejected',
    collateralStatus:
      decision === 'approved'
        ? targetReq.collateralPropertyId
          ? 'pledged'
          : 'none'
        : targetReq.collateralPropertyId
        ? 'released'
        : 'none',
    respondedAt: now,
    respondedByName: me.politicalName,
    rejectionReason: decision === 'rejected' ? (rejectionReason?.trim() || 'Recusado pela mesa de crédito') : undefined,
  };

  const nextRequests = requests.map((r) => (r.id === requestId ? updatedReq : r));
  const updatedBank: Company = {
    ...bank,
    cashGBP: nextBankCash,
    loanRequests: nextRequests,
    updatedAt: now,
  };

  const nextList = list.map((c) => (c.id === bank.id ? updatedBank : c));
  await setExtrasArray('companies', nextList);

  const nextCitizens = (snap.citizens || []).map((c) => {
    if (updatedBorrower && c.userId === updatedBorrower.userId) return updatedBorrower;
    if (c.userId === updatedMe.userId) return updatedMe;
    return c;
  });

  const allCurrentTx = await getExtrasArray<BankTransaction>('transactions');

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: nextCitizens,
    companies: nextList,
    propertyRentals: nextRentals,
    transactions: allCurrentTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsRepayBankLoan(
  bankId: string,
  requestId: string,
  amountGBP: number
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const amt = Math.round(amountGBP);
  if (amt <= 0) throw new Error('Informe um valor válido para amortização.');
  if (me.balanceGBP < amt) throw new Error('Saldo insuficiente na sua conta bancária.');

  const list = await getExtrasArray<Company>('companies');
  const bank = list.find((c) => c.id === bankId);
  if (!bank) throw new Error('Banco credor não encontrado.');

  const requests = bank.loanRequests || [];
  const targetReq = requests.find((r) => r.id === requestId && r.borrowerId === me.userId);
  if (!targetReq || targetReq.status !== 'approved' || targetReq.loanLifecycleStatus === 'seized') {
    throw new Error('Contrato de empréstimo ativo não encontrado.');
  }

  const currentRem = typeof targetReq.remainingDebtGBP === 'number' ? targetReq.remainingDebtGBP : targetReq.amountGBP;
  if (currentRem <= 0 || targetReq.loanLifecycleStatus === 'paid') {
    throw new Error('Este empréstimo já foi totalmente quitado.');
  }

  const actualPay = Math.min(amt, currentRem);
  const nextRem = Math.max(0, currentRem - actualPay);
  const fullyPaid = nextRem <= 0;
  const now = Date.now();

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextBalance = me.balanceGBP - actualPay;
  const nextLoanTotal = Math.max(0, (me.loanGBP || 0) - actualPay);
  const nextScore = Math.min(1000, (me.creditScore || 500) + (fullyPaid ? 20 : 5));

  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextBalance,
    loanGBP: nextLoanTotal,
    creditScore: nextScore,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const updatedMe: Citizen = {
    ...me,
    balanceGBP: nextBalance,
    loanGBP: nextLoanTotal,
    creditScore: nextScore,
    updatedAt: now,
  };

  let nextRentals = snap.propertyRentals;
  if (fullyPaid && targetReq.collateralPropertyId) {
    const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
    nextRentals = rentals.map((r) =>
      r.mortgagedLoanId === targetReq.id ||
      (r.propertyId === targetReq.collateralPropertyId && r.ownerId === me.userId && r.mortgagedBankId === bank.id)
        ? {
            ...r,
            mortgagedLoanId: null,
            mortgagedBankId: null,
            mortgagedBankName: null,
            updatedAt: now,
          }
        : r
    );
    await setExtrasArray('propertyRentals', nextRentals);
  }

  const updatedReq: BankLoanRequest = {
    ...targetReq,
    paidAmountGBP: (targetReq.paidAmountGBP || 0) + actualPay,
    remainingDebtGBP: nextRem,
    loanLifecycleStatus: fullyPaid ? 'paid' : 'active',
    collateralStatus:
      fullyPaid && targetReq.collateralPropertyId ? 'released' : targetReq.collateralStatus,
  };

  const updatedBank: Company = {
    ...bank,
    cashGBP: (bank.cashGBP || 0) + actualPay,
    loanRequests: requests.map((r) => (r.id === requestId ? updatedReq : r)),
    updatedAt: now,
  };
  const nextCompanies = list.map((c) => (c.id === bank.id ? updatedBank : c));
  await setExtrasArray('companies', nextCompanies);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: me.politicalName,
    toId: bank.id,
    toName: bank.name,
    amountGBP: actualPay,
    category: 'loan',
    description: fullyPaid
      ? `Quitação integral de empréstimo (${bank.name})${targetReq.collateralPropertyName ? ` · Garantia liberada: ${targetReq.collateralPropertyName}` : ''}`
      : `Amortização parcial de empréstimo (${bank.name})`,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    companies: nextCompanies,
    propertyRentals: nextRentals,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsExecuteLoanCollateral(
  bankId: string,
  requestId: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const bank = list.find((c) => c.id === bankId);
  if (!bank) throw new Error('Banco não encontrado.');

  const isOwner = bank.ownerId === me.userId;
  const isPres = bank.presidentId === me.userId;
  if (!isOwner && !isPres && !me.isRoyalty) {
    throw new Error('Apenas o proprietário ou a diretoria do banco credor pode executar a garantia.');
  }

  const requests = bank.loanRequests || [];
  const targetReq = requests.find((r) => r.id === requestId);
  if (!targetReq) throw new Error('Contrato de empréstimo não encontrado.');
  if (targetReq.status !== 'approved' || targetReq.loanLifecycleStatus === 'paid' || targetReq.loanLifecycleStatus === 'seized') {
    throw new Error('Este contrato não está ativo para execução de garantia.');
  }
  if (!targetReq.collateralPropertyId || targetReq.collateralStatus !== 'pledged') {
    throw new Error('Este empréstimo não possui imóvel vinculado como garantia.');
  }
  const remDebt = typeof targetReq.remainingDebtGBP === 'number' ? targetReq.remainingDebtGBP : targetReq.amountGBP;
  if (remDebt <= 0) {
    throw new Error('A dívida deste empréstimo já foi quitada.');
  }

  const now = Date.now();
  const dueAt = targetReq.dueAt || ((targetReq.respondedAt || targetReq.requestedAt) + (targetReq.termDays || 7) * 86_400_000);
  if (now < dueAt) {
    const remainingDays = Math.ceil((dueAt - now) / 86_400_000);
    throw new Error(
      `O prazo estipulado ainda não venceu (faltam ${remainingDays} dia(s)). A execução de garantia só ocorre em caso de inadimplência.`
    );
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const borrowerRef = firestoreMod.doc(db, 'jogadores', targetReq.borrowerId);
  const borrowerSnap = await firestoreMod.getDoc(borrowerRef);
  if (!borrowerSnap.exists()) throw new Error('Mutuário não encontrado no cadastro.');
  const borrower = docToCitizen(borrowerSnap.id, borrowerSnap.data() as Record<string, unknown>);

  const nextOwnedProps = (borrower.ownedProperties || []).filter(
    (id) => id !== targetReq.collateralPropertyId
  );
  const lostResidence =
    borrower.residencePropertyId === targetReq.collateralPropertyId ||
    (targetReq.collateralListingId && borrower.residencePropertyId === targetReq.collateralListingId);
  const nextBorrowerLoan = Math.max(0, (borrower.loanGBP || 0) - remDebt);
  const nextCreditScore = Math.max(100, (borrower.creditScore || 500) - 40);

  const borrowerUpdate: Record<string, unknown> = {
    ownedProperties: nextOwnedProps,
    loanGBP: nextBorrowerLoan,
    creditScore: nextCreditScore,
    updatedAt: firestoreMod.serverTimestamp(),
  };
  if (lostResidence) {
    borrowerUpdate.residencePropertyId = '';
    borrowerUpdate.residencePropertyName = '';
  }
  await firestoreMod.updateDoc(borrowerRef, borrowerUpdate);

  const updatedBorrower: Citizen = {
    ...borrower,
    ownedProperties: nextOwnedProps,
    loanGBP: nextBorrowerLoan,
    creditScore: nextCreditScore,
    residencePropertyId: lostResidence ? undefined : borrower.residencePropertyId,
    residencePropertyName: lostResidence ? undefined : borrower.residencePropertyName,
    updatedAt: now,
  };
  const updatedMe = updatedBorrower.userId === me.userId ? updatedBorrower : me;

  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const existingIdx = rentals.findIndex(
    (r) =>
      (targetReq.collateralListingId && r.id === targetReq.collateralListingId) ||
      (r.propertyId === targetReq.collateralPropertyId && r.ownerId === borrower.userId && !r.ownerCompanyId)
  );
  const catalogProp = UK_PROPERTIES_CATALOG.find((p) => p.id === targetReq.collateralPropertyId);
  const fallbackVal = Math.max(
    100,
    Math.round(targetReq.collateralValueGBP || remDebt || catalogProp?.priceGBP || 1500)
  );

  let seizedListing: PropertyRentalListing;
  let nextRentals: PropertyRentalListing[];
  if (existingIdx >= 0) {
    const prev = rentals[existingIdx];
    seizedListing = {
      ...prev,
      ownerId: bank.id,
      ownerName: bank.name,
      ownerCompanyId: bank.id,
      ownerCompanyName: bank.name,
      forRent: false,
      forSale: false,
      salePriceGBP: prev.estimatedValueGBP || prev.salePriceGBP || fallbackVal,
      estimatedValueGBP: prev.estimatedValueGBP || fallbackVal,
      tenantId: null,
      tenantName: null,
      rentedAt: null,
      lastRentChargedAt: null,
      mortgagedLoanId: null,
      mortgagedBankId: null,
      mortgagedBankName: null,
      seizedFromUserId: borrower.userId,
      seizedFromName: borrower.politicalName,
      seizedAt: now,
      updatedAt: now,
    };
    nextRentals = rentals.map((r, i) => (i === existingIdx ? seizedListing : r));
  } else {
    seizedListing = {
      id: `${bank.id}__${targetReq.collateralPropertyId}`,
      propertyId: targetReq.collateralPropertyId,
      propertyName: targetReq.collateralPropertyName || catalogProp?.name || 'Imóvel Retomado',
      location: catalogProp?.location || 'Reino Unido',
      nation: catalogProp?.nation || bank.nation || 'england',
      tier: catalogProp?.tier || 'Residencial',
      estimatedValueGBP: fallbackVal,
      ownerId: bank.id,
      ownerName: bank.name,
      ownerCompanyId: bank.id,
      ownerCompanyName: bank.name,
      forRent: false,
      rentPriceGBP: Math.max(50, Math.round(fallbackVal * 0.05)),
      rentIntervalDays: 20,
      tenantId: null,
      tenantName: null,
      rentedAt: null,
      lastRentChargedAt: null,
      forSale: false,
      salePriceGBP: fallbackVal,
      mortgagedLoanId: null,
      mortgagedBankId: null,
      mortgagedBankName: null,
      seizedFromUserId: borrower.userId,
      seizedFromName: borrower.politicalName,
      seizedAt: now,
      updatedAt: now,
    };
    nextRentals = [seizedListing, ...rentals];
  }
  await setExtrasArray('propertyRentals', nextRentals);

  const updatedReq: BankLoanRequest = {
    ...targetReq,
    remainingDebtGBP: 0,
    loanLifecycleStatus: 'seized',
    collateralStatus: 'seized',
    seizedAt: now,
    seizedByName: me.politicalName,
  };
  const updatedBank: Company = {
    ...bank,
    loanRequests: requests.map((r) => (r.id === requestId ? updatedReq : r)),
    serviceLogs: [
      {
        id: genId('svc'),
        actorId: me.userId,
        actorName: me.politicalName,
        title: `Garantia executada (hipoteca): ${seizedListing.propertyName} retomado de ${borrower.politicalName}`,
        amountGBP: remDebt,
        createdAt: now,
      },
      ...(bank.serviceLogs || []),
    ].slice(0, 30),
    updatedAt: now,
  };
  const nextCompanies = list.map((c) => (c.id === bank.id ? updatedBank : c));
  await setExtrasArray('companies', nextCompanies);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: borrower.userId,
    fromName: borrower.politicalName,
    toId: bank.id,
    toName: bank.name,
    amountGBP: remDebt,
    category: 'property',
    description: `Execução automática de garantia imobiliária (${seizedListing.propertyName}) por inadimplência no empréstimo`,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTx);

  await pushNotificationDoc(
    borrower.userId,
    `Garantia Executada · ${bank.name}`,
    `Devido ao não pagamento do empréstimo no prazo estipulado, ${bank.name} executou a hipoteca e retomou a posse de "${seizedListing.propertyName}".`,
    'more'
  );

  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === updatedBorrower.userId ? updatedBorrower : c)),
    companies: nextCompanies,
    propertyRentals: nextRentals,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsCentralBankToggleBankLicense(
  bankId: string,
  licenseStatus: 'licensed' | 'suspended',
  notes?: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isGov = snap.world.centralBankGovernorId === me.userId;
  const isViceGov = snap.world.centralBankViceGovernorId === me.userId;
  if (!isGov && !isViceGov && !me.isRoyalty) {
    throw new Error('Apenas o Governador ou Vice-Governador do Banco da Inglaterra pode conceder ou suspender licenças bancárias.');
  }

  const list = await getExtrasArray<Company>('companies');
  const bank = list.find((c) => c.id === bankId);
  if (!bank) throw new Error('Banco não encontrado.');

  const updatedBank: Company = {
    ...bank,
    bankLicenseStatus: licenseStatus,
    bankAuditNotes: notes?.trim() || (licenseStatus === 'licensed' ? 'Licença bancária regular concedida pelo Banco da Inglaterra.' : 'Operações bancárias suspensas por determinação prudencial do Banco Central.'),
    bankAuditedAt: Date.now(),
    updatedAt: Date.now(),
  };

  const nextList = list.map((c) => (c.id === bankId ? updatedBank : c));
  await setExtrasArray('companies', nextList);

  if (bank.ownerId) {
    await pushNotificationDoc(
      bank.ownerId,
      `Banco da Inglaterra · Licença Bancária (${bank.name})`,
      `A licença bancária da sua instituição foi definida como ${licenseStatus === 'licensed' ? 'AUTORIZADA / REGULAR' : 'SUSPENSA'} pelo Banco Central.`,
      'more'
    );
  }

  return buildUpdatedSnapshot({
    companies: nextList,
  });
}

export async function fsCentralBankAuditCommercialBank(
  bankId: string,
  auditVerdict: 'regular' | 'reservations' | 'warning',
  notes: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isGov = snap.world.centralBankGovernorId === me.userId;
  const isViceGov = snap.world.centralBankViceGovernorId === me.userId;
  if (!isGov && !isViceGov && !me.isRoyalty) {
    throw new Error('Apenas a diretoria do Banco da Inglaterra pode emitir auditorias prudenciais de bancos.');
  }

  const list = await getExtrasArray<Company>('companies');
  const bank = list.find((c) => c.id === bankId);
  if (!bank) throw new Error('Banco não encontrado.');

  const verdictLabel =
    auditVerdict === 'regular'
      ? 'Conformidade e Liquidez Regulares'
      : auditVerdict === 'reservations'
      ? 'Ressalvas de Alavancagem e Reservas'
      : 'Alerta Grave de Risco de Liquidez';

  const finalNotes = `[${verdictLabel}] ${notes.trim()} (Auditado por ${me.politicalName} · Banco da Inglaterra)`;

  const updatedBank: Company = {
    ...bank,
    bankAuditNotes: finalNotes,
    bankAuditedAt: Date.now(),
    updatedAt: Date.now(),
  };

  const nextList = list.map((c) => (c.id === bankId ? updatedBank : c));
  await setExtrasArray('companies', nextList);

  return buildUpdatedSnapshot({
    companies: nextList,
  });
}

export async function fsRepostAgoraPost(postId: string, comment: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const orig = snap.posts?.find((p) => p.id === postId);
  if (!orig) throw new Error('Publicação original não encontrada.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const id = genId('post');
  const post: AgoraPost = {
    id,
    authorId: me.userId,
    authorName: me.politicalName,
    authorHandle: me.handle,
    authorParty: me.party,
    authorTitle: me.royalTitle || me.roleBadge,
    authorAvatar: me.avatar,
    authorAvatarUrl: me.avatarUrl,
    authorVerified: Boolean(me.verified || me.isRoyalty),
    repostOfId: orig.id,
    repostAuthorName: orig.journalName || orig.authorName,
    repostContent: orig.content,
    content: comment.trim().slice(0, 500) || `Republicando ${orig.authorName}`,
    tag: orig.tag,
    likesCount: 0,
    likedBy: [],
    comments: [],
    createdAt: Date.now(),
  };
  await firestoreMod.setDoc(firestoreMod.doc(db, 'posts', id), {
    ...post,
    createdAtMs: post.createdAt,
    createdAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({ posts: [post, ...(snap.posts || [])] });
}

export async function fsBoostAgoraPost(postId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.balanceGBP < 50) throw new Error('Saldo insuficiente (£50 para impulsionar).');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const boostedUntil = Date.now() + 1000 * 60 * 60 * 6;
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: me.balanceGBP - 50,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'posts', postId), { boostedUntil });
  return buildUpdatedSnapshot({
    currentUser: { ...me, balanceGBP: me.balanceGBP - 50 },
    posts: (snap.posts || []).map((p) => (p.id === postId ? { ...p, boostedUntil } : p)),
  });
}

export async function fsPinAgoraPost(postId: string): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextPin = me.pinnedPostId === postId ? '' : postId;
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    pinnedPostId: nextPin,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({ currentUser: { ...me, pinnedPostId: nextPin } });
}

export async function fsNominateSabatina(
  userId: string,
  organ: SabatinaEntry['organ'] = 'supremeCourt',
  companyId?: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (snap.world.pmUserId !== me.userId && !me.isRoyalty) {
    throw new Error('Apenas o(a) Primeiro-Ministro(a) ou a Família Real encaminham indicações para Sabatina.');
  }
  const target = snap.citizens?.find((c) => c.userId === userId);
  if (!target || target.isRoyalty) throw new Error('Candidato(a) inválido(a).');
  const requiresInd = organ === 'supremeCourt' || organ === 'electoralCommission' || organ === 'monetaryCommittee';
  if (requiresInd && target.party !== 'IND') {
    throw new Error('Cargos da Suprema Corte, Comissão Eleitoral e Banco Central exigem filiação Sem Partido (IND).');
  }
  const dipCheck = hasRequiredUniversityDiploma(target, organ);
  if (!dipCheck.ok) {
    throw new Error(
      `Exigência acadêmica não atendida: ${target.politicalName} precisa possuir ${dipCheck.requirementLabel} emitido por universidade britânica.`
    );
  }
  let companyName: string | undefined;
  if (organ === 'stateCompanyPresident') {
    const comps = ensurePublicUniversitiesInList(snap.companies || []);
    const comp = comps.find((c) => c.id === companyId && c.isStateOwned);
    if (!comp) throw new Error('Selecione uma empresa estatal válida.');
    companyName = comp.name;
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const sab: SabatinaEntry = {
    id: genId('sab'),
    userId: target.userId,
    nome: target.politicalName,
    party: target.party,
    organ,
    ...(companyId ? { companyId, companyName } : {}),
    nominatedBy: me.politicalName,
    yesVotes: 0,
    noVotes: 0,
    votedBy: [],
    status: 'pending',
    createdAt: Date.now(),
  };
  const sabatinas = [sab, ...(snap.world.sabatinas || [])];
  const world = { ...snap.world, sabatinas };
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world });
}

export async function fsVoteSabatina(sabId: string, approve: boolean): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Família Real não vota em Sabatinas Parlamentares.');
  const totalParl = (snap.world.commonsSeats || []).length + (snap.world.lordsSeats || []).length;
  if (totalParl > 0 && !isCommonsMember(snap.world, me.userId) && !isLordsMember(snap.world, me)) {
    throw new Error('Apenas membros do Parlamento (Comuns ou Lordes) votam em Sabatinas.');
  }
  const quorum = Math.max(1, Math.min(2, totalParl || 1));
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const world = { ...snap.world };
  let updatedCompanies: Company[] | undefined;

  for (let i = 0; i < (world.sabatinas || []).length; i++) {
    const s = world.sabatinas[i];
    if (s.id !== sabId || s.status !== 'pending' || s.votedBy.includes(me.userId)) continue;
    const yesVotes = s.yesVotes + (approve ? 1 : 0);
    const noVotes = s.noVotes + (approve ? 0 : 1);
    const status = yesVotes >= quorum ? ('approved' as const) : noVotes >= quorum ? ('rejected' as const) : s.status;
    if (status === 'approved') {
      const cit = snap.citizens?.find((c) => c.userId === s.userId);
      const seat: SeatHolder = {
        userId: s.userId,
        nome: s.nome,
        party: s.party,
        nation: cit?.nation || 'england',
        constituency: cit?.constituency,
        appointedDay: world.day,
      };
      if (s.organ === 'supremeCourt' && !world.supremeCourt.some((j) => j.userId === s.userId)) {
        world.supremeCourt = [...world.supremeCourt, seat];
        if (!world.supremeCourtPresidentId) {
          world.supremeCourtPresidentId = s.userId;
          world.supremeCourtPresidentName = s.nome;
        }
      } else if (s.organ === 'electoralCommission' && !(world.electoralCommission || []).some((j) => j.userId === s.userId)) {
        world.electoralCommission = [...(world.electoralCommission || []), seat];
      } else if (s.organ === 'monetaryCommittee' && !world.monetaryCommittee.some((j) => j.userId === s.userId)) {
        world.monetaryCommittee = [...world.monetaryCommittee, seat];
        if (!world.centralBankGovernorId) {
          world.centralBankGovernorId = s.userId;
          world.centralBankGovernorName = s.nome;
        }
      } else if (s.organ === 'cps' && !(world.cps || []).some((j) => j.userId === s.userId)) {
        world.cps = [...(world.cps || []), seat];
      } else if (s.organ === 'scotlandYard' && !(world.scotlandYard || []).some((j) => j.userId === s.userId)) {
        world.scotlandYard = [...(world.scotlandYard || []), seat];
      } else if (s.organ === 'auditOffice' && !(world.auditOffice || []).some((j) => j.userId === s.userId)) {
        world.auditOffice = [...(world.auditOffice || []), seat];
      } else if (s.organ === 'stateCompanyPresident' && s.companyId) {
        const rawComps = await getExtrasArray<Company>('companies');
        const comps = ensurePublicUniversitiesInList(rawComps);
        updatedCompanies = comps.map((c) =>
          c.id === s.companyId ? { ...c, presidentId: s.userId, presidentName: s.nome, updatedAt: Date.now() } : c
        );
        await setExtrasArray('companies', updatedCompanies);
      }
      if (world.organApplicants?.[s.organ]) {
        world.organApplicants = {
          ...world.organApplicants,
          [s.organ]: world.organApplicants[s.organ].filter((a) => a.userId !== s.userId),
        };
      }
    }
    world.sabatinas = world.sabatinas.map((x) =>
      x.id === sabId ? { ...x, yesVotes, noVotes, votedBy: [...x.votedBy, me.userId], status } : x
    );
  }
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world, ...(updatedCompanies ? { companies: updatedCompanies } : {}) });
}

export async function fsUpdateCompanyRecord(
  compId: string,
  updater: (c: Company, snap: GameSnapshot, me: Citizen) => { comp: Company; mePatch?: Partial<Citizen> }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const { comp, mePatch } = updater(list[idx], snap, me);
  const nextList = [...list];
  nextList[idx] = { ...comp, updatedAt: Date.now() };
  await setExtrasArray('companies', nextList);
  let nextMe = me;
  if (mePatch) {
    const { firestoreMod, db } = getActiveBundleOrThrow();
    nextMe = { ...me, ...mePatch };
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
      ...mePatch,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  }
  return buildUpdatedSnapshot({ companies: nextList, currentUser: nextMe });
}

// Coalition Negotiation (Hung Parliament)
export async function fsCoalitionPropose(toParty: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const hp = snap.world.hungParliament;
  if (!hp || hp.resolved) throw new Error('Não há negociação de coalizão ativa.');
  if (Date.now() > hp.deadlineAt) throw new Error('O prazo de 2 dias para formação de coalizão expirou.');
  if (me.party !== hp.leadingParty) throw new Error(`Apenas membros de ${hp.leadingParty} iniciam convites de coalizão.`);
  const nextHp = {
    ...hp,
    proposals: [
      ...hp.proposals,
      { id: genId('coal'), fromParty: hp.leadingParty, toParty, proposedByName: me.politicalName, status: 'pending' as const, createdAt: Date.now() },
    ],
  };
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { hungParliament: nextHp, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, hungParliament: nextHp } });
}

export async function fsCoalitionRespond(proposalId: string, accept: boolean): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const hp = snap.world.hungParliament;
  if (!hp || hp.resolved) throw new Error('Negociação encerrada.');
  const prop = hp.proposals.find((p) => p.id === proposalId && p.status === 'pending');
  if (!prop) throw new Error('Convite de coalizão não encontrado.');
  if (me.party !== prop.toParty) throw new Error(`Apenas filiados de ${prop.toParty} respondem a este convite.`);

  const nextCoalitionParties = accept ? Array.from(new Set([...hp.coalitionParties, prop.toParty])) : hp.coalitionParties;
  const totalSeats = (snap.world.commonsSeats || []).filter((s) => nextCoalitionParties.includes(s.party)).length;
  const resolved = accept && totalSeats >= hp.majorityNeeded;
  const nextHp = {
    ...hp,
    proposals: hp.proposals.map((p) => (p.id === proposalId ? { ...p, status: accept ? ('accepted' as const) : ('rejected' as const) } : p)),
    coalitionParties: nextCoalitionParties,
    resolved,
  };
  const world = { ...snap.world, hungParliament: nextHp };
  if (resolved) {
    const leadRec = world.parties?.[hp.leadingParty];
    const presCit = leadRec?.presidentId ? snap.citizens?.find((c) => c.userId === leadRec.presidentId) : undefined;
    const fallbackMp = (world.commonsSeats || []).find((s) => s.party === hp.leadingParty);
    const nomUid = presCit?.userId || fallbackMp?.userId || me.userId;
    const nomName = presCit?.politicalName || fallbackMp?.nome || me.politicalName;
    world.pmUserId = null;
    world.pmName = null;
    world.deputyPmUserId = null;
    world.deputyPmName = null;
    world.pmNomination = {
      status: 'awaiting_invite',
      userId: nomUid,
      nome: nomName,
      party: hp.leadingParty,
      reason: `Coalizão majoritária formada na Câmara dos Comuns (${nextCoalitionParties.join(' + ')}).`,
      majoritySeats: hp.leadingSeats,
      totalSeats: hp.totalSeats,
      invitedByCrown: false,
      nominatedAt: Date.now(),
    };
    for (const mon of (snap.citizens || []).filter((c) => c.isRoyalty)) {
      await pushNotificationDoc(
        mon.userId,
        'Coalizão Formada: Convide o(a) Primeiro-Ministro(a)',
        `A coalizão ${nextCoalitionParties.join(' + ')} alcançou maioria nos Comuns e indicou ${nomName} para receber o Convite Real.`,
        'powers'
      ).catch(() => {});
    }
    await pushNotificationDoc(
      nomUid,
      'Coalizão Majoritária Aprovada',
      'Você foi indicado(a) pela coalizão majoritária nos Comuns e aguarda o convite oficial de Sua Majestade para assumir como Primeiro-Ministro(a).',
      'powers'
    ).catch(() => {});
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { hungParliament: nextHp, pmNomination: world.pmNomination ?? null, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  if (resolved) {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
  }
  return buildUpdatedSnapshot({ world });
}

// Party System (Affiliation, Mesa Diretora, Alliances)
export async function fsPartyAffiliate(partyCode: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (isMonarchCitizen(me) || me.isRoyalty) {
    throw new Error('O Monarca permanece suprapartidário e não pode se filiar a legendas políticas.');
  }
  const targetParty = UK_PARTIES.find((p) => p.code === partyCode);
  if (!targetParty) throw new Error('Partido inválido.');

  if (targetParty.code !== 'IND') {
    const activeNotaryDocs = (await getExtrasArray<NotaryDocument>('notaryDocs')).filter(
      (d) => !isLegacyRemovedNotaryDoc(d)
    );
    if (!hasUnifiedIdentityDoc(me, activeNotaryDocs)) {
      throw new Error(
        'Para se filiar a um partido político, emita primeiro o Documento Oficial de Identidade e Registro Eleitoral no Cartório Real.'
      );
    }
  }

  if (
    targetParty.code !== 'IND' &&
    targetParty.scope === 'regional' &&
    targetParty.nationScope &&
    me.nation !== targetParty.nationScope
  ) {
    throw new Error(
      `A filiação ao ${targetParty.shortName} é restrita a residentes em ${getNation(targetParty.nationScope).name}.`
    );
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updated = { ...me, party: partyCode, updatedAt: Date.now() };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    party: partyCode,
    partido: partyCode,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  let nextWorld = snap.world;
  if (me.party !== partyCode && snap.world.parties) {
    let boardChanged = false;
    const nextParties = { ...snap.world.parties };
    for (const [pCode, pRec] of Object.entries(nextParties)) {
      if (
        pCode !== partyCode &&
        (pRec.presidentId === me.userId || pRec.vicePresidentId === me.userId || pRec.secretaryGeneralId === me.userId)
      ) {
        boardChanged = true;
        const nextPresId = pRec.presidentId === me.userId ? null : pRec.presidentId;
        const nextViceId = pRec.vicePresidentId === me.userId ? null : pRec.vicePresidentId;
        const nextSecId = pRec.secretaryGeneralId === me.userId ? null : pRec.secretaryGeneralId;
        nextParties[pCode] = {
          ...pRec,
          presidentId: nextPresId,
          presidentName: pRec.presidentId === me.userId ? null : pRec.presidentName,
          vicePresidentId: nextViceId,
          vicePresidentName: pRec.vicePresidentId === me.userId ? null : pRec.vicePresidentName,
          secretaryGeneralId: nextSecId,
          secretaryGeneralName: pRec.secretaryGeneralId === me.userId ? null : pRec.secretaryGeneralName,
          boardValid: Boolean(nextPresId && nextViceId && nextSecId),
        };
      }
    }
    if (boardChanged) {
      nextWorld = await savePartiesMap(snap.world, nextParties);
    }
  }
  const nextCitizens = (snap.citizens || []).map((c) => (c.userId === me.userId ? updated : c));
  nextWorld = syncAllLivePartiesOntoWorld(nextWorld, nextCitizens);
  if (me.party !== partyCode) {
    await firestoreMod
      .setDoc(
        firestoreMod.doc(db, 'cargos', 'westminster'),
        { ...buildCargosDocFromWorld(nextWorld), updatedAt: firestoreMod.serverTimestamp() },
        { merge: true }
      )
      .catch(() => {});
    await firestoreMod
      .setDoc(
        firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
        { ...buildMundoDocFromWorld(nextWorld), updatedAt: firestoreMod.serverTimestamp() },
        { merge: true }
      )
      .catch(() => {});
  }
  await updatePartyCounts(nextCitizens);
  return buildUpdatedSnapshot({ currentUser: updated, citizens: nextCitizens, world: nextWorld });
}

async function savePartiesMap(world: WorldState, parties: Record<string, PartyRecord>): Promise<WorldState> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { parties, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return { ...world, parties };
}

export async function fsPartyBoardResign(
  code: string,
  role: 'president' | 'vicePresident' | 'secretaryGeneral'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.party !== code) throw new Error('Apenas filiados do partido podem renunciar a cargos da Mesa.');
  const parties = { ...(snap.world.parties || {}) };
  const rec: PartyRecord = parties[code] || { code, alliances: [] };

  const idKey =
    role === 'president'
      ? 'presidentId'
      : role === 'vicePresident'
      ? 'vicePresidentId'
      : 'secretaryGeneralId';
  const nameKey =
    role === 'president'
      ? 'presidentName'
      : role === 'vicePresident'
      ? 'vicePresidentName'
      : 'secretaryGeneralName';

  if (rec[idKey] !== me.userId) {
    throw new Error('Você não ocupa este cargo na Mesa Diretora.');
  }

  const roleLabel =
    role === 'president'
      ? 'Presidente'
      : role === 'vicePresident'
      ? 'Vice-Presidente'
      : 'Secretário-Geral';

  const prevHistory = Array.isArray(rec.history) ? rec.history : [];
  const nextHistory = [
    {
      id: genId('phist'),
      type: 'resignation' as const,
      text: `${me.politicalName} renunciou formalmente ao cargo de ${roleLabel}. A cadeira ficou vaga na Mesa Diretora.`,
      actorId: me.userId,
      actorName: me.politicalName,
      createdAt: Date.now(),
    },
    ...prevHistory,
  ].slice(0, 50);

  const nextRec: PartyRecord = {
    ...rec,
    [idKey]: null,
    [nameKey]: null,
    history: nextHistory,
  };
  nextRec.boardValid = Boolean(
    nextRec.presidentId && nextRec.vicePresidentId && nextRec.secretaryGeneralId
  );
  parties[code] = nextRec;
  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

export async function fsPartyBoardOpen(
  code: string,
  durationMinutes: number,
  customEndsAt?: number
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.party !== code) throw new Error('Apenas filiados deste partido podem convocar eleição da Mesa Diretora.');
  const parties = { ...(snap.world.parties || {}) };
  const rec: PartyRecord = parties[code] || { code, alliances: [] };
  if (rec.boardElection?.status === 'open') {
    throw new Error('Já existe uma eleição da Mesa Diretora em andamento.');
  }
  const mins = Math.min(1440, Math.max(2, Math.round(durationMinutes || 15)));
  const now = Date.now();
  const endsAt = customEndsAt && customEndsAt > now + 60_000 ? customEndsAt : now + mins * 60 * 1000;
  parties[code] = {
    ...rec,
    boardElection: {
      id: genId('pboard'),
      status: 'open',
      openedById: me.userId,
      openedByName: me.politicalName,
      startedAt: now,
      endsAt,
      candidates: { president: [], vicePresident: [], secretaryGeneral: [] },
      votes: { president: {}, vicePresident: {}, secretaryGeneral: {} },
    },
  };
  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

export async function fsPartyBoardCandidate(
  code: string,
  role: 'president' | 'vicePresident' | 'secretaryGeneral'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.party !== code) throw new Error('Apenas filiados do partido disputam a Mesa Diretora.');
  const parties = { ...(snap.world.parties || {}) };
  const rec = parties[code];
  if (!rec?.boardElection || rec.boardElection.status !== 'open') throw new Error('Nenhuma eleição partidária aberta.');
  const list = rec.boardElection.candidates[role] || [];
  if (list.some((c) => c.userId === me.userId)) return buildUpdatedSnapshot({});
  parties[code] = {
    ...rec,
    boardElection: {
      ...rec.boardElection,
      candidates: {
        ...rec.boardElection.candidates,
        [role]: [...list, { userId: me.userId, nome: me.politicalName }],
      },
    },
  };
  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

export async function fsPartyBoardVote(
  code: string,
  role: 'president' | 'vicePresident' | 'secretaryGeneral',
  candidateId: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.party !== code) throw new Error('Apenas filiados deste partido podem votar.');
  const parties = { ...(snap.world.parties || {}) };
  const rec = parties[code];
  if (!rec?.boardElection || rec.boardElection.status !== 'open') throw new Error('Eleição partidária fechada.');
  parties[code] = {
    ...rec,
    boardElection: {
      ...rec.boardElection,
      votes: {
        ...rec.boardElection.votes,
        [role]: { ...(rec.boardElection.votes[role] || {}), [me.userId]: candidateId },
      },
    },
  };
  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

export async function fsPartyBoardClose(code: string): Promise<GameSnapshot> {
  const { snap } = requireSnapshotAndMe();
  const parties = { ...(snap.world.parties || {}) };
  const rec = parties[code];
  if (!rec?.boardElection || rec.boardElection.status !== 'open') throw new Error('Eleição partidária não encontrada.');
  const pick = (role: 'president' | 'vicePresident' | 'secretaryGeneral') => {
    const cands = rec.boardElection!.candidates[role] || [];
    if (!cands.length) return undefined;
    const tally: Record<string, number> = {};
    Object.values(rec.boardElection!.votes[role] || {}).forEach((cid) => {
      tally[cid] = (tally[cid] || 0) + 1;
    });
    return [...cands].sort((a, b) => (tally[b.userId] || 0) - (tally[a.userId] || 0))[0];
  };
  const wPres = pick('president');
  const wVice = pick('vicePresident');
  const wSec = pick('secretaryGeneral');

  const memberIds = new Set((snap.citizens || []).filter((c) => c.party === code).map((c) => c.userId));
  const keepIfActive = (uid?: string | null, name?: string | null) =>
    uid && memberIds.has(uid) ? { id: uid, name: name || null } : { id: null, name: null };

  const presKeep = keepIfActive(rec.presidentId, rec.presidentName);
  const viceKeep = keepIfActive(rec.vicePresidentId, rec.vicePresidentName);
  const secKeep = keepIfActive(rec.secretaryGeneralId, rec.secretaryGeneralName);

  const nextPresId = wPres ? wPres.userId : presKeep.id;
  const nextPresName = wPres ? wPres.nome : presKeep.name;
  const nextViceId = wVice ? wVice.userId : viceKeep.id;
  const nextViceName = wVice ? wVice.nome : viceKeep.name;
  const nextSecId = wSec ? wSec.userId : secKeep.id;
  const nextSecName = wSec ? wSec.nome : secKeep.name;

  parties[code] = {
    ...rec,
    presidentId: nextPresId,
    presidentName: nextPresName,
    vicePresidentId: nextViceId,
    vicePresidentName: nextViceName,
    secretaryGeneralId: nextSecId,
    secretaryGeneralName: nextSecName,
    boardValid: Boolean(nextPresId && nextViceId && nextSecId),
    boardElection: {
      ...rec.boardElection,
      status: 'closed',
      winners: {
        presidentId: nextPresId || '',
        presidentName: nextPresName || '',
        vicePresidentId: nextViceId || '',
        vicePresidentName: nextViceName || '',
        secretaryGeneralId: nextSecId || '',
        secretaryGeneralName: nextSecName || '',
      },
    },
  };
  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

export async function fsPartyAllianceAction(
  code: string,
  targetPartyCode: string,
  action: 'propose' | 'accept' | 'reject' | 'cancel' | 'end'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.party !== code) throw new Error('Apenas filiados do partido podem gerenciar alianças.');
  if (code === targetPartyCode || targetPartyCode === 'IND' || !UK_PARTIES.some((p) => p.code === targetPartyCode)) {
    throw new Error('Partido de destino inválido para coligação.');
  }

  const parties = { ...(snap.world.parties || {}) };
  const rec: PartyRecord = parties[code] || { code, alliances: [] };
  const targetRec: PartyRecord = parties[targetPartyCode] || { code: targetPartyCode, alliances: [] };

  const hasBoardComplete = Boolean(
    rec.boardValid && rec.presidentId && rec.vicePresidentId && rec.secretaryGeneralId
  );
  const isOfficer =
    rec.presidentId === me.userId ||
    rec.vicePresidentId === me.userId ||
    rec.secretaryGeneralId === me.userId;

  if (hasBoardComplete && !isOfficer) {
    throw new Error('Enquanto a Mesa Diretora estiver completa, apenas seus integrantes firmam ou encerram alianças.');
  }

  const myAlliances = [...(rec.alliances || [])];
  const myPending = [...(rec.pendingAlliances || [])];
  const myReceived = [...(rec.receivedAlliances || [])];
  const targetAlliances = [...(targetRec.alliances || [])];
  const targetPending = [...(targetRec.pendingAlliances || [])];
  const targetReceived = [...(targetRec.receivedAlliances || [])];

  if (action === 'propose') {
    if (myAlliances.includes(targetPartyCode)) {
      throw new Error('Estes partidos já possuem aliança ativa.');
    }
    // Se o outro partido já enviou proposta, aceita automaticamente formando aliança
    if (myReceived.includes(targetPartyCode) || targetPending.includes(code)) {
      parties[code] = {
        ...rec,
        alliances: Array.from(new Set([...myAlliances, targetPartyCode])),
        pendingAlliances: myPending.filter((x) => x !== targetPartyCode),
        receivedAlliances: myReceived.filter((x) => x !== targetPartyCode),
      };
      parties[targetPartyCode] = {
        ...targetRec,
        alliances: Array.from(new Set([...targetAlliances, code])),
        pendingAlliances: targetPending.filter((x) => x !== code),
        receivedAlliances: targetReceived.filter((x) => x !== code),
      };
    } else {
      parties[code] = {
        ...rec,
        pendingAlliances: Array.from(new Set([...myPending, targetPartyCode])),
      };
      parties[targetPartyCode] = {
        ...targetRec,
        receivedAlliances: Array.from(new Set([...targetReceived, code])),
      };
    }
  } else if (action === 'accept') {
    parties[code] = {
      ...rec,
      alliances: Array.from(new Set([...myAlliances, targetPartyCode])),
      receivedAlliances: myReceived.filter((x) => x !== targetPartyCode),
      pendingAlliances: myPending.filter((x) => x !== targetPartyCode),
    };
    parties[targetPartyCode] = {
      ...targetRec,
      alliances: Array.from(new Set([...targetAlliances, code])),
      pendingAlliances: targetPending.filter((x) => x !== code),
      receivedAlliances: targetReceived.filter((x) => x !== code),
    };
  } else if (action === 'reject' || action === 'cancel') {
    parties[code] = {
      ...rec,
      receivedAlliances: myReceived.filter((x) => x !== targetPartyCode),
      pendingAlliances: myPending.filter((x) => x !== targetPartyCode),
    };
    parties[targetPartyCode] = {
      ...targetRec,
      pendingAlliances: targetPending.filter((x) => x !== code),
      receivedAlliances: targetReceived.filter((x) => x !== code),
    };
  } else if (action === 'end') {
    parties[code] = {
      ...rec,
      alliances: myAlliances.filter((x) => x !== targetPartyCode),
    };
    parties[targetPartyCode] = {
      ...targetRec,
      alliances: targetAlliances.filter((x) => x !== code),
    };
  }

  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

export async function fsPartyAlliance(code: string, targetPartyCode: string): Promise<GameSnapshot> {
  const { snap } = requireSnapshotAndMe();
  const rec: PartyRecord = snap.world.parties?.[code] || { code, alliances: [] };
  const has = rec.alliances.includes(targetPartyCode);
  return fsPartyAllianceAction(code, targetPartyCode, has ? 'end' : 'propose');
}

function assertPartyOfficer(rec: PartyRecord, me: Citizen, partyCode: string) {
  if (me.party !== partyCode) {
    throw new Error('Apenas membros da direção deste partido podem configurar a estratégia eleitoral.');
  }
  const isOfficer =
    rec.presidentId === me.userId ||
    rec.vicePresidentId === me.userId ||
    rec.secretaryGeneralId === me.userId;
  if (!isOfficer) {
    throw new Error(
      'Exclusivo para a Mesa Diretora do partido (Presidente, Vice-Presidente e Secretário-Geral).'
    );
  }
}

export async function fsSetPartyVoteSplit(
  partyCode: string,
  electionId: string,
  houseId: ElectionContestedHouseId,
  memberUserId: string,
  candidateUserId: string | null
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const parties = { ...(snap.world.parties || {}) };
  const rec: PartyRecord = parties[partyCode] || { code: partyCode, alliances: [] };
  assertPartyOfficer(rec, me, partyCode);

  const prevSplits = { ...(rec.voteSplits || {}) };
  const elecSplits = { ...(prevSplits[electionId] || {}) };
  const houseSplits = { ...(elecSplits[houseId] || {}) };

  if (!candidateUserId) {
    delete houseSplits[memberUserId];
  } else {
    houseSplits[memberUserId] = candidateUserId;
  }

  elecSplits[houseId] = houseSplits;
  prevSplits[electionId] = elecSplits;

  parties[partyCode] = {
    ...rec,
    voteSplits: prevSplits,
  };

  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

export async function fsSetPartyVoteSplitBatch(
  partyCode: string,
  electionId: string,
  houseId: ElectionContestedHouseId,
  memberUserIds: string[],
  candidateUserId: string | null,
  candidateName?: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const uniqueIds = Array.from(new Set(memberUserIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    throw new Error('Selecione ao menos um filiado para aplicar a divisão estratégica.');
  }

  const parties = { ...(snap.world.parties || {}) };
  const rec: PartyRecord = parties[partyCode] || { code: partyCode, alliances: [] };
  assertPartyOfficer(rec, me, partyCode);

  const prevSplits = { ...(rec.voteSplits || {}) };
  const elecSplits = { ...(prevSplits[electionId] || {}) };
  const houseSplits = { ...(elecSplits[houseId] || {}) };

  uniqueIds.forEach((uid) => {
    if (!candidateUserId) {
      delete houseSplits[uid];
    } else {
      houseSplits[uid] = candidateUserId;
    }
  });

  elecSplits[houseId] = houseSplits;
  prevSplits[electionId] = elecSplits;

  const prevHistory = Array.isArray(rec.history) ? rec.history : [];
  const logText = candidateUserId
    ? `${me.politicalName} direcionou ${uniqueIds.length} filiado(s) para ${candidateName || 'candidato do partido'} (estratégia eleitoral).`
    : `${me.politicalName} liberou ${uniqueIds.length} filiado(s) para escolha livre na cédula.`;

  parties[partyCode] = {
    ...rec,
    voteSplits: prevSplits,
    history: [
      {
        id: genId('phist'),
        type: 'vote_split' as const,
        text: logText,
        actorId: me.userId,
        actorName: me.politicalName,
        createdAt: Date.now(),
      },
      ...prevHistory,
    ].slice(0, 50),
  };

  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

export async function fsSetPartyEndorsement(
  partyCode: string,
  electionId: string,
  houseId: ElectionContestedHouseId,
  endorsement: { partyCode: string; candidateUserId?: string; candidateName?: string } | null
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const parties = { ...(snap.world.parties || {}) };
  const rec: PartyRecord = parties[partyCode] || { code: partyCode, alliances: [] };
  assertPartyOfficer(rec, me, partyCode);

  const prevEndorsements = { ...(rec.officialEndorsements || {}) };
  const elecEndorsements = { ...(prevEndorsements[electionId] || {}) };

  if (!endorsement || !endorsement.partyCode) {
    delete elecEndorsements[houseId];
  } else {
    const clean: PartyEndorsement = {
      partyCode: endorsement.partyCode,
      updatedAt: Date.now(),
      updatedByName: me.politicalName,
      ...(endorsement.candidateUserId ? { candidateUserId: endorsement.candidateUserId } : {}),
      ...(endorsement.candidateName ? { candidateName: endorsement.candidateName } : {}),
    };
    elecEndorsements[houseId] = clean;
  }

  prevEndorsements[electionId] = elecEndorsements;
  parties[partyCode] = {
    ...rec,
    officialEndorsements: prevEndorsements,
  };

  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

// Mandate Government Budget & Manual Treasury Payroll
export async function fsProposeBudget(payload: {
  title?: string;
  summary?: string;
  taxRatePct?: number;
  educationGBP: number;
  justiceSecurityGBP: number;
  tradeTechGBP: number;
  devolvedTransfersGBP: number;
  publicDebtServiceGBP: number;
  officeSalariesGBP?: Record<string, number>;
  stateCompanyTransfersGBP?: Record<string, number>;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  reviseBudgetId?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const treasuryMinId = snap.world.cabinet?.treasury?.userId;
  if (me.isRoyalty || (snap.world.pmUserId !== me.userId && treasuryMinId !== me.userId)) {
    throw new Error('Apenas o(a) titular do Tesouro de Sua Majestade ou o(a) Primeiro-Ministro(a) apresenta o Orçamento.');
  }
  const salariesSum = Object.values(payload.officeSalariesGBP || {}).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
  const stateTransfersSum = Object.values(payload.stateCompanyTransfersGBP || {}).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
  const totalGBP =
    payload.educationGBP +
    payload.justiceSecurityGBP +
    payload.tradeTechGBP +
    payload.devolvedTransfersGBP +
    payload.publicDebtServiceGBP +
    salariesSum +
    stateTransfersSum;
  const parsedTax = parseFlexibleDecimal(payload.taxRatePct ?? 20);
  const safeTaxRate = Number.isFinite(parsedTax)
    ? Math.min(80, Math.max(1, Math.round(parsedTax * 100) / 100))
    : 20;
  const att = cleanAttachmentInput(payload);
  const budgets: GovernmentBudget[] = [...(snap.world.budgets || [])];
  const existingIdx = payload.reviseBudgetId ? budgets.findIndex((b) => b.id === payload.reviseBudgetId && b.status === 'rejected') : -1;
  if (existingIdx >= 0) {
    budgets[existingIdx] = {
      ...budgets[existingIdx],
      title: payload.title || budgets[existingIdx].title,
      summary: payload.summary || budgets[existingIdx].summary,
      taxRatePct: payload.taxRatePct !== undefined ? safeTaxRate : (budgets[existingIdx].taxRatePct ?? 20),
      totalGBP,
      allocations: {
        educationGBP: payload.educationGBP,
        justiceSecurityGBP: payload.justiceSecurityGBP,
        tradeTechGBP: payload.tradeTechGBP,
        devolvedTransfersGBP: payload.devolvedTransfersGBP,
        publicDebtServiceGBP: payload.publicDebtServiceGBP,
      },
      officeSalariesGBP: payload.officeSalariesGBP || budgets[existingIdx].officeSalariesGBP || {},
      stateCompanyTransfersGBP: payload.stateCompanyTransfersGBP || budgets[existingIdx].stateCompanyTransfersGBP || {},
      ...att,
      status: 'voting',
      yesVotes: 0,
      noVotes: 0,
      votedBy: [],
      revision: budgets[existingIdx].revision + 1,
      updatedAt: Date.now(),
    };
  } else {
    budgets.unshift({
      id: genId('bud'),
      cycle: snap.world.cycle,
      title: (payload.title || `Orçamento do Mandato · ${formatRealAccessShortDate()}`).slice(0, 120),
      summary: (payload.summary || 'Diretrizes fiscais, salários públicos e repasses às estatais.').slice(0, 500),
      taxRatePct: safeTaxRate,
      totalGBP,
      allocations: {
        educationGBP: payload.educationGBP,
        justiceSecurityGBP: payload.justiceSecurityGBP,
        tradeTechGBP: payload.tradeTechGBP,
        devolvedTransfersGBP: payload.devolvedTransfersGBP,
        publicDebtServiceGBP: payload.publicDebtServiceGBP,
      },
      officeSalariesGBP: payload.officeSalariesGBP || {},
      stateCompanyTransfersGBP: payload.stateCompanyTransfersGBP || {},
      ...att,
      authorId: me.userId,
      authorName: me.politicalName,
      status: 'voting',
      yesVotes: 0,
      noVotes: 0,
      votedBy: [],
      revision: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { budgets, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, budgets } });
}

export async function fsVoteBudget(budgetId: string, approve: boolean): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Família Real não vota no Orçamento.');
  if ((snap.world.commonsSeats || []).length > 0 && !isCommonsMember(snap.world, me.userId)) {
    throw new Error('Apenas Deputados da Câmara dos Comuns votam o Orçamento do Governo.');
  }
  const quorum = Math.max(1, Math.floor(((snap.world.commonsSeats || []).length || 1) / 2) + 1);
  const budgets = (snap.world.budgets || []).map((b) => {
    if (b.id !== budgetId || b.status !== 'voting' || b.votedBy.includes(me.userId)) return b;
    const yesVotes = b.yesVotes + (approve ? 1 : 0);
    const noVotes = b.noVotes + (approve ? 0 : 1);
    const status = yesVotes >= quorum ? ('approved' as const) : noVotes >= quorum ? ('rejected' as const) : ('voting' as const);
    return { ...b, yesVotes, noVotes, votedBy: [...b.votedBy, me.userId], status, updatedAt: Date.now() };
  });
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { budgets, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, budgets } });
}

export async function fsPayBudgetPayroll(budgetId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (snap.world.cabinet?.treasury?.userId !== me.userId) {
    throw new Error('Somente o(a) titular do Tesouro de Sua Majestade pode efetuar o pagamento manual da folha e repasses.');
  }
  const w = snap.world;
  const budget = (w.budgets || []).find((b) => b.id === budgetId);
  if (!budget || budget.status !== 'approved') {
    throw new Error('O Orçamento precisa estar aprovado pela Câmara dos Comuns antes do pagamento.');
  }
  if (budget.payrollPaidAt) {
    throw new Error('A folha salarial e os repasses deste Orçamento já foram pagos.');
  }

  const salMap = budget.officeSalariesGBP || {};
  const payouts = new Map<string, { amount: number; label: string }>();
  const addPay = (uid: string | null | undefined, amt: number, label: string) => {
    if (!uid || amt <= 0) return;
    const prev = payouts.get(uid);
    payouts.set(uid, { amount: (prev?.amount || 0) + amt, label: prev ? `${prev.label}, ${label}` : label });
  };

  addPay(w.pmUserId, salMap.pm || 0, 'Primeiro-Ministro(a)');
  addPay(w.speakerCommonsUserId, salMap.speakerCommons || 0, 'Presidência dos Comuns');
  addPay(w.lordSpeakerUserId, salMap.lordSpeaker || 0, 'Presidência dos Lordes');
  addPay(w.supremeCourtPresidentId, salMap.supremeCourt || 0, 'Presidência da Suprema Corte');
  addPay(w.centralBankGovernorId, salMap.centralBank || 0, 'Presidência do Banco Central');
  for (const m of Object.values(w.cabinet || {})) addPay(m.userId, salMap.ministers || 0, 'Secretaria de Estado');
  for (const s of w.commonsSeats || []) addPay(s.userId, salMap.commons || 0, 'Câmara dos Comuns');
  for (const s of w.lordsSeats || []) addPay(s.userId, salMap.lords || 0, 'Casa dos Lordes');
  for (const s of w.supremeCourt || []) {
    if (s.userId !== w.supremeCourtPresidentId) addPay(s.userId, salMap.supremeCourt || 0, 'Suprema Corte');
  }
  for (const s of w.electoralCommission || []) addPay(s.userId, salMap.electoralCommission || 0, 'Comissão Eleitoral');
  for (const s of w.cps || []) addPay(s.userId, salMap.cps || 0, 'Promotoria');
  for (const s of w.scotlandYard || []) addPay(s.userId, salMap.scotlandYard || 0, 'Polícia Metropolitana');

  const compTransfers = budget.stateCompanyTransfersGBP || {};
  const companies = await getExtrasArray<Company>('companies');
  let totalSpent = 0;
  for (const v of payouts.values()) totalSpent += v.amount;
  for (const comp of companies) {
    if (comp.isStateOwned && (compTransfers[comp.id] || 0) > 0) {
      totalSpent += compTransfers[comp.id];
    }
  }
  if (w.treasuryBalance < totalSpent) {
    throw new Error('Saldo insuficiente no Tesouro Real para liquidar a folha e repasses.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const txList = await getExtrasArray<BankTransaction>('transactions');
  const nextCitizens = [...(snap.citizens || [])];
  const taxCfg = getTaxRates(w.taxRates);
  let totalIrWithheld = 0;
  let totalNiWithheld = 0;

  for (const [uid, info] of payouts.entries()) {
    const idx = nextCitizens.findIndex((c) => c.userId === uid);
    if (idx === -1) continue;
    const cit = nextCitizens[idx];
    const irAmt = Math.round(((info.amount * taxCfg.incomeTaxPct) / 100) * 100) / 100;
    const niAmt = Math.round(((info.amount * taxCfg.nationalInsurancePct) / 100) * 100) / 100;
    const netAmt = Math.max(0, Math.round((info.amount - irAmt - niAmt) * 100) / 100);
    totalIrWithheld += irAmt;
    totalNiWithheld += niAmt;

    nextCitizens[idx] = { ...cit, balanceGBP: cit.balanceGBP + netAmt };
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', uid), {
      balanceGBP: cit.balanceGBP + netAmt,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    txList.unshift({
      id: genId('tx'),
      fromId: 'treasury',
      fromName: 'Tesouro do Reino Unido',
      toId: uid,
      toName: cit.politicalName,
      amountGBP: netAmt,
      category: 'salary',
      description: `Folha Orçamentária líquida (${info.label}) · Bruto ${formatGBP(info.amount)}`,
      claimed: true,
      createdAt: Date.now(),
    });
    if (irAmt > 0) {
      txList.unshift({
        id: genId('tx'),
        fromId: uid,
        fromName: cit.politicalName,
        toId: 'treasury',
        toName: 'Receita Real · Tesouro',
        amountGBP: irAmt,
        category: 'tax',
        description: `Imposto de Renda (${taxCfg.incomeTaxPct}%) retido na folha · ${info.label}`,
        claimed: true,
        createdAt: Date.now(),
      });
    }
    if (niAmt > 0) {
      txList.unshift({
        id: genId('tx'),
        fromId: uid,
        fromName: cit.politicalName,
        toId: 'treasury',
        toName: 'Receita Real · Seguro Nacional',
        amountGBP: niAmt,
        category: 'tax',
        description: `Seguro Nacional (${taxCfg.nationalInsurancePct}%) retido na folha · ${info.label}`,
        claimed: true,
        createdAt: Date.now(),
      });
    }
  }

  const nextCompanies = companies.map((comp) => {
    const rep = comp.isStateOwned ? compTransfers[comp.id] || 0 : 0;
    if (rep <= 0) return comp;
    txList.unshift({
      id: genId('tx'),
      fromId: 'treasury',
      fromName: 'Tesouro do Reino Unido',
      toId: comp.id,
      toName: comp.name,
      amountGBP: rep,
      category: 'company',
      description: `Repasse Orçamentário à Estatal (${budget.title})`,
      claimed: true,
      createdAt: Date.now(),
    });
    return { ...comp, cashGBP: (comp.cashGBP || 0) + rep, capitalGBP: comp.capitalGBP + rep, updatedAt: Date.now() };
  });

  const nextBudgets = (w.budgets || []).map((b) =>
    b.id === budgetId ? { ...b, payrollPaidAt: Date.now(), payrollPaidByName: me.politicalName } : b
  );
  const totalWithheld = Math.round((totalIrWithheld + totalNiWithheld) * 100) / 100;
  const nextTreasury = Math.round((w.treasuryBalance - totalSpent + totalWithheld) * 100) / 100;
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { budgets: nextBudgets, treasuryBalance: nextTreasury, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await setExtrasArray('companies', nextCompanies);
  await setExtrasArray('transactions', txList.slice(0, 120));
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Folha & Repasses Executados: ${budget.title}`,
    body: `${me.politicalName} (Tesouro de Sua Majestade) liquidou £${totalSpent.toLocaleString('pt-BR')} em salários e repasses, com retenção automática de £${totalIrWithheld.toLocaleString('pt-BR')} (IR) e £${totalNiWithheld.toLocaleString('pt-BR')} (Seguro Nacional) para o Tesouro.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });

  return buildUpdatedSnapshot({
    world: { ...w, budgets: nextBudgets, treasuryBalance: nextTreasury },
    citizens: nextCitizens,
    currentUser: nextCitizens.find((c) => c.userId === me.userId) || me,
    companies: nextCompanies,
    transactions: txList.slice(0, 120),
    treasuryTransactions: txList
      .filter((t) => t.fromId === 'treasury' || t.toId === 'treasury' || t.category === 'tax')
      .slice(0, 30),
  });
}

// Public & Private Universities Management, Courses, Grading & Diplomas
export async function fsUpdateUniversitySettings(
  compId: string,
  payload: {
    universityEnrollmentFeeGBP?: number;
    defaultCourseFeeGBP?: number;
    regulationMinuta?: string;
  }
): Promise<GameSnapshot> {
  return fsUpdateCompanyRecord(compId, (c, snap, me) => {
    if (c.sector !== 'education' || !isUniversityExecutive(c, snap.world, me)) {
      throw new Error('Apenas o Dono, Reitor (Vice-Chanceler) ou Educação pode editar taxas e regulamento da universidade.');
    }
    const nextEnrollmentFee =
      typeof payload.universityEnrollmentFeeGBP === 'number'
        ? Math.min(5000, Math.max(0, Math.round(payload.universityEnrollmentFeeGBP)))
        : (c.universityEnrollmentFeeGBP ?? 50);
    const nextCourseFee =
      typeof payload.defaultCourseFeeGBP === 'number'
        ? Math.min(5000, Math.max(0, Math.round(payload.defaultCourseFeeGBP)))
        : (c.defaultCourseFeeGBP ?? 150);
    const nextMinuta =
      typeof payload.regulationMinuta === 'string'
        ? payload.regulationMinuta.trim().slice(0, 2000)
        : c.regulationMinuta;
    return {
      comp: {
        ...c,
        universityEnrollmentFeeGBP: nextEnrollmentFee,
        defaultCourseFeeGBP: nextCourseFee,
        regulationMinuta: nextMinuta,
        regulationUpdatedAt: Date.now(),
        regulationUpdatedBy: me.politicalName,
      },
    };
  });
}

export async function fsAppointUniversityStaff(
  compId: string,
  targetUserId: string,
  role: 'reitor' | 'exonerar_reitor' | 'professor' | 'remover',
  salaryGBP = 0
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const idx = list.findIndex((c) => c.id === compId && c.sector === 'education');
  if (idx === -1) throw new Error('Universidade não encontrada.');
  const comp = list[idx];

  if (role === 'exonerar_reitor') {
    if (!canAppointUniversityRector(comp, snap.world, me)) {
      throw new Error('Apenas o Primeiro-Ministro, Ministro da Educação ou Administrador pode exonerar o(a) Reitor(a) desta universidade.');
    }
    const previousRectorId = comp.presidentId;
    const updated: Company = {
      ...comp,
      presidentId: null,
      presidentName: null,
      updatedAt: Date.now(),
    };
    const nextList = [...list];
    nextList[idx] = updated;
    await setExtrasArray('companies', nextList);
    if (previousRectorId) {
      await pushNotificationDoc(
        previousRectorId,
        'Exoneração da Reitoria',
        `${me.politicalName} exonerou você do cargo de Reitor(a) de ${comp.name}.`,
        'more'
      );
    }
    return buildUpdatedSnapshot({ companies: nextList });
  }

  if (role === 'reitor') {
    if (!canAppointUniversityRector(comp, snap.world, me)) {
      throw new Error('Sem autorização para nomear o(a) Reitor(a) / Vice-Chanceler desta universidade.');
    }
    const target = snap.citizens?.find((c) => c.userId === targetUserId && (!c.isRoyalty || me.isRoyalty));
    if (!target) throw new Error('Cidadão inválido para o cargo de Reitor(a).');
    const updated: Company = {
      ...comp,
      presidentId: target.userId,
      presidentName: target.politicalName,
      updatedAt: Date.now(),
    };
    const nextList = [...list];
    nextList[idx] = updated;
    await setExtrasArray('companies', nextList);
    await pushNotificationDoc(
      target.userId,
      'Nomeação como Reitor(a) (Vice-Chanceler)',
      `${me.politicalName} nomeou você para a Reitoria de ${comp.name}.`,
      'more'
    );
    return buildUpdatedSnapshot({ companies: nextList });
  }

  if (!isUniversityExecutive(comp, snap.world, me)) {
    throw new Error('Apenas o Dono ou Reitor(a) (Vice-Chanceler) nomeia ou remove professores.');
  }

  const currentEmps = comp.employees || [];
  let nextEmps = [...currentEmps];
  if (role === 'remover') {
    nextEmps = nextEmps.filter((e) => e.userId !== targetUserId);
  } else {
    const target = snap.citizens?.find((c) => c.userId === targetUserId && !c.isRoyalty);
    if (!target) throw new Error('Cidadão inválido para nomeação docente.');
    const safeSalary = Math.min(2000, Math.max(0, Math.round(Number(salaryGBP) || 0)));
    const empIdx = nextEmps.findIndex((e) => e.userId === target.userId);
    const entry = {
      userId: target.userId,
      nome: target.politicalName,
      role: 'Professor(a)',
      salaryGBP: safeSalary,
    };
    if (empIdx >= 0) nextEmps[empIdx] = entry;
    else nextEmps.push(entry);
    await pushNotificationDoc(
      target.userId,
      'Nomeação como Professor(a)',
      `Você foi nomeado(a) Professor(a) em ${comp.name} por ${me.politicalName}.`,
      'more'
    );
  }

  const nextList = [...list];
  nextList[idx] = { ...comp, employees: nextEmps, updatedAt: Date.now() };
  await setExtrasArray('companies', nextList);
  return buildUpdatedSnapshot({ companies: nextList });
}

export async function fsCreateUniversityCourse(
  compId: string,
  payload: {
    title: string;
    area?: UniversityDiscipline;
    durationHours?: number;
    durationLabel?: string;
    enrollmentFeeGBP?: number;
    tuitionFeeGBP?: number;
    costGBP?: number;
    endsAt?: number;
    bonusPopularity?: number;
  }
): Promise<GameSnapshot> {
  return fsUpdateCompanyRecord(compId, (c, snap, me) => {
    const isStaff = isUniversityProfessorOrExecutive(c, snap.world, me);
    if (!isStaff || c.sector !== 'education' || !c.authorized) {
      throw new Error('Apenas Dono, Reitor (Vice-Chanceler) ou Professor nomeado desta universidade cria cursos.');
    }
    const cleanTitle = payload.title.trim().slice(0, 100);
    if (cleanTitle.length < 3) throw new Error('Informe o nome do curso.');
    const durationHours = Math.min(720, Math.max(1, Math.round(payload.durationHours || 24)));
    const tuitionFeeGBP = Math.min(
      5000,
      Math.max(0, Math.round(payload.tuitionFeeGBP ?? payload.costGBP ?? c.defaultCourseFeeGBP ?? 150))
    );
    const enrollmentFeeGBP = Math.min(5000, Math.max(0, Math.round(payload.enrollmentFeeGBP ?? 0)));
    const endsAt =
      payload.endsAt && Number.isFinite(payload.endsAt) && payload.endsAt > Date.now()
        ? payload.endsAt
        : Date.now() + durationHours * 3600 * 1000;
    const durationLabel = (payload.durationLabel || `${durationHours} horas`).slice(0, 48);
    const validAreas: UniversityDiscipline[] = [
      'direito',
      'economia',
      'ciencias_politicas',
      'administracao',
      'financas',
      'comunicacao',
      'geral',
    ];
    const area: UniversityDiscipline = payload.area && validAreas.includes(payload.area) ? payload.area : 'geral';

    const course = {
      id: genId('crs'),
      title: cleanTitle,
      area,
      durationHours,
      durationLabel,
      enrollmentFeeGBP,
      tuitionFeeGBP,
      costGBP: tuitionFeeGBP,
      bonusPopularity: Math.min(40, Math.max(5, Math.round(payload.bonusPopularity || 20))),
      createdById: me.userId,
      createdByName: me.politicalName,
      enrolledUserIds: [],
      studentGrades: {},
      endsAt,
      finalized: false,
      createdAt: Date.now(),
    };
    return { comp: { ...c, courses: [course, ...(c.courses || [])] } };
  });
}

export async function fsEnrollUniversityCourse(compId: string, courseId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const idx = list.findIndex((c) => c.id === compId && c.sector === 'education');
  if (idx === -1) throw new Error('Universidade não encontrada.');
  const c = list[idx];
  const course = (c.courses || []).find((cr) => cr.id === courseId);
  if (!course) throw new Error('Curso não encontrado.');
  if (course.finalized) throw new Error('Turma já encerrada pela universidade.');
  if (course.enrolledUserIds.includes(me.userId)) throw new Error('Você já está matriculado(a) neste curso.');
  if (me.coursesCompleted.includes(course.id)) throw new Error('Você já obteve diploma neste curso.');

  const alreadyAdmittedToUniversity =
    (c.enrolledStudentIds || []).includes(me.userId) ||
    (me.universityDiplomas || []).some((d) => d.universityId === c.id);
  const entryFee = alreadyAdmittedToUniversity ? 0 : Math.max(0, c.universityEnrollmentFeeGBP ?? 0);
  const courseFee = Math.max(0, course.tuitionFeeGBP ?? course.costGBP ?? c.defaultCourseFeeGBP ?? 150);
  const extraCourseFee = Math.max(0, course.enrollmentFeeGBP || 0);
  const totalFee = entryFee + courseFee + extraCourseFee;

  if (me.balanceGBP < totalFee) {
    throw new Error(
      `Saldo insuficiente (£${totalFee} necessários${entryFee > 0 ? `: £${entryFee} matrícula da universidade + £${courseFee + extraCourseFee} do curso` : ''}).`
    );
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextMe: Citizen = { ...me, balanceGBP: me.balanceGBP - totalFee };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextMe.balanceGBP,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextComp: Company = {
    ...c,
    cashGBP: (c.cashGBP || 0) + totalFee,
    capitalGBP: (c.capitalGBP || 0) + totalFee,
    enrolledStudentIds: Array.from(new Set([...(c.enrolledStudentIds || []), me.userId])),
    courses: (c.courses || []).map((cr) =>
      cr.id === courseId
        ? {
            ...cr,
            enrolledUserIds: [...cr.enrolledUserIds, me.userId],
            studentGrades: { ...(cr.studentGrades || {}), [me.userId]: 'cursando' as const },
          }
        : cr
    ),
    serviceLogs: [
      {
        id: genId('svc'),
        actorId: me.userId,
        actorName: me.politicalName,
        title: entryFee > 0 ? `Matrícula Univ. (£${entryFee}) + Curso: ${course.title}` : `Taxa de Curso: ${course.title}`,
        amountGBP: totalFee,
        createdAt: Date.now(),
      },
      ...(c.serviceLogs || []),
    ].slice(0, 40),
    updatedAt: Date.now(),
  };

  const nextList = [...list];
  nextList[idx] = nextComp;
  await setExtrasArray('companies', nextList);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const nextTx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: me.politicalName,
    toId: c.id,
    toName: c.name,
    amountGBP: totalFee,
    category: 'company',
    description: entryFee > 0 ? `Matrícula e Curso (${course.title})` : `Taxa do Curso (${course.title})`,
    claimed: true,
    createdAt: Date.now(),
  };
  await setExtrasArray('transactions', [nextTx, ...txList].slice(0, 200));

  return buildUpdatedSnapshot({
    currentUser: nextMe,
    citizens: (snap.citizens || []).map((cit) => (cit.userId === me.userId ? nextMe : cit)),
    companies: nextList,
  });
}

export async function fsGradeCourseStudent(
  compId: string,
  courseId: string,
  studentUserId: string,
  grade: 'aprovado' | 'reprovado'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const idx = list.findIndex((c) => c.id === compId && c.sector === 'education');
  if (idx === -1) throw new Error('Universidade não encontrada.');
  const comp = list[idx];
  if (!isUniversityProfessorOrExecutive(comp, snap.world, me)) {
    throw new Error('Apenas Dono, Reitor (Vice-Chanceler) ou Professor nomeado avalia alunos.');
  }
  const course = (comp.courses || []).find((cr) => cr.id === courseId);
  if (!course) throw new Error('Curso não encontrado.');

  const nextList = list.map((c) =>
    c.id === compId
      ? {
          ...c,
          courses: (c.courses || []).map((cr) =>
            cr.id === courseId
              ? { ...cr, studentGrades: { ...(cr.studentGrades || {}), [studentUserId]: grade } }
              : cr
          ),
          updatedAt: Date.now(),
        }
      : c
  );
  await setExtrasArray('companies', nextList);

  let nextCitizens = [...(snap.citizens || [])];
  if (grade === 'aprovado') {
    const citIdx = nextCitizens.findIndex((c) => c.userId === studentUserId);
    if (citIdx >= 0) {
      const cit = nextCitizens[citIdx];
      const alreadyHasDiploma = (cit.universityDiplomas || []).some((d) => d.courseId === course.id);
      if (!alreadyHasDiploma) {
        const { firestoreMod, db } = getActiveBundleOrThrow();
        const dip: UniversityDiploma = {
          id: genId('dip'),
          universityId: comp.id,
          universityName: comp.name,
          courseId: course.id,
          courseTitle: course.title,
          area: course.area || 'geral',
          durationLabel: course.durationLabel,
          issuedByName: me.politicalName,
          verificationCode: buildVerificationCode('DIP', `${course.id}-${cit.userId}`),
          graduatedAt: Date.now(),
        };
        const updatedCit: Citizen = {
          ...cit,
          coursesCompleted: Array.from(new Set([...(cit.coursesCompleted || []), course.id])),
          universityDegree: `${course.title} (${comp.name})`,
          universityDiplomas: [dip, ...(cit.universityDiplomas || [])],
          popularity: cit.popularity + (course.bonusPopularity || 15),
        };
        nextCitizens[citIdx] = updatedCit;
        await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', studentUserId), {
          coursesCompleted: updatedCit.coursesCompleted,
          universityDegree: updatedCit.universityDegree,
          universityDiplomas: updatedCit.universityDiplomas,
          popularity: updatedCit.popularity,
          updatedAt: firestoreMod.serverTimestamp(),
        });
        await pushNotificationDoc(
          studentUserId,
          'Diploma Universitário Emitido!',
          `Você foi aprovado(a) em ${course.title} (${comp.name}) por ${me.politicalName}. Seu Diploma oficial já consta no seu perfil.`,
          'more'
        );
      }
    }
  } else {
    await pushNotificationDoc(
      studentUserId,
      'Resultado de Avaliação Acadêmica',
      `Você foi reprovado(a) na avaliação de ${course.title} (${comp.name}).`,
      'more'
    );
  }

  return buildUpdatedSnapshot({
    companies: nextList,
    citizens: nextCitizens,
    currentUser: nextCitizens.find((c) => c.userId === me.userId) || me,
  });
}

export async function fsFinalizeUniversityCourse(compId: string, courseId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const comp = list.find((c) => c.id === compId && c.sector === 'education');
  if (!comp) throw new Error('Universidade não encontrada.');
  if (!isUniversityProfessorOrExecutive(comp, snap.world, me)) {
    throw new Error('Apenas Dono, Reitor (Vice-Chanceler) ou Professor finaliza a turma.');
  }
  const course = (comp.courses || []).find((cr) => cr.id === courseId);
  if (!course || course.finalized) throw new Error('Curso não encontrado ou já finalizado.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  let nextCitizens = [...(snap.citizens || [])];
  const passedIds: string[] = [];

  for (const uid of course.enrolledUserIds) {
    const st = course.studentGrades?.[uid];
    if (st === 'aprovado') {
      passedIds.push(uid);
      const idx = nextCitizens.findIndex((c) => c.userId === uid);
      if (idx >= 0) {
        const cit = nextCitizens[idx];
        if (!(cit.universityDiplomas || []).some((d) => d.courseId === course.id)) {
          const dip: UniversityDiploma = {
            id: genId('dip'),
            universityId: comp.id,
            universityName: comp.name,
            courseId: course.id,
            courseTitle: course.title,
            area: course.area || 'geral',
            durationLabel: course.durationLabel,
            issuedByName: me.politicalName,
            verificationCode: buildVerificationCode('DIP', `${course.id}-${cit.userId}`),
            graduatedAt: Date.now(),
          };
          const updatedCit: Citizen = {
            ...cit,
            coursesCompleted: Array.from(new Set([...(cit.coursesCompleted || []), course.id])),
            universityDegree: `${course.title} (${comp.name})`,
            universityDiplomas: [dip, ...(cit.universityDiplomas || [])],
            popularity: cit.popularity + (course.bonusPopularity || 15),
          };
          nextCitizens[idx] = updatedCit;
          await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', uid), {
            coursesCompleted: updatedCit.coursesCompleted,
            universityDegree: updatedCit.universityDegree,
            universityDiplomas: updatedCit.universityDiplomas,
            popularity: updatedCit.popularity,
            updatedAt: firestoreMod.serverTimestamp(),
          });
        }
      }
    }
  }

  const nextComps = list.map((c) =>
    c.id === compId
      ? {
          ...c,
          courses: (c.courses || []).map((cr) =>
            cr.id === courseId ? { ...cr, finalized: true, enrolledUserIds: passedIds } : cr
          ),
          updatedAt: Date.now(),
        }
      : c
  );
  await setExtrasArray('companies', nextComps);
  return buildUpdatedSnapshot({
    companies: nextComps,
    citizens: nextCitizens,
    currentUser: nextCitizens.find((c) => c.userId === me.userId) || me,
  });
}

export async function fsCompanyAction(compId: string, title: string, amountGBP = 0): Promise<GameSnapshot> {
  return fsUpdateCompanyRecord(compId, (c, _snap, me) => {
    const isStaff = c.ownerId === me.userId || (c.employees || []).some((e) => e.userId === me.userId);
    if (!isStaff || !c.authorized) throw new Error('Apenas o proprietário ou equipe contratada operam serviços desta empresa.');
    const fee = Math.min(2000, Math.max(0, Math.round(amountGBP || 0)));
    return {
      comp: {
        ...c,
        cashGBP: (c.cashGBP || 0) + fee,
        capitalGBP: c.capitalGBP + fee,
        serviceLogs: [
          { id: genId('svc'), actorId: me.userId, actorName: me.politicalName, title: title.trim().slice(0, 120), amountGBP: fee, createdAt: Date.now() },
          ...(c.serviceLogs || []),
        ].slice(0, 30),
      },
    };
  });
}

// Public Civil Registry & Notary (Staffing, Fees, Birth Certificates, Surname, Marriage, Divorce, Filiation)
async function chargeNotaryFee(
  snap: GameSnapshot,
  me: Citizen,
  rawFeeGBP: number,
  description: string
): Promise<{
  nextMe: Citizen;
  nextCitizens: Citizen[];
  nextWorld: WorldState;
  nextTransactions: BankTransaction[];
  feePaid: number;
}> {
  const feePaid = Math.max(0, Math.round((rawFeeGBP || 0) * 100) / 100);
  if (feePaid === 0) {
    return {
      nextMe: me,
      nextCitizens: snap.citizens || [],
      nextWorld: snap.world,
      nextTransactions: snap.transactions || [],
      feePaid: 0,
    };
  }
  if (me.balanceGBP < feePaid) {
    throw new Error(
      `Saldo insuficiente (${formatGBP(feePaid)}) para pagar o emolumento do Cartório Real.`
    );
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextBalance = Math.round(((me.balanceGBP || 0) - feePaid) * 100) / 100;
  const nextTreasury = Math.round(((snap.world.treasuryBalance || 0) + feePaid) * 100) / 100;
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextBalance,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { treasuryBalance: nextTreasury, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  const cleanDesc = description.trim();
  const finalDescription = /^(emolumento|taxa)/i.test(cleanDesc)
    ? cleanDesc
    : `Emolumento / Taxa Cartorária · ${cleanDesc}`;
  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: me.politicalName,
    toId: 'treasury',
    toName: 'Tesouro do Reino Unido · Emolumentos do Cartório Real',
    amountGBP: feePaid,
    category: 'tax',
    description: finalDescription.slice(0, 140),
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTransactions = [tx, ...txList].slice(0, 200);
  await setExtrasArray('transactions', nextTransactions);

  const nextMe: Citizen = { ...me, balanceGBP: nextBalance };
  const nextCitizens = (snap.citizens || []).map((c) => (c.userId === me.userId ? nextMe : c));
  const nextWorld: WorldState = { ...snap.world, treasuryBalance: nextTreasury };
  return { nextMe, nextCitizens, nextWorld, nextTransactions, feePaid };
}

export async function fsAppointNotaryStaff(payload: {
  userId: string;
  action: 'appoint_head' | 'appoint_staff' | 'dismiss';
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isPM = !me.isRoyalty && snap.world.pmUserId === me.userId;
  const isAdminVacancy = Boolean(me.isRoyalty && !snap.world.pmUserId);
  if (!isPM && !isAdminVacancy) {
    throw new Error('Somente o(a) Primeiro-Ministro(a) em exercício (ou a Administração em caso de vacância) pode nomear ou exonerar servidores do Cartório Público.');
  }
  const target = (snap.citizens || []).find((c) => c.userId === payload.userId);
  if (!target) throw new Error('Cidadão não encontrado.');
  if (payload.action !== 'dismiss' && target.isRoyalty) {
    throw new Error('A Família Real não ocupa cargos de carreira no Cartório Público; ela assume apenas em caso de vacância.');
  }

  let nextStaff = [...(snap.world.notaryStaff || [])];
  let nextHeadId = snap.world.notaryHeadId || null;
  let nextHeadName = snap.world.notaryHeadName || null;

  if (payload.action === 'dismiss') {
    nextStaff = nextStaff.filter((s) => s.userId !== target.userId);
    if (nextHeadId === target.userId) {
      nextHeadId = nextStaff[0]?.userId || null;
      nextHeadName = nextStaff[0]?.nome || null;
    }
  } else {
    const already = nextStaff.some((s) => s.userId === target.userId);
    if (!already) {
      if (nextStaff.length >= INSTITUTION_CAPACITIES.notary) {
        throw new Error(`O Cartório Público já atingiu o limite máximo de ${INSTITUTION_CAPACITIES.notary} tabeliães nomeados.`);
      }
      nextStaff.push({
        userId: target.userId,
        nome: target.politicalName,
        party: target.party,
        nation: target.nation,
        appointedDay: snap.world.day,
      });
    }
    if (payload.action === 'appoint_head' || !nextHeadId) {
      nextHeadId = target.userId;
      nextHeadName = target.politicalName;
    }
  }

  const world: WorldState = {
    ...snap.world,
    notaryStaff: nextStaff,
    notaryHeadId: nextHeadId,
    notaryHeadName: nextHeadName,
  };
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world });
}

export async function fsUpdateNotaryFees(feesPatch: Partial<NotaryFeesConfig>): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const auth = getNotaryAuthority(snap.world, me);
  if (!auth.canConfigureFees) {
    throw new Error('Somente o(a) Responsável pelo Cartório Público ou a Administração Real pode configurar as taxas cartoriais.');
  }
  const currentFees = getNotaryFees(snap.world.notaryFees);
  const sanitizedPatch: Partial<NotaryFeesConfig> = {};
  (Object.keys(feesPatch) as Array<keyof NotaryFeesConfig>).forEach((k) => {
    const raw = feesPatch[k];
    const num = parseFlexibleDecimal(raw);
    if (!Number.isFinite(num) || num < 0) {
      throw new Error('Informe valores válidos (maiores ou iguais a £0) para todas as taxas do Cartório.');
    }
    sanitizedPatch[k] = Math.round(num * 100) / 100;
  });
  const nextFees = getNotaryFees({ ...currentFees, ...sanitizedPatch });
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { notaryFees: nextFees, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, notaryFees: nextFees } });
}

export async function fsUpdateTaxRates(
  patch: Partial<TaxRatesConfig> & { companyFoundationFeeGBP?: number }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const w = snap.world;
  const isTreasury = w.cabinet?.treasury?.userId === me.userId;
  const isPM = w.pmUserId === me.userId;
  if (!isTreasury && !isPM) {
    throw new Error('Somente o(a) Chanceler do Erário ou o(a) Primeiro-Ministro(a) em exercício pode alterar as alíquotas da Receita Real.');
  }

  const current = getTaxRates(w.taxRates);
  const nextTaxRates = getTaxRates({
    incomeTaxPct: patch.incomeTaxPct ?? current.incomeTaxPct,
    corporateTaxPct: patch.corporateTaxPct ?? current.corporateTaxPct,
    vatPct: patch.vatPct ?? current.vatPct,
    nationalInsurancePct: patch.nationalInsurancePct ?? current.nationalInsurancePct,
    propertyTaxGBP: patch.propertyTaxGBP ?? current.propertyTaxGBP,
    incorporationFeeGBP: patch.incorporationFeeGBP ?? current.incorporationFeeGBP,
  });

  const parsedFoundation = parseFlexibleDecimal(patch.companyFoundationFeeGBP);
  const nextFoundationFee =
    patch.companyFoundationFeeGBP !== undefined && Number.isFinite(parsedFoundation) && parsedFoundation >= 0
      ? Math.round(parsedFoundation * 100) / 100
      : w.companyFoundationFeeGBP;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      taxRates: nextTaxRates,
      companyFoundationFeeGBP: nextFoundationFee,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: 'Receita Real · Alíquotas Tributárias Atualizadas',
    body: `${me.politicalName} atualizou o Sistema Tributário do Reino Unido: IR ${nextTaxRates.incomeTaxPct}% · Corporativo ${nextTaxRates.corporateTaxPct}% · IVA ${nextTaxRates.vatPct}% · Seguro Nacional ${nextTaxRates.nationalInsurancePct}% · Residencial ${formatGBP(nextTaxRates.propertyTaxGBP)}/mês · Incorporação ${formatGBP(nextTaxRates.incorporationFeeGBP)} · Fundação de Empresa ${formatGBP(nextFoundationFee)}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });

  return buildUpdatedSnapshot({
    world: {
      ...w,
      taxRates: nextTaxRates,
      companyFoundationFeeGBP: nextFoundationFee,
    },
  });
}

export async function fsDeleteNotaryCertificate(docId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const targetDoc = docsList.find((d) => d.id === docId);
  if (!targetDoc) {
    throw new Error('Certidão não encontrada no acervo do Cartório.');
  }
  if (targetDoc.type !== 'nascimento' && targetDoc.type !== 'irmandade') {
    throw new Error('Apenas Certidões de Nascimento e de Irmandade podem ser excluídas por aqui.');
  }

  const auth = getNotaryAuthority(snap.world, me);
  const isLinked =
    targetDoc.holderUserId === me.userId ||
    targetDoc.authorId === me.userId ||
    (targetDoc.involvedUserIds || []).includes(me.userId) ||
    Boolean(
      targetDoc.birthDetails &&
        (targetDoc.birthDetails.childUserId === me.userId ||
          targetDoc.birthDetails.parents.some((p) => p.userId === me.userId))
    );
  if (!isLinked && !auth.canManage) {
    throw new Error('Você não tem permissão para excluir esta certidão.');
  }

  const nextDocs = docsList.filter((d) => d.id !== docId);
  const citizensMap = new Map<string, Citizen>();
  for (const c of snap.citizens || []) {
    citizensMap.set(c.userId, c);
  }
  const modifiedUserIds = new Set<string>();
  const updatedLinksMap = new Map<string, NonNullable<Citizen['familyLinks']>>();

  const getMutableLinks = (uid: string): NonNullable<Citizen['familyLinks']> => {
    if (!updatedLinksMap.has(uid)) {
      const base = citizensMap.get(uid)?.familyLinks || [];
      updatedLinksMap.set(uid, [...base]);
    }
    return updatedLinksMap.get(uid)!;
  };

  const removeLink = (
    uid: string,
    predicate: (l: NonNullable<Citizen['familyLinks']>[number]) => boolean
  ) => {
    if (!citizensMap.has(uid)) return;
    const prev = getMutableLinks(uid);
    const filtered = prev.filter((l) => !predicate(l));
    if (filtered.length !== prev.length) {
      updatedLinksMap.set(uid, filtered);
      modifiedUserIds.add(uid);
    }
  };

  const hasOtherSiblingDoc = (uidA: string, uidB: string) =>
    nextDocs.some((d) => {
      if (d.type === 'irmandade') {
        const ids = d.involvedUserIds || [];
        return ids.includes(uidA) && ids.includes(uidB);
      }
      return false;
    });

  const hasOtherBirthParentLink = (childId: string, parentId: string) =>
    nextDocs.some(
      (d) =>
        d.type === 'nascimento' &&
        d.birthDetails?.childUserId === childId &&
        d.birthDetails.parents.some((p) => p.userId === parentId)
    );

  const shareRemainingBirthParent = (uidA: string, uidB: string) => {
    const parentsA = new Set<string>();
    const parentsB = new Set<string>();
    for (const d of nextDocs) {
      if (d.type !== 'nascimento' || !d.birthDetails) continue;
      if (d.birthDetails.childUserId === uidA) {
        d.birthDetails.parents.forEach((p) => parentsA.add(p.userId));
      }
      if (d.birthDetails.childUserId === uidB) {
        d.birthDetails.parents.forEach((p) => parentsB.add(p.userId));
      }
    }
    for (const p of parentsA) {
      if (parentsB.has(p)) return true;
    }
    return false;
  };

  if (targetDoc.type === 'irmandade') {
    const involved = Array.from(
      new Set([
        ...(targetDoc.involvedUserIds || []),
        ...(targetDoc.holderUserId ? [targetDoc.holderUserId] : []),
      ])
    ).filter((id) => citizensMap.has(id));

    for (let i = 0; i < involved.length; i++) {
      for (let j = i + 1; j < involved.length; j++) {
        const a = involved[i];
        const b = involved[j];
        if (!hasOtherSiblingDoc(a, b) && !shareRemainingBirthParent(a, b)) {
          removeLink(a, (l) => l.relation === 'irmao' && l.targetUserId === b);
          removeLink(b, (l) => l.relation === 'irmao' && l.targetUserId === a);
        }
      }
    }
  } else if (targetDoc.type === 'nascimento') {
    const childId = targetDoc.birthDetails?.childUserId || targetDoc.holderUserId || '';
    const parentIds = targetDoc.birthDetails?.parents.map((p) => p.userId) || [];

    if (childId && parentIds.length > 0) {
      for (const pId of parentIds) {
        if (!hasOtherBirthParentLink(childId, pId)) {
          removeLink(childId, (l) => l.relation === 'pai_mae' && l.targetUserId === pId);
          removeLink(pId, (l) => l.relation === 'filho' && l.targetUserId === childId);
        }
      }

      // Remove sibling links derived solely from those shared parents
      const childLinks = citizensMap.get(childId)?.familyLinks || [];
      const childSibIds = childLinks.filter((l) => l.relation === 'irmao').map((l) => l.targetUserId);
      for (const sibId of childSibIds) {
        if (!hasOtherSiblingDoc(childId, sibId) && !shareRemainingBirthParent(childId, sibId)) {
          removeLink(childId, (l) => l.relation === 'irmao' && l.targetUserId === sibId);
          removeLink(sibId, (l) => l.relation === 'irmao' && l.targetUserId === childId);
        }
      }
    } else if (targetDoc.involvedUserIds && targetDoc.involvedUserIds.length > 1) {
      // Fallback for legacy birth certificates without structured birthDetails
      const ids = targetDoc.involvedUserIds.filter((id) => citizensMap.has(id));
      for (const a of ids) {
        for (const b of ids) {
          if (a === b) continue;
          removeLink(a, (l) => (l.relation === 'pai_mae' || l.relation === 'filho') && l.targetUserId === b);
        }
      }
    }
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await setExtrasArray('notaryDocs', nextDocs);

  for (const uid of modifiedUserIds) {
    const nextLinks = updatedLinksMap.get(uid) || [];
    await firestoreMod
      .updateDoc(firestoreMod.doc(db, 'jogadores', uid), {
        familyLinks: nextLinks,
        updatedAt: firestoreMod.serverTimestamp(),
      })
      .catch(() => {});
  }

  const nextCitizens = (snap.citizens || []).map((c) =>
    modifiedUserIds.has(c.userId)
      ? { ...c, familyLinks: updatedLinksMap.get(c.userId) || [] }
      : c
  );
  const nextMe = nextCitizens.find((c) => c.userId === me.userId) || me;

  return buildUpdatedSnapshot({
    currentUser: nextMe,
    citizens: nextCitizens,
    notaryDocs: nextDocs,
  });
}

export async function fsRegisterBirthCertificate(payload: {
  childUserId: string;
  parent1UserId: string;
  parent1Type: 'biologico' | 'adotivo';
  parent2UserId?: string;
  parent2Type?: 'biologico' | 'adotivo';
  birthDay?: number;
  birthMonth?: string;
  inheritedSurname?: string;
  parent1NewSurname?: string;
  parent2NewSurname?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const citizens = snap.citizens || [];
  const fictionalList = snap.world.fictionalPeople || [];

  const resolveSubject = (id?: string) => {
    if (!id) return undefined;
    const cit = citizens.find((c) => c.userId === id);
    if (cit) {
      return {
        isFictional: false as const,
        citizen: cit,
        userId: cit.userId,
        politicalName: cit.politicalName,
        gender: cit.gender,
        familySurname: cit.familySurname || '',
        nation: cit.nation,
        constituency: cit.constituency,
        ukIdNumber: cit.ukIdNumber,
        createdAt: cit.createdAt,
        familyLinks: cit.familyLinks || [],
      };
    }
    const fic = fictionalList.find((f) => f.id === id);
    if (fic) {
      return {
        isFictional: true as const,
        fictional: fic,
        userId: fic.id,
        politicalName: fic.name,
        gender: fic.gender,
        familySurname: fic.familySurname || '',
        nation: 'england' as NationId,
        constituency: 'Registro Civil Britânico',
        ukIdNumber: `REG-${fic.id.slice(-6).toUpperCase()}`,
        createdAt: fic.createdAt,
        familyLinks: [] as NonNullable<Citizen['familyLinks']>,
      };
    }
    return undefined;
  };

  const child = resolveSubject(payload.childUserId);
  const parent1 = resolveSubject(payload.parent1UserId);
  const parent2 = resolveSubject(payload.parent2UserId);

  if (!child) throw new Error('Selecione um(a) cidadão(ã) ou pessoa de registro válida para o campo Filho(a).');
  if (!parent1) throw new Error('Selecione ao menos um(a) responsável/genitor(a).');
  if (child.userId === parent1.userId || (parent2 && (child.userId === parent2.userId || parent1.userId === parent2.userId))) {
    throw new Error('Filho(a) e responsáveis devem ser pessoas distintas.');
  }

  const auth = getNotaryAuthority(snap.world, me);
  const isFamilyActor =
    me.userId === parent1.userId || (parent2 ? me.userId === parent2.userId : false) || me.userId === child.userId;
  if (!auth.canManage && !isFamilyActor) {
    throw new Error('Somente o(a) Tabelião(ã)/Responsável do Cartório, o Administrador (quando vago) ou um dos responsáveis pode registrar esta Certidão de Nascimento.');
  }

  const fees = getNotaryFees(snap.world.notaryFees);
  const chargeRes = await chargeNotaryFee(
    snap,
    me,
    fees.birthCertGBP,
    `Certidão de Nascimento · ${child.politicalName}`
  );

  const p1Surname = (payload.parent1NewSurname || '').trim().slice(0, 40) || parent1.familySurname || '';
  const p2Surname = parent2 ? ((payload.parent2NewSurname || '').trim().slice(0, 40) || parent2.familySurname || '') : '';
  const combinedParentsSurname =
    p1Surname && p2Surname && p1Surname.toLowerCase() !== p2Surname.toLowerCase()
      ? `${p1Surname} ${p2Surname}`.slice(0, 40)
      : p1Surname || p2Surname;
  const inheritedSurname =
    (payload.inheritedSurname || '').trim().slice(0, 40) ||
    combinedParentsSurname ||
    child.familySurname ||
    '';

  const now = Date.now();
  const parentRecords: BirthCertificateParentRecord[] = [
    {
      userId: parent1.userId,
      name: parent1.politicalName,
      gender: normalizeGender(parent1.gender),
      relationType: payload.parent1Type,
      familySurname: p1Surname || undefined,
    },
    ...(parent2
      ? [
          {
            userId: parent2.userId,
            name: parent2.politicalName,
            gender: normalizeGender(parent2.gender),
            relationType: (payload.parent2Type || 'biologico') as 'biologico' | 'adotivo',
            familySurname: p2Surname || undefined,
          },
        ]
      : []),
  ];

  const parentEntries = [
    { sub: parent1, type: payload.parent1Type, surname: p1Surname },
    ...(parent2 ? [{ sub: parent2, type: (payload.parent2Type || 'biologico') as 'biologico' | 'adotivo', surname: p2Surname }] : []),
  ];

  let nextChildLinks = [...(child.familyLinks || [])];
  const updatedParentLinksMap = new Map<string, Citizen['familyLinks']>();
  const siblingUpdates = new Map<string, Citizen['familyLinks']>();

  for (const entry of parentEntries) {
    const pSub = entry.sub;
    if (!child.isFictional) {
      nextChildLinks = nextChildLinks.filter(
        (l) => !(l.relation === 'pai_mae' && l.targetUserId === pSub.userId)
      );
      nextChildLinks.unshift({
        id: genId('fam'),
        type: entry.type,
        relation: 'pai_mae',
        targetUserId: pSub.userId,
        targetName: pSub.politicalName,
        adoptedSurname: inheritedSurname || undefined,
        createdAt: now,
      });
    }

    if (!pSub.isFictional) {
      const pLinks = (pSub.familyLinks || []).filter(
        (l) => !(l.relation === 'filho' && l.targetUserId === child.userId)
      );
      pLinks.unshift({
        id: genId('fam'),
        type: entry.type,
        relation: 'filho',
        targetUserId: child.userId,
        targetName: child.politicalName,
        adoptedSurname: inheritedSurname || undefined,
        createdAt: now,
      });
      updatedParentLinksMap.set(pSub.userId, pLinks);

      if (!child.isFictional) {
        const otherChildrenIds = (pSub.familyLinks || [])
          .filter((l) => l.relation === 'filho' && l.targetUserId !== child.userId)
          .map((l) => l.targetUserId);
        for (const sibId of otherChildrenIds) {
          const sibCit = chargeRes.nextCitizens.find((c) => c.userId === sibId);
          if (!sibCit) continue;
          if (!nextChildLinks.some((l) => l.relation === 'irmao' && l.targetUserId === sibId)) {
            nextChildLinks.unshift({
              id: genId('fam'),
              type: entry.type,
              relation: 'irmao',
              targetUserId: sibCit.userId,
              targetName: sibCit.politicalName,
              createdAt: now,
            });
          }
          const existingSibLinks = siblingUpdates.get(sibId) || [...(sibCit.familyLinks || [])];
          if (!existingSibLinks.some((l) => l.relation === 'irmao' && l.targetUserId === child.userId)) {
            existingSibLinks.unshift({
              id: genId('fam'),
              type: entry.type,
              relation: 'irmao',
              targetUserId: child.userId,
              targetName: child.politicalName,
              createdAt: now,
            });
            siblingUpdates.set(sibId, existingSibLinks);
          }
        }
      }
    }
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  if (!child.isFictional) {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', child.userId), {
      familyLinks: nextChildLinks,
      familySurname: inheritedSurname,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  }
  for (const entry of parentEntries) {
    if (!entry.sub.isFictional) {
      await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', entry.sub.userId), {
        familyLinks: updatedParentLinksMap.get(entry.sub.userId) || [],
        familySurname: entry.surname,
        updatedAt: firestoreMod.serverTimestamp(),
      });
    }
  }
  for (const [sibId, sibLinks] of siblingUpdates.entries()) {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', sibId), {
      familyLinks: sibLinks,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  }

  const parsedDay = Number(payload.birthDay);
  const safeBirthDay =
    Number.isFinite(parsedDay) && parsedDay >= 1 && parsedDay <= 31 ? Math.trunc(parsedDay) : undefined;
  const safeBirthMonth = (payload.birthMonth || '').trim() || undefined;
  const safeBirthDayMonth =
    safeBirthDay && safeBirthMonth ? `${safeBirthDay} de ${safeBirthMonth}` : undefined;

  const certCopy = buildIntelligentBirthCertificateCopy({
    childName: child.politicalName,
    childGender: child.gender,
    childSurname: inheritedSurname,
    childUserId: child.userId,
    childCreatedAt: child.createdAt,
    birthDay: safeBirthDay,
    birthMonth: safeBirthMonth,
    birthDayMonth: safeBirthDayMonth,
    childUkIdNumber: child.ukIdNumber,
    nationId: child.nation,
    constituency: child.constituency,
    parents: parentRecords,
    inheritedSurname: inheritedSurname || undefined,
  });

  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const involvedUserIds = Array.from(
    new Set([child.userId, parent1.userId, ...(parent2 ? [parent2.userId] : []), me.userId])
  );
  const officerCleanName =
    resolveOfficialCitizenName(me, docsList).fullDisplay || me.politicalName;
  const newDoc: NotaryDocument = {
    id: genId('not'),
    protocol: `RU-NASC-${String(docsList.length + 1).padStart(4, '0')}`,
    crownNumber: buildCrownOfficeNumber(docsList, 'nascimento'),
    type: 'nascimento',
    title: certCopy.title,
    parties: certCopy.parties,
    body: certCopy.body,
    holderUserId: child.isFictional ? (!parent1.isFictional ? parent1.userId : me.userId) : child.userId,
    involvedUserIds,
    feePaidGBP: chargeRes.feePaid,
    signatureStatus: 'pending_royal',
    ...(auth.canManage
      ? {
          notarySignatureStatus: 'signed' as const,
          notarySignedBy: officerCleanName,
          notarySignedAt: now,
        }
      : {
          notarySignatureStatus: 'pending' as const,
        }),
    birthDetails: {
      childUserId: child.userId,
      childName: child.politicalName,
      childGender: normalizeGender(child.gender),
      ...(safeBirthDay ? { birthDay: safeBirthDay } : {}),
      ...(safeBirthMonth ? { birthMonth: safeBirthMonth } : {}),
      ...(safeBirthDayMonth ? { birthDayMonth: safeBirthDayMonth } : {}),
      inheritedSurname: inheritedSurname || undefined,
      parents: parentRecords,
    },
    authorId: me.userId,
    authorName: auth.isAdminFallback
      ? `${officerCleanName} (Administração · Cartório)`
      : auth.isStaff
      ? `${officerCleanName} (Tabelião Público)`
      : officerCleanName,
    createdAt: now,
  };
  const nextNotaryDocs = [newDoc, ...docsList];
  await setExtrasArray('notaryDocs', nextNotaryDocs);

  const nextCitizens = chargeRes.nextCitizens.map((c) => {
    if (!child.isFictional && c.userId === child.userId) {
      return { ...c, familyLinks: nextChildLinks, familySurname: inheritedSurname };
    }
    if (!parent1.isFictional && c.userId === parent1.userId) {
      return {
        ...c,
        familyLinks: updatedParentLinksMap.get(parent1.userId) || [],
        familySurname: p1Surname,
      };
    }
    if (parent2 && !parent2.isFictional && c.userId === parent2.userId) {
      return {
        ...c,
        familyLinks: updatedParentLinksMap.get(parent2.userId) || [],
        familySurname: p2Surname,
      };
    }
    if (siblingUpdates.has(c.userId)) {
      return { ...c, familyLinks: siblingUpdates.get(c.userId)! };
    }
    return c;
  });
  const nextMe = nextCitizens.find((c) => c.userId === me.userId) || chargeRes.nextMe;

  return buildUpdatedSnapshot({
    currentUser: nextMe,
    citizens: nextCitizens,
    world: chargeRes.nextWorld,
    notaryDocs: nextNotaryDocs,
    transactions: chargeRes.nextTransactions,
  });
}

export async function fsNotarySurname(familySurname: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const surname = familySurname.trim().slice(0, 40);
  if (surname.length < 2) throw new Error('Informe um sobrenome válido.');
  const fees = getNotaryFees(snap.world.notaryFees);
  const chargeRes = await chargeNotaryFee(
    snap,
    me,
    fees.surnameGBP,
    `Registro de Sobrenome Familiar: ${surname}`
  );
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    familySurname: surname,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const item: NotaryDocument = {
    id: genId('not'),
    protocol: `RU-CART-${String(docsList.length + 1).padStart(4, '0')}`,
    crownNumber: buildCrownOfficeNumber(docsList, 'certidao'),
    type: 'certidao',
    title: `Registro de Sobrenome Familiar: ${surname}`,
    parties: me.politicalName,
    body: `${me.politicalName} registrou o sobrenome familiar "${surname}" no Cartório Público do Reino Unido.`,
    holderUserId: me.userId,
    involvedUserIds: [me.userId],
    feePaidGBP: chargeRes.feePaid,
    signatureStatus: 'pending_royal',
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  const nextDocs = [item, ...docsList];
  await setExtrasArray('notaryDocs', nextDocs);

  const updated = { ...chargeRes.nextMe, familySurname: surname };
  return buildUpdatedSnapshot({
    currentUser: updated,
    citizens: chargeRes.nextCitizens.map((c) => (c.userId === me.userId ? updated : c)),
    world: chargeRes.nextWorld,
    notaryDocs: nextDocs,
    transactions: chargeRes.nextTransactions,
  });
}

export async function fsNotaryMarriagePropose(targetUserId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.maritalStatus === 'casado' && me.spouseId) throw new Error('Você já possui casamento civil ativo.');
  const target = snap.citizens?.find((c) => c.userId === targetUserId);
  if (!target || target.userId === me.userId) throw new Error('Cidadão inválido.');
  if (target.maritalStatus === 'casado' && target.spouseId) throw new Error(`${target.politicalName} já está casado(a).`);
  const nextProps = [
    { id: genId('mar'), fromUserId: me.userId, fromName: me.politicalName, fromSurname: me.familySurname || '', createdAt: Date.now() },
    ...(target.marriageProposals || []),
  ];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', target.userId), {
    marriageProposals: nextProps,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    citizens: (snap.citizens || []).map((c) => (c.userId === target.userId ? { ...c, marriageProposals: nextProps } : c)),
  });
}

export async function fsNotaryMarriageRespond(
  proposalId: string,
  accept: boolean,
  adoptSpouseSurname?: boolean
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const prop = (me.marriageProposals || []).find((p) => p.id === proposalId);
  if (!prop) throw new Error('Pedido de casamento não encontrado.');
  const nextProps = (me.marriageProposals || []).filter((p) => p.id !== proposalId);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  let updatedMe: Citizen = { ...me, marriageProposals: nextProps };
  let nextCitizens = snap.citizens || [];
  let nextWorld = snap.world;
  let nextTransactions = snap.transactions || [];
  let nextDocs = snap.notaryDocs || [];

  if (accept) {
    const partner = snap.citizens?.find((c) => c.userId === prop.fromUserId);
    if (!partner || partner.spouseId) throw new Error('O(a) pretendente não está mais disponível.');
    const fees = getNotaryFees(snap.world.notaryFees);
    const chargeRes = await chargeNotaryFee(
      snap,
      me,
      fees.marriageGBP,
      `Certidão de Casamento Civil: ${partner.politicalName} & ${me.politicalName}`
    );
    nextWorld = chargeRes.nextWorld;
    nextTransactions = chargeRes.nextTransactions;
    nextCitizens = chargeRes.nextCitizens;

    const nextSurname = adoptSpouseSurname && partner.familySurname ? partner.familySurname : me.familySurname || '';
    updatedMe = {
      ...chargeRes.nextMe,
      marriageProposals: nextProps,
      maritalStatus: 'casado',
      spouseId: partner.userId,
      spouseName: partner.politicalName,
      familySurname: nextSurname,
    };
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', partner.userId), {
      maritalStatus: 'casado',
      spouseId: me.userId,
      spouseName: me.politicalName,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    nextCitizens = nextCitizens.map((c) =>
      c.userId === partner.userId ? { ...c, maritalStatus: 'casado', spouseId: me.userId, spouseName: me.politicalName } : c
    );
    const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
    const item: NotaryDocument = {
      id: genId('not'),
      protocol: `RU-CART-${String(docsList.length + 1).padStart(4, '0')}`,
      crownNumber: buildCrownOfficeNumber(docsList, 'casamento'),
      type: 'casamento',
      title: `Certidão de Casamento Civil: ${partner.politicalName} & ${me.politicalName}`,
      parties: `${partner.politicalName} & ${me.politicalName}`,
      body: `Casamento civil igualitário registrado no Cartório Público do Reino Unido.`,
      holderUserId: me.userId,
      involvedUserIds: [me.userId, partner.userId],
      feePaidGBP: chargeRes.feePaid,
      signatureStatus: 'pending_royal',
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    };
    nextDocs = [item, ...docsList];
    await setExtrasArray('notaryDocs', nextDocs);
  }

  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    marriageProposals: updatedMe.marriageProposals || [],
    maritalStatus: updatedMe.maritalStatus || 'solteiro',
    spouseId: updatedMe.spouseId || null,
    spouseName: updatedMe.spouseName || null,
    familySurname: updatedMe.familySurname || '',
    updatedAt: firestoreMod.serverTimestamp(),
  });
  nextCitizens = nextCitizens.map((c) => (c.userId === me.userId ? updatedMe : c));
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: nextCitizens,
    world: nextWorld,
    notaryDocs: nextDocs,
    transactions: nextTransactions,
  });
}

export async function fsNotaryDivorce(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.maritalStatus !== 'casado') throw new Error('Você não possui casamento ativo.');
  const fees = getNotaryFees(snap.world.notaryFees);
  const partnerId = me.spouseId || '';
  const partnerName = me.spouseName || 'Cônjuge';
  const chargeRes = await chargeNotaryFee(
    snap,
    me,
    fees.divorceGBP,
    `Averbação de Divórcio: ${me.politicalName} & ${partnerName}`
  );
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    maritalStatus: 'divorciado',
    spouseId: null,
    spouseName: null,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  if (partnerId) {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', partnerId), {
      maritalStatus: 'divorciado',
      spouseId: null,
      spouseName: null,
      updatedAt: firestoreMod.serverTimestamp(),
    }).catch(() => {});
  }

  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const item: NotaryDocument = {
    id: genId('not'),
    protocol: `RU-CART-${String(docsList.length + 1).padStart(4, '0')}`,
    crownNumber: buildCrownOfficeNumber(docsList, 'divorcio'),
    type: 'divorcio',
    title: `Averbação de Divórcio: ${me.politicalName} & ${partnerName}`,
    parties: `${me.politicalName} & ${partnerName}`,
    body: `Dissolução do vínculo matrimonial averbada no Cartório Público do Reino Unido.`,
    holderUserId: me.userId,
    involvedUserIds: partnerId ? [me.userId, partnerId] : [me.userId],
    feePaidGBP: chargeRes.feePaid,
    signatureStatus: 'pending_royal',
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  const nextDocs = [item, ...docsList];
  await setExtrasArray('notaryDocs', nextDocs);

  const updatedMe: Citizen = { ...chargeRes.nextMe, maritalStatus: 'divorciado', spouseId: null, spouseName: null };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: chargeRes.nextCitizens.map((c) =>
      c.userId === me.userId
        ? updatedMe
        : partnerId && c.userId === partnerId
        ? { ...c, maritalStatus: 'divorciado', spouseId: null, spouseName: null }
        : c
    ),
    world: chargeRes.nextWorld,
    notaryDocs: nextDocs,
    transactions: chargeRes.nextTransactions,
  });
}

export async function fsNotaryFiliation(
  targetUserId: string,
  type: 'biologico' | 'adotivo' | 'afetivo',
  role: 'filho' | 'pai_mae',
  inheritSurname?: boolean
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const realTarget = snap.citizens?.find((c) => c.userId === targetUserId);
  const ficTarget = !realTarget ? (snap.world.fictionalPeople || []).find((f) => f.id === targetUserId) : undefined;
  const target = realTarget
    ? { isFictional: false as const, userId: realTarget.userId, politicalName: realTarget.politicalName, familySurname: realTarget.familySurname || '', familyLinks: realTarget.familyLinks || [] }
    : ficTarget
    ? { isFictional: true as const, userId: ficTarget.id, politicalName: ficTarget.name, familySurname: ficTarget.familySurname || '', familyLinks: [] as NonNullable<Citizen['familyLinks']> }
    : undefined;

  if (!target || target.userId === me.userId) throw new Error('Pessoa inválida para filiação.');
  const fees = getNotaryFees(snap.world.notaryFees);
  const chargeRes = await chargeNotaryFee(
    snap,
    me,
    fees.birthCertGBP,
    `Registro de Filiação (${type}): ${me.politicalName} & ${target.politicalName}`
  );

  const now = Date.now();
  const inverseRole: 'filho' | 'pai_mae' = role === 'filho' ? 'pai_mae' : 'filho';
  let mySurname = me.familySurname || '';
  let targetSurname = target.familySurname || '';
  let adoptedSurname = '';
  if (inheritSurname) {
    if (role === 'filho' && me.familySurname) {
      targetSurname = me.familySurname;
      adoptedSurname = me.familySurname;
    } else if (role === 'pai_mae' && target.familySurname) {
      mySurname = target.familySurname;
      adoptedSurname = target.familySurname;
    }
  }
  const myLinks = [
    { id: genId('fam'), type, relation: role, targetUserId: target.userId, targetName: target.politicalName, adoptedSurname, createdAt: now },
    ...(me.familyLinks || []),
  ];
  const targetLinks = [
    { id: genId('fam'), type, relation: inverseRole, targetUserId: me.userId, targetName: me.politicalName, adoptedSurname, createdAt: now },
    ...(target.familyLinks || []),
  ];

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const extraSiblingUpdates = new Map<string, Citizen['familyLinks']>();
  if (!target.isFictional) {
    const parentUser = role === 'filho' ? me : realTarget!;
    const childUser = role === 'filho' ? realTarget! : me;
    const childLinks = role === 'filho' ? targetLinks : myLinks;
    const otherChildrenIds = (parentUser.familyLinks || [])
      .filter((l) => l.relation === 'filho' && l.targetUserId !== childUser.userId)
      .map((l) => l.targetUserId);

    for (const sibId of otherChildrenIds) {
      const sibCit = chargeRes.nextCitizens.find((c) => c.userId === sibId);
      if (!sibCit) continue;
      if (!childLinks.some((l) => l.relation === 'irmao' && l.targetUserId === sibId)) {
        childLinks.unshift({
          id: genId('fam'),
          type,
          relation: 'irmao',
          targetUserId: sibCit.userId,
          targetName: sibCit.politicalName,
          createdAt: now,
        });
      }
      const sibLinks = [...(sibCit.familyLinks || [])];
      if (!sibLinks.some((l) => l.relation === 'irmao' && l.targetUserId === childUser.userId)) {
        sibLinks.unshift({
          id: genId('fam'),
          type,
          relation: 'irmao',
          targetUserId: childUser.userId,
          targetName: childUser.politicalName,
          createdAt: now,
        });
        extraSiblingUpdates.set(sibId, sibLinks);
        await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', sibId), {
          familyLinks: sibLinks,
          updatedAt: firestoreMod.serverTimestamp(),
        });
      }
    }
  }

  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    familyLinks: myLinks,
    familySurname: mySurname,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  if (!target.isFictional) {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', target.userId), {
      familyLinks: targetLinks,
      familySurname: targetSurname,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  }

  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const item: NotaryDocument = {
    id: genId('not'),
    protocol: `RU-CART-${String(docsList.length + 1).padStart(4, '0')}`,
    crownNumber: buildCrownOfficeNumber(docsList, 'filiacao'),
    type: 'filiacao',
    title: `Registro de Filiação (${type}): ${me.politicalName} & ${target.politicalName}`,
    parties: `${me.politicalName} · ${target.politicalName}`,
    body: `Vínculo de filiação ${type} registrado no Cartório Público do Reino Unido.`,
    holderUserId: me.userId,
    involvedUserIds: [me.userId, target.userId],
    feePaidGBP: chargeRes.feePaid,
    signatureStatus: 'pending_royal',
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  };
  const nextDocs = [item, ...docsList];
  await setExtrasArray('notaryDocs', nextDocs);

  const updatedMe: Citizen = { ...chargeRes.nextMe, familyLinks: myLinks, familySurname: mySurname };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: chargeRes.nextCitizens.map((c) =>
      c.userId === me.userId
        ? updatedMe
        : !target.isFictional && c.userId === target.userId
        ? { ...c, familyLinks: targetLinks, familySurname: targetSurname }
        : extraSiblingUpdates.has(c.userId)
        ? { ...c, familyLinks: extraSiblingUpdates.get(c.userId)! }
        : c
    ),
    world: chargeRes.nextWorld,
    notaryDocs: nextDocs,
    transactions: chargeRes.nextTransactions,
  });
}

export async function fsRequestSibling(targetUserId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const target = snap.citizens?.find((c) => c.userId === targetUserId);
  if (!target || target.userId === me.userId) throw new Error('Cidadão inválido.');
  if ((me.familyLinks || []).some((l) => l.relation === 'irmao' && l.targetUserId === target.userId)) {
    throw new Error('Vocês já possuem vínculo de irmandade registrado.');
  }
  if ((target.siblingRequests || []).some((r) => r.fromUserId === me.userId)) {
    throw new Error('Solicitação de irmandade já enviada.');
  }
  const reqItem: SiblingRequest = {
    id: genId('sib'),
    fromUserId: me.userId,
    fromName: me.politicalName,
    fromSurname: me.familySurname || '',
    createdAt: Date.now(),
  };
  const nextReqs = [reqItem, ...(target.siblingRequests || [])];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', target.userId), {
    siblingRequests: nextReqs,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    citizens: (snap.citizens || []).map((c) => (c.userId === target.userId ? { ...c, siblingRequests: nextReqs } : c)),
  });
}

export async function fsRespondSibling(requestId: string, accept: boolean): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const reqItem = (me.siblingRequests || []).find((r) => r.id === requestId);
  if (!reqItem) throw new Error('Solicitação de irmandade não encontrada.');
  const nextReqs = (me.siblingRequests || []).filter((r) => r.id !== requestId);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  let myLinks = [...(me.familyLinks || [])];
  let nextCitizens = snap.citizens || [];
  let nextWorld = snap.world;
  let nextTransactions = snap.transactions || [];
  let nextDocs = snap.notaryDocs || [];
  let nextBalance = me.balanceGBP;

  if (accept) {
    const sib = snap.citizens?.find((c) => c.userId === reqItem.fromUserId);
    if (!sib) throw new Error('Solicitante não encontrado.');
    const fees = getNotaryFees(snap.world.notaryFees);
    const chargeRes = await chargeNotaryFee(
      snap,
      me,
      fees.siblingGBP,
      `Certidão de Irmandade: ${sib.politicalName} & ${me.politicalName}`
    );
    nextBalance = chargeRes.nextMe.balanceGBP;
    nextWorld = chargeRes.nextWorld;
    nextTransactions = chargeRes.nextTransactions;
    nextCitizens = chargeRes.nextCitizens;

    const now = Date.now();
    myLinks = [
      { id: genId('fam'), type: 'afetivo' as const, relation: 'irmao' as const, targetUserId: sib.userId, targetName: sib.politicalName, createdAt: now },
      ...myLinks,
    ];
    const sibLinks = [
      { id: genId('fam'), type: 'afetivo' as const, relation: 'irmao' as const, targetUserId: me.userId, targetName: me.politicalName, createdAt: now },
      ...(sib.familyLinks || []),
    ];
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', sib.userId), {
      familyLinks: sibLinks,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    nextCitizens = nextCitizens.map((c) => (c.userId === sib.userId ? { ...c, familyLinks: sibLinks } : c));
    const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
    const item: NotaryDocument = {
      id: genId('not'),
      protocol: `RU-CART-${String(docsList.length + 1).padStart(4, '0')}`,
      crownNumber: buildCrownOfficeNumber(docsList, 'irmandade'),
      type: 'irmandade',
      title: `Certidão de Irmandade: ${sib.politicalName} & ${me.politicalName}`,
      parties: `${sib.politicalName} & ${me.politicalName}`,
      body: `Vínculo civil de irmandade reconhecido no Cartório Público do Reino Unido.`,
      holderUserId: me.userId,
      involvedUserIds: [me.userId, sib.userId],
      feePaidGBP: chargeRes.feePaid,
      signatureStatus: 'pending_royal',
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    };
    nextDocs = [item, ...docsList];
    await setExtrasArray('notaryDocs', nextDocs);
  }

  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    siblingRequests: nextReqs,
    familyLinks: myLinks,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  const updatedMe: Citizen = { ...me, balanceGBP: nextBalance, siblingRequests: nextReqs, familyLinks: myLinks };
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: nextCitizens.map((c) => (c.userId === me.userId ? updatedMe : c)),
    world: nextWorld,
    notaryDocs: nextDocs,
    transactions: nextTransactions,
  });
}

// Central Bank Monetary Committee Minutes
export async function fsPublishCentralBankMinute(payload: {
  title: string;
  summary: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isGovernor = snap.world.centralBankGovernorId === me.userId;
  const isMonetaryMember = (snap.world.monetaryCommittee || []).some((m) => m.userId === me.userId);
  if (me.isRoyalty || (!isGovernor && !isMonetaryMember)) {
    throw new Error('Apenas membros do Comitê de Política Monetária do Banco Central publicam atas oficiais.');
  }
  const title = payload.title.trim().slice(0, 120);
  const summary = payload.summary.trim().slice(0, 800);
  if (title.length < 3 || summary.length < 5) {
    throw new Error('Informe título e conteúdo da ata do Comitê Monetário.');
  }
  const att = cleanAttachmentInput(payload);
  const minute: CentralBankMinute = {
    id: genId('cbm'),
    title,
    ratePct: snap.world.bankRate ?? 4.75,
    inflationPct: snap.world.inflation ?? 2.3,
    summary,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: Date.now(),
  };
  const centralBankMinutes = [minute, ...(snap.world.centralBankMinutes || [])];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { centralBankMinutes, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Ata do Banco Central: ${title}`,
    body: `Taxa Básica: ${minute.ratePct}% · Inflação: ${minute.inflationPct}%. ${summary}`,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world: { ...snap.world, centralBankMinutes } });
}

// Supreme Court: Revoke Public Mandate & Annul Law/Decree
export async function fsSupremeCourtRevokeMandate(
  targetUserId: string,
  reason: string,
  opts?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty || !isSupremeJudge(snap.world, me.userId)) {
    throw new Error('Apenas Juízes(as) da Suprema Corte podem cassar mandatos públicos.');
  }
  const target = snap.citizens?.find((c) => c.userId === targetUserId);
  if (!target || target.isRoyalty) throw new Error('Cidadão alvo inválido.');
  const cleanReason = reason.trim().slice(0, 400);
  if (cleanReason.length < 5) throw new Error('Informe a fundamentação constitucional para cassar o mandato.');

  const { world: cleanedWorld, vacatedLabels } = clearUserOfficesFromWorld(snap.world, targetUserId);
  // Preserva mesas partidárias; cassa exclusivamente cargos públicos e mandatos eletivos
  cleanedWorld.parties = snap.world.parties;
  const publicVacated = vacatedLabels.filter((l) => !l.startsWith('Mesa Diretora'));
  if (publicVacated.length === 0) {
    throw new Error('Este cidadão não ocupa mandato eletivo ou cargo público ativo para cassação.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(cleanedWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { ...buildMundoDocFromWorld(cleanedWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  const targetHadTempPeerage = isPeerageTitle(target.royalTitle);
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', targetUserId), {
    roleBadge: 'Cidadão Eleitor',
    lordsMandateCycle: 0,
    ...(targetHadTempPeerage ? { royalTitle: '' } : {}),
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const att = cleanAttachmentInput(opts);
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'supreme_court',
    title: `Cassação de Mandato pela Suprema Corte: ${target.politicalName}`,
    body: `Decisão proferida por ${me.politicalName}. Cargos cassados: ${publicVacated.join(', ')}. Fundamento: ${cleanReason}`,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: Date.now(),
  });
  await pushNotificationDoc(
    targetUserId,
    'Mandato Cassado pela Suprema Corte',
    `A Suprema Corte cassou seus cargos públicos (${publicVacated.join(', ')}): ${cleanReason}`,
    'powers'
  );

  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === targetUserId
      ? {
          ...c,
          roleBadge: 'Cidadão Eleitor',
          lordsMandateCycle: undefined,
          ...(targetHadTempPeerage ? { royalTitle: '' } : {}),
        }
      : c
  );
  return buildUpdatedSnapshot({ world: cleanedWorld, citizens: nextCitizens });
}

export async function fsSupremeCourtAnnulLaw(
  kind: 'bill' | 'decree',
  targetId: string,
  reason: string,
  opts?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty || !isSupremeJudge(snap.world, me.userId)) {
    throw new Error('Apenas Juízes(as) da Suprema Corte podem declarar nulidade de leis ou decretos.');
  }
  const cleanReason = reason.trim().slice(0, 400);
  if (cleanReason.length < 5) throw new Error('Informe os fundamentos jurídicos da anulação.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const att = cleanAttachmentInput(opts);

  if (kind === 'bill') {
    const bill = (snap.bills || []).find((b) => b.id === targetId && b.status === 'royal_assent_granted');
    if (!bill) throw new Error('Lei sancionada não encontrada.');
    const note = `Anulada pela Suprema Corte (${me.politicalName}): ${cleanReason}`;
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'leis', bill.id), {
      status: 'rejected',
      royalNote: note,
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    });
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'supreme_court',
      title: `Suprema Corte Anula Lei: ${bill.number} — ${bill.title}`,
      body: `Declarada inconstitucional/nula por ${me.politicalName}. Fundamento: ${cleanReason}`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    });
    const nextBills = (snap.bills || []).map((b) =>
      b.id === bill.id ? { ...b, status: 'rejected' as const, royalNote: note } : b
    );
    return buildUpdatedSnapshot({ bills: nextBills });
  }

  const decree = (snap.world.decrees || []).find((d) => d.id === targetId && !d.revoked);
  if (!decree) throw new Error('Decreto vigente não encontrado.');
  const decrees = (snap.world.decrees || []).map((d) =>
    d.id === targetId ? { ...d, revoked: true } : d
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { decrees, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'supreme_court',
    title: `Suprema Corte Anula Decreto: ${decree.number} — ${decree.title}`,
    body: `Decreto anulado por ${me.politicalName}. Fundamento: ${cleanReason}`,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world: { ...snap.world, decrees } });
}

// Crown Prosecution Service (Promotoria da Coroa)
export async function fsSubmitCpsComplaint(payload: {
  title: string;
  targetUserId?: string;
  targetName: string;
  summary: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Família Real não protocola denúncias na Promotoria.');
  const title = payload.title.trim().slice(0, 120);
  const summary = payload.summary.trim().slice(0, 600);
  const targetCit = payload.targetUserId ? snap.citizens?.find((c) => c.userId === payload.targetUserId) : undefined;
  const targetName = payload.targetName.trim().slice(0, 80) || targetCit?.politicalName || 'Autoridade / Agente Público';
  if (title.length < 3 || summary.length < 5) throw new Error('Preencha assunto e relato da denúncia.');

  const list = snap.world.cpsComplaints || [];
  const att = cleanAttachmentInput(payload);
  const complaint: CpsComplaint = {
    id: genId('cps'),
    number: `DEN-${String(list.length + 1).padStart(3, '0')}/2026`,
    title,
    targetUserId: payload.targetUserId || undefined,
    targetName,
    summary,
    status: 'pending',
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const cpsComplaints = [complaint, ...list];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { cpsComplaints, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, cpsComplaints } });
}

export async function fsDecideCpsComplaint(
  complaintId: string,
  action: 'accept' | 'reject' | 'send_to_police' | 'indict',
  note: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty || !isCpsMember(snap.world, me.userId)) {
    throw new Error('Apenas membros da Promotoria da Coroa decidem sobre denúncias.');
  }
  const list = snap.world.cpsComplaints || [];
  const target = list.find((c) => c.id === complaintId);
  if (!target) throw new Error('Denúncia não encontrada.');
  const cleanNote = note.trim().slice(0, 500);
  if (action === 'reject' && cleanNote.length < 3) {
    throw new Error('Informe a justificativa do arquivamento/recusa.');
  }

  let nextInquiries = [...(snap.world.policeInquiries || [])];
  let nextCases = await getExtrasArray<CourtCase>('courtCases');
  let linkedCaseId = target.caseId;
  let linkedInquiryId = target.inquiryId;
  const now = Date.now();

  if (action === 'send_to_police' && !linkedInquiryId) {
    const inq: PoliceInquiry = {
      id: genId('inq'),
      number: `INQ-${String(nextInquiries.length + 1).padStart(3, '0')}/2026`,
      title: `Requisição da Promotoria: ${target.title}`,
      targetUserId: target.targetUserId,
      targetName: target.targetName,
      summary: `${target.summary}${cleanNote ? ` · Diligência solicitada: ${cleanNote}` : ''}`,
      findings: [],
      status: 'open',
      officerId: me.userId,
      officerName: `Encaminhado pela Promotoria (${me.politicalName})`,
      complaintId: target.id,
      ...(target.docUrl ? { docUrl: target.docUrl } : {}),
      ...(target.pdfDataUrl ? { pdfDataUrl: target.pdfDataUrl, pdfName: target.pdfName } : {}),
      createdAt: now,
      updatedAt: now,
    };
    linkedInquiryId = inq.id;
    nextInquiries = [inq, ...nextInquiries];
  }

  if (action === 'indict' && !linkedCaseId) {
    const newCase: CourtCase = {
      id: genId('case'),
      number: `SC-${String(nextCases.length + 1).padStart(3, '0')}/2026`,
      title: `[Denúncia CPS] ${target.title}`,
      type: 'criminal_cps',
      plaintiffId: me.userId,
      plaintiffName: `Promotoria da Coroa (${me.politicalName})`,
      defendantName: target.targetName,
      targetUserId: target.targetUserId,
      summary: `${target.summary}${cleanNote ? ` · Parecer Ministerial: ${cleanNote}` : ''}`,
      ...(target.docUrl ? { docUrl: target.docUrl } : {}),
      ...(target.pdfDataUrl ? { pdfDataUrl: target.pdfDataUrl, pdfName: target.pdfName } : {}),
      status: 'filed',
      createdAt: now,
      updatedAt: now,
    };
    linkedCaseId = newCase.id;
    nextCases = [newCase, ...nextCases];
    await setExtrasArray('courtCases', nextCases);
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'supreme_court',
      title: `Denúncia Criminal Oferecida pela Promotoria: ${newCase.number}`,
      body: `A Promotoria da Coroa denunciou ${target.targetName} em "${target.title}".`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });
  }

  const nextStatus: CpsComplaint['status'] =
    action === 'accept'
      ? 'accepted'
      : action === 'reject'
      ? 'rejected'
      : action === 'send_to_police'
      ? 'sent_to_police'
      : 'indicted';

  const cpsComplaints = list.map((c) =>
    c.id === complaintId
      ? {
          ...c,
          status: nextStatus,
          decisionNote: cleanNote || c.decisionNote,
          decidedByName: me.politicalName,
          caseId: linkedCaseId,
          inquiryId: linkedInquiryId,
          updatedAt: now,
        }
      : c
  );

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { cpsComplaints, policeInquiries: nextInquiries, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({
    world: { ...snap.world, cpsComplaints, policeInquiries: nextInquiries },
    courtCases: nextCases,
  });
}

const ELECTORAL_VIOLATION_LABELS_PT: Record<ElectoralViolationType, string> = {
  boca_de_urna: 'Boca de Urna',
  propaganda_irregular: 'Propaganda Irregular',
  compra_votos_abuso: 'Compra de Votos / Abuso de Poder',
  desinformacao_eleitoral: 'Desinformação Eleitoral',
};

export async function fsSubmitElectoralComplaint(payload: {
  violationType: ElectoralViolationType;
  electionId?: string;
  targetUserId?: string;
  targetName: string;
  summary: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty || isMonarchCitizen(me)) {
    throw new Error('A Família Real permanece neutra e não protocola denúncias eleitorais.');
  }
  const summary = payload.summary.trim().slice(0, 700);
  const targetCit = payload.targetUserId
    ? snap.citizens?.find((c) => c.userId === payload.targetUserId)
    : undefined;
  const targetName =
    payload.targetName.trim().slice(0, 80) ||
    targetCit?.politicalName ||
    'Candidato(a) / Partido';
  if (summary.length < 5) {
    throw new Error('Descreva a infração eleitoral com pelo menos 5 caracteres.');
  }
  const violationLabel =
    ELECTORAL_VIOLATION_LABELS_PT[payload.violationType] || 'Infração Eleitoral';
  const linkedElec = payload.electionId
    ? snap.elections?.find((e) => e.id === payload.electionId)
    : undefined;
  const list = snap.world.electoralComplaints || [];
  const att = cleanAttachmentInput(payload);
  const now = Date.now();
  const complaint: ElectoralComplaint = {
    id: genId('ecmp'),
    number: `CE-${String(list.length + 1).padStart(3, '0')}/2026`,
    violationType: payload.violationType,
    violationLabel,
    ...(linkedElec ? { electionId: linkedElec.id, electionTitle: linkedElec.title } : {}),
    targetUserId: payload.targetUserId || undefined,
    targetName,
    summary,
    authorId: me.userId,
    authorName: me.politicalName,
    authorParty: me.party,
    status: 'pending',
    ...att,
    createdAt: now,
    updatedAt: now,
  };
  const electoralComplaints = [complaint, ...list];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { electoralComplaints, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, electoralComplaints } });
}

export async function fsJudgeElectoralComplaint(
  complaintId: string,
  decision: 'archived' | 'warning' | 'revoked' | 'ineligible',
  note: string,
  options?: { sendCopyToCps?: boolean; ineligibleDays?: number }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const list = snap.world.electoralComplaints || [];
  const target = list.find((c) => c.id === complaintId);
  if (!target) throw new Error('Denúncia eleitoral não encontrada.');

  const cleanNote = note.trim().slice(0, 500);
  if (cleanNote.length < 3) {
    throw new Error('Informe a fundamentação oficial da Comissão Eleitoral.');
  }

  const now = Date.now();
  const days =
    decision === 'ineligible'
      ? Math.max(1, Math.min(90, Math.round(Number(options?.ineligibleDays || 7))))
      : undefined;
  const ineligibleUntilAt = days ? now + days * 86_400_000 : undefined;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  let nextElections = [...(snap.elections || [])];

  // Se houver cassação ou inelegibilidade, cassa candidaturas abertas do denunciado
  if ((decision === 'revoked' || decision === 'ineligible') && target.targetUserId) {
    const updatedElections: Election[] = [];
    for (const el of nextElections) {
      if (el.status === 'finished') {
        updatedElections.push(el);
        continue;
      }
      const hasMatch = (el.candidates || []).some(
        (c) => c.userId === target.targetUserId && c.status !== 'revoked'
      );
      if (!hasMatch) {
        updatedElections.push(el);
        continue;
      }
      const nextCands: ElectionCandidate[] = [];
      for (const c of el.candidates || []) {
        if (c.userId === target.targetUserId && c.status !== 'revoked') {
          const targetHouse = c.houseId || inferPrimaryHouseForElection(el);
          const resolved = await resolveCandidateDocRef(
            firestoreMod,
            db,
            el.id,
            targetHouse,
            c.userId
          );
          const candRef = resolved
            ? resolved.ref
            : firestoreMod.doc(db, 'candidatos', c.id || `${el.id}__${targetHouse}__${c.userId}`);
          const reason = `Cassação pela Comissão Eleitoral (${target.number}): ${cleanNote}`.slice(0, 400);
          await firestoreMod
            .setDoc(
              candRef,
              {
                status: 'revoked',
                judgmentReason: reason,
                judgedBy: me.politicalName,
                judgedAt: now,
                electionId: el.id,
                houseId: targetHouse,
                userId: c.userId,
              },
              { merge: true }
            )
            .catch(() => {});
          nextCands.push({
            ...c,
            status: 'revoked',
            judgmentReason: reason,
            judgedBy: me.politicalName,
            judgedAt: now,
          });
        } else {
          nextCands.push(c);
        }
      }
      updatedElections.push({ ...el, candidates: nextCands, updatedAt: now });
    }
    nextElections = updatedElections;
  }

  let nextCpsList = [...(snap.world.cpsComplaints || [])];
  let cpsComplaintId = target.cpsComplaintId;
  const sendCopyToCps = Boolean(options?.sendCopyToCps);
  if (sendCopyToCps && !cpsComplaintId) {
    const newCps: CpsComplaint = {
      id: genId('cps'),
      number: `DEN-${String(nextCpsList.length + 1).padStart(3, '0')}/2026`,
      title: `[Crime Eleitoral · ${target.number}] ${target.violationLabel}`,
      targetUserId: target.targetUserId,
      targetName: target.targetName,
      summary: `${target.summary} · Encaminhamento da Comissão Eleitoral: ${cleanNote}`.slice(0, 600),
      status: 'pending',
      authorId: me.userId,
      authorName: `Comissão Eleitoral (${me.politicalName})`,
      ...(target.docUrl ? { docUrl: target.docUrl } : {}),
      ...(target.pdfDataUrl ? { pdfDataUrl: target.pdfDataUrl, pdfName: target.pdfName } : {}),
      createdAt: now,
      updatedAt: now,
    };
    cpsComplaintId = newCps.id;
    nextCpsList = [newCps, ...nextCpsList];
  }

  const electoralComplaints: ElectoralComplaint[] = list.map((c) =>
    c.id === complaintId
      ? {
          ...c,
          status: decision,
          decisionNote: cleanNote,
          decidedByName: me.politicalName,
          decidedAt: now,
          forwardedToCps: Boolean(c.forwardedToCps || sendCopyToCps),
          ...(cpsComplaintId ? { cpsComplaintId } : {}),
          ...(days ? { ineligibleDays: days, ineligibleUntilAt } : {}),
          updatedAt: now,
        }
      : c
  );

  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      electoralComplaints,
      cpsComplaints: nextCpsList,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  const sanctionLabel =
    decision === 'archived'
      ? 'Arquivada (Improcedente)'
      : decision === 'warning'
      ? 'Advertência Oficial Aplicada'
      : decision === 'revoked'
      ? 'Cassação de Candidatura/Mandato'
      : `Inelegibilidade Temporária (${days} dia(s))`;

  const gazetteEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'electoral_commission',
    title: `Julgamento Eleitoral ${target.number}: ${sanctionLabel}`,
    body: `Infração: ${target.violationLabel} · Representado(a): ${target.targetName}. Decisão da Comissão Eleitoral: ${sanctionLabel}. Fundamentação: ${cleanNote}${
      sendCopyToCps ? ' (Cópia encaminhada à Promotoria da Coroa para apuração criminal.)' : ''
    }`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  };
  await pushGazetteDoc(gazetteEntry);

  if (target.targetUserId) {
    await pushNotificationDoc(
      target.targetUserId,
      `Decisão da Comissão Eleitoral (${target.number})`,
      `${sanctionLabel} — ${cleanNote}`,
      'powers'
    ).catch(() => {});
  }

  return buildUpdatedSnapshot({
    world: {
      ...snap.world,
      electoralComplaints,
      cpsComplaints: nextCpsList,
    },
    elections: nextElections,
    gazette: [gazetteEntry, ...(snap.gazette || [])],
  });
}

// Metropolitan Police (Polícia Metropolitana)
export async function fsOpenPoliceInquiry(payload: {
  title: string;
  targetUserId?: string;
  targetName: string;
  summary: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty || !isScotlandYardMember(snap.world, me.userId)) {
    throw new Error('Apenas membros da Polícia Metropolitana podem instaurar inquéritos policiais.');
  }
  const title = payload.title.trim().slice(0, 120);
  const summary = payload.summary.trim().slice(0, 600);
  const targetCit = payload.targetUserId ? snap.citizens?.find((c) => c.userId === payload.targetUserId) : undefined;
  const targetName = payload.targetName.trim().slice(0, 80) || targetCit?.politicalName || 'Investigado(a)';
  if (title.length < 3 || summary.length < 5) throw new Error('Preencha título e objeto do inquérito.');

  const list = snap.world.policeInquiries || [];
  const att = cleanAttachmentInput(payload);
  const inquiry: PoliceInquiry = {
    id: genId('inq'),
    number: `INQ-${String(list.length + 1).padStart(3, '0')}/2026`,
    title,
    targetUserId: payload.targetUserId || undefined,
    targetName,
    summary,
    findings: [],
    status: 'open',
    officerId: me.userId,
    officerName: me.politicalName,
    ...att,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const policeInquiries = [inquiry, ...list];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { policeInquiries, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, policeInquiries } });
}

export async function fsAddPoliceInquiryNote(
  inquiryId: string,
  text: string,
  outcome: 'note' | 'conclude_cps' | 'archive' = 'note',
  opts?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty || !isScotlandYardMember(snap.world, me.userId)) {
    throw new Error('Apenas membros da Polícia Metropolitana registram diligências.');
  }
  const list = snap.world.policeInquiries || [];
  const target = list.find((i) => i.id === inquiryId);
  if (!target) throw new Error('Inquérito não encontrado.');
  const cleanText = text.trim().slice(0, 600);
  if (cleanText.length < 3) throw new Error('Descreva a diligência ou relatório final.');

  const att = cleanAttachmentInput(opts);
  const now = Date.now();
  const finding = {
    id: genId('dil'),
    authorName: me.politicalName,
    text: cleanText,
    ...att,
    createdAt: now,
  };
  const nextStatus: PoliceInquiry['status'] =
    outcome === 'conclude_cps' ? 'concluded_cps' : outcome === 'archive' ? 'archived' : target.status;

  const policeInquiries = list.map((i) =>
    i.id === inquiryId
      ? { ...i, status: nextStatus, findings: [...(i.findings || []), finding], updatedAt: now }
      : i
  );

  let cpsComplaints = [...(snap.world.cpsComplaints || [])];
  if (outcome === 'conclude_cps') {
    const newComp: CpsComplaint = {
      id: genId('cps'),
      number: `DEN-${String(cpsComplaints.length + 1).padStart(3, '0')}/2026`,
      title: `Relatório Final ${target.number}: ${target.title}`,
      targetUserId: target.targetUserId,
      targetName: target.targetName,
      summary: `${target.summary} · Conclusão Policial (${me.politicalName}): ${cleanText}`,
      status: 'pending',
      inquiryId: target.id,
      authorId: me.userId,
      authorName: `Polícia Metropolitana (${me.politicalName})`,
      ...att,
      createdAt: now,
      updatedAt: now,
    };
    cpsComplaints = [newComp, ...cpsComplaints];
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { policeInquiries, cpsComplaints, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, policeInquiries, cpsComplaints } });
}

// National Audit Office (Tribunal de Contas Nacional + Parecer Orçamentário)
export async function fsCreateAuditReport(payload: {
  targetType: 'ministry' | 'treasury' | 'tender';
  targetLabel: string;
  ministryId?: string;
  verdict: 'regular' | 'reservations' | 'irregular';
  summary: string;
  amountAuditedGBP?: number;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty && !isAuditOfficeMember(snap.world, me.userId)) {
    throw new Error('Apenas Auditores do Tribunal de Contas Nacional ou a Administradora emitem relatórios de auditoria.');
  }
  const summary = payload.summary.trim().slice(0, 600);
  if (summary.length < 5) throw new Error('Informe os achados técnicos da auditoria.');

  const list = snap.world.auditReports || [];
  const att = cleanAttachmentInput(payload);
  const report: AuditReport = {
    id: genId('aud'),
    number: `TCN-${String(list.length + 1).padStart(3, '0')}/2026`,
    targetType: payload.targetType,
    targetLabel: payload.targetLabel.trim().slice(0, 120) || 'Tesouro do Reino Unido',
    ministryId: payload.ministryId,
    verdict: payload.verdict,
    summary,
    amountAuditedGBP: typeof payload.amountAuditedGBP === 'number' && payload.amountAuditedGBP > 0 ? Math.round(payload.amountAuditedGBP) : undefined,
    auditorId: me.userId,
    auditorName: me.politicalName,
    ...att,
    createdAt: Date.now(),
  };
  const auditReports = [report, ...list];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { auditReports, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  const verdictLabel =
    report.verdict === 'regular' ? 'Contas Regulares' : report.verdict === 'reservations' ? 'Aprovado com Ressalvas' : 'Irregularidades Apontadas';
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Auditoria ${report.number} (${verdictLabel}): ${report.targetLabel}`,
    body: `Emitida por ${me.politicalName}: ${summary}`,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world: { ...snap.world, auditReports } });
}

export async function fsReviewBudgetByAudit(
  budgetId: string,
  verdict: BudgetAuditOpinion['verdict'],
  summary: string,
  opts?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty && !isAuditOfficeMember(snap.world, me.userId)) {
    throw new Error('Apenas Auditores do Tribunal de Contas Nacional ou a Administradora emitem parecer sobre o Orçamento.');
  }
  const cleanSummary = summary.trim().slice(0, 600);
  if (cleanSummary.length < 5) throw new Error('Informe o parecer técnico sobre o Orçamento.');
  const budget = (snap.world.budgets || []).find((b) => b.id === budgetId);
  if (!budget) throw new Error('Orçamento não encontrado.');

  const att = cleanAttachmentInput(opts);
  const now = Date.now();
  const auditOpinion: BudgetAuditOpinion = {
    verdict,
    summary: cleanSummary,
    auditorName: me.politicalName,
    ...att,
    createdAt: now,
  };
  const budgets = (snap.world.budgets || []).map((b) =>
    b.id === budgetId ? { ...b, auditOpinion, updatedAt: now } : b
  );
  const report: AuditReport = {
    id: genId('aud'),
    number: `TCN-${String((snap.world.auditReports || []).length + 1).padStart(3, '0')}/2026`,
    targetType: 'budget',
    targetLabel: `Parecer Orçamentário: ${budget.title}`,
    budgetId: budget.id,
    verdict: verdict === 'favorable' ? 'regular' : verdict === 'reservations' ? 'reservations' : 'irregular',
    summary: cleanSummary,
    amountAuditedGBP: budget.totalGBP,
    auditorId: me.userId,
    auditorName: me.politicalName,
    ...att,
    createdAt: now,
  };
  const auditReports = [report, ...(snap.world.auditReports || [])];

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { budgets, auditReports, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );

  const vLabel = verdict === 'favorable' ? 'Parecer Favorável' : verdict === 'reservations' ? 'Favorável com Ressalvas' : 'Parecer Contrário';
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Tribunal de Contas · ${vLabel} ao Orçamento`,
    body: `${budget.title} — Auditor(a) ${me.politicalName}: ${cleanSummary}`,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: now,
  });
  return buildUpdatedSnapshot({ world: { ...snap.world, budgets, auditReports } });
}

export async function fsReportAuditIrregularity(payload: {
  title: string;
  targetName: string;
  targetUserId?: string;
  amountGBP?: number;
  summary: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty && !isAuditOfficeMember(snap.world, me.userId)) {
    throw new Error('Apenas membros ativos do Tribunal de Contas Nacional ou a Administradora podem representar irregularidades.');
  }
  const cleanTitle = payload.title.trim().slice(0, 120);
  const cleanTarget = payload.targetName.trim().slice(0, 100) || 'Órgão / Agente Público';
  const cleanSummary = payload.summary.trim().slice(0, 600);
  if (cleanTitle.length < 3 || cleanSummary.length < 5) {
    throw new Error('Informe o título e a descrição técnica da irregularidade.');
  }

  const now = Date.now();
  const att = cleanAttachmentInput(payload);
  const existingReports = snap.world.auditReports || [];
  const report: AuditReport = {
    id: genId('aud'),
    number: `TCN-${String(existingReports.length + 1).padStart(3, '0')}/2026`,
    targetType: 'treasury',
    targetLabel: `Representação Fiscal: ${cleanTitle} (${cleanTarget})`,
    verdict: 'irregular',
    summary: cleanSummary,
    amountAuditedGBP: typeof payload.amountGBP === 'number' && payload.amountGBP > 0 ? Math.round(payload.amountGBP) : undefined,
    auditorId: me.userId,
    auditorName: me.politicalName,
    ...att,
    createdAt: now,
  };
  const auditReports = [report, ...existingReports];

  const existingCps = snap.world.cpsComplaints || [];
  const cpsEntry: CpsComplaint = {
    id: genId('cps'),
    number: `CPS-${String(existingCps.length + 1).padStart(3, '0')}/2026`,
    title: `Representação TCN · ${cleanTitle}`,
    targetUserId: payload.targetUserId || undefined,
    targetName: cleanTarget,
    summary: `[Representação do Tribunal de Contas Nacional · ${report.number}] ${cleanSummary}`,
    status: 'pending',
    authorId: me.userId,
    authorName: `${me.politicalName} (Tribunal de Contas Nacional)`,
    ...att,
    createdAt: now,
    updatedAt: now,
  };
  const cpsComplaints = [cpsEntry, ...existingCps];

  const rawCases = await getExtrasArray<CourtCase>('courtCases');
  const cleanCases = rawCases.filter((c) => !isLegacyRemovedCourtCase(c));
  const courtCase: CourtCase = {
    id: genId('case'),
    number: `SC-${String(cleanCases.length + 1).padStart(3, '0')}`,
    title: `Representação Fiscal TCN · ${cleanTitle}`,
    type: 'crown_petition',
    plaintiffId: me.userId,
    plaintiffName: `Tribunal de Contas Nacional (${me.politicalName})`,
    defendantName: cleanTarget,
    targetUserId: payload.targetUserId || undefined,
    isHabeasCorpus: false,
    summary: `[${report.number}] ${cleanSummary}`,
    ...att,
    status: 'filed',
    createdAt: now,
    updatedAt: now,
  };
  const nextCases = [courtCase, ...cleanCases];

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      auditReports,
      cpsComplaints,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  await setExtrasArray('courtCases', nextCases);

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'supreme_court',
    title: `Representação do Tribunal de Contas · ${report.number}`,
    body: `${me.politicalName} encaminhou representação por irregularidade fiscal/improbidade contra ${cleanTarget} à Promotoria da Coroa e à Suprema Corte: ${cleanSummary}`,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: now,
  });

  const recipients = new Set<string>([
    ...(snap.world.cps || []).map((s) => s.userId),
    ...(snap.world.supremeCourt || []).map((s) => s.userId),
  ]);
  for (const uid of recipients) {
    if (uid && uid !== me.userId) {
      await pushNotificationDoc(
        uid,
        `Representação TCN · ${report.number}`,
        `O Tribunal de Contas encaminhou relatório de irregularidade contra ${cleanTarget}.`,
        'powers'
      );
    }
  }

  return buildUpdatedSnapshot({
    world: { ...snap.world, auditReports, cpsComplaints },
    courtCases: nextCases,
  });
}

export async function fsCreateOpenContract(payload: {
  title: string;
  companyId: string;
  description: string;
  amountGBP: number;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const isPM = snap.world.pmUserId === me.userId;
  const isTreasury = snap.world.cabinet?.treasury?.userId === me.userId;
  if (!me.isRoyalty && !isPM && !isTreasury) {
    throw new Error('Apenas o Primeiro-Ministro ou o(a) Secretário(a) do Tesouro podem firmar contratos abertos.');
  }
  const amountGBP = Math.round(Number(payload.amountGBP) || 0);
  if (amountGBP <= 0) throw new Error('Valor de contrato inválido.');
  if (snap.world.treasuryBalance < amountGBP) {
    throw new Error(`Saldo insuficiente no Tesouro da União (£${formatGBP(snap.world.treasuryBalance)}).`);
  }

  const companies = await getExtrasArray<Company>('companies');
  const compIdx = companies.findIndex((c) => c.id === payload.companyId && c.authorized);
  if (compIdx === -1) throw new Error('Empresa autorizada não encontrada no Cartório.');
  const comp = companies[compIdx];

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const contractId = genId('contract');
  const contract: OpenContract = {
    id: contractId,
    title: payload.title.trim().slice(0, 100),
    companyId: comp.id,
    companyName: comp.name,
    description: payload.description.trim().slice(0, 400),
    amountGBP,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };

  const nextContracts = [contract, ...(await getExtrasArray<OpenContract>('openContracts'))];
  await setExtrasArray('openContracts', nextContracts);

  const nextTreasury = snap.world.treasuryBalance - amountGBP;
  const nextCompanyCash = (comp.cashGBP || 0) + amountGBP;
  const updatedCompanies = [...companies];
  updatedCompanies[compIdx] = { ...comp, cashGBP: nextCompanyCash, updatedAt: Date.now() };
  await setExtrasArray('companies', updatedCompanies);

  const world = { ...snap.world, treasuryBalance: nextTreasury };
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { treasuryBalance: nextTreasury, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: 'treasury',
    fromName: 'Tesouro da União',
    toId: comp.id,
    toName: comp.name,
    amountGBP,
    category: 'company',
    description: `Contrato Público: ${contract.title} (${contract.description})`,
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTx = [tx, ...txList];
  await setExtrasArray('transactions', nextTx);

  await pushNotificationDoc(
    comp.ownerId,
    'Contrato Público Firmado',
    `Sua empresa "${comp.name}" recebeu o contrato público "${contract.title}" no valor de ${formatGBP(amountGBP)}. Os fundos foram creditados no caixa da empresa.`,
    'companies'
  );

  return buildUpdatedSnapshot({
    world,
    companies: updatedCompanies,
    openContracts: nextContracts,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
    treasuryTransactions: nextTx
      .filter((t) => t.fromId === 'treasury' || t.toId === 'treasury' || t.category === 'tax')
      .slice(0, 30),
  });
}

export async function fsPayPublicPayroll(payload: { salaryGBP: number }): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const isPM = snap.world.pmUserId === me.userId;
  const isTreasury = snap.world.cabinet?.treasury?.userId === me.userId;
  if (!me.isRoyalty && !isPM && !isTreasury) {
    throw new Error('Apenas o Primeiro-Ministro ou o(a) Secretário(a) do Tesouro podem autorizar a folha salarial pública.');
  }
  const salaryGBP = Math.round(Number(payload.salaryGBP) || 0);
  if (salaryGBP <= 0) throw new Error('Valor de salário inválido.');

  const w = snap.world;
  const officeHolderIds = new Set<string>();
  if (w.pmUserId) officeHolderIds.add(w.pmUserId);
  if (w.deputyPmUserId) officeHolderIds.add(w.deputyPmUserId);
  if (w.speakerCommonsUserId) officeHolderIds.add(w.speakerCommonsUserId);
  if (w.lordSpeakerUserId) officeHolderIds.add(w.lordSpeakerUserId);
  if (w.supremeCourtPresidentId) officeHolderIds.add(w.supremeCourtPresidentId);
  if (w.centralBankGovernorId) officeHolderIds.add(w.centralBankGovernorId);
  if (w.notaryHeadId) officeHolderIds.add(w.notaryHeadId);
  if (w.cabinet) {
    Object.values(w.cabinet).forEach((c) => {
      if (c?.userId) officeHolderIds.add(c.userId);
    });
  }
  (w.commonsSeats || []).forEach((s) => officeHolderIds.add(s.userId));
  (w.lordsSeats || []).forEach((s) => officeHolderIds.add(s.userId));
  (w.supremeCourt || []).forEach((s) => officeHolderIds.add(s.userId));
  (w.cps || []).forEach((s) => officeHolderIds.add(s.userId));
  (w.scotlandYard || []).forEach((s) => officeHolderIds.add(s.userId));
  (w.auditOffice || []).forEach((s) => officeHolderIds.add(s.userId));
  (w.obrOffice || []).forEach((s) => officeHolderIds.add(s.userId));
  (w.electoralCommission || []).forEach((s) => officeHolderIds.add(s.userId));
  (w.monetaryCommittee || []).forEach((s) => officeHolderIds.add(s.userId));
  (w.notaryStaff || []).forEach((s) => officeHolderIds.add(s.userId));
  if (w.nations) {
    Object.values(w.nations).forEach((n) => {
      if (n?.firstMinisterId) officeHolderIds.add(n.firstMinisterId);
    });
  }
  if (w.devolvedSeats) {
    Object.values(w.devolvedSeats).forEach((arr) => {
      arr.forEach((s) => officeHolderIds.add(s.userId));
    });
  }

  const holderIdsArray = Array.from(officeHolderIds);
  const totalHolders = holderIdsArray.length;
  if (totalHolders === 0) throw new Error('Nenhum ocupante de cargo público registrado para receber pagamento.');
  const totalPayrollGBP = salaryGBP * totalHolders;
  if (w.treasuryBalance < totalPayrollGBP) {
    throw new Error(`Tesouro insuficiente para pagar folha de ${totalHolders} ocupantes (£${formatGBP(totalPayrollGBP)} necessários).`);
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const batch = firestoreMod.writeBatch(db);
  const citizensList = snap.citizens || [];
  const updatedCitizensMap = new Map<string, Citizen>();

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const nextTx = [...txList];
  const now = Date.now();

  for (const uid of holderIdsArray) {
    const cit = citizensList.find((c) => c.userId === uid);
    if (!cit) continue;
    const primaryAcc = getCitizenPrimaryBankAccount(cit);
    const nextBalance = cit.balanceGBP + salaryGBP;
    const updatedCit: Citizen = { ...cit, balanceGBP: nextBalance, updatedAt: now };
    updatedCitizensMap.set(uid, updatedCit);
    batch.update(firestoreMod.doc(db, 'jogadores', uid), {
      balanceGBP: nextBalance,
      updatedAt: firestoreMod.serverTimestamp(),
    });

    nextTx.unshift({
      id: genId('tx'),
      fromId: 'treasury',
      fromName: 'Tesouro de Sua Majestade',
      toId: cit.userId,
      toName: `${cit.politicalName} · ${primaryAcc?.bankName || 'Conta Corrente'}`,
      amountGBP: salaryGBP,
      category: 'salary',
      description: `Salário de Cargo Público (${formatGBP(salaryGBP)}) pago pelo Tesouro`,
      claimed: true,
      createdAt: now,
    });
  }

  const nextTreasury = w.treasuryBalance - totalPayrollGBP;
  const world = { ...w, treasuryBalance: nextTreasury };
  batch.update(firestoreMod.doc(db, 'mundo_estado', 'reino_unido'), {
    treasuryBalance: nextTreasury,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  await batch.commit();
  await setExtrasArray('transactions', nextTx);

  const nextCitizens = citizensList.map((c) => updatedCitizensMap.get(c.userId) || c);
  const updatedMe = updatedCitizensMap.get(me.userId) || me;

  return buildUpdatedSnapshot({
    world,
    currentUser: updatedMe,
    citizens: nextCitizens,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
    treasuryTransactions: nextTx
      .filter((t) => t.fromId === 'treasury' || t.toId === 'treasury' || t.category === 'tax')
      .slice(0, 30),
  });
}

export async function fsRoyalSignNotaryDoc(docId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Apenas Sua Majestade (Administradora) pode apor a Assinatura Real e o Selo Real.');
  }
  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const now = Date.now();
  const signerLabel = snap.world.monarchName || me.politicalName || 'Elizabeth II, Regina';
  const signAll = docId === '__ALL__';
  const targetFound = signAll
    ? docsList.some((d) => d.signatureStatus !== 'signed')
    : docsList.some((d) => d.id === docId);

  if (!targetFound) {
    throw new Error(signAll ? 'Não há documentos pendentes de Assinatura Real.' : 'Documento do Cartório não encontrado.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  let nextCitizens = [...(snap.citizens || [])];
  const signedDocs: NotaryDocument[] = [];

  const nextDocs = docsList.map((d) => {
    const shouldSign = signAll ? d.signatureStatus !== 'signed' : d.id === docId;
    if (!shouldSign) return d;
    const sealCode = d.royalSealCode || `COROA-${d.protocol.replace(/[^A-Z0-9]/gi, '').slice(-6)}-${String(now).slice(-4)}`;
    const resolvedRoyalSigner =
      d.type === 'passaporte'
        ? formatMonarchRoyalSignature(signerLabel)
        : d.type === 'nascimento'
        ? formatMonarchInitialR(signerLabel)
        : signerLabel;
    const updatedDoc: NotaryDocument = {
      ...d,
      crownNumber:
        d.type === 'passaporte'
          ? resolvePassportSequentialNumber(docsList, d)
          : d.crownNumber ||
            `HMG-CO-${new Date(d.createdAt || now).getFullYear()}-${d.protocol.replace(/\D/g, '').slice(-5).padStart(5, '0')}`,
      signatureStatus: 'signed',
      royalSignedBy: resolvedRoyalSigner,
      royalSignedAt: now,
      royalSealCode: sealCode,
    };
    signedDocs.push(updatedDoc);
    return updatedDoc;
  });

  await setExtrasArray('notaryDocs', nextDocs);

  for (const sDoc of signedDocs) {
    const holderUid = sDoc.holderUserId || sDoc.involvedUserIds?.[0] || sDoc.authorId;
    if (
      holderUid &&
      (sDoc.type === 'identidade_eleitoral' || sDoc.type === 'passaporte')
    ) {
      const targetCit = nextCitizens.find((c) => c.userId === holderUid);
      if (targetCit && !targetCit.ukIdNumber) {
        const officialId =
          sDoc.type === 'identidade_eleitoral' && sDoc.crownNumber
            ? sDoc.crownNumber
            : formatUkIdNumber(targetCit.userId, targetCit.createdAt);
        await firestoreMod
          .updateDoc(firestoreMod.doc(db, 'jogadores', holderUid), {
            ukIdNumber: officialId,
            updatedAt: firestoreMod.serverTimestamp(),
          })
          .catch(() => {});
        nextCitizens = nextCitizens.map((c) =>
          c.userId === holderUid ? { ...c, ukIdNumber: officialId } : c
        );
      }
    }
    if (holderUid && holderUid !== me.userId) {
      await pushNotificationDoc(
        holderUid,
        'Documento Assinado pela Monarca',
        `Seu documento "${sDoc.title}" (${sDoc.crownNumber || sDoc.protocol}) recebeu a Assinatura Oficial e o Selo Real da Coroa Britânica.`,
        'profile'
      ).catch(() => {});
    }
  }

  const nextMe = nextCitizens.find((c) => c.userId === me.userId) || me;
  return buildUpdatedSnapshot({
    currentUser: nextMe,
    citizens: nextCitizens,
    notaryDocs: nextDocs,
  });
}

export async function fsNotarySignDoc(docId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const auth = getNotaryAuthority(snap.world, me);
  if (!auth.canManage) {
    throw new Error(
      'Somente o(a) Responsável pelo Cartório, Tabelião(ã) nomeado(a) ou Administrador(a) pode assinar e liberar registros civis.'
    );
  }
  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const now = Date.now();
  const signerName =
    resolveOfficialCitizenName(me, docsList).fullDisplay || me.politicalName || 'Oficial do Cartório';
  const signAll = docId === '__ALL__';
  const targetFound = signAll
    ? docsList.some((d) => d.type === 'nascimento' && d.notarySignatureStatus === 'pending')
    : docsList.some((d) => d.id === docId);

  if (!targetFound) {
    throw new Error(
      signAll
        ? 'Não há certidões pendentes de assinatura do Responsável pelo Cartório.'
        : 'Certidão do Cartório não encontrada.'
    );
  }

  const signedDocs: NotaryDocument[] = [];
  const nextDocs = docsList.map((d) => {
    const shouldSign = signAll
      ? d.type === 'nascimento' && d.notarySignatureStatus === 'pending'
      : d.id === docId;
    if (!shouldSign) return d;
    const updatedDoc: NotaryDocument = {
      ...d,
      notarySignatureStatus: 'signed',
      notarySignedBy: signerName,
      notarySignedAt: now,
    };
    signedDocs.push(updatedDoc);
    return updatedDoc;
  });

  await setExtrasArray('notaryDocs', nextDocs);

  for (const sDoc of signedDocs) {
    const holderUid = sDoc.holderUserId || sDoc.involvedUserIds?.[0] || sDoc.authorId;
    if (holderUid && holderUid !== me.userId) {
      await pushNotificationDoc(
        holderUid,
        'Certidão Assinada pelo Cartório',
        `Sua certidão "${sDoc.title}" (${sDoc.crownNumber || sDoc.protocol}) foi conferida e assinada por ${signerName} (Responsável pelo Cartório).`,
        'profile'
      ).catch(() => {});
    }
  }

  const nextCitizens = snap.citizens || [];
  const nextMe = nextCitizens.find((c) => c.userId === me.userId) || me;
  return buildUpdatedSnapshot({
    currentUser: nextMe,
    citizens: nextCitizens,
    notaryDocs: nextDocs,
  });
}

export async function fsPurgeLegacyAutoDocuments(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Apenas a Administradora (Monarca) pode executar a limpeza de documentos antigos.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');

  // Remove completely synthetic system stubs and legacy discontinued document types
  const keptDocs = docsList.filter(
    (d) => d.authorId !== 'system' && !isLegacyRemovedNotaryDoc(d)
  );
  if (keptDocs.length !== docsList.length) {
    await setExtrasArray('notaryDocs', keptDocs);
  }

  // Only citizens holding a manually issued unified identidade_eleitoral document keep their ukIdNumber
  const formalIdHolders = new Map<string, string>();
  for (const d of keptDocs) {
    if (d.type === 'identidade_eleitoral') {
      const uid = d.holderUserId || d.involvedUserIds?.[0] || d.authorId;
      if (uid && !formalIdHolders.has(uid)) {
        formalIdHolders.set(uid, d.crownNumber || '');
      }
    }
  }

  const batch = firestoreMod.writeBatch(db);
  let updates = 0;
  const nextCitizens = (snap.citizens || []).map((c) => {
    const shouldKeepId = formalIdHolders.has(c.userId);
    if (!shouldKeepId && c.ukIdNumber) {
      batch.update(firestoreMod.doc(db, 'jogadores', c.userId), {
        ukIdNumber: '',
        updatedAt: firestoreMod.serverTimestamp(),
      });
      updates += 1;
      return { ...c, ukIdNumber: '' };
    }
    return c;
  });

  if (updates > 0) {
    await batch.commit();
  }

  const nextMe = nextCitizens.find((c) => c.userId === me.userId) || me;
  return buildUpdatedSnapshot({
    currentUser: nextMe,
    citizens: nextCitizens,
    notaryDocs: keptDocs,
  });
}

// =====================================================================
// PART 2: DEVOLVED EXECUTIVES & LEGISLATURES (Scotland, Wales, N. Ireland)
// =====================================================================

function requireDevolvedNation(nationId: string): DevolvedNationId {
  if (!isDevolvedNationId(nationId)) {
    throw new Error('A Inglaterra é administrada diretamente por Westminster e não possui governo ou parlamento regional.');
  }
  return nationId;
}

function getOrInitDevolvedNation(world: WorldState, nationId: DevolvedNationId): DevolvedNationState {
  const raw = world.nations?.[nationId];
  return {
    firstMinisterId: raw?.firstMinisterId ?? null,
    firstMinisterName: raw?.firstMinisterName ?? null,
    presidingOfficerId: raw?.presidingOfficerId ?? null,
    presidingOfficerName: raw?.presidingOfficerName ?? null,
    speakerElection: raw?.speakerElection ?? null,
    treasuryBalance:
      raw?.treasuryBalance ??
      (nationId === 'scotland' ? 120_000_000 : nationId === 'wales' ? 85_000_000 : 75_000_000),
    taxRate: raw?.taxRate ?? 20,
    cabinet: raw?.cabinet ? { ...raw.cabinet } : {},
    departmentActions: Array.isArray(raw?.departmentActions) ? [...raw.departmentActions] : [],
    budgets: Array.isArray(raw?.budgets) ? [...raw.budgets] : [],
    summons: Array.isArray(raw?.summons) ? [...raw.summons] : [],
    committees: Array.isArray(raw?.committees) ? [...raw.committees] : [],
    noConfidenceMotions: Array.isArray(raw?.noConfidenceMotions) ? [...raw.noConfidenceMotions] : [],
  };
}

function isDevolvedVoter(world: WorldState, me: Citizen, nationId: DevolvedNationId): boolean {
  if (me.isRoyalty || me.nation !== nationId) return false;
  const seats = world.devolvedSeats?.[nationId] || [];
  const nat = world.nations?.[nationId];
  return (
    seats.length === 0 ||
    seats.some((s) => s.userId === me.userId) ||
    nat?.firstMinisterId === me.userId ||
    nat?.presidingOfficerId === me.userId
  );
}

async function saveDevolvedNation(
  world: WorldState,
  nationId: DevolvedNationId,
  nextNation: DevolvedNationState
): Promise<WorldState> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextNations = {
    ...(world.nations || defaultWorldState().nations!),
    [nationId]: nextNation,
  };
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      nations: nextNations,
      ...(world.officeMandates ? { officeMandates: world.officeMandates } : {}),
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return { ...world, nations: nextNations };
}

export async function fsAppointRegionalMinister(
  nationId: NationId,
  ministryId: RegionalMinistryId,
  userId: string | null
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  if (me.isRoyalty || natState.firstMinisterId !== me.userId) {
    throw new Error(`Somente o(a) Primeiro-Ministro(a) de ${getNation(devId).name} pode nomear ou exonerar Secretários Regionais.`);
  }
  const meta = REGIONAL_MINISTRIES.find((m) => m.id === ministryId);
  if (!meta) throw new Error('Secretaria Regional inválida.');

  const prevEntry = natState.cabinet?.[ministryId];
  const nextCabinet: Partial<Record<RegionalMinistryId, RegionalCabinetEntry>> = { ...(natState.cabinet || {}) };

  if (!userId) {
    if (!prevEntry) throw new Error('Esta Secretaria Regional já está vaga.');
    delete nextCabinet[ministryId];
    const wCleared = withRecordedMandate(snap.world, `regionalCab:${devId}:${ministryId}`, null, null, 'regionalExecutiveDays');
    const nextWorld = await saveDevolvedNation(wCleared, devId, { ...natState, cabinet: nextCabinet });
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'regional_gazette',
      nationScope: devId,
      title: `Exoneração Regional (${getNation(devId).name}): ${meta.shortLabel}`,
      body: `${me.politicalName} exonerou ${prevEntry.nome} do cargo de ${meta.department}.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    return buildUpdatedSnapshot({ world: nextWorld });
  }

  const target = (snap.citizens || []).find((c) => c.userId === userId);
  if (!target || target.isRoyalty) throw new Error('Cidadão inválido para nomeação regional.');
  if (target.nation !== devId) {
    throw new Error(`Somente cidadãos residentes em ${getNation(devId).name} podem assumir pastas do Governo de ${getNation(devId).name}.`);
  }

  nextCabinet[ministryId] = {
    userId: target.userId,
    nome: target.politicalName,
    party: target.party,
    appointedDay: snap.world.day,
    budgetGBP: prevEntry?.budgetGBP || 0,
  };

  const wWithMandate = withRecordedMandate(
    snap.world,
    `regionalCab:${devId}:${ministryId}`,
    target.userId,
    target.politicalName,
    'regionalExecutiveDays'
  );
  const nextWorld = await saveDevolvedNation(wWithMandate, devId, { ...natState, cabinet: nextCabinet });
  await pushNotificationDoc(
    target.userId,
    `Nomeação para o Governo de ${getNation(devId).name}`,
    `${me.politicalName} nomeou você como ${meta.title} (${getNation(devId).executiveName}).`,
    'powers'
  ).catch(() => {});
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'regional_gazette',
    nationScope: devId,
    title: `Nomeação no Executivo (${getNation(devId).name}): ${meta.shortLabel}`,
    body: `${target.politicalName} (${getParty(target.party).shortName}) assumiu a ${meta.department} por nomeação de ${me.politicalName}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsExecuteRegionalMinistryAction(
  nationId: NationId,
  ministryId: RegionalMinistryId,
  payload: { actionTitle: string; description: string; costGBP: number }
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const meta = REGIONAL_MINISTRIES.find((m) => m.id === ministryId);
  if (!meta) throw new Error('Secretaria Regional inválida.');

  const sec = natState.cabinet?.[ministryId];
  const isFM = natState.firstMinisterId === me.userId;
  if (me.isRoyalty || (!isFM && sec?.userId !== me.userId)) {
    throw new Error(`Apenas o(a) titular da ${meta.department} ou o(a) Primeiro-Ministro(a) de ${getNation(devId).name} pode executar ações desta pasta.`);
  }

  const costGBP = Math.max(0, Math.round(Number(payload.costGBP) || 0));
  const deptBudget = sec?.budgetGBP || 0;
  let nextDeptBudget = deptBudget;
  let nextTreasury = natState.treasuryBalance;

  if (costGBP > 0) {
    if (deptBudget >= costGBP) {
      nextDeptBudget = deptBudget - costGBP;
    } else {
      const remainder = costGBP - deptBudget;
      if (natState.treasuryBalance < remainder) {
        throw new Error(`Verba insuficiente no orçamento da pasta (${formatGBP(deptBudget)}) e no Tesouro Regional (${formatGBP(natState.treasuryBalance)}).`);
      }
      nextDeptBudget = 0;
      nextTreasury = natState.treasuryBalance - remainder;
    }
  }

  const nextCabinet = { ...(natState.cabinet || {}) };
  if (sec) {
    nextCabinet[ministryId] = { ...sec, budgetGBP: nextDeptBudget };
  }

  const logEntry: RegionalMinistryActionLog = {
    id: genId('ract'),
    ministryId,
    ministryLabel: meta.department,
    actionTitle: payload.actionTitle.trim().slice(0, 120),
    description: payload.description.trim().slice(0, 500),
    costGBP,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };

  const nextWorld = await saveDevolvedNation(snap.world, devId, {
    ...natState,
    treasuryBalance: nextTreasury,
    cabinet: nextCabinet,
    departmentActions: [logEntry, ...(natState.departmentActions || [])].slice(0, 60),
  });

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'regional_gazette',
    nationScope: devId,
    title: `${meta.shortLabel} (${getNation(devId).name}): ${logEntry.actionTitle}`,
    body: `${logEntry.description}${costGBP > 0 ? ` · Custeio executado: ${formatGBP(costGBP)}.` : ''} · Responsável: ${me.politicalName}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });

  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsCreateRegionalMinuta(
  nationId: NationId,
  payload: {
    type: MinutaType;
    ministryId: RegionalMinistryId;
    title: string;
    body: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  }
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const meta = REGIONAL_MINISTRIES.find((m) => m.id === payload.ministryId);
  if (!meta) throw new Error('Secretaria Regional inválida.');
  const sec = natState.cabinet?.[payload.ministryId];
  const isFM = natState.firstMinisterId === me.userId;
  if (me.isRoyalty || (!isFM && sec?.userId !== me.userId)) {
    throw new Error(`Apenas o(a) Secretário(a) da pasta ou o(a) Primeiro-Ministro(a) de ${getNation(devId).name} pode protocolar minutas regionais.`);
  }

  const att = cleanAttachmentInput(payload);
  const item: MinisterialMinuta = {
    id: genId('rmin'),
    type: payload.type,
    ministryId: payload.ministryId,
    ministryLabel: `${meta.department} (${getNation(devId).name})`,
    title: payload.title.trim().slice(0, 120),
    body: payload.body.trim().slice(0, 800),
    scope: devId,
    nationId: devId,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    status: 'pending_pm',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const minutas = [item, ...(snap.world.minutas || [])];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { minutas, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, minutas } });
}

export async function fsReviewRegionalMinuta(
  nationId: NationId,
  minutaId: string,
  decision: 'approved' | 'rejected',
  pmNote?: string
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  if (me.isRoyalty || natState.firstMinisterId !== me.userId) {
    throw new Error(`Apenas o(a) Primeiro-Ministro(a) de ${getNation(devId).name} aprova ou devolve minutas regionais.`);
  }
  const target = (snap.world.minutas || []).find((m) => m.id === minutaId && (m.nationId === devId || m.scope === devId));
  if (!target || target.status !== 'pending_pm') {
    throw new Error('Minuta regional não encontrada ou já analisada.');
  }

  const minutas = (snap.world.minutas || []).map((m) =>
    m.id === minutaId
      ? { ...m, status: decision, pmNote: (pmNote || '').trim().slice(0, 300), reviewedByName: me.politicalName, updatedAt: Date.now() }
      : m
  );
  let nextWorld: WorldState = { ...snap.world, minutas };
  let nextBills = snap.bills || [];
  const { firestoreMod, db } = getActiveBundleOrThrow();

  if (decision === 'approved') {
    const att = {
      ...(target.docUrl ? { docUrl: target.docUrl } : {}),
      ...(target.pdfDataUrl ? { pdfDataUrl: target.pdfDataUrl, pdfName: target.pdfName } : {}),
    };
    if (target.type === 'bill_draft') {
      const catMap: Record<string, Bill['category']> = {
        cabinet_affairs: 'devolution',
        finance: 'economy',
        education: 'education',
        communications: 'communications',
        culture: 'culture',
        infrastructure_housing: 'infrastructure',
      };
      const id = genId('bill');
      const bill: Bill = {
        id,
        number: `PL Regional ${String(nextBills.length + 1).padStart(3, '0')}/2026`,
        title: target.title,
        summary: target.body,
        category: catMap[target.ministryId] || 'devolution',
        chamber: 'devolved',
        nationScope: devId,
        authorId: target.authorId,
        authorName: target.authorName,
        authorParty: snap.citizens?.find((c) => c.userId === target.authorId)?.party || me.party,
        status: 'commons_debate',
        yesVotes: 0,
        noVotes: 0,
        abstainVotes: 0,
        votedBy: [],
        nominalVotes: [],
        amendments: [],
        ...att,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await firestoreMod.setDoc(firestoreMod.doc(db, 'leis', id), {
        ...bill,
        createdAtMs: bill.createdAt,
        updatedAtMs: bill.updatedAt,
        createdAt: firestoreMod.serverTimestamp(),
        updatedAt: firestoreMod.serverTimestamp(),
      });
      nextBills = [bill, ...nextBills];
    } else if (target.type === 'decree_draft') {
      const dec: ExecutiveDecree = {
        id: genId('dec'),
        number: `Decreto Regional ${(nextWorld.decrees?.length || 0) + 1}/2026`,
        title: target.title,
        body: target.body,
        scope: devId,
        authorId: me.userId,
        authorName: `${target.authorName} (referendado por ${me.politicalName})`,
        ...att,
        createdAt: Date.now(),
      };
      nextWorld = { ...nextWorld, decrees: [dec, ...(nextWorld.decrees || [])] };
    }

    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'regional_gazette',
      nationScope: devId,
      title: `Ato Aprovado (${getNation(devId).name}): ${target.title}`,
      body: `${target.body} (Autoria: ${target.authorName} · Despacho: ${me.politicalName}).`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    });
  }

  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      minutas: nextWorld.minutas,
      decrees: nextWorld.decrees || [],
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: nextWorld, bills: nextBills });
}

export async function fsProposeRegionalBudget(
  nationId: NationId,
  payload: {
    title: string;
    summary: string;
    taxRatePct: number;
    ministryAllocations: Record<RegionalMinistryId, number>;
    officeSalariesGBP: {
      firstMinister: number;
      presidingOfficer: number;
      secretaries: number;
      members: number;
    };
  }
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const isFM = natState.firstMinisterId === me.userId;
  const isRegFinance = natState.cabinet?.finance?.userId === me.userId;
  if (me.isRoyalty || (!isFM && !isRegFinance)) {
    throw new Error(`Apenas o(a) Primeiro-Ministro(a) ou o(a) Secretário(a) de Finanças de ${getNation(devId).name} pode propor o Orçamento Regional.`);
  }

  const cleanAllocs: Record<RegionalMinistryId, number> = {
    cabinet_affairs: Math.max(0, Math.round(Number(payload.ministryAllocations?.cabinet_affairs) || 0)),
    finance: Math.max(0, Math.round(Number(payload.ministryAllocations?.finance) || 0)),
    education: Math.max(0, Math.round(Number(payload.ministryAllocations?.education) || 0)),
    communications: Math.max(0, Math.round(Number(payload.ministryAllocations?.communications) || 0)),
    culture: Math.max(0, Math.round(Number(payload.ministryAllocations?.culture) || 0)),
    infrastructure_housing: Math.max(0, Math.round(Number(payload.ministryAllocations?.infrastructure_housing) || 0)),
  };
  const cleanSalaries = {
    firstMinister: Math.max(0, Math.round(Number(payload.officeSalariesGBP?.firstMinister) || 0)),
    presidingOfficer: Math.max(0, Math.round(Number(payload.officeSalariesGBP?.presidingOfficer) || 0)),
    secretaries: Math.max(0, Math.round(Number(payload.officeSalariesGBP?.secretaries) || 0)),
    members: Math.max(0, Math.round(Number(payload.officeSalariesGBP?.members) || 0)),
  };
  const allocSum = Object.values(cleanAllocs).reduce((s, v) => s + v, 0);
  const salUnitSum = cleanSalaries.firstMinister + cleanSalaries.presidingOfficer + cleanSalaries.secretaries + cleanSalaries.members;
    const parsedRegTax = parseFlexibleDecimal(payload.taxRatePct);
    const safeRegTax = Number.isFinite(parsedRegTax)
      ? Math.min(80, Math.max(1, Math.round(parsedRegTax * 100) / 100))
      : (natState.taxRate || 20);
    const newBudget: RegionalBudget = {
    id: genId('rbud'),
    cycle: snap.world.cycle,
    title: (payload.title || `Orçamento de ${getNation(devId).name} · ${formatRealAccessShortDate()}`).trim().slice(0, 120),
    summary: (payload.summary || 'Distribuição das verbas das 6 Secretarias Regionais e folha do Parlamento Regional.').trim().slice(0, 500),
    taxRatePct: safeRegTax,
    totalGBP: allocSum + salUnitSum,
    ministryAllocations: cleanAllocs,
    officeSalariesGBP: cleanSalaries,
    authorId: me.userId,
    authorName: me.politicalName,
    status: 'voting',
    yesVotes: 0,
    noVotes: 0,
    votedBy: [],
    nominalVotes: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const nextWorld = await saveDevolvedNation(snap.world, devId, {
    ...natState,
    budgets: [newBudget, ...(natState.budgets || [])],
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsVoteRegionalBudget(
  nationId: NationId,
  budgetId: string,
  approve: boolean
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (!isDevolvedVoter(snap.world, me, devId)) {
    throw new Error(`Somente deputados e autoridades residentes em ${getNation(devId).name} podem votar o Orçamento Regional.`);
  }
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const seats = snap.world.devolvedSeats?.[devId] || [];
  const quorum = Math.max(1, Math.floor((seats.length || 1) / 2) + 1);
  let nextTaxRate = natState.taxRate;

  const budgets = (natState.budgets || []).map((b) => {
    if (b.id !== budgetId || b.status !== 'voting' || b.votedBy.includes(me.userId)) return b;
    const yesVotes = b.yesVotes + (approve ? 1 : 0);
    const noVotes = b.noVotes + (approve ? 0 : 1);
    const status: RegionalBudget['status'] =
      yesVotes >= quorum ? 'approved' : noVotes >= quorum ? 'rejected' : 'voting';
    if (status === 'approved') nextTaxRate = b.taxRatePct;
    return {
      ...b,
      yesVotes,
      noVotes,
      votedBy: [...b.votedBy, me.userId],
      nominalVotes: [
        ...(b.nominalVotes || []),
        { userId: me.userId, nome: me.politicalName, party: me.party, approve, votedAt: Date.now() },
      ],
      status,
      updatedAt: Date.now(),
    };
  });

  const prevTaxRate = natState.taxRate || 20;
  let nextWorld = await saveDevolvedNation(snap.world, devId, {
    ...natState,
    taxRate: nextTaxRate,
    budgets,
  });
  let nextCompanies: Company[] | undefined;
  if (nextTaxRate !== prevTaxRate) {
    const taxDelta = nextTaxRate - prevTaxRate;
    const stockShiftPct = Math.round(-taxDelta * 0.8 * 10) / 10;
    const macroRes = await repriceListedStocksForMacro(
      nextWorld,
      stockShiftPct,
      'TAX',
      `Decisão Tributária (${getNation(devId).name}): alíquota ajustada de ${prevTaxRate}% para ${nextTaxRate}%, impactando ações listadas em ${stockShiftPct >= 0 ? '+' : ''}${stockShiftPct}%.`
    );
    nextWorld = macroRes.nextWorld;
    nextCompanies = macroRes.nextCompanies;
  }
  return buildUpdatedSnapshot({
    world: nextWorld,
    ...(nextCompanies ? { companies: nextCompanies } : {}),
  });
}

export async function fsPayRegionalBudgetPayroll(nationId: NationId, budgetId: string): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const isFM = natState.firstMinisterId === me.userId;
  const isRegFinance = natState.cabinet?.finance?.userId === me.userId;
  if (me.isRoyalty || (!isFM && !isRegFinance)) {
    throw new Error('Somente o(a) Primeiro-Ministro(a) Regional ou o(a) Secretário(a) Regional de Finanças pode executar a folha e os repasses.');
  }
  const budget = (natState.budgets || []).find((b) => b.id === budgetId);
  if (!budget || budget.status !== 'approved') {
    throw new Error('O Orçamento Regional precisa ser aprovado pelo Parlamento Regional antes da execução.');
  }
  if (budget.payrollPaidAt) throw new Error('A folha e as dotações deste Orçamento Regional já foram pagas.');

  const payouts = new Map<string, { amount: number; label: string }>();
  const addPay = (uid: string | null | undefined, amt: number, label: string) => {
    if (!uid || amt <= 0) return;
    const prev = payouts.get(uid);
    payouts.set(uid, { amount: (prev?.amount || 0) + amt, label: prev ? `${prev.label}, ${label}` : label });
  };
  addPay(natState.firstMinisterId, budget.officeSalariesGBP.firstMinister, `Primeiro-Ministro (${getNation(devId).name})`);
  addPay(natState.presidingOfficerId, budget.officeSalariesGBP.presidingOfficer, `Presidência (${getNation(devId).assemblyName})`);
  for (const rm of REGIONAL_MINISTRIES) {
    const entry = natState.cabinet?.[rm.id];
    if (entry?.userId) addPay(entry.userId, budget.officeSalariesGBP.secretaries, rm.shortLabel);
  }
  for (const s of snap.world.devolvedSeats?.[devId] || []) {
    addPay(s.userId, budget.officeSalariesGBP.members, `Deputado (${getNation(devId).name})`);
  }

  let salaryTotal = 0;
  for (const v of payouts.values()) salaryTotal += v.amount;
  const deptTotal = Object.values(budget.ministryAllocations || {}).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
  const totalSpent = salaryTotal + deptTotal;

  if (natState.treasuryBalance < totalSpent) {
    throw new Error(`Tesouro Regional insuficiente (${formatGBP(natState.treasuryBalance)} disponíveis; ${formatGBP(totalSpent)} necessários).`);
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const txList = await getExtrasArray<BankTransaction>('transactions');
  const nextCitizens = [...(snap.citizens || [])];
  const now = Date.now();

  for (const [uid, info] of payouts.entries()) {
    const idx = nextCitizens.findIndex((c) => c.userId === uid);
    if (idx === -1) continue;
    const cit = nextCitizens[idx];
    nextCitizens[idx] = { ...cit, balanceGBP: cit.balanceGBP + info.amount, updatedAt: now };
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', uid), {
      balanceGBP: cit.balanceGBP + info.amount,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    txList.unshift({
      id: genId('tx'),
      fromId: `treasury_${devId}`,
      fromName: `Tesouro Regional · ${getNation(devId).name}`,
      toId: uid,
      toName: cit.politicalName,
      amountGBP: info.amount,
      category: 'salary',
      description: `Folha Regional (${info.label})`,
      claimed: true,
      createdAt: now,
    });
  }

  const nextCabinet: Partial<Record<RegionalMinistryId, RegionalCabinetEntry>> = { ...(natState.cabinet || {}) };
  for (const rm of REGIONAL_MINISTRIES) {
    const alloc = budget.ministryAllocations[rm.id] || 0;
    const entry = nextCabinet[rm.id];
    if (entry && alloc > 0) {
      nextCabinet[rm.id] = { ...entry, budgetGBP: (entry.budgetGBP || 0) + alloc };
    }
  }

  const nextBudgets = (natState.budgets || []).map((b) =>
    b.id === budgetId ? { ...b, payrollPaidAt: now, payrollPaidByName: me.politicalName } : b
  );
  const nextWorld = await saveDevolvedNation(snap.world, devId, {
    ...natState,
    treasuryBalance: natState.treasuryBalance - totalSpent,
    cabinet: nextCabinet,
    budgets: nextBudgets,
  });
  await setExtrasArray('transactions', txList.slice(0, 120));
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'regional_gazette',
    nationScope: devId,
    title: `Orçamento Regional Executado (${getNation(devId).name}): ${budget.title}`,
    body: `${me.politicalName} executou ${formatGBP(totalSpent)} (${formatGBP(salaryTotal)} em folha e ${formatGBP(deptTotal)} em dotações para as 6 Secretarias Regionais).`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });

  const updatedMe = nextCitizens.find((c) => c.userId === me.userId) || me;
  return buildUpdatedSnapshot({
    world: nextWorld,
    citizens: nextCitizens,
    currentUser: updatedMe,
    transactions: txList.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsCreateRegionalOpenContract(
  nationId: NationId,
  payload: { title: string; companyId: string; description: string; amountGBP: number }
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const isFM = natState.firstMinisterId === me.userId;
  const isRegFinance = natState.cabinet?.finance?.userId === me.userId;
  if (me.isRoyalty || (!isFM && !isRegFinance)) {
    throw new Error(`Somente o(a) Primeiro-Ministro(a) ou Secretário(a) de Finanças de ${getNation(devId).name} pode firmar contratos com o Tesouro Regional.`);
  }
  const amountGBP = Math.round(Number(payload.amountGBP) || 0);
  if (amountGBP <= 0) throw new Error('Valor do contrato inválido.');
  if (natState.treasuryBalance < amountGBP) {
    throw new Error(`Saldo insuficiente no Tesouro de ${getNation(devId).name} (${formatGBP(natState.treasuryBalance)}).`);
  }

  const companies = await getExtrasArray<Company>('companies');
  const compIdx = companies.findIndex((c) => c.id === payload.companyId && c.authorized);
  if (compIdx === -1) throw new Error('Empresa autorizada não encontrada no Cartório.');
  const comp = companies[compIdx];
  const now = Date.now();

  const contract: OpenContract = {
    id: genId('contract'),
    title: `[${getNation(devId).name}] ${payload.title.trim().slice(0, 90)}`,
    companyId: comp.id,
    companyName: comp.name,
    description: payload.description.trim().slice(0, 400),
    amountGBP,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  };
  const nextContracts = [contract, ...(await getExtrasArray<OpenContract>('openContracts'))];
  await setExtrasArray('openContracts', nextContracts);

  const updatedCompanies = [...companies];
  updatedCompanies[compIdx] = { ...comp, cashGBP: (comp.cashGBP || 0) + amountGBP, updatedAt: now };
  await setExtrasArray('companies', updatedCompanies);

  const nextWorld = await saveDevolvedNation(snap.world, devId, {
    ...natState,
    treasuryBalance: natState.treasuryBalance - amountGBP,
  });

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const nextTx: BankTransaction[] = [
    {
      id: genId('tx'),
      fromId: `treasury_${devId}`,
      fromName: `Tesouro Regional · ${getNation(devId).name}`,
      toId: comp.id,
      toName: comp.name,
      amountGBP,
      category: 'company',
      description: `Contrato Regional (${getNation(devId).name}): ${payload.title.trim()}`,
      claimed: true,
      createdAt: now,
    },
    ...txList,
  ];
  await setExtrasArray('transactions', nextTx.slice(0, 120));

  await pushNotificationDoc(
    comp.ownerId,
    `Contrato Regional · ${getNation(devId).name}`,
    `Sua empresa "${comp.name}" recebeu o contrato "${payload.title}" (${formatGBP(amountGBP)}) do Governo de ${getNation(devId).name}.`,
    'companies'
  ).catch(() => {});

  return buildUpdatedSnapshot({
    world: nextWorld,
    companies: updatedCompanies,
    openContracts: nextContracts,
    transactions: nextTx.filter((t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId),
  });
}

export async function fsSanctionOrVetoRegionalBill(
  nationId: NationId,
  billId: string,
  decision: 'sanction' | 'veto',
  note?: string
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  if (!me.isRoyalty && natState.firstMinisterId !== me.userId) {
    throw new Error(`Somente o(a) Primeiro-Ministro(a) de ${getNation(devId).name} (ou a Coroa) pode sancionar ou vetar leis desta região.`);
  }
  const bill = snap.bills?.find((b) => b.id === billId && b.nationScope === devId);
  if (!bill) throw new Error('Projeto de lei regional não encontrado.');
  if (bill.status === 'royal_assent_granted' || bill.status === 'vetoed_by_crown') {
    throw new Error('Este projeto regional já foi sancionado ou vetado.');
  }

  const now = Date.now();
  const nextStatus: Bill['status'] = decision === 'sanction' ? 'royal_assent_granted' : 'vetoed_by_crown';
  const cleanNote = (note || '').trim().slice(0, 300);
  const electronicSignature: ElectronicSignature = {
    signerId: me.userId,
    signerName: me.politicalName,
    signerRole: me.isRoyalty ? 'Monarca do Reino Unido' : `Primeiro-Ministro Regional (${getNation(devId).name})`,
    signedAt: now,
    verificationCode: buildVerificationCode(decision === 'sanction' ? 'REGSANC' : 'REGVETO', bill.id),
  };
  const royalSeal: RoyalSealStamp = {
    monarchName: me.politicalName,
    titleLabel: decision === 'sanction' ? `SANÇÃO REGIONAL · ${getNation(devId).name.toUpperCase()}` : `VETO REGIONAL · ${getNation(devId).name.toUpperCase()}`,
    stampedAt: now,
    actType: decision === 'sanction' ? 'royal_assent' : 'royal_veto',
    sealCode: buildVerificationCode('REG', bill.id),
  };
  const royalNote =
    decision === 'sanction'
      ? `Lei Regional sancionada por ${me.politicalName} (${getNation(devId).executiveName}).`
      : `Lei Regional vetada por ${me.politicalName}${cleanNote ? `: ${cleanNote}` : '.'}`;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'leis', billId), {
    status: nextStatus,
    regionalActionBy: me.politicalName,
    ...(cleanNote && decision === 'veto' ? { vetoReason: cleanNote } : {}),
    royalNote,
    electronicSignature,
    royalSeal,
    updatedAtMs: now,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'regional_gazette',
    nationScope: devId,
    title:
      decision === 'sanction'
        ? `Lei Regional Sancionada (${getNation(devId).name}): ${bill.number} — ${bill.title}`
        : `Veto Executivo Regional (${getNation(devId).name}): ${bill.number}`,
    body: royalNote,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });

  return buildUpdatedSnapshot({
    bills: (snap.bills || []).map((b) =>
      b.id === billId
        ? {
            ...b,
            status: nextStatus,
            regionalActionBy: me.politicalName,
            ...(cleanNote && decision === 'veto' ? { vetoReason: cleanNote } : {}),
            royalNote,
            electronicSignature,
            royalSeal,
            updatedAt: now,
          }
        : b
    ),
  });
}

export async function fsRegionalSpeakerElectionAction(
  nationId: NationId,
  action: 'open' | 'candidate' | 'vote' | 'close' | 'claim',
  candidateId?: string
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const seats = snap.world.devolvedSeats?.[devId] || [];
  const isMember = seats.some((s) => s.userId === me.userId);
  const isFM = natState.firstMinisterId === me.userId;

  if (action === 'claim') {
    if (me.isRoyalty || (!isMember && !isFM)) {
      throw new Error(`Somente parlamentares eleitos de ${getNation(devId).assemblyName} podem assumir a Presidência da Casa.`);
    }
    if (natState.presidingOfficerId && natState.presidingOfficerId !== me.userId) {
      throw new Error('A Presidência da Casa Regional já está ocupada. Abra uma eleição para renová-la.');
    }
    const wWithMandate = withRecordedMandate(
      snap.world,
      `regionalPresiding:${devId}`,
      me.userId,
      me.politicalName,
      'leadershipBoardDays'
    );
    const nextWorld = await saveDevolvedNation(wWithMandate, devId, {
      ...natState,
      presidingOfficerId: me.userId,
      presidingOfficerName: me.politicalName,
    });
    return buildUpdatedSnapshot({ world: nextWorld });
  }

  if (action === 'open') {
    if (!me.isRoyalty && !isDevolvedVoter(snap.world, me, devId)) {
      throw new Error(`Somente integrantes ou residentes de ${getNation(devId).name} podem abrir a eleição da Presidência da Casa.`);
    }
    const election: RegionalSpeakerElection = {
      status: 'open',
      candidates: [],
      votes: {},
      startedAt: Date.now(),
    };
    const nextWorld = await saveDevolvedNation(snap.world, devId, { ...natState, speakerElection: election });
    return buildUpdatedSnapshot({ world: nextWorld });
  }

  const cur = natState.speakerElection;
  if (!cur || cur.status !== 'open') {
    throw new Error('Nenhuma eleição aberta para a Presidência da Casa Regional.');
  }

  if (action === 'candidate') {
    if (me.isRoyalty || !isDevolvedVoter(snap.world, me, devId)) {
      throw new Error(`Somente deputados ou cidadãos de ${getNation(devId).name} podem se candidatar à Presidência desta Casa.`);
    }
    if (cur.candidates.some((c) => c.userId === me.userId)) {
      throw new Error('Você já está inscrito(a) nesta eleição da Presidência.');
    }
    const cand: SeatHolder = {
      userId: me.userId,
      nome: me.politicalName,
      party: me.party,
      nation: devId,
      appointedDay: snap.world.day,
    };
    const nextWorld = await saveDevolvedNation(snap.world, devId, {
      ...natState,
      speakerElection: { ...cur, candidates: [...cur.candidates, cand] },
    });
    return buildUpdatedSnapshot({ world: nextWorld });
  }

  if (action === 'vote') {
    if (!isDevolvedVoter(snap.world, me, devId)) {
      throw new Error(`Somente deputados de ${getNation(devId).assemblyName} votam para a Presidência da Casa.`);
    }
    if (!candidateId || !cur.candidates.some((c) => c.userId === candidateId)) {
      throw new Error('Candidato inválido.');
    }
    const nextVotes = { ...(cur.votes || {}), [me.userId]: candidateId };
    const nextWorld = await saveDevolvedNation(snap.world, devId, {
      ...natState,
      speakerElection: { ...cur, votes: nextVotes },
    });
    return buildUpdatedSnapshot({ world: nextWorld });
  }

  // close
  if (!me.isRoyalty && !isDevolvedVoter(snap.world, me, devId)) {
    throw new Error('Sem permissão para encerrar a eleição da Presidência.');
  }
  if (cur.candidates.length === 0) throw new Error('Nenhum candidato inscrito para encerrar a eleição.');
  const counts = new Map<string, number>();
  Object.values(cur.votes || {}).forEach((cid) => counts.set(cid, (counts.get(cid) || 0) + 1));
  const sorted = [...cur.candidates].sort((a, b) => (counts.get(b.userId) || 0) - (counts.get(a.userId) || 0));
  const winner = sorted[0];

  const wWithMandate = withRecordedMandate(
    snap.world,
    `regionalPresiding:${devId}`,
    winner.userId,
    winner.nome,
    'leadershipBoardDays'
  );
  const nextWorld = await saveDevolvedNation(wWithMandate, devId, {
    ...natState,
    presidingOfficerId: winner.userId,
    presidingOfficerName: winner.nome,
    speakerElection: { ...cur, status: 'closed', closedAt: Date.now() },
  });
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'regional_gazette',
    nationScope: devId,
    title: `Presidência Eleita · ${getNation(devId).assemblyName}`,
    body: `${winner.nome} (${getParty(winner.party).shortName}) foi eleito(a) Presidente da Casa com ${counts.get(winner.userId) || 0} voto(s).`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsAddBillAmendment(
  billId: string,
  payload: { title: string; text: string }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Família Real não apresenta emendas parlamentares.');
  const bill = snap.bills?.find((b) => b.id === billId);
  if (!bill) throw new Error('Projeto de lei não encontrado.');
  if (bill.status !== 'commons_debate') {
    throw new Error('Emendas só podem ser apresentadas enquanto o projeto está em debate no Plenário.');
  }
  if (bill.nationScope !== 'uk') {
    const devId = requireDevolvedNation(bill.nationScope);
    if (!isDevolvedVoter(snap.world, me, devId)) {
      throw new Error(`Somente parlamentares e cidadãos de ${getNation(devId).name} podem propor emendas a este projeto.`);
    }
  }

  const amendment: BillAmendment = {
    id: genId('amd'),
    title: payload.title.trim().slice(0, 120),
    text: payload.text.trim().slice(0, 600),
    authorId: me.userId,
    authorName: me.politicalName,
    authorParty: me.party,
    status: 'pending',
    yesVotes: 0,
    noVotes: 0,
    votedBy: [],
    createdAt: Date.now(),
  };
  const nextAmendments = [...(bill.amendments || []), amendment];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'leis', billId), {
    amendments: nextAmendments,
    updatedAtMs: Date.now(),
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    bills: (snap.bills || []).map((b) => (b.id === billId ? { ...b, amendments: nextAmendments } : b)),
  });
}

export async function fsVoteBillAmendment(
  billId: string,
  amendmentId: string,
  approve: boolean
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Coroa não vota em emendas parlamentares.');
  const bill = snap.bills?.find((b) => b.id === billId);
  if (!bill) throw new Error('Projeto de lei não encontrado.');
  let seatsCount = (snap.world.commonsSeats || []).length;
  if (bill.nationScope !== 'uk') {
    const devId = requireDevolvedNation(bill.nationScope);
    if (!isDevolvedVoter(snap.world, me, devId)) {
      throw new Error(`Somente parlamentares de ${getNation(devId).assemblyName} podem votar esta emenda.`);
    }
    seatsCount = (snap.world.devolvedSeats?.[devId] || []).length;
  }
  const quorum = Math.max(1, Math.floor((seatsCount || 1) / 2) + 1);

  const nextAmendments = (bill.amendments || []).map((amd) => {
    if (amd.id !== amendmentId || amd.status !== 'pending' || amd.votedBy.includes(me.userId)) return amd;
    const yesVotes = amd.yesVotes + (approve ? 1 : 0);
    const noVotes = amd.noVotes + (approve ? 0 : 1);
    const status: BillAmendment['status'] =
      yesVotes >= quorum ? 'adopted' : noVotes >= quorum ? 'rejected' : 'pending';
    return { ...amd, yesVotes, noVotes, votedBy: [...amd.votedBy, me.userId], status };
  });

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'leis', billId), {
    amendments: nextAmendments,
    updatedAtMs: Date.now(),
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    bills: (snap.bills || []).map((b) => (b.id === billId ? { ...b, amendments: nextAmendments } : b)),
  });
}

export async function fsSummonRegionalSecretary(
  nationId: NationId,
  payload: { ministryId: RegionalMinistryId; subject: string; questions: string }
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (!isDevolvedVoter(snap.world, me, devId)) {
    throw new Error(`Somente membros do ${getNation(devId).assemblyName} podem convocar Secretários Regionais.`);
  }
  const meta = REGIONAL_MINISTRIES.find((m) => m.id === payload.ministryId);
  if (!meta) throw new Error('Secretaria Regional inválida.');
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const sec = natState.cabinet?.[payload.ministryId];

  const summon: RegionalSummon = {
    id: genId('rsum'),
    ministryId: payload.ministryId,
    ministryLabel: meta.department,
    secretaryId: sec?.userId || null,
    secretaryName: sec?.nome || 'Pasta Vaga (Primeiro-Ministro)',
    subject: payload.subject.trim().slice(0, 140),
    questions: payload.questions.trim().slice(0, 600),
    authorId: me.userId,
    authorName: me.politicalName,
    authorParty: me.party,
    status: 'pending',
    createdAt: Date.now(),
  };

  const nextWorld = await saveDevolvedNation(snap.world, devId, {
    ...natState,
    summons: [summon, ...(natState.summons || [])],
  });
  if (sec?.userId) {
    await pushNotificationDoc(
      sec.userId,
      `Convocação ao ${getNation(devId).assemblyName}`,
      `Você foi convocado(a) por ${me.politicalName} para prestar contas sobre "${summon.subject}".`,
      'powers'
    ).catch(() => {});
  }
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'regional_gazette',
    nationScope: devId,
    title: `Convocação Parlamentar (${getNation(devId).name}): ${meta.shortLabel}`,
    body: `${me.politicalName} requereu a convocação de ${summon.secretaryName} (${meta.department}) — Assunto: "${summon.subject}".`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsRespondRegionalSummon(
  nationId: NationId,
  summonId: string,
  responseText: string
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const target = (natState.summons || []).find((s) => s.id === summonId);
  if (!target) throw new Error('Requerimento de convocação não encontrado.');

  const curSecId = natState.cabinet?.[target.ministryId]?.userId;
  const isAuthorized = !me.isRoyalty && (curSecId === me.userId || target.secretaryId === me.userId || natState.firstMinisterId === me.userId);
  if (!isAuthorized) {
    throw new Error('Somente o(a) Secretário(a) convocado(a) ou o(a) Primeiro-Ministro(a) Regional responde a esta convocação.');
  }

  const now = Date.now();
  const cleanResp = responseText.trim().slice(0, 1000);
  const nextSummons = (natState.summons || []).map((s) =>
    s.id === summonId
      ? { ...s, status: 'answered' as const, responseText: cleanResp, respondedByName: me.politicalName, respondedAt: now }
      : s
  );
  const nextWorld = await saveDevolvedNation(snap.world, devId, { ...natState, summons: nextSummons });
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'regional_gazette',
    nationScope: devId,
    title: `Prestação de Contas (${getNation(devId).name}): ${target.subject}`,
    body: `${me.politicalName} respondeu ao requerimento em plenário: "${cleanResp}".`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsCreateRegionalCommittee(
  nationId: NationId,
  payload: { name: string; theme: string }
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (!isDevolvedVoter(snap.world, me, devId)) {
    throw new Error(`Somente integrantes do ${getNation(devId).assemblyName} podem instaurar Comissões Parlamentares.`);
  }
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const committee: RegionalCommittee = {
    id: genId('rcom'),
    name: payload.name.trim().slice(0, 120),
    theme: payload.theme.trim().slice(0, 300),
    chairId: me.userId,
    chairName: me.politicalName,
    members: [{ userId: me.userId, nome: me.politicalName, party: me.party }],
    reports: [],
    createdAt: Date.now(),
  };
  const nextWorld = await saveDevolvedNation(snap.world, devId, {
    ...natState,
    committees: [committee, ...(natState.committees || [])],
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsJoinOrReportRegionalCommittee(
  nationId: NationId,
  committeeId: string,
  payload: { action: 'join' | 'report'; title?: string; summary?: string }
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (!isDevolvedVoter(snap.world, me, devId)) {
    throw new Error(`Somente integrantes do ${getNation(devId).assemblyName} participam das Comissões Parlamentares Regionais.`);
  }
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const nextCommittees = (natState.committees || []).map((com) => {
    if (com.id !== committeeId) return com;
    if (payload.action === 'join') {
      if (com.members.some((m) => m.userId === me.userId)) return com;
      return { ...com, members: [...com.members, { userId: me.userId, nome: me.politicalName, party: me.party }] };
    }
    const report = {
      id: genId('rrep'),
      title: (payload.title || 'Parecer de Comissão').trim().slice(0, 120),
      summary: (payload.summary || '').trim().slice(0, 600),
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    };
    return { ...com, reports: [report, ...(com.reports || [])] };
  });
  const nextWorld = await saveDevolvedNation(snap.world, devId, { ...natState, committees: nextCommittees });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsProposeRegionalNoConfidence(
  nationId: NationId,
  payload: {
    targetKind: 'first_minister' | 'secretary';
    targetMinistryId?: RegionalMinistryId;
    reason: string;
  }
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (!isDevolvedVoter(snap.world, me, devId)) {
    throw new Error(`Somente membros do ${getNation(devId).assemblyName} podem protocolar Moções de Desconfiança.`);
  }
  const natState = getOrInitDevolvedNation(snap.world, devId);

  let targetUserId = '';
  let targetUserName = '';
  let targetLabel = '';
  if (payload.targetKind === 'first_minister') {
    if (!natState.firstMinisterId) throw new Error('O cargo de Primeiro-Ministro Regional encontra-se vago.');
    targetUserId = natState.firstMinisterId;
    targetUserName = natState.firstMinisterName || 'Primeiro-Ministro Regional';
    targetLabel = `Primeiro-Ministro de ${getNation(devId).name}`;
  } else {
    if (!payload.targetMinistryId) throw new Error('Selecione a Secretaria Regional alvo da moção.');
    const sec = natState.cabinet?.[payload.targetMinistryId];
    const meta = REGIONAL_MINISTRIES.find((m) => m.id === payload.targetMinistryId);
    if (!sec || !meta) throw new Error('Esta Secretaria Regional não possui titular empossado no momento.');
    targetUserId = sec.userId;
    targetUserName = sec.nome;
    targetLabel = meta.department;
  }

  const motion: RegionalNoConfidenceMotion = {
    id: genId('rncm'),
    targetKind: payload.targetKind,
    ...(payload.targetMinistryId ? { targetMinistryId: payload.targetMinistryId } : {}),
    targetLabel,
    targetUserId,
    targetUserName,
    reason: payload.reason.trim().slice(0, 500),
    authorId: me.userId,
    authorName: me.politicalName,
    yesVotes: 0,
    noVotes: 0,
    votedBy: [],
    nominalVotes: [],
    status: 'voting',
    createdAt: Date.now(),
  };

  const nextWorld = await saveDevolvedNation(snap.world, devId, {
    ...natState,
    noConfidenceMotions: [motion, ...(natState.noConfidenceMotions || [])],
  });
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'regional_gazette',
    nationScope: devId,
    title: `Moção de Desconfiança Protocolada (${getNation(devId).name})`,
    body: `${me.politicalName} protocolou Moção de Desconfiança contra ${targetUserName} (${targetLabel}). Motivo: "${motion.reason}".`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsVoteRegionalNoConfidence(
  nationId: NationId,
  motionId: string,
  support: boolean
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (!isDevolvedVoter(snap.world, me, devId)) {
    throw new Error(`Somente membros do ${getNation(devId).assemblyName} podem votar Moções de Desconfiança.`);
  }
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const seats = snap.world.devolvedSeats?.[devId] || [];
  const quorum = Math.max(1, Math.floor((seats.length || 1) / 2) + 1);
  const now = Date.now();

  let updatedNat = { ...natState };
  let removedMotion: RegionalNoConfidenceMotion | null = null;

  const motions = (natState.noConfidenceMotions || []).map((m) => {
    if (m.id !== motionId || m.status !== 'voting' || m.votedBy.includes(me.userId)) return m;
    const yesVotes = m.yesVotes + (support ? 1 : 0);
    const noVotes = m.noVotes + (support ? 0 : 1);
    const status: RegionalNoConfidenceMotion['status'] =
      yesVotes >= quorum ? 'approved' : noVotes >= quorum ? 'rejected' : 'voting';
    const nextMotion: RegionalNoConfidenceMotion = {
      ...m,
      yesVotes,
      noVotes,
      votedBy: [...m.votedBy, me.userId],
      nominalVotes: [
        ...(m.nominalVotes || []),
        { userId: me.userId, nome: me.politicalName, party: me.party, support, votedAt: now },
      ],
      status,
      ...(status !== 'voting' ? { resolvedAt: now } : {}),
    };
    if (status === 'approved') {
      removedMotion = nextMotion;
    }
    return nextMotion;
  });

  updatedNat.noConfidenceMotions = motions;

  if (removedMotion) {
    const rmMotion = removedMotion as RegionalNoConfidenceMotion;
    if (rmMotion.targetKind === 'first_minister') {
      updatedNat.firstMinisterId = null;
      updatedNat.firstMinisterName = null;
    } else if (rmMotion.targetKind === 'secretary' && rmMotion.targetMinistryId && updatedNat.cabinet) {
      const nextCab = { ...updatedNat.cabinet };
      delete nextCab[rmMotion.targetMinistryId];
      updatedNat.cabinet = nextCab;
    }
    await pushNotificationDoc(
      rmMotion.targetUserId,
      `Moção de Desconfiança Aprovada (${getNation(devId).name})`,
      `O Parlamento de ${getNation(devId).name} aprovou Moção de Desconfiança contra você (${rmMotion.targetLabel}), encerrando o mandato no cargo.`,
      'powers'
    ).catch(() => {});
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'regional_gazette',
      nationScope: devId,
      title: `Destituição por Moção de Desconfiança (${getNation(devId).name})`,
      body: `Por maioria em votação nominal, ${rmMotion.targetUserName} foi destituído(a) de ${rmMotion.targetLabel}. O cargo encontra-se vago.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });
  }

  const nextWorld = await saveDevolvedNation(snap.world, devId, updatedNat);
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsCrownInvitePrimeMinister(targetUserId?: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) throw new Error('Somente a Monarca pode convidar formalmente o(a) Primeiro-Ministro(a).');
  const citizens = snap.citizens || [];
  let candidate: Citizen | undefined;
  if (targetUserId) {
    candidate = citizens.find((c) => c.userId === targetUserId && !c.isRoyalty);
  } else if (snap.world.pmNomination?.userId) {
    candidate = citizens.find((c) => c.userId === snap.world.pmNomination?.userId && !c.isRoyalty);
  }
  if (!candidate) {
    const seats = snap.world.commonsSeats || [];
    const counts: Record<string, number> = {};
    for (const s of seats) {
      if (s.party && s.party !== 'IND') counts[s.party] = (counts[s.party] || 0) + 1;
    }
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const leadParty = snap.world.hungParliament?.leadingParty || sorted[0]?.[0];
    if (leadParty) {
      const presId = snap.world.parties?.[leadParty]?.presidentId;
      candidate =
        (presId ? citizens.find((c) => c.userId === presId && !c.isRoyalty) : undefined) ||
        (() => {
          const mp = seats.find((s) => s.party === leadParty);
          return mp ? citizens.find((c) => c.userId === mp.userId && !c.isRoyalty) : undefined;
        })();
    }
  }
  if (!candidate) {
    throw new Error('Selecione o(a) líder da maioria ou coalizão na Câmara dos Comuns para enviar o Convite Real.');
  }

  const now = Date.now();
  const nextWorld: WorldState = {
    ...snap.world,
    pmNomination: {
      ...(snap.world.pmNomination || {
        majoritySeats: Math.floor(COMMONS_SEATS_CAPACITY / 2) + 1,
        totalSeats: COMMONS_SEATS_CAPACITY,
      }),
      status: 'invited',
      userId: candidate.userId,
      nome: candidate.politicalName,
      party: candidate.party,
      reason:
        snap.world.pmNomination?.reason ||
        `Convite oficial de Sua Majestade ao(à) líder parlamentar (${getParty(candidate.party).shortName}).`,
      invitedByCrown: true,
      nominatedAt: snap.world.pmNomination?.nominatedAt || now,
      invitedAt: now,
      invitedByName: me.politicalName,
    },
  };

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(nextWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      ...buildMundoDocFromWorld(nextWorld),
      pmNomination: nextWorld.pmNomination ?? null,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  await pushNotificationDoc(
    candidate.userId,
    'Convite Real para Formar Governo',
    `Sua Majestade ${me.politicalName} convidou você para assumir o cargo de Primeiro-Ministro(a) do Reino Unido. Aceite ou recuse na tela do Convite Real.`,
    'powers:executive'
  ).catch(() => {});
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'royal_proclamation',
    title: 'Convite Real de Sua Majestade · Downing Street',
    body: `${me.politicalName} convocou ${candidate.politicalName} (${getPartyCodeOrLabel(candidate.party)}) ao Palácio de Buckingham para formar o novo Governo como Primeiro-Ministro(a) do Reino Unido.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsAcceptPrimeMinisterInvite(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Monarca não assume o cargo de Primeiro-Ministro.');
  const nom = snap.world.pmNomination;
  if (!nom || nom.status !== 'invited' || nom.userId !== me.userId) {
    throw new Error('Não há convite real pendente em seu nome para assumir como Primeiro-Ministro(a).');
  }

  const now = Date.now();
  const oldPmId = snap.world.pmUserId;
  const nextWorld = withRecordedMandate(
    removeUserFromCommons(
      {
        ...snap.world,
        pmUserId: me.userId,
        pmName: me.politicalName,
        pmNomination: {
          ...nom,
          status: 'accepted',
          acceptedAt: now,
        },
      },
      me.userId
    ),
    'pm',
    me.userId,
    me.politicalName,
    'unionExecutiveDays',
    now
  );
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(nextWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      ...buildMundoDocFromWorld(nextWorld),
      pmNomination: nextWorld.pmNomination ?? null,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  const resTransition = await syncPmOfficialResidenceTransition({
    snap,
    oldPmUserId: oldPmId,
    newPmUserId: me.userId,
    now,
  });
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: 'Posse do Primeiro-Ministro do Reino Unido',
    body: `Após aceitar o convite formal de Sua Majestade, ${me.politicalName} (${getPartyCodeOrLabel(me.party)}) tomou posse como Primeiro-Ministro(a) do Reino Unido em Downing Street.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });
  for (const mon of (snap.citizens || []).filter((c) => c.isRoyalty)) {
    await pushNotificationDoc(
      mon.userId,
      'Convite Real Aceito · Novo Primeiro-Ministro',
      `${me.politicalName} (${getPartyCodeOrLabel(me.party)}) aceitou o Convite Real e assumiu 10 Downing Street para formar o novo Governo.`,
      'powers:executive'
    ).catch(() => {});
  }
  return buildUpdatedSnapshot({
    world: nextWorld,
    citizens: resTransition.citizens,
    currentUser: resTransition.currentUser,
  });
}

export async function fsDeclinePrimeMinisterInvite(reason?: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty) throw new Error('A Monarca não pode recusar um convite de Primeiro-Ministro.');
  const nom = snap.world.pmNomination;
  if (!nom || nom.status !== 'invited' || nom.userId !== me.userId) {
    throw new Error('Não há convite real pendente em seu nome para recusar.');
  }

  const now = Date.now();
  const cleanReason = (reason || '').trim().slice(0, 280);
  const nextWorld: WorldState = {
    ...snap.world,
    pmNomination: {
      ...nom,
      status: 'declined',
      declinedAt: now,
      ...(cleanReason ? { declinedReason: cleanReason } : {}),
    },
  };

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(nextWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      ...buildMundoDocFromWorld(nextWorld),
      pmNomination: nextWorld.pmNomination ?? null,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  for (const mon of (snap.citizens || []).filter((c) => c.isRoyalty)) {
    await pushNotificationDoc(
      mon.userId,
      'Convite Real Recusado',
      `${me.politicalName} (${getPartyCodeOrLabel(me.party)}) recusou o convite para formar governo${
        cleanReason ? `. Motivo: "${cleanReason}".` : '.'
      } Você pode convidar outro(a) líder parlamentar.`,
      'powers'
    ).catch(() => {});
  }
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'royal_proclamation',
    title: 'Convite Real Recusado · Palácio de Buckingham',
    body: `${me.politicalName} (${getPartyCodeOrLabel(me.party)}) recusou formalmente o convite de Sua Majestade para formar o Governo em 10 Downing Street${
      cleanReason ? `. Justificativa: "${cleanReason}".` : '.'
    } A Coroa poderá convocar outro(a) líder parlamentar.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsAppointDeputyPM(userId: string | null): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty && snap.world.pmUserId !== me.userId) {
    throw new Error('Somente o(a) Primeiro-Ministro(a) do Reino Unido ou a Monarca podem nomear o(a) Vice-Primeiro-Ministro(a).');
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  let nextWorld = { ...snap.world };
  if (!userId) {
    nextWorld.deputyPmUserId = null;
    nextWorld.deputyPmName = null;
    nextWorld = withRecordedMandate(nextWorld, 'deputyPm', null, null, 'unionExecutiveDays');
  } else {
    const target = (snap.citizens || []).find((c) => c.userId === userId && !c.isRoyalty);
    if (!target) throw new Error('Cidadão inválido.');
    nextWorld.deputyPmUserId = target.userId;
    nextWorld.deputyPmName = target.politicalName;
    nextWorld = withRecordedMandate(nextWorld, 'deputyPm', target.userId, target.politicalName, 'unionExecutiveDays');
    await pushNotificationDoc(
      target.userId,
      'Nomeação: Vice-Primeiro-Ministro do Reino Unido',
      `${me.politicalName} nomeou você como Vice-Primeiro-Ministro(a) do Reino Unido.`,
      'powers'
    ).catch(() => {});
  }
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(nextWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { officeMandates: nextWorld.officeMandates || {}, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsAppointRegionalDeputyFM(nationId: NationId, userId: string | null): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  const natState = getOrInitDevolvedNation(snap.world, devId);
  if (!me.isRoyalty && natState.firstMinisterId !== me.userId) {
    throw new Error(`Somente o(a) Primeiro-Ministro(a) de ${getNation(devId).name} ou a Monarca podem nomear o(a) Vice-Primeiro-Ministro(a) Regional.`);
  }
  let updatedNat = { ...natState };
  let baseWorld = snap.world;
  if (!userId) {
    updatedNat.deputyFirstMinisterId = null;
    updatedNat.deputyFirstMinisterName = null;
    baseWorld = withRecordedMandate(baseWorld, `regionalDeputyFm:${devId}`, null, null, 'regionalExecutiveDays');
  } else {
    const target = (snap.citizens || []).find((c) => c.userId === userId && !c.isRoyalty && c.nation === devId);
    if (!target) {
      throw new Error(`Selecione um(a) cidadão(ã) residente em ${getNation(devId).name}.`);
    }
    updatedNat.deputyFirstMinisterId = target.userId;
    updatedNat.deputyFirstMinisterName = target.politicalName;
    baseWorld = withRecordedMandate(baseWorld, `regionalDeputyFm:${devId}`, target.userId, target.politicalName, 'regionalExecutiveDays');
  }
  const nextWorld = await saveDevolvedNation(baseWorld, devId, updatedNat);
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsClaimRegionalViceSpeaker(nationId: NationId): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const natState = getOrInitDevolvedNation(snap.world, devId);
  const seats = snap.world.devolvedSeats?.[devId] || [];
  const isMember = seats.some((s) => s.userId === me.userId);
  const isFM = natState.firstMinisterId === me.userId;
  if (!me.isRoyalty && !isMember && !isFM) {
    throw new Error(`Somente deputados regionais de ${getNation(devId).assemblyName} podem assumir a Vice-Presidência da Casa.`);
  }
  if (natState.vicePresidingOfficerId && natState.vicePresidingOfficerId !== me.userId && !me.isRoyalty) {
    throw new Error('A Vice-Presidência da Casa Regional já está ocupada.');
  }
  const baseWorld = withRecordedMandate(snap.world, `regionalVicePresiding:${devId}`, me.userId, me.politicalName, 'leadershipBoardDays');
  const nextWorld = await saveDevolvedNation(baseWorld, devId, {
    ...natState,
    vicePresidingOfficerId: me.userId,
    vicePresidingOfficerName: me.politicalName,
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsClaimOrAssignOrganLeadership(
  organ:
    | 'supremeCourt'
    | 'cps'
    | 'scotlandYard'
    | 'electoralCommission'
    | 'auditOffice'
    | 'monetaryCommittee'
    | 'barAssociation',
  role: 'president' | 'vice',
  targetUserId?: string | null
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const canAssignOthers = Boolean(me.isRoyalty || snap.world.pmUserId === me.userId);
  const nextWorld: WorldState = { ...snap.world };

  const fieldMap: Record<
    typeof organ,
    {
      presId: keyof WorldState;
      presName: keyof WorldState;
      viceId: keyof WorldState;
      viceName: keyof WorldState;
      label: string;
    }
  > = {
    supremeCourt: {
      presId: 'supremeCourtPresidentId',
      presName: 'supremeCourtPresidentName',
      viceId: 'supremeCourtVicePresidentId',
      viceName: 'supremeCourtVicePresidentName',
      label: 'Suprema Corte do Reino Unido',
    },
    cps: {
      presId: 'cpsPresidentId',
      presName: 'cpsPresidentName',
      viceId: 'cpsVicePresidentId',
      viceName: 'cpsVicePresidentName',
      label: 'Promotoria da Coroa',
    },
    scotlandYard: {
      presId: 'scotlandYardPresidentId',
      presName: 'scotlandYardPresidentName',
      viceId: 'scotlandYardVicePresidentId',
      viceName: 'scotlandYardVicePresidentName',
      label: 'Polícia Metropolitana',
    },
    electoralCommission: {
      presId: 'electoralCommissionPresidentId',
      presName: 'electoralCommissionPresidentName',
      viceId: 'electoralCommissionVicePresidentId',
      viceName: 'electoralCommissionVicePresidentName',
      label: 'Comissão Eleitoral',
    },
    auditOffice: {
      presId: 'auditOfficePresidentId',
      presName: 'auditOfficePresidentName',
      viceId: 'auditOfficeVicePresidentId',
      viceName: 'auditOfficeVicePresidentName',
      label: 'Tribunal de Contas Nacional',
    },
    monetaryCommittee: {
      presId: 'centralBankGovernorId',
      presName: 'centralBankGovernorName',
      viceId: 'centralBankViceGovernorId',
      viceName: 'centralBankViceGovernorName',
      label: 'Banco Central da Inglaterra',
    },
    barAssociation: {
      presId: 'barPresidentId',
      presName: 'barPresidentName',
      viceId: 'barVicePresidentId',
      viceName: 'barVicePresidentName',
      label: 'Ordem dos Advogados do Reino Unido',
    },
  };

  const cfg = fieldMap[organ];
  const idKey = role === 'president' ? cfg.presId : cfg.viceId;
  const nameKey = role === 'president' ? cfg.presName : cfg.viceName;

  let updatedWorld: WorldState = { ...nextWorld };
  const mandateCategory: keyof MandateDurationsConfig =
    organ === 'electoralCommission' ? 'electoralCommissionDays' : 'leadershipBoardDays';
  const mandateKey = String(idKey).replace(/Id$/, '');

  if (targetUserId === null) {
    if (!canAssignOthers) {
      throw new Error('Somente a Monarca ou o(a) Primeiro-Ministro(a) podem exonerar a presidência institucional.');
    }
    (updatedWorld as unknown as Record<string, unknown>)[idKey] = null;
    (updatedWorld as unknown as Record<string, unknown>)[nameKey] = null;
    updatedWorld = withRecordedMandate(updatedWorld, mandateKey, null, null, mandateCategory);
  } else {
    const desiredUid = targetUserId || me.userId;
    if (desiredUid !== me.userId && !canAssignOthers) {
      throw new Error('Você só pode assumir a vaga para si mesmo se ela estiver aberta.');
    }
    const targetCit = (snap.citizens || []).find((c) => c.userId === desiredUid && !c.isRoyalty);
    if (!targetCit) throw new Error('Cidadão inválido.');

    if (organ === 'barAssociation') {
      if (!isActiveBarLawyer(targetCit, snap.world)) {
        throw new Error(`Somente advogados com Carteira da Ordem ativa podem ocupar a ${role === 'president' ? 'Presidência' : 'Vice-Presidência'} da Ordem dos Advogados.`);
      }
    } else {
      const members = (snap.world[organ] || []) as SeatHolder[];
      if (!members.some((m) => m.userId === targetCit.userId)) {
        throw new Error(`Somente membros integrados em ${cfg.label} podem assumir a ${role === 'president' ? 'Presidência' : 'Vice-Presidência'}.`);
      }
    }

    const currentHolder = updatedWorld[idKey] as string | null | undefined;
    if (currentHolder && currentHolder !== targetCit.userId && !canAssignOthers) {
      throw new Error(`A ${role === 'president' ? 'Presidência' : 'Vice-Presidência'} de ${cfg.label} já está ocupada.`);
    }

    (updatedWorld as unknown as Record<string, unknown>)[idKey] = targetCit.userId;
    (updatedWorld as unknown as Record<string, unknown>)[nameKey] = targetCit.politicalName;
    updatedWorld = withRecordedMandate(updatedWorld, mandateKey, targetCit.userId, targetCit.politicalName, mandateCategory);
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(updatedWorld), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { officeMandates: updatedWorld.officeMandates || {}, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: updatedWorld });
}

export async function fsOpenInternalElection(payload: {
  institutionKey: InternalElectionInstitutionKey;
  mode: 'candidacy' | 'simultaneous';
  title?: string;
  notes?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const meta = INTERNAL_ELECTION_CATALOG[payload.institutionKey];
  if (!meta) throw new Error('Instituição inválida para eleição interna.');

  if (!canManageInternalElection(payload.institutionKey, me, snap.world, Boolean(me.isRoyalty))) {
    throw new Error(
      `Somente o(a) Presidente atual de ${meta.institutionName}, a Monarca ou o Administrador podem abrir esta eleição interna.`
    );
  }

  const list = await getExtrasArray<InternalElection>('internal_elections');
  if (list.some((e) => e.institutionKey === payload.institutionKey && e.phase !== 'finished')) {
    throw new Error(`Já existe uma eleição interna em andamento em ${meta.institutionName}.`);
  }

  const now = Date.now();
  const entry: InternalElection = {
    id: genId('ie'),
    institutionKey: payload.institutionKey,
    institutionName: meta.institutionName,
    title: (payload.title || meta.defaultTitle).trim().slice(0, 140),
    notes: (payload.notes || '').trim().slice(0, 400) || undefined,
    roles: [...meta.roles],
    phase: payload.mode === 'simultaneous' ? 'simultaneous' : 'candidacy',
    openedById: me.userId,
    openedByName: me.politicalName,
    candidates: [],
    ballots: [],
    createdAt: now,
    updatedAt: now,
  };

  const nextList = [entry, ...list];
  await setExtrasArray('internal_elections', nextList);

  const gazEntry: GazetteEntry = {
    id: genId('gaz'),
    type:
      meta.key === 'supreme_court_leadership'
        ? 'supreme_court'
        : meta.key === 'bar_association_leadership'
        ? 'bar_association'
        : 'electoral_commission',
    title: `Edital de Eleição Interna · ${meta.institutionName}`,
    body: `${me.politicalName} declarou aberta a ${entry.title} (${entry.phase === 'simultaneous' ? 'Candidaturas e Votação abertas simultaneamente' : 'Etapa de Candidaturas aberta'}). ${meta.voterRequirementLabel}.`,
    authorId: me.userId,
    authorName:
      meta.key === 'bar_association_leadership'
        ? 'Ordem dos Advogados do Reino Unido'
        : me.politicalName,
    nationScope: meta.nationId || 'uk',
    createdAt: now,
  };
  await pushGazetteDoc(gazEntry);

  return buildUpdatedSnapshot({
    internalElections: nextList,
    gazette: [gazEntry, ...(snap.gazette || [])],
  });
}

export async function fsUpdateInternalElectionPhase(
  electionId: string,
  phase: 'candidacy' | 'voting' | 'simultaneous'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<InternalElection>('internal_elections');
  const idx = list.findIndex((e) => e.id === electionId);
  if (idx < 0) throw new Error('Eleição interna não encontrada.');

  const current = list[idx];
  if (current.phase === 'finished') {
    throw new Error('Esta eleição interna já foi encerrada.');
  }
  if (!canManageInternalElection(current.institutionKey, me, snap.world, Boolean(me.isRoyalty))) {
    throw new Error('Somente o(a) Presidente da instituição, a Monarca ou o Administrador podem alterar a etapa.');
  }

  const updated: InternalElection = {
    ...current,
    phase,
    updatedAt: Date.now(),
  };
  const nextList = [...list];
  nextList[idx] = updated;
  await setExtrasArray('internal_elections', nextList);
  return buildUpdatedSnapshot({ internalElections: nextList });
}

export async function fsRegisterInternalCandidate(payload: {
  electionId: string;
  targetRole: InternalElectionTargetRole;
  manifesto?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<InternalElection>('internal_elections');
  const idx = list.findIndex((e) => e.id === payload.electionId);
  if (idx < 0) throw new Error('Eleição interna não encontrada.');

  const current = list[idx];
  if (current.phase !== 'candidacy' && current.phase !== 'simultaneous') {
    throw new Error('O prazo de candidaturas não está aberto nesta eleição interna.');
  }
  if (!current.roles.includes(payload.targetRole)) {
    throw new Error('Cargo não disponível nesta eleição interna.');
  }
  if (!isEligibleForInternalElection(current.institutionKey, me, snap.world)) {
    throw new Error(`Apenas membros de ${current.institutionName} podem lançar candidatura.`);
  }
  if (
    (current.candidates || []).some(
      (c) => c.userId === me.userId && c.targetRole === payload.targetRole
    )
  ) {
    throw new Error('Você já registrou candidatura para este cargo.');
  }

  const candidate: InternalElectionCandidate = {
    id: genId('iec'),
    userId: me.userId,
    politicalName: me.politicalName,
    party: me.party,
    avatar: me.avatar,
    avatarUrl: me.avatarUrl,
    targetRole: payload.targetRole,
    manifesto: (payload.manifesto || '').trim().slice(0, 260) || undefined,
    votesCount: 0,
    registeredAt: Date.now(),
  };

  const updated: InternalElection = {
    ...current,
    candidates: [...(current.candidates || []), candidate],
    updatedAt: Date.now(),
  };
  const nextList = [...list];
  nextList[idx] = updated;
  await setExtrasArray('internal_elections', nextList);
  return buildUpdatedSnapshot({ internalElections: nextList });
}

export async function fsCastInternalBallot(payload: {
  electionId: string;
  targetRole: InternalElectionTargetRole;
  candidateId: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<InternalElection>('internal_elections');
  const idx = list.findIndex((e) => e.id === payload.electionId);
  if (idx < 0) throw new Error('Eleição interna não encontrada.');

  const current = list[idx];
  if (current.phase !== 'voting' && current.phase !== 'simultaneous') {
    throw new Error('A urna de votação ainda não está aberta nesta eleição interna.');
  }
  if (!isEligibleForInternalElection(current.institutionKey, me, snap.world)) {
    throw new Error(`Apenas membros habilitados de ${current.institutionName} podem votar.`);
  }
  if (
    (current.ballots || []).some(
      (b) => b.userId === me.userId && b.targetRole === payload.targetRole
    )
  ) {
    throw new Error('Você já registrou seu voto para este cargo.');
  }

  const cand = (current.candidates || []).find(
    (c) => c.id === payload.candidateId && c.targetRole === payload.targetRole
  );
  if (!cand) throw new Error('Candidatura inválida para este cargo.');

  const ballot: InternalElectionBallot = {
    userId: me.userId,
    voterName: me.politicalName,
    targetRole: payload.targetRole,
    candidateId: cand.id,
    votedAt: Date.now(),
  };

  const updated: InternalElection = {
    ...current,
    candidates: (current.candidates || []).map((c) =>
      c.id === cand.id ? { ...c, votesCount: (c.votesCount || 0) + 1 } : c
    ),
    ballots: [...(current.ballots || []), ballot],
    updatedAt: Date.now(),
  };
  const nextList = [...list];
  nextList[idx] = updated;
  await setExtrasArray('internal_elections', nextList);
  return buildUpdatedSnapshot({ internalElections: nextList });
}

export async function fsCloseInternalElection(electionId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<InternalElection>('internal_elections');
  const idx = list.findIndex((e) => e.id === electionId);
  if (idx < 0) throw new Error('Eleição interna não encontrada.');

  const current = list[idx];
  if (current.phase === 'finished') {
    throw new Error('Esta eleição interna já foi encerrada.');
  }
  if (!canManageInternalElection(current.institutionKey, me, snap.world, Boolean(me.isRoyalty))) {
    throw new Error('Somente o(a) Presidente da instituição, a Monarca ou o Administrador podem encerrar a eleição.');
  }

  const winners: NonNullable<InternalElection['winners']> = {};
  const resultLines: string[] = [];

  for (const role of current.roles) {
    const roleCandidates = (current.candidates || [])
      .filter((c) => c.targetRole === role)
      .sort((a, b) => {
        if ((b.votesCount || 0) !== (a.votesCount || 0)) {
          return (b.votesCount || 0) - (a.votesCount || 0);
        }
        return (a.registeredAt || 0) - (b.registeredAt || 0);
      });

    if (roleCandidates.length > 0) {
      const top = roleCandidates[0];
      winners[role] = {
        userId: top.userId,
        politicalName: top.politicalName,
        party: top.party,
        votesCount: top.votesCount || 0,
      };
      resultLines.push(
        `${getInternalRoleLabel(current.institutionKey, role)}: ${top.politicalName} (${top.votesCount || 0} voto(s))`
      );
    } else {
      resultLines.push(`${getInternalRoleLabel(current.institutionKey, role)}: sem candidatos inscritos`);
    }
  }

  const now = Date.now();
  const nextNations = {
    ...(snap.world.nations || {}),
  } as NonNullable<WorldState['nations']>;

  let nextWorld: WorldState = {
    ...snap.world,
    nations: nextNations,
  };

  let isRegional = false;
  let syncMundoPmNomination = false;
  const key = current.institutionKey;

  if (key === 'commons_leadership') {
    if (winners.president) {
      nextWorld.speakerCommonsUserId = winners.president.userId;
      nextWorld.speakerCommonsName = winners.president.politicalName;
      nextWorld = withRecordedMandate(nextWorld, 'speakerCommons', winners.president.userId, winners.president.politicalName, 'leadershipBoardDays', now);
    }
    if (winners.vice) {
      nextWorld.viceSpeakerCommonsUserId = winners.vice.userId;
      nextWorld.viceSpeakerCommonsName = winners.vice.politicalName;
      nextWorld = withRecordedMandate(nextWorld, 'viceSpeakerCommons', winners.vice.userId, winners.vice.politicalName, 'leadershipBoardDays', now);
    }
  } else if (key === 'lords_leadership') {
    if (winners.president) {
      nextWorld.lordSpeakerUserId = winners.president.userId;
      nextWorld.lordSpeakerName = winners.president.politicalName;
      nextWorld = withRecordedMandate(nextWorld, 'lordSpeaker', winners.president.userId, winners.president.politicalName, 'leadershipBoardDays', now);
    }
    if (winners.vice) {
      nextWorld.viceLordSpeakerUserId = winners.vice.userId;
      nextWorld.viceLordSpeakerName = winners.vice.politicalName;
      nextWorld = withRecordedMandate(nextWorld, 'viceLordSpeaker', winners.vice.userId, winners.vice.politicalName, 'leadershipBoardDays', now);
    }
  } else if (key === 'supreme_court_leadership') {
    if (winners.president) {
      nextWorld.supremeCourtPresidentId = winners.president.userId;
      nextWorld.supremeCourtPresidentName = winners.president.politicalName;
      nextWorld = withRecordedMandate(nextWorld, 'supremeCourtPresident', winners.president.userId, winners.president.politicalName, 'leadershipBoardDays', now);
    }
    if (winners.vice) {
      nextWorld.supremeCourtVicePresidentId = winners.vice.userId;
      nextWorld.supremeCourtVicePresidentName = winners.vice.politicalName;
      nextWorld = withRecordedMandate(nextWorld, 'supremeCourtVicePresident', winners.vice.userId, winners.vice.politicalName, 'leadershipBoardDays', now);
    }
  } else if (key === 'bar_association_leadership') {
    if (winners.president) {
      nextWorld.barPresidentId = winners.president.userId;
      nextWorld.barPresidentName = winners.president.politicalName;
      nextWorld = withRecordedMandate(nextWorld, 'barPresident', winners.president.userId, winners.president.politicalName, 'leadershipBoardDays', now);
    }
    if (winners.vice) {
      nextWorld.barVicePresidentId = winners.vice.userId;
      nextWorld.barVicePresidentName = winners.vice.politicalName;
      nextWorld = withRecordedMandate(nextWorld, 'barVicePresident', winners.vice.userId, winners.vice.politicalName, 'leadershipBoardDays', now);
    }
  } else if (key === 'union_pm') {
    if (winners.pm) {
      nextWorld = removeUserFromCommons(nextWorld, winners.pm.userId);
      nextWorld.pmUserId = winners.pm.userId;
      nextWorld.pmName = winners.pm.politicalName;
      nextWorld.pmNomination = {
        userId: winners.pm.userId,
        nome: winners.pm.politicalName,
        party: winners.pm.party,
        reason: 'Eleição Interna Parlamentar na Câmara dos Comuns',
        majoritySeats: winners.pm.votesCount || 1,
        totalSeats: Math.max((snap.world.commonsSeats || []).length, 1),
        invitedByCrown: false,
        status: 'accepted',
        nominatedAt: now,
        acceptedAt: now,
      };
      nextWorld = withRecordedMandate(nextWorld, 'pm', winners.pm.userId, winners.pm.politicalName, 'unionExecutiveDays', now);
      syncMundoPmNomination = true;
    }
  } else if (
    key === 'scotland_leadership' ||
    key === 'wales_leadership' ||
    key === 'northern_ireland_leadership'
  ) {
    isRegional = true;
    const natId = key.replace('_leadership', '') as DevolvedNationId;
    const prevNat = nextNations[natId];
    nextNations[natId] = {
      ...prevNat,
      ...(winners.president
        ? {
            presidingOfficerId: winners.president.userId,
            presidingOfficerName: winners.president.politicalName,
          }
        : {}),
      ...(winners.vice
        ? {
            vicePresidingOfficerId: winners.vice.userId,
            vicePresidingOfficerName: winners.vice.politicalName,
          }
        : {}),
    };
    if (winners.president) {
      nextWorld = withRecordedMandate(nextWorld, `regionalPresiding:${natId}`, winners.president.userId, winners.president.politicalName, 'leadershipBoardDays', now);
    }
    if (winners.vice) {
      nextWorld = withRecordedMandate(nextWorld, `regionalVicePresiding:${natId}`, winners.vice.userId, winners.vice.politicalName, 'leadershipBoardDays', now);
    }
  } else if (key === 'scotland_fm' || key === 'wales_fm' || key === 'northern_ireland_fm') {
    isRegional = true;
    const natId = key.replace('_fm', '') as DevolvedNationId;
    const prevNat = nextNations[natId];
    if (winners.fm) {
      nextNations[natId] = {
        ...prevNat,
        firstMinisterId: winners.fm.userId,
        firstMinisterName: winners.fm.politicalName,
      };
      nextWorld = withRecordedMandate(nextWorld, `regionalFm:${natId}`, winners.fm.userId, winners.fm.politicalName, 'regionalExecutiveDays', now);
    }
  }

  const updated: InternalElection = {
    ...current,
    phase: 'finished',
    winners,
    closedAt: now,
    updatedAt: now,
  };
  const nextList = [...list];
  nextList[idx] = updated;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await setExtrasArray('internal_elections', nextList);

  if (isRegional) {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      {
        nations: nextNations,
        officeMandates: nextWorld.officeMandates || {},
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      },
      { merge: true }
    );
  } else {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(nextWorld), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      {
        ...(syncMundoPmNomination ? { pmNomination: nextWorld.pmNomination ?? null } : {}),
        officeMandates: nextWorld.officeMandates || {},
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      },
      { merge: true }
    );
  }

  const meta = INTERNAL_ELECTION_CATALOG[key];
  const closeGaz: GazetteEntry = {
    id: genId('gaz'),
    type: meta.nationId
      ? 'regional_gazette'
      : key === 'supreme_court_leadership'
      ? 'supreme_court'
      : key === 'bar_association_leadership'
      ? 'bar_association'
      : key === 'union_pm'
      ? 'downing_street'
      : 'electoral_commission',
    title: `Resultado Oficial & Posse · ${current.institutionName}`,
    body: `Encerrada a ${current.title} (${(current.ballots || []).length} voto(s) apurado(s)). Posse automática conferida: ${resultLines.join(' · ')}.`,
    authorId: me.userId,
    authorName:
      key === 'bar_association_leadership'
        ? 'Ordem dos Advogados do Reino Unido'
        : me.politicalName,
    nationScope: meta.nationId || 'uk',
    createdAt: now,
  };
  await pushGazetteDoc(closeGaz);

  return buildUpdatedSnapshot({
    world: nextWorld,
    internalElections: nextList,
    gazette: [closeGaz, ...(snap.gazette || [])],
  });
}

export async function fsUpdateMandateDurations(
  patch: Partial<MandateDurationsConfig>
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!canEditMandateDurations(snap.world, me, Boolean(me.isRoyalty))) {
    throw new Error(
      'Somente membros da Comissão Eleitoral (ou o Administrador caso a Comissão esteja vazia) podem definir a duração dos mandatos.'
    );
  }
  const current = getMandateDurations(snap.world.mandateDurations);
  const clampDays = (val: unknown, fallback: number) => {
    const n = Math.round(Number(val));
    return Number.isFinite(n) && n >= 1 && n <= 365 ? n : fallback;
  };
  const nextDurations: MandateDurationsConfig = {
    unionLegislativeDays: clampDays(patch.unionLegislativeDays, current.unionLegislativeDays),
    regionalLegislativeDays: clampDays(patch.regionalLegislativeDays, current.regionalLegislativeDays),
    unionExecutiveDays: clampDays(patch.unionExecutiveDays, current.unionExecutiveDays),
    regionalExecutiveDays: clampDays(patch.regionalExecutiveDays, current.regionalExecutiveDays),
    leadershipBoardDays: clampDays(patch.leadershipBoardDays, current.leadershipBoardDays),
    electoralCommissionDays: clampDays(patch.electoralCommissionDays, current.electoralCommissionDays),
  };

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      mandateDurations: nextDurations,
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'electoral_commission',
    title: 'Atualização do Calendário e Duração dos Mandatos',
    body: `${me.politicalName} atualizou os prazos oficiais de mandato: Legislativo da União (${nextDurations.unionLegislativeDays}d), Legislativos Regionais (${nextDurations.regionalLegislativeDays}d), Executivo Nacional (${nextDurations.unionExecutiveDays}d), Executivos Regionais (${nextDurations.regionalExecutiveDays}d), Mesa Diretora (${nextDurations.leadershipBoardDays}d) e Comissão Eleitoral (${nextDurations.electoralCommissionDays}d).`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });

  return buildUpdatedSnapshot({
    world: { ...snap.world, mandateDurations: nextDurations },
  });
}

export async function fsCreateFictionalPerson(payload: {
  name: string;
  gender: GenderType;
  familySurname?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente o Administrador / Casa Real pode cadastrar pessoas fictícias para o Cartório.');
  }
  const cleanName = (payload.name || '').trim().slice(0, 64);
  if (cleanName.length < 2) {
    throw new Error('Informe um nome válido com ao menos 2 caracteres.');
  }
  const person: FictionalPerson = {
    id: genId('fic'),
    name: cleanName,
    gender: normalizeGender(payload.gender),
    familySurname: (payload.familySurname || '').trim().slice(0, 40) || undefined,
    createdByName: me.politicalName,
    createdAt: Date.now(),
  };
  const nextPeople = [person, ...(snap.world.fictionalPeople || [])];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      fictionalPeople: nextPeople,
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return buildUpdatedSnapshot({
    world: { ...snap.world, fictionalPeople: nextPeople },
  });
}

export async function fsDeleteFictionalPerson(personId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente o Administrador / Casa Real pode excluir pessoas fictícias de registro.');
  }
  const current = snap.world.fictionalPeople || [];
  if (!current.some((f) => f.id === personId)) {
    throw new Error('Pessoa fictícia não encontrada.');
  }
  const nextPeople = current.filter((f) => f.id !== personId);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      fictionalPeople: nextPeople,
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return buildUpdatedSnapshot({
    world: { ...snap.world, fictionalPeople: nextPeople },
  });
}

export async function fsAdminDeleteNotaryDoc(docId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente a Administradora / Casa Real pode apagar certidões e registros do Cartório.');
  }
  const current = await getExtrasArray<NotaryDocument>('notaryDocs');
  const source = current.length > 0 ? current : snap.notaryDocs || [];
  if (!source.some((d) => d.id === docId)) {
    throw new Error('Certidão ou documento de cartório não encontrado.');
  }
  const nextDocs = source.filter((d) => d.id !== docId);
  await setExtrasArray('notaryDocs', nextDocs);
  return buildUpdatedSnapshot({ notaryDocs: nextDocs });
}

export async function fsAdminDeleteBill(billId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente a Administradora / Casa Real pode apagar leis ou projetos de lei.');
  }
  const currentBills = snap.bills || [];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.deleteDoc(firestoreMod.doc(db, 'leis', billId));
  const nextBills = currentBills.filter((b) => b.id !== billId);
  return buildUpdatedSnapshot({ bills: nextBills });
}

export async function fsAdminDeleteDecree(decreeId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente a Administradora / Casa Real pode apagar decretos.');
  }
  const currentDecrees = snap.world.decrees || [];
  if (!currentDecrees.some((d) => d.id === decreeId)) {
    throw new Error('Decreto não encontrado.');
  }
  const nextDecrees = currentDecrees.filter((d) => d.id !== decreeId);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      decrees: nextDecrees,
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return buildUpdatedSnapshot({
    world: { ...snap.world, decrees: nextDecrees },
  });
}

export async function fsAdminDeleteGazetteEntry(entryId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente a Administradora / Casa Real pode apagar registros da Gazeta / históricos.');
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.deleteDoc(firestoreMod.doc(db, 'noticias', entryId));
  const nextGazette = (snap.gazette || []).filter((g) => g.id !== entryId);
  return buildUpdatedSnapshot({ gazette: nextGazette });
}

export async function fsAdminPurgeTestBarRecords(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente a Administradora / Casa Real pode limpar registros de teste da Ordem.');
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const isTestBarExam = (ex: import('../types/game').BarExam) => {
    const t = (ex?.title || '').trim();
    return /^teste$/i.test(t) || /^exame\s+da\s+ordem\s*[-:]\s*teste$/i.test(t);
  };
  const isTestBarGazette = (g: GazetteEntry) => {
    const t = (g?.title || '').trim();
    if (/^Edital do Exame da Ordem:\s*Teste$/i.test(t)) return true;
    if (/^Aprova[cç][aã]o na Ordem dos Advogados:/i.test(t) && /\bno\s+"Teste"\s+com\b/i.test(g?.body || '')) {
      return true;
    }
    return false;
  };

  const currentBarExams = await getExtrasArray<import('../types/game').BarExam>('bar_exams');
  const cleanedBarExams = currentBarExams.filter((ex) => !isTestBarExam(ex));
  if (cleanedBarExams.length !== currentBarExams.length) {
    await setExtrasArray('bar_exams', cleanedBarExams);
  }
  saveLocalBarExamsCache(cleanedBarExams);

  const noticiasSnap = await firestoreMod.getDocs(
    firestoreMod.query(firestoreMod.collection(db, 'noticias'), firestoreMod.limit(120))
  );
  const toDeleteIds: string[] = [];
  for (const d of noticiasSnap.docs) {
    const raw = d.data() as Record<string, unknown>;
    const entry = {
      id: d.id,
      title: String(raw.title || ''),
      body: String(raw.body || ''),
      type: String(raw.type || '') as GazetteEntry['type'],
      authorId: String(raw.authorId || ''),
      authorName: String(raw.authorName || ''),
    };
    if (isTestBarGazette(entry)) {
      toDeleteIds.push(d.id);
    }
  }
  for (const id of toDeleteIds) {
    await firestoreMod.deleteDoc(firestoreMod.doc(db, 'noticias', id)).catch(() => {});
  }

  // Preservar e consolidar todos os advogados válidos aprovados em exames não-teste
  const passedByUser = new Map<string, number>();
  for (const ex of cleanedBarExams) {
    for (const att of ex.attempts || []) {
      if (att.passed && att.userId) {
        const prev = passedByUser.get(att.userId);
        if (!prev || (att.submittedAt && att.submittedAt < prev)) {
          passedByUser.set(att.userId, att.submittedAt || Date.now());
        }
      }
    }
  }
  const nextCitizens = (snap.citizens || []).map((c) => {
    if (c.isRoyalty) return c;
    const passedAt = passedByUser.get(c.userId);
    if (passedAt && !c.approvedBar) {
      firestoreMod
        .setDoc(
          firestoreMod.doc(db, 'jogadores', c.userId),
          {
            approvedBar: true,
            barApprovedAt: c.barApprovedAt || passedAt,
            updatedAtMs: Date.now(),
            updatedAt: firestoreMod.serverTimestamp(),
          },
          { merge: true }
        )
        .catch(() => {});
      return { ...c, approvedBar: true, barApprovedAt: c.barApprovedAt || passedAt };
    }
    return c;
  });

  const nextGazette = (snap.gazette || []).filter(
    (g) => !toDeleteIds.includes(g.id) && !isTestBarGazette(g)
  );
  return buildUpdatedSnapshot({
    barExams: cleanedBarExams,
    gazette: nextGazette,
    citizens: nextCitizens,
  });
}

export async function fsAdminDeleteSessionMinute(minuteId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente a Administradora / Casa Real pode apagar atas legislativas.');
  }
  const currentMinutes = snap.world.sessionMinutes || [];
  if (!currentMinutes.some((m) => m.id === minuteId)) {
    throw new Error('Ata legislativa não encontrada.');
  }
  const nextMinutes = currentMinutes.filter((m) => m.id !== minuteId);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      sessionMinutes: nextMinutes,
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return buildUpdatedSnapshot({
    world: { ...snap.world, sessionMinutes: nextMinutes },
  });
}

export async function fsAdminDeleteDiploma(
  targetUserId: string,
  diplomaId: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente a Administradora / Casa Real pode apagar certificados e diplomas acadêmicos.');
  }
  const targetCit = (snap.citizens || []).find((c) => c.userId === targetUserId);
  if (!targetCit) {
    throw new Error('Cidadão não encontrado.');
  }
  const currentDiplomas = targetCit.universityDiplomas || [];
  const removed = currentDiplomas.find((d) => d.id === diplomaId);
  if (!removed) {
    throw new Error('Diploma não encontrado.');
  }
  const nextDiplomas = currentDiplomas.filter((d) => d.id !== diplomaId);
  const stillHasCourseId = nextDiplomas.some((d) => d.courseId === removed.courseId);
  const stillHasCourseTitle = nextDiplomas.some(
    (d) => d.courseTitle.trim().toLowerCase() === removed.courseTitle.trim().toLowerCase()
  );
  const nextCoursesCompleted = (targetCit.coursesCompleted || []).filter((c) => {
    const low = c.trim().toLowerCase();
    if (!stillHasCourseId && removed.courseId && low === removed.courseId.trim().toLowerCase()) return false;
    if (!stillHasCourseTitle && low === removed.courseTitle.trim().toLowerCase()) return false;
    return true;
  });
  let nextDegree = targetCit.universityDegree || '';
  if (nextDegree && nextDegree.toLowerCase().includes(removed.courseTitle.trim().toLowerCase())) {
    nextDegree = nextDiplomas[0]
      ? `${nextDiplomas[0].courseTitle} (${nextDiplomas[0].universityName})`
      : '';
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', targetUserId), {
    universityDiplomas: nextDiplomas,
    coursesCompleted: nextCoursesCompleted,
    universityDegree: nextDegree,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === targetUserId
      ? {
          ...c,
          universityDiplomas: nextDiplomas,
          coursesCompleted: nextCoursesCompleted,
          universityDegree: nextDegree,
        }
      : c
  );
  const nextMe =
    snap.currentUser?.userId === targetUserId
      ? {
          ...snap.currentUser,
          universityDiplomas: nextDiplomas,
          coursesCompleted: nextCoursesCompleted,
          universityDegree: nextDegree,
        }
      : snap.currentUser;

  return buildUpdatedSnapshot({
    citizens: nextCitizens,
    currentUser: nextMe,
  });
}

export async function fsAdminDeleteLegacyCourse(
  targetUserId: string,
  courseTitle: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Somente a Administradora / Casa Real pode apagar certificados acadêmicos.');
  }
  const targetCit = (snap.citizens || []).find((c) => c.userId === targetUserId);
  if (!targetCit) {
    throw new Error('Cidadão não encontrado.');
  }
  const cleanLow = courseTitle.trim().toLowerCase();
  const nextCoursesCompleted = (targetCit.coursesCompleted || []).filter(
    (c) => c.trim().toLowerCase() !== cleanLow
  );
  const nextDegree =
    (targetCit.universityDegree || '').trim().toLowerCase() === cleanLow
      ? ''
      : targetCit.universityDegree || '';

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', targetUserId), {
    coursesCompleted: nextCoursesCompleted,
    universityDegree: nextDegree,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === targetUserId
      ? { ...c, coursesCompleted: nextCoursesCompleted, universityDegree: nextDegree }
      : c
  );
  const nextMe =
    snap.currentUser?.userId === targetUserId
      ? { ...snap.currentUser, coursesCompleted: nextCoursesCompleted, universityDegree: nextDegree }
      : snap.currentUser;

  return buildUpdatedSnapshot({
    citizens: nextCitizens,
    currentUser: nextMe,
  });
}

export async function fsUpdateCitizenCover(coverUrl: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const targetDocId = getResolvedPlayerDocId(me.userId);
  const cleanUrl = coverUrl.trim();
  const docRef = firestoreMod.doc(db, 'jogadores', targetDocId);
  const payload = {
    coverUrl: cleanUrl,
    updatedAtMs: Date.now(),
    updatedAt: firestoreMod.serverTimestamp(),
  };
  try {
    await firestoreMod.updateDoc(docRef, payload);
  } catch {
    await firestoreMod.setDoc(docRef, payload, { merge: true });
  }
  const nextMe: Citizen = { ...me, coverUrl: cleanUrl, updatedAt: Date.now() };
  saveBrowserProfileMediaBackup(nextMe, { allowClearCover: cleanUrl === '' });
  try {
    window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(nextMe));
  } catch {
    // ignore storage errors
  }
  const nextCitizens = (snap.citizens || []).map((c) => (c.userId === me.userId ? nextMe : c));
  return buildUpdatedSnapshot({ currentUser: nextMe, citizens: nextCitizens });
}

export async function fsSyncRecoveredProfileMedia(
  userId: string,
  patch: { avatarUrl?: string; coverUrl?: string }
): Promise<GameSnapshot | null> {
  const snap = getLatestFirestoreSnapshot();
  if (!snap || !snap.currentUser || snap.currentUser.userId !== userId) return null;
  const me = snap.currentUser;
  const nextAvatar =
    !isValidProfileImageUrl(me.avatarUrl) && isValidProfileImageUrl(patch.avatarUrl)
      ? patch.avatarUrl.trim()
      : '';
  const nextCover =
    !isValidProfileImageUrl(me.coverUrl) && isValidProfileImageUrl(patch.coverUrl)
      ? patch.coverUrl.trim()
      : '';
  if (!nextAvatar && !nextCover) return null;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const targetDocId = getResolvedPlayerDocId(me.userId);
  const docRef = firestoreMod.doc(db, 'jogadores', targetDocId);
  const writePayload: Record<string, unknown> = {
    ...(nextAvatar ? { avatarUrl: nextAvatar } : {}),
    ...(nextCover ? { coverUrl: nextCover } : {}),
    updatedAtMs: Date.now(),
    updatedAt: firestoreMod.serverTimestamp(),
  };
  try {
    await firestoreMod.updateDoc(docRef, writePayload);
  } catch {
    await firestoreMod.setDoc(docRef, writePayload, { merge: true }).catch(() => {});
  }

  const nextMe: Citizen = {
    ...me,
    ...(nextAvatar ? { avatarUrl: nextAvatar } : {}),
    ...(nextCover ? { coverUrl: nextCover } : {}),
    updatedAt: Date.now(),
  };
  saveBrowserProfileMediaBackup(nextMe);
  try {
    window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(nextMe));
  } catch {
    // ignore storage errors
  }
  const nextCitizens = (snap.citizens || []).map((c) => (c.userId === me.userId ? nextMe : c));
  return buildUpdatedSnapshot({ currentUser: nextMe, citizens: nextCitizens });
}

export async function fsUpdateCompanyMedia(
  compId: string,
  patch: { logoUrl?: string; coverUrl?: string }
): Promise<GameSnapshot> {
  return fsUpdateCompanyRecord(compId, (comp, _snap, me) => {
    const isOwner =
      comp.ownerId === me.userId ||
      comp.presidentId === me.userId ||
      (comp.partners || []).some((p) => p.userId === me.userId);
    const isEmployeeEditor = (comp.employees || []).some(
      (emp) => emp.userId === me.userId
    );
    if (!me.isRoyalty && !isOwner && !isEmployeeEditor) {
      throw new Error('Apenas o proprietário, sócio, presidente ou equipe autorizada pode atualizar a identidade visual.');
    }
    return {
      comp: {
        ...comp,
        ...(patch.logoUrl !== undefined ? { logoUrl: patch.logoUrl } : {}),
        ...(patch.coverUrl !== undefined ? { coverUrl: patch.coverUrl } : {}),
      },
    };
  });
}

function assertCompanyManager(comp: Company, me: Citizen): void {
  const isAllowed =
    Boolean(me.isRoyalty) ||
    comp.ownerId === me.userId ||
    comp.presidentId === me.userId ||
    (comp.partners || []).some((p) => p.userId === me.userId);
  if (!isAllowed) {
    throw new Error('Apenas o proprietário, sócio ou presidente da empresa pode executar esta ação.');
  }
}

export async function fsManageCompanyEmployee(
  compId: string,
  payload: { action: 'hire' | 'fire' | 'payroll'; userId?: string; role?: string; salaryGBP?: number }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  assertCompanyManager(comp, me);

  const emps = [...(comp.employees || [])];
  if (payload.action === 'hire') {
    if (!payload.userId) throw new Error('Selecione o cidadão a contratar.');
    const cit = (snap.citizens || []).find((x) => x.userId === payload.userId);
    if (!cit) throw new Error('Cidadão não encontrado.');
    if (comp.sector === 'law_firm' && !cit.isRoyalty && !isActiveBarLawyer(cit, snap.world)) {
      throw new Error('Apenas advogados com Carteira da Ordem ativa podem ingressar em Escritórios / Associações de Advocacia.');
    }
    const salary = Math.max(10, Math.round(Number(payload.salaryGBP) || 100));
    const role = (payload.role || 'Analista').trim().slice(0, 60) || 'Analista';
    const existingIdx = emps.findIndex((e) => e.userId === cit.userId);
    if (existingIdx >= 0) {
      emps[existingIdx] = { userId: cit.userId, nome: cit.politicalName, role, salaryGBP: salary };
    } else {
      emps.push({ userId: cit.userId, nome: cit.politicalName, role, salaryGBP: salary });
    }
    const nextComp: Company = { ...comp, employees: emps, updatedAt: Date.now() };
    const nextList = list.map((c, i) => (i === idx ? nextComp : c));
    await setExtrasArray('companies', nextList);
    if (cit.userId !== me.userId) {
      await pushNotificationDoc(
        cit.userId,
        `Contratação · ${comp.name}`,
        `Você foi contratado(a) como ${role} na empresa ${comp.name} com salário de ${formatGBP(salary)}/mês.`,
        'more'
      );
    }
    return buildUpdatedSnapshot({ companies: nextList });
  }

  if (payload.action === 'fire') {
    if (!payload.userId) throw new Error('Colaborador não especificado.');
    const nextEmps = emps.filter((e) => e.userId !== payload.userId);
    const nextComp: Company = { ...comp, employees: nextEmps, updatedAt: Date.now() };
    const nextList = list.map((c, i) => (i === idx ? nextComp : c));
    await setExtrasArray('companies', nextList);
    return buildUpdatedSnapshot({ companies: nextList });
  }

  // action === 'payroll'
  if (emps.length === 0) throw new Error('Não há colaboradores contratados para pagar.');
  const totalPayroll = emps.reduce((sum, e) => sum + Math.max(0, Math.round(Number(e.salaryGBP) || 0)), 0);
  if (totalPayroll <= 0) throw new Error('Valor total da folha salarial é £0.');
  if ((comp.cashGBP || 0) < totalPayroll) {
    throw new Error(
      `Caixa da empresa insuficiente (${formatGBP(comp.cashGBP || 0)}) para pagar a folha de ${formatGBP(totalPayroll)}.`
    );
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextCitizens = [...(snap.citizens || [])];
  const txList = await getExtrasArray<BankTransaction>('transactions');
  const newTxs: BankTransaction[] = [];

  for (const emp of emps) {
    const sal = Math.max(0, Math.round(Number(emp.salaryGBP) || 0));
    if (sal <= 0) continue;
    const cIdx = nextCitizens.findIndex((c) => c.userId === emp.userId);
    if (cIdx >= 0) {
      const targetCit = nextCitizens[cIdx];
      const nextBal = (targetCit.balanceGBP || 0) + sal;
      nextCitizens[cIdx] = { ...targetCit, balanceGBP: nextBal };
      await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', targetCit.userId), {
        balanceGBP: nextBal,
        updatedAt: firestoreMod.serverTimestamp(),
      });
    }
    newTxs.push({
      id: genId('tx'),
      fromId: comp.id,
      fromName: comp.name,
      toId: emp.userId,
      toName: emp.nome,
      amountGBP: sal,
      category: 'salary',
      description: `Salário pago por ${comp.name} (${emp.role})`,
      claimed: true,
      createdAt: Date.now(),
    });
    await pushNotificationDoc(
      emp.userId,
      `Salário Recebido · ${comp.name}`,
      `Você recebeu ${formatGBP(sal)} referente ao pagamento da folha salarial de ${comp.name} (${emp.role}).`,
      'more'
    );
  }

  const nextTxList = [...newTxs, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTxList);

  const nextComp: Company = {
    ...comp,
    cashGBP: Math.max(0, (comp.cashGBP || 0) - totalPayroll),
    serviceLogs: [
      {
        id: genId('svc'),
        actorId: me.userId,
        actorName: me.politicalName,
        title: `Pagamento de folha salarial (${emps.length} colaborador(es))`,
        amountGBP: -totalPayroll,
        createdAt: Date.now(),
      },
      ...(comp.serviceLogs || []),
    ].slice(0, 30),
    updatedAt: Date.now(),
  };
  const nextList = list.map((c, i) => (i === idx ? nextComp : c));
  await setExtrasArray('companies', nextList);

  return buildUpdatedSnapshot({
    companies: nextList,
    citizens: nextCitizens,
    currentUser: nextCitizens.find((c) => c.userId === me.userId) || me,
    transactions: nextTxList.filter(
      (t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId || t.fromId === comp.id || t.toId === comp.id
    ),
  });
}

export async function fsCompanyTransferCash(
  compId: string,
  payload: { toUserIdOrKey: string; amountGBP: number; description?: string }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const amt = Math.round(Number(payload.amountGBP) || 0);
  if (amt <= 0) throw new Error('Informe um valor válido maior que £0.');

  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  assertCompanyManager(comp, me);
  if ((comp.cashGBP || 0) < amt) {
    throw new Error(`Caixa da empresa insuficiente (${formatGBP(comp.cashGBP || 0)}).`);
  }

  const rawTarget = (payload.toUserIdOrKey || '').trim();
  if (!rawTarget) throw new Error('Informe o destinatário ou Chave Instantânea (£).');

  const citizens = snap.citizens || [];
  let targetCitizen = citizens.find((c) => c.userId === rawTarget);
  if (!targetCitizen) {
    const norm = rawTarget.toLowerCase();
    const normNoAt = norm.replace(/^@+/, '');
    targetCitizen = citizens.find((c) =>
      (c.instantKeys || []).some((k) => {
        const kv = (k.value || '').trim().toLowerCase();
        return kv === norm || kv.replace(/^@+/, '') === normNoAt;
      }) || (c.handle || '').trim().toLowerCase().replace(/^@+/, '') === normNoAt
    );
  }
  const targetCompany = !targetCitizen
    ? list.find((c) => c.id === rawTarget || c.companyNumber.toLowerCase() === rawTarget.toLowerCase())
    : undefined;

  if (!targetCitizen && !targetCompany) {
    throw new Error('Destinatário não encontrado. Informe um cidadão, Chave Instantânea (£) ou CRN válido.');
  }
  if (targetCompany && targetCompany.id === comp.id) {
    throw new Error('Não é possível transferir para a mesma empresa.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const desc = (payload.description || '').trim().slice(0, 140) || `Transferência empresarial — ${comp.name}`;
  let nextCitizens = citizens;
  let nextList = list.map((c, i) =>
    i === idx ? { ...comp, cashGBP: Math.max(0, (comp.cashGBP || 0) - amt), updatedAt: Date.now() } : c
  );

  let toId = '';
  let toName = '';
  if (targetCitizen) {
    toId = targetCitizen.userId;
    toName = targetCitizen.politicalName;
    const nextBal = (targetCitizen.balanceGBP || 0) + amt;
    nextCitizens = citizens.map((c) => (c.userId === targetCitizen!.userId ? { ...c, balanceGBP: nextBal } : c));
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', targetCitizen.userId), {
      balanceGBP: nextBal,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    await pushNotificationDoc(
      targetCitizen.userId,
      `Transferência Empresarial Recebida`,
      `${comp.name} transferiu ${formatGBP(amt)} para sua conta. Motivo: ${desc}.`,
      'more'
    );
  } else if (targetCompany) {
    toId = targetCompany.id;
    toName = targetCompany.name;
    nextList = nextList.map((c) =>
      c.id === targetCompany.id ? { ...c, cashGBP: (c.cashGBP || 0) + amt, updatedAt: Date.now() } : c
    );
    await pushNotificationDoc(
      targetCompany.ownerId,
      `Transferência Recebida em ${targetCompany.name}`,
      `${comp.name} transferiu ${formatGBP(amt)} para o caixa da sua empresa ${targetCompany.name}.`,
      'more'
    );
  }

  await setExtrasArray('companies', nextList);
  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: comp.id,
    fromName: comp.name,
    toId,
    toName,
    amountGBP: amt,
    category: 'transfer',
    description: desc,
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTx = [tx, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    companies: nextList,
    citizens: nextCitizens,
    currentUser: nextCitizens.find((c) => c.userId === me.userId) || me,
    transactions: nextTx,
  });
}

export async function fsCompanyChangeBank(compId: string, bankId: string): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  assertCompanyManager(comp, me);

  const bank = list.find((c) => c.id === bankId && c.authorized && isCommercialBankCompany(c));
  if (!bank) throw new Error('Selecione um Banco Comercial autorizado válido.');

  const nextList = list.map((c, i) =>
    i === idx ? { ...comp, bankId: bank.id, bankName: bank.name, updatedAt: Date.now() } : c
  );
  await setExtrasArray('companies', nextList);
  return buildUpdatedSnapshot({ companies: nextList });
}

export async function fsCompanyIssueInvoice(
  compId: string,
  payload: { description: string; buyerName?: string; amountGBP: number }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const amt = Math.round(Number(payload.amountGBP) || 0);
  if (amt <= 0) throw new Error('Informe um valor válido maior que £0 para a nota fiscal.');
  const desc = (payload.description || '').trim().slice(0, 140);
  if (!desc) throw new Error('Descreva o produto ou serviço da nota fiscal.');

  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  const isStaff =
    Boolean(me.isRoyalty) ||
    comp.ownerId === me.userId ||
    comp.presidentId === me.userId ||
    (comp.partners || []).some((p) => p.userId === me.userId) ||
    (comp.employees || []).some((e) => e.userId === me.userId);
  if (!isStaff) throw new Error('Sem permissão para emitir notas fiscais por esta empresa.');

  const baseRate = snap.world.nations?.[comp.nation]?.taxRate ?? 15;
  const empCount = (comp.employees || []).length;
  const discountPct = Math.min(20, empCount * 2);
  const effectiveRate = Math.max(2, Math.round(baseRate * (1 - discountPct / 100) * 10) / 10);
  const taxGBP = Math.round((amt * effectiveRate) / 100);
  const netGBP = Math.max(0, amt - taxGBP);

  const invoice: CompanyInvoice = {
    id: genId('nf'),
    number: `NF-${String((comp.invoices || []).length + 1).padStart(4, '0')}`,
    description: desc,
    buyerName: (payload.buyerName || '').trim().slice(0, 80) || 'Cliente Geral',
    amountGBP: amt,
    taxRatePct: effectiveRate,
    taxGBP,
    netGBP,
    issuedById: me.userId,
    issuedByName: me.politicalName,
    createdAt: Date.now(),
  };

  const nextComp: Company = {
    ...comp,
    cashGBP: (comp.cashGBP || 0) + netGBP,
    capitalGBP: (comp.capitalGBP || 0) + netGBP,
    fiscalStatus: 'regular',
    taxPaidGBP: (comp.taxPaidGBP || 0) + taxGBP,
    invoices: [invoice, ...(comp.invoices || [])].slice(0, 100),
    updatedAt: Date.now(),
  };
  const nextList = list.map((c, i) => (i === idx ? nextComp : c));
  await setExtrasArray('companies', nextList);

  const nextTreasury = (snap.world.treasuryBalance || 0) + taxGBP;
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { treasuryBalance: nextTreasury, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const invTx: BankTransaction = {
    id: genId('tx'),
    fromId: 'market_client',
    fromName: invoice.buyerName || 'Cliente Geral',
    toId: comp.id,
    toName: comp.name,
    amountGBP: netGBP,
    category: 'company',
    description: `${invoice.number}: ${desc} (Líquido após ${effectiveRate}% de imposto regional: ${formatGBP(taxGBP)})`,
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTx = [invTx, ...txList].slice(0, 150);
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    companies: nextList,
    world: { ...snap.world, treasuryBalance: nextTreasury },
    transactions: nextTx,
  });
}

export async function fsCompanyCreateRole(
  compId: string,
  payload: { title: string; defaultSalaryGBP: number }
): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const title = (payload.title || '').trim().slice(0, 60);
  if (!title) throw new Error('Informe o nome do cargo.');
  const defaultSalaryGBP = Math.max(10, Math.round(Number(payload.defaultSalaryGBP) || 100));

  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  assertCompanyManager(comp, me);

  const role: CompanyRoleTemplate = { id: genId('role'), title, defaultSalaryGBP };
  const nextList = list.map((c, i) =>
    i === idx ? { ...comp, customRoles: [role, ...(comp.customRoles || [])], updatedAt: Date.now() } : c
  );
  await setExtrasArray('companies', nextList);
  return buildUpdatedSnapshot({ companies: nextList });
}

export async function fsCompanyStockManage(
  compId: string,
  payload: { action: 'issue' | 'buyback'; shares: number }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const qty = Math.round(Number(payload.shares) || 0);
  if (qty <= 0) throw new Error('Informe uma quantidade válida de ações.');

  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  assertCompanyManager(comp, me);
  if (!comp.ipoActive) throw new Error('A empresa precisa estar com Capital Aberto (IPO) na Bolsa.');

  const price = Math.max(0.5, Number(comp.sharePriceGBP) || 10);
  const cash = Math.max(0, Number(comp.cashGBP) || 0);
  const ceiling = Math.max(1000, cash * 2);

  let nextTotal = comp.totalShares || 1000;
  let nextAvailable = comp.availableShares || 0;
  let nextCash = cash;

  if (payload.action === 'issue') {
    const newTotal = nextTotal + qty;
    const equityVal = Math.round(newTotal * price);
    if (!me.isRoyalty && equityVal > ceiling) {
      throw new Error(
        `Teto de lastro excedido: emitir +${qty} ações elevaria o capital em ações para ${formatGBP(equityVal)} (teto atual: ${formatGBP(ceiling)}).`
      );
    }
    nextTotal = newTotal;
    nextAvailable += qty;
  } else {
    if (nextAvailable < qty) {
      throw new Error(`Apenas ${nextAvailable} ações estão disponíveis no mercado para recompra.`);
    }
    const cost = Math.round(qty * price);
    if (nextCash < cost) {
      throw new Error(`Caixa insuficiente (${formatGBP(nextCash)}) para recomprar ${qty} ações por ${formatGBP(cost)}.`);
    }
    nextCash -= cost;
    nextAvailable -= qty;
    nextTotal = Math.max(1, nextTotal - qty);
  }

  const nextComp: Company = {
    ...comp,
    totalShares: nextTotal,
    availableShares: nextAvailable,
    cashGBP: nextCash,
    updatedAt: Date.now(),
  };
  const nextList = list.map((c, i) => (i === idx ? nextComp : c));
  await setExtrasArray('companies', nextList);

  const fact: MarketFact = {
    id: genId('mf'),
    compId: comp.id,
    ticker: comp.ticker || comp.companyNumber,
    text:
      payload.action === 'issue'
        ? `Emissão de Ações: ${comp.name} (${comp.ticker || comp.companyNumber}) emitiu ${qty} novas ações no mercado.`
        : `Recompra de Ações: ${comp.name} (${comp.ticker || comp.companyNumber}) recomprou ${qty} ações usando caixa próprio.`,
    changePct: payload.action === 'buyback' ? 1.5 : -0.5,
    createdAt: Date.now(),
  };
  const nextWorld = await appendMarketFacts(snap.world, [fact]);

  return buildUpdatedSnapshot({ companies: nextList, world: nextWorld });
}

export async function fsCompanyAddPartner(
  compId: string,
  payload: { userId: string; percentage: number }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const pct = Math.max(1, Math.min(99, Math.round(Number(payload.percentage) * 100) / 100));
  if (!payload.userId) throw new Error('Selecione o sócio que deseja adicionar.');

  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  assertCompanyManager(comp, me);

  const targetCit = (snap.citizens || []).find((c) => c.userId === payload.userId);
  if (!targetCit) throw new Error('Cidadão não encontrado.');
  if (comp.sector === 'law_firm' && !targetCit.isRoyalty && !isActiveBarLawyer(targetCit, snap.world)) {
    throw new Error('Apenas advogados com Carteira da Ordem ativa podem ingressar como sócios de Escritório / Associação de Advocacia.');
  }

  const currentPartners: CompanyPartner[] =
    Array.isArray(comp.partners) && comp.partners.length > 0
      ? [...comp.partners]
      : [{ userId: comp.ownerId, name: comp.ownerName, percentage: 100 }];

  if (currentPartners.some((p) => p.userId === targetCit.userId)) {
    throw new Error(`${targetCit.politicalName} já integra o Quadro Societário desta empresa.`);
  }

  // Deduz a cota do sócio majoritário / proprietário (ou proporcionalmente)
  const giverIdx = currentPartners.findIndex((p) => p.userId === comp.ownerId);
  const donorIdx = giverIdx >= 0 ? giverIdx : 0;
  const donor = currentPartners[donorIdx];
  if (donor.percentage - pct < 1) {
    throw new Error(`Cota insuficiente de ${donor.name} (${donor.percentage}%) para ceder ${pct}%.`);
  }

  currentPartners[donorIdx] = {
    ...donor,
    percentage: Math.round((donor.percentage - pct) * 100) / 100,
  };
  currentPartners.push({
    userId: targetCit.userId,
    name: targetCit.politicalName,
    percentage: pct,
  });

  // Se capital fechado, atualiza também shareholders internos
  let nextShareholders = comp.shareholders;
  if (!comp.ipoActive) {
    const totalSh = comp.totalShares || 1000;
    const rebuilt: Record<string, number> = {};
    let assigned = 0;
    currentPartners.forEach((p, pIdx) => {
      const sh =
        pIdx === currentPartners.length - 1
          ? Math.max(0, totalSh - assigned)
          : Math.round((p.percentage / 100) * totalSh);
      assigned += sh;
      rebuilt[p.userId] = sh;
    });
    nextShareholders = rebuilt;
  }

  const nextComp: Company = {
    ...comp,
    partners: currentPartners,
    shareholders: nextShareholders,
    updatedAt: Date.now(),
  };
  const nextList = list.map((c, i) => (i === idx ? nextComp : c));
  await setExtrasArray('companies', nextList);

  await pushNotificationDoc(
    targetCit.userId,
    `Novo Sócio em ${comp.name}`,
    `${me.politicalName} incluiu você no Quadro Societário (${comp.companyNumber}) com ${pct}% de participação.`,
    'more'
  );

  return buildUpdatedSnapshot({ companies: nextList });
}

export async function fsCompanyCreditAction(
  compId: string,
  payload: { mode: 'request_bank' | 'boe_instant' | 'repay'; bankId?: string; amountGBP: number; reason?: string }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const amt = Math.round(Number(payload.amountGBP) || 0);
  if (amt <= 0) throw new Error('Informe um valor válido maior que £0.');

  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  assertCompanyManager(comp, me);

  if (payload.mode === 'repay') {
    const debt = Math.max(0, Number(comp.loanDebtGBP) || 0);
    if (debt <= 0) throw new Error('A empresa não possui saldo devedor de crédito.');
    const payAmt = Math.min(amt, debt);
    if ((comp.cashGBP || 0) < payAmt) throw new Error('Caixa da empresa insuficiente para quitar esta parcela.');
    const nextList = list.map((c, i) =>
      i === idx
        ? { ...comp, cashGBP: (comp.cashGBP || 0) - payAmt, loanDebtGBP: debt - payAmt, updatedAt: Date.now() }
        : c
    );
    await setExtrasArray('companies', nextList);
    return buildUpdatedSnapshot({ companies: nextList });
  }

  if (payload.mode === 'boe_instant') {
    const limit = Math.max(5000, Math.round((comp.cashGBP || 0) * 1.5));
    const currentDebt = Math.max(0, Number(comp.loanDebtGBP) || 0);
    if (currentDebt + amt > limit) {
      throw new Error(`Limite de crédito instantâneo disponível é ${formatGBP(Math.max(0, limit - currentDebt))}.`);
    }
    const nextList = list.map((c, i) =>
      i === idx
        ? { ...comp, cashGBP: (comp.cashGBP || 0) + amt, loanDebtGBP: currentDebt + amt, updatedAt: Date.now() }
        : c
    );
    await setExtrasArray('companies', nextList);
    const txList = await getExtrasArray<BankTransaction>('transactions');
    const tx: BankTransaction = {
      id: genId('tx'),
      fromId: 'boe_credit',
      fromName: 'Banco da Inglaterra (Crédito Empresarial)',
      toId: comp.id,
      toName: comp.name,
      amountGBP: amt,
      category: 'loan',
      description: `Linha de Crédito Empresarial — ${comp.name}`,
      claimed: true,
      createdAt: Date.now(),
    };
    const nextTx = [tx, ...txList].slice(0, 150);
    await setExtrasArray('transactions', nextTx);
    return buildUpdatedSnapshot({ companies: nextList, transactions: nextTx });
  }

  // request_bank
  const bank = list.find((c) => c.id === payload.bankId && c.authorized && isCommercialBankCompany(c));
  if (!bank) throw new Error('Banco Comercial autorizado não encontrado.');
  const reqItem: BankLoanRequest = {
    id: genId('loan_comp'),
    bankId: bank.id,
    bankName: bank.name,
    borrowerId: me.userId,
    borrowerName: `${comp.name} (${comp.companyNumber})`,
    borrowerType: 'company',
    borrowerCompanyId: comp.id,
    borrowerCreditScore: me.creditScore || 500,
    amountGBP: amt,
    interestRatePct: bank.loanInterestRatePct ?? Math.max(4.75, (snap.world.bankRate || 4.75) + 3),
    reason: (payload.reason || '').trim().slice(0, 240) || `Capital de giro para ${comp.name}`,
    status: 'pending',
    requestedAt: Date.now(),
  };
  const nextList = list.map((c) =>
    c.id === bank.id ? { ...c, loanRequests: [reqItem, ...(c.loanRequests || [])], updatedAt: Date.now() } : c
  );
  await setExtrasArray('companies', nextList);
  if (bank.ownerId && bank.ownerId !== me.userId) {
    await pushNotificationDoc(
      bank.ownerId,
      `Crédito Empresarial Solicitado · ${bank.name}`,
      `A empresa ${comp.name} solicitou crédito de ${formatGBP(amt)}. Avalie na Gestão Bancária.`,
      'more'
    );
  }
  return buildUpdatedSnapshot({ companies: nextList });
}

export async function fsCompanyAssumeGovPlant(
  compId: string,
  payload: { plantId: string; plantTitle: string; tenderId?: string; bidGBP?: number }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  assertCompanyManager(comp, me);

  const cleanTitle = (payload.plantTitle || 'Planta Operacional do Governo').trim().slice(0, 120);
  const nextComp: Company = {
    ...comp,
    govPlantId: payload.plantId,
    govPlantTitle: cleanTitle,
    serviceLogs: [
      {
        id: genId('svc'),
        actorId: me.userId,
        actorName: me.politicalName,
        title: `Concessão / Planta do Governo assumida: ${cleanTitle}`,
        amountGBP: 0,
        createdAt: Date.now(),
      },
      ...(comp.serviceLogs || []),
    ].slice(0, 30),
    updatedAt: Date.now(),
  };
  const nextList = list.map((c, i) => (i === idx ? nextComp : c));
  await setExtrasArray('companies', nextList);

  let nextWorld = snap.world;
  if (payload.tenderId) {
    const bidVal = Math.max(100, Math.round(Number(payload.bidGBP) || 1000));
    const tenders = (snap.world.tenders || []).map((t) =>
      t.id === payload.tenderId
        ? {
            ...t,
            proposals: [
              ...t.proposals,
              {
                id: genId('prop'),
                companyId: comp.id,
                companyName: comp.name,
                ownerId: me.userId,
                bidGBP: bidVal,
                note: `Proposta de concessão — ${cleanTitle}`,
                createdAt: Date.now(),
              },
            ],
          }
        : t
    );
    const { firestoreMod, db } = getActiveBundleOrThrow();
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
      { tenders, updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
    nextWorld = { ...snap.world, tenders };
  }

  return buildUpdatedSnapshot({ companies: nextList, world: nextWorld });
}

export async function fsCompanyBuildProperty(
  compId: string,
  payload: {
    projectId: string;
    nation: NationId;
    city: string;
    address: string;
    customName?: string;
  }
): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[idx];
  assertCompanyManager(comp, me);

  if (!isRealEstateSector(comp.sector)) {
    throw new Error('Apenas empresas do ramo Imobiliário & Construção Civil podem construir imóveis.');
  }

  const project = RESIDENTIAL_PROJECTS_CATALOG.find((p) => p.id === payload.projectId);
  if (!project) throw new Error('Projeto habitacional inválido.');

  const validNation = UK_NATIONS.find((n) => n.id === payload.nation);
  if (!validNation) throw new Error('Selecione uma região/nação válida do Reino Unido.');

  const cities = getCitiesForNation(validNation.id);
  const cleanCity = (payload.city || '').trim();
  if (!cleanCity || !cities.includes(cleanCity)) {
    throw new Error(`Selecione uma cidade válida pertencente a ${validNation.name}.`);
  }

  const cleanAddress = (payload.address || '').trim().slice(0, 120);
  if (!cleanAddress) {
    throw new Error('Selecione ou informe um endereço válido para o imóvel.');
  }

  const costGBP = project.constructionCostGBP;
  if ((comp.cashGBP || 0) < costGBP) {
    throw new Error(
      `Caixa da empresa insuficiente. Necessário: ${formatGBP(costGBP)} | Disponível: ${formatGBP(comp.cashGBP || 0)}.`
    );
  }

  const now = Date.now();
  const location = formatUkPropertyLocation(cleanAddress, cleanCity, validNation.id);
  const customTitle = (payload.customName || '').trim().slice(0, 100);
  const propertyName = customTitle || `${project.name} — ${cleanAddress}`;
  const builtId = `built_${genId('casa')}`;

  const nextComp: Company = {
    ...comp,
    cashGBP: (comp.cashGBP || 0) - costGBP,
    serviceLogs: [
      {
        id: genId('svc'),
        actorId: me.userId,
        actorName: me.politicalName,
        title: `Obra concluída: ${propertyName} (${cleanCity})`,
        amountGBP: -costGBP,
        createdAt: now,
      },
      ...(comp.serviceLogs || []),
    ].slice(0, 30),
    updatedAt: now,
  };
  const nextList = list.map((c, i) => (i === idx ? nextComp : c));
  await setExtrasArray('companies', nextList);

  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const newProperty: PropertyRentalListing = {
    id: builtId,
    propertyId: builtId,
    propertyName,
    location,
    city: cleanCity,
    address: cleanAddress,
    nation: validNation.id,
    tier: project.tier,
    projectId: project.id,
    constructionCostGBP: costGBP,
    estimatedValueGBP: project.estimatedMarketValueGBP,
    ownerId: comp.ownerId,
    ownerName: comp.name,
    ownerCompanyId: comp.id,
    ownerCompanyName: comp.name,
    isCompanyBuilt: true,
    forRent: false,
    rentPriceGBP: project.suggestedRentGBP,
    rentIntervalDays: 20,
    tenantId: null,
    tenantName: null,
    rentedAt: null,
    lastRentChargedAt: null,
    forSale: false,
    salePriceGBP: project.estimatedMarketValueGBP,
    updatedAt: now,
  };
  const nextRentals = [newProperty, ...rentals];
  await setExtrasArray('propertyRentals', nextRentals);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: comp.id,
    fromName: comp.name,
    toId: 'construcao_civil_uk',
    toName: 'Obras & Materiais (Construção Civil)',
    amountGBP: costGBP,
    category: 'property',
    description: `Construção de imóvel: ${propertyName} (${location})`,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList].slice(0, 250);
  await setExtrasArray('transactions', nextTx);

  return buildUpdatedSnapshot({
    companies: nextList,
    propertyRentals: nextRentals,
    transactions: nextTx.filter(
      (t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId || t.fromId === comp.id || t.toId === comp.id
    ),
  });
}

export async function fsCompanyManageProperty(
  compId: string,
  listingId: string,
  payload: {
    mode: 'sale' | 'rent' | 'charge_rent';
    forSale?: boolean;
    salePriceGBP?: number;
    forRent?: boolean;
    rentPriceGBP?: number;
    rentIntervalDays?: number;
  }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const compIdx = list.findIndex((c) => c.id === compId);
  if (compIdx === -1) throw new Error('Empresa não encontrada.');
  const comp = list[compIdx];
  assertCompanyManager(comp, me);
  const isRealEstate = isRealEstateSector(comp.sector);
  const isBank = isCommercialBankCompany(comp);
  if (payload.mode === 'sale') {
    if (!isRealEstate && !isBank) {
      throw new Error('Apenas imobiliárias ou bancos credores podem anunciar imóveis próprios/retomados à venda.');
    }
  } else if (!isRealEstate) {
    throw new Error('Apenas imobiliárias podem gerenciar aluguel de imóveis.');
  }

  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listing = rentals.find((r) => r.id === listingId && r.ownerCompanyId === comp.id);
  if (!listing) throw new Error('Imóvel não encontrado no patrimônio desta empresa.');

  const now = Date.now();
  if (payload.mode === 'sale') {
    if (listing.ownerId !== me.userId && comp.ownerId !== me.userId && comp.presidentId !== me.userId && !me.isRoyalty) {
      throw new Error('Apenas o atual proprietário ou diretor responsável pode colocar este imóvel à venda.');
    }
    const rawPrice = Number(payload.salePriceGBP);
    const salePriceGBP = Number.isFinite(rawPrice) ? Math.round(rawPrice) : 0;
    if (salePriceGBP < 100 || salePriceGBP > 50_000_000) {
      throw new Error('Informe um preço de venda válido entre £100 e £50.000.000.');
    }
    const nextRentals = rentals.map((r) =>
      r.id === listingId
        ? { ...r, forSale: Boolean(payload.forSale), salePriceGBP, updatedAt: now }
        : r
    );
    await setExtrasArray('propertyRentals', nextRentals);
    return buildUpdatedSnapshot({ propertyRentals: nextRentals });
  }

  if (payload.mode === 'rent') {
    const rentPriceGBP = Math.round(Number(payload.rentPriceGBP) || listing.rentPriceGBP || 50);
    if (rentPriceGBP < 10 || rentPriceGBP > 1_000_000) {
      throw new Error('Informe um valor de aluguel válido entre £10 e £1.000.000.');
    }
    const rentIntervalDays = Math.max(
      1,
      Math.min(365, Math.round(Number(payload.rentIntervalDays) || listing.rentIntervalDays || 20))
    );
    const isForRent = Boolean(payload.forRent);
    const nextRentals = rentals.map((r) =>
      r.id === listingId
        ? {
            ...r,
            forRent: isForRent,
            rentPriceGBP,
            rentIntervalDays,
            tenantId: isForRent ? (r.tenantId ?? null) : null,
            tenantName: isForRent ? (r.tenantName ?? null) : null,
            rentedAt: isForRent ? (r.rentedAt ?? null) : null,
            lastRentChargedAt: isForRent ? (r.lastRentChargedAt ?? null) : null,
            updatedAt: now,
          }
        : r
    );
    await setExtrasArray('propertyRentals', nextRentals);
    return buildUpdatedSnapshot({ propertyRentals: nextRentals });
  }

  // Cobrança periódica de aluguel para o caixa da imobiliária
  if (!listing.tenantId) {
    throw new Error('Este imóvel não possui inquilino ativo no momento.');
  }
  const intervalDays = Math.max(1, Math.min(365, Math.round(listing.rentIntervalDays || 20)));
  const lastCharged = listing.lastRentChargedAt || listing.rentedAt || 0;
  const nextDueAt = lastCharged + intervalDays * 86_400_000;
  if (now < nextDueAt) {
    const remainingDays = Math.ceil((nextDueAt - now) / 86_400_000);
    throw new Error(`Faltam ${remainingDays} dia(s) para liberar a próxima cobrança de aluguel.`);
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const tenantRef = firestoreMod.doc(db, 'jogadores', getResolvedPlayerDocId(listing.tenantId));
  const tenantSnap = await firestoreMod.getDoc(tenantRef);
  const tenant = tenantSnap.exists()
    ? docToCitizen(tenantSnap.id, tenantSnap.data() as Record<string, unknown>)
    : (snap.citizens || []).find((c) => c.userId === listing.tenantId);
  if (!tenant) throw new Error('Inquilino não localizado.');
  if (tenant.balanceGBP < listing.rentPriceGBP) {
    const orig = resolveOriginalRegion(tenant);
    const tenantWasLivingHere = tenant.residencePropertyId === listing.id;
    const evictedTenant: Citizen = {
      ...tenant,
      ...(tenantWasLivingHere
        ? {
            residencePropertyId: undefined,
            residencePropertyName: undefined,
            nation: orig.nation,
            constituency: orig.constituency,
            originalNation: orig.nation,
            originalConstituency: orig.constituency,
          }
        : {}),
      updatedAt: now,
    };
    if (tenantWasLivingHere) {
      await firestoreMod.updateDoc(tenantRef, {
        residencePropertyId: '',
        residencePropertyName: '',
        nation: orig.nation,
        constituency: orig.constituency,
        originalNation: orig.nation,
        originalConstituency: orig.constituency,
        updatedAt: firestoreMod.serverTimestamp(),
      });
    }
    const nextRentals = rentals.map((r) =>
      r.id === listingId
        ? {
            ...r,
            tenantId: null,
            tenantName: null,
            rentedAt: null,
            lastRentChargedAt: null,
            updatedAt: now,
          }
        : r
    );
    await setExtrasArray('propertyRentals', nextRentals);
    await pushNotificationDoc(
      tenant.userId,
      'Contrato de Aluguel Encerrado por Falta de Saldo',
      `Você não possuía saldo suficiente (${formatGBP(listing.rentPriceGBP)}) para renovar o aluguel de "${listing.propertyName}" na imobiliária ${comp.name}. O contrato foi encerrado${tenantWasLivingHere ? ` e sua região ativa voltou para ${getNation(orig.nation).name}` : ''}.`,
      'more'
    );
    return buildUpdatedSnapshot({
      propertyRentals: nextRentals,
      citizens: (snap.citizens || []).map((c) => (c.userId === tenant.userId ? evictedTenant : c)),
    });
  }

  const updatedTenant: Citizen = {
    ...tenant,
    balanceGBP: tenant.balanceGBP - listing.rentPriceGBP,
    updatedAt: now,
  };
  await firestoreMod.updateDoc(tenantRef, {
    balanceGBP: updatedTenant.balanceGBP,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextComp: Company = {
    ...comp,
    cashGBP: (comp.cashGBP || 0) + listing.rentPriceGBP,
    serviceLogs: [
      {
        id: genId('svc'),
        actorId: me.userId,
        actorName: me.politicalName,
        title: `Aluguel cobrado (${listing.propertyName})`,
        amountGBP: listing.rentPriceGBP,
        createdAt: now,
      },
      ...(comp.serviceLogs || []),
    ].slice(0, 30),
    updatedAt: now,
  };
  const nextCompanies = list.map((c, i) => (i === compIdx ? nextComp : c));
  await setExtrasArray('companies', nextCompanies);

  const nextRentals = rentals.map((r) =>
    r.id === listingId ? { ...r, lastRentChargedAt: now, updatedAt: now } : r
  );
  await setExtrasArray('propertyRentals', nextRentals);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: tenant.userId,
    fromName: tenant.politicalName,
    toId: comp.id,
    toName: comp.name,
    amountGBP: listing.rentPriceGBP,
    category: 'property',
    description: `Cobrança periódica de aluguel (${listing.propertyName}) creditada no caixa de ${comp.name}`,
    claimed: true,
    createdAt: now,
  };
  const nextTx = [tx, ...txList];
  await setExtrasArray('transactions', nextTx);

  await pushNotificationDoc(
    tenant.userId,
    'Aluguel Cobrado pela Imobiliária',
    `Foi cobrado ${formatGBP(listing.rentPriceGBP)} referente ao aluguel de "${listing.propertyName}" por ${comp.name}.`,
    'more'
  );

  return buildUpdatedSnapshot({
    companies: nextCompanies,
    propertyRentals: nextRentals,
    citizens: (snap.citizens || []).map((c) => (c.userId === tenant.userId ? updatedTenant : c)),
    transactions: nextTx.filter(
      (t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId || t.fromId === comp.id || t.toId === comp.id
    ),
  });
}

export async function fsCreateBarExam(payload: {
  title: string;
  description?: string;
  minScorePct: number;
  deadlineAt?: number | null;
  questions: import('../types/game').BarExamQuestion[];
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isBarPresident = snap.world.barPresidentId === me.userId;
  if (!me.isRoyalty && !isBarPresident) {
    throw new Error('Apenas o Presidente da Ordem dos Advogados ou a Coroa pode publicar um Exame da Ordem.');
  }
  const title = payload.title.trim().slice(0, 120);
  if (!title) throw new Error('Informe o título oficial do Exame da Ordem.');
  if (!Array.isArray(payload.questions) || payload.questions.length === 0) {
    throw new Error('Adicione pelo menos uma questão ao exame.');
  }
  const sanitizedQuestions = payload.questions.map((q, idx) => {
    const prompt = q.prompt.trim().slice(0, 500);
    const options = q.options.map((o) => o.trim().slice(0, 240)).filter(Boolean);
    if (!prompt) throw new Error(`A questão ${idx + 1} precisa de um enunciado.`);
    if (options.length < 2) throw new Error(`A questão ${idx + 1} precisa de pelo menos 2 alternativas.`);
    const correctIndex = Math.max(0, Math.min(options.length - 1, q.correctIndex));
    return { id: q.id || genId('q'), prompt, options, correctIndex };
  });
  const minScorePct = Math.max(1, Math.min(100, Math.round(Number(payload.minScorePct) || 70)));
  const cleanDeadline =
    typeof payload.deadlineAt === 'number' && Number.isFinite(payload.deadlineAt) && payload.deadlineAt > 0
      ? payload.deadlineAt
      : null;
  if (cleanDeadline && cleanDeadline <= Date.now()) {
    throw new Error('O prazo de encerramento do Exame da Ordem deve ser uma data futura.');
  }

  const currentList = await getExtrasArray<import('../types/game').BarExam>('bar_exams');
  // Encerra exames anteriores abertos para manter apenas 1 convocação vigente
  const closedPrev = currentList.map((ex) =>
    ex.status === 'open' ? { ...ex, status: 'closed' as const, closedAt: Date.now() } : ex
  );
  const now = Date.now();
  const newExam: import('../types/game').BarExam = {
    id: genId('bar'),
    title,
    description: (payload.description || '').trim().slice(0, 400),
    minScorePct,
    deadlineAt: cleanDeadline,
    status: 'open',
    questions: sanitizedQuestions,
    attempts: [],
    createdBy: me.userId,
    createdByName: me.politicalName,
    createdAt: now,
    closedAt: null,
  };
  const nextList = [newExam, ...closedPrev];
  await setExtrasArray('bar_exams', nextList);
  saveLocalBarExamsCache(nextList);

  const gazEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'bar_association',
    title: `Edital do Exame da Ordem: ${title}`,
    body: `A Presidência da Ordem dos Advogados do Reino Unido (${me.politicalName}) convocou novo exame oficial (${sanitizedQuestions.length} questão(ões), nota mínima ${minScorePct}%${
      newExam.deadlineAt ? `, prazo até ${new Date(newExam.deadlineAt).toLocaleString('pt-BR')}` : ''
    }). As inscrições e a realização da prova estão abertas na aba Ordem dos Advogados → Exame.`,
    authorId: me.userId,
    authorName: 'Ordem dos Advogados do Reino Unido',
    createdAt: now,
  };
  await pushGazetteDoc(gazEntry);

  return buildUpdatedSnapshot({
    barExams: nextList,
    gazette: [gazEntry, ...(snap.gazette || [])],
  });
}

export async function fsCloseBarExam(examId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isBarPresident = snap.world.barPresidentId === me.userId;
  if (!me.isRoyalty && !isBarPresident) {
    throw new Error('Apenas o Presidente da Ordem dos Advogados ou a Coroa pode encerrar o Exame da Ordem.');
  }
  const currentList = await getExtrasArray<import('../types/game').BarExam>('bar_exams');
  const idx = currentList.findIndex((e) => e.id === examId);
  if (idx === -1) throw new Error('Exame não encontrado.');
  const now = Date.now();
  const closedExam = { ...currentList[idx], status: 'closed' as const, closedAt: now };
  const nextList = [...currentList];
  nextList[idx] = closedExam;
  await setExtrasArray('bar_exams', nextList);
  saveLocalBarExamsCache(nextList);

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const passedByUser = new Map<string, import('../types/game').BarExamAttempt>();
  for (const att of closedExam.attempts || []) {
    if (att.passed && att.userId) {
      passedByUser.set(att.userId, att);
    }
  }

  let nextCitizens = [...(snap.citizens || [])];
  let nextMe = me;

  for (const [uid, att] of passedByUser.entries()) {
    const existingCit = nextCitizens.find((c) => c.userId === uid);
    if (existingCit && existingCit.isRoyalty) continue;
    if (!existingCit || !existingCit.approvedBar) {
      const approvedAt = existingCit?.barApprovedAt || att.submittedAt || now;
      await firestoreMod
        .setDoc(
          firestoreMod.doc(db, 'jogadores', uid),
          {
            approvedBar: true,
            barApprovedAt: approvedAt,
            updatedAtMs: now,
            updatedAt: firestoreMod.serverTimestamp(),
          },
          { merge: true }
        )
        .catch(() => {});
      if (existingCit) {
        const updatedCit: Citizen = {
          ...existingCit,
          approvedBar: true,
          barApprovedAt: approvedAt,
          updatedAt: now,
        };
        nextCitizens = nextCitizens.map((c) => (c.userId === uid ? updatedCit : c));
        if (uid === me.userId) nextMe = updatedCit;
      }
    }
  }

  const nextGazette = [...(snap.gazette || [])];
  if (passedByUser.size > 0) {
    const approvedNames = Array.from(passedByUser.values()).map((a) => a.politicalName);
    const closeGaz: GazetteEntry = {
      id: genId('gaz'),
      type: 'bar_association',
      title: `Resultado Final do Exame da Ordem: ${closedExam.title}`,
      body: `Exame encerrado pela Ordem dos Advogados do Reino Unido. Aprovado(s) e inscrito(s) no Quadro Oficial (${approvedNames.length}): ${approvedNames.join(', ')}.`,
      authorId: me.userId,
      authorName: 'Ordem dos Advogados do Reino Unido',
      createdAt: now,
    };
    await pushGazetteDoc(closeGaz);
    nextGazette.unshift(closeGaz);
  }

  return buildUpdatedSnapshot({
    barExams: nextList,
    citizens: nextCitizens,
    currentUser: nextMe,
    gazette: nextGazette,
  });
}

export async function fsSubmitBarExamAttempt(
  examId: string,
  answers: number[]
): Promise<{ snapshot: GameSnapshot; passed: boolean; scorePct: number; correctCount: number; totalQuestions: number }> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const currentList = await getExtrasArray<import('../types/game').BarExam>('bar_exams');
  const idx = currentList.findIndex((e) => e.id === examId);
  if (idx === -1) throw new Error('Exame da Ordem não encontrado.');
  const exam = currentList[idx];
  if (exam.status !== 'open') throw new Error('Este Exame da Ordem já foi encerrado.');
  if (exam.deadlineAt && Date.now() > exam.deadlineAt) {
    throw new Error('O prazo deste Exame da Ordem já encerrou.');
  }
  if ((exam.attempts || []).some((a) => a.userId === me.userId)) {
    throw new Error('Você já enviou sua prova para este Exame da Ordem.');
  }
  const totalQuestions = exam.questions.length;
  let correctCount = 0;
  const normalizedAnswers = exam.questions.map((q, qIdx) => {
    const choice = Number(answers[qIdx]);
    if (choice === q.correctIndex) correctCount += 1;
    return Number.isFinite(choice) ? choice : -1;
  });
  const scorePct = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const passed = scorePct >= exam.minScorePct;

  const attempt: import('../types/game').BarExamAttempt = {
    userId: me.userId,
    politicalName: me.politicalName,
    answers: normalizedAnswers,
    correctCount,
    totalQuestions,
    scorePct,
    passed,
    submittedAt: Date.now(),
  };

  const nextList = [...currentList];
  nextList[idx] = { ...exam, attempts: [attempt, ...(exam.attempts || [])] };
  await setExtrasArray('bar_exams', nextList);
  saveLocalBarExamsCache(nextList);

  let nextMe = me;
  let nextCitizens = snap.citizens || [];
  let nextGazette = snap.gazette || [];

  if (passed) {
    const { firestoreMod, db } = getActiveBundleOrThrow();
    const approvedAt = me.barApprovedAt || attempt.submittedAt;
    nextMe = {
      ...me,
      approvedBar: true,
      barApprovedAt: approvedAt,
      barLicenseSignedBy: me.barLicenseSignedBy || undefined,
      barLicenseSignedById: me.barLicenseSignedById || undefined,
      barLicenseSignedAt: me.barLicenseSignedAt || undefined,
      updatedAt: attempt.submittedAt,
    };
    // Escrita cirúrgica em jogadores/{userId} para respeitar estritamente as Firestore Rules (sem tocar status/preso/isRoyalty)
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'jogadores', me.userId),
      {
        approvedBar: true,
        barApprovedAt: approvedAt,
        updatedAtMs: attempt.submittedAt,
        updatedAt: firestoreMod.serverTimestamp(),
      },
      { merge: true }
    );
    const hasMeInList = nextCitizens.some((c) => c.userId === me.userId);
    nextCitizens = hasMeInList
      ? nextCitizens.map((c) => (c.userId === me.userId ? nextMe : c))
      : [...nextCitizens, nextMe];

    const gazEntry: GazetteEntry = {
      id: genId('gaz'),
      type: 'bar_association',
      title: `Aprovação na Ordem dos Advogados: ${me.politicalName}`,
      body: `Certifica-se que ${me.politicalName} foi aprovado(a) no "${exam.title}" com aproveitamento de ${scorePct}% (${correctCount}/${totalQuestions}), recebendo habilitação profissional e Carteira Oficial da Ordem dos Advogados do Reino Unido.`,
      authorId: me.userId,
      authorName: 'Ordem dos Advogados do Reino Unido',
      createdAt: Date.now(),
    };
    await pushGazetteDoc(gazEntry);
    nextGazette = [gazEntry, ...nextGazette];
  }

  const nextSnap = buildUpdatedSnapshot({
    barExams: nextList,
    currentUser: nextMe,
    citizens: nextCitizens,
    gazette: nextGazette,
  });
  return { snapshot: nextSnap, passed, scorePct, correctCount, totalQuestions };
}

// ==================== SISTEMA PENITENCIÁRIO & MODERAÇÃO DE CONTAS ====================

export async function fsCheckEmailBanned(email?: string): Promise<BannedEmailRecord | null> {
  const norm = normalizeEmailForModeration(email);
  if (!norm || norm === 'ruthzinha2002@gmail.com') return null;
  try {
    const { firestoreMod, db } = getActiveBundleOrThrow();
    const docId = emailToBanDocId(norm);
    const snap = await firestoreMod.getDoc(firestoreMod.doc(db, 'emails_banidos', docId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      id: snap.id,
      email: String(data.email || norm),
      motivo: String(data.motivo || 'Violação grave das regras do jogo'),
      banidoEm: Number(data.banidoEm || Date.now()),
      banidoPor: typeof data.banidoPor === 'string' ? data.banidoPor : undefined,
      nomeAnterior: typeof data.nomeAnterior === 'string' ? data.nomeAnterior : undefined,
    };
  } catch {
    return null;
  }
}

export async function fsListBannedEmails(): Promise<BannedEmailRecord[]> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  try {
    const snap = await firestoreMod.getDocs(
      firestoreMod.query(firestoreMod.collection(db, 'emails_banidos'), firestoreMod.limit(100))
    );
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          email: String(data.email || d.id),
          motivo: String(data.motivo || 'Banimento permanente'),
          banidoEm: Number(data.banidoEm || 0),
          banidoPor: typeof data.banidoPor === 'string' ? data.banidoPor : undefined,
          nomeAnterior: typeof data.nomeAnterior === 'string' ? data.nomeAnterior : undefined,
        };
      })
      .sort((a, b) => b.banidoEm - a.banidoEm);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emails_banidos');
  }
}

export async function fsAutoReleaseExpiredStatuses(cit: Citizen): Promise<Citizen> {
  const now = Date.now();
  const clearPrison = isCitizenPrisonExpired(cit, now);
  const clearSuspend = isCitizenSuspensionExpired(cit, now);
  if (!clearPrison && !clearSuspend) return cit;

  try {
    const { firestoreMod, db } = getActiveBundleOrThrow();
    const patch: Record<string, unknown> = {
      updatedAt: firestoreMod.serverTimestamp(),
    };
    if (clearPrison) {
      patch.preso = false;
      patch.imprisoned = false;
      patch.motivoPrisao = '';
      patch.prisonReason = '';
      patch.presoAte = 0;
      patch.prisonUntilDay = 0;
      patch.prisonOrderedBy = '';
    }
    if (clearSuspend) {
      patch.suspenso = false;
      patch.suspended = false;
      patch.motivoSuspensao = '';
      patch.suspensoAte = 0;
      patch.suspensoDias = 0;
    }
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', cit.userId), patch);
  } catch {
    // non-fatal background cleanup
  }

  return {
    ...cit,
    ...(clearPrison
      ? {
          preso: false,
          imprisoned: false,
          motivoPrisao: '',
          prisonReason: '',
          presoAte: undefined,
          prisonUntilDay: undefined,
          prisonOrderedBy: '',
        }
      : {}),
    ...(clearSuspend
      ? {
          suspenso: false,
          suspended: false,
          motivoSuspensao: '',
          suspensoAte: undefined,
          suspensoDias: undefined,
        }
      : {}),
  };
}

function resolvePrisonAuthorityOrgan(world: WorldState, me: Citizen): string {
  if (isScotlandYardMember(world, me.userId) && !me.isRoyalty) return 'Polícia Metropolitana';
  if (isSupremeJudge(world, me.userId) && !me.isRoyalty) return 'Suprema Corte';
  if (me.isRoyalty) return 'Administração / Coroa';
  return 'Autoridade Competente';
}

async function ensurePrisonRosterIdsSynced(world: WorldState): Promise<void> {
  try {
    const { firestoreMod, db } = getActiveBundleOrThrow();
    const cargosRef = firestoreMod.doc(db, 'cargos', 'westminster');
    const cargosSnap = await firestoreMod.getDoc(cargosRef);
    const data = cargosSnap.exists() ? cargosSnap.data() : {};
    const hasSyIds = Array.isArray(data.scotlandYardIds);
    const hasScIds = Array.isArray(data.supremeCourtIds);
    if (!hasSyIds || !hasScIds) {
      await firestoreMod.setDoc(
        cargosRef,
        {
          scotlandYardIds: Array.from(
            new Set(
              [
                world.scotlandYardPresidentId,
                world.scotlandYardVicePresidentId,
                ...(world.scotlandYard || []).map((m) => m.userId),
              ].filter((id): id is string => Boolean(id && id.trim()))
            )
          ),
          supremeCourtIds: Array.from(
            new Set(
              [
                world.supremeCourtPresidentId,
                world.supremeCourtVicePresidentId,
                ...(world.supremeCourt || []).map((m) => m.userId),
              ].filter((id): id is string => Boolean(id && id.trim()))
            )
          ),
          updatedAt: firestoreMod.serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch {
    // ignore non-fatal pre-sync
  }
}

export async function fsImprisonCitizen(
  targetUserId: string,
  motivoPrisao: string,
  durationAmount: number,
  durationUnit: 'hours' | 'days' = 'hours'
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const canImprison =
    me.isRoyalty || isScotlandYardMember(snap.world, me.userId) || isSupremeJudge(snap.world, me.userId);
  if (!canImprison) {
    throw new Error('Apenas membros ativos da Polícia Metropolitana, da Suprema Corte ou Administrador(a) podem expedir ordem de prisão.');
  }

  const target = (snap.citizens || []).find((c) => c.userId === targetUserId);
  if (!target) throw new Error('Jogador não encontrado.');
  if (target.userId === me.userId) throw new Error('Você não pode expedir ordem de prisão contra si mesmo(a).');
  if (target.isRoyalty) throw new Error('A Família Real / Administradora não pode ser presa.');

  const cleanReason = motivoPrisao.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Informe o motivo da prisão (mínimo 3 caracteres).');
  }
  const amount = Math.max(1, Math.min(durationUnit === 'days' ? 365 : 8760, Math.floor(Number(durationAmount) || 1)));
  const durationMs = durationUnit === 'days' ? amount * 86_400_000 : amount * 3_600_000;
  const presoAte = Date.now() + durationMs;
  const unitLabel = durationUnit === 'days' ? `${amount} dia(s)` : `${amount} hora(s)`;
  const authorityOrgan = resolvePrisonAuthorityOrgan(snap.world, me);
  const orderedByLabel = `${me.politicalName} · ${authorityOrgan}`;

  await ensurePrisonRosterIdsSynced(snap.world);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', target.userId), {
    preso: true,
    imprisoned: true,
    motivoPrisao: cleanReason,
    prisonReason: cleanReason,
    presoAte,
    prisonOrderedBy: orderedByLabel,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const gazEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'supreme_court',
    title: `Prisão na Penitenciária de Sua Majestade: ${target.politicalName}`,
    body: `Ordem executada por ${orderedByLabel}. Motivo: ${cleanReason}. Prazo: ${unitLabel} (soltura prevista em ${formatDateTimePtBR(presoAte)}).`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  await pushGazetteDoc(gazEntry);

  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === target.userId
      ? {
          ...c,
          preso: true,
          imprisoned: true,
          motivoPrisao: cleanReason,
          prisonReason: cleanReason,
          presoAte,
          prisonOrderedBy: orderedByLabel,
        }
      : c
  );

  return buildUpdatedSnapshot({
    citizens: nextCitizens,
    gazette: [gazEntry, ...(snap.gazette || [])],
  });
}

export async function fsReleaseCitizen(targetUserId: string, releaseReason?: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const canRelease =
    me.isRoyalty || isScotlandYardMember(snap.world, me.userId) || isSupremeJudge(snap.world, me.userId);
  if (!canRelease) {
    throw new Error('Apenas membros ativos da Polícia Metropolitana, da Suprema Corte ou Administrador(a) podem expedir alvará de soltura.');
  }

  const target = (snap.citizens || []).find((c) => c.userId === targetUserId);
  if (!target) throw new Error('Jogador não encontrado.');
  if (!isCitizenCurrentlyImprisoned(target)) {
    throw new Error('Este jogador não está detido na Penitenciária no momento.');
  }

  const authorityOrgan = resolvePrisonAuthorityOrgan(snap.world, me);
  const cleanNote = (releaseReason || '').trim().slice(0, 240);

  await ensurePrisonRosterIdsSynced(snap.world);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', target.userId), {
    preso: false,
    imprisoned: false,
    motivoPrisao: '',
    prisonReason: '',
    presoAte: 0,
    prisonUntilDay: 0,
    prisonOrderedBy: '',
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const gazEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'supreme_court',
    title: `Alvará de Soltura: ${target.politicalName}`,
    body: `Soltura da Penitenciária de Sua Majestade determinada por ${me.politicalName} (${authorityOrgan})${cleanNote ? ` — Justificativa: ${cleanNote}` : ''}. Todos os direitos políticos e civis foram restabelecidos.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  await pushGazetteDoc(gazEntry);

  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === target.userId
      ? {
          ...c,
          preso: false,
          imprisoned: false,
          motivoPrisao: '',
          prisonReason: '',
          presoAte: undefined,
          prisonUntilDay: undefined,
          prisonOrderedBy: '',
        }
      : c
  );

  return buildUpdatedSnapshot({
    citizens: nextCitizens,
    gazette: [gazEntry, ...(snap.gazette || [])],
  });
}

export async function fsSuspendCitizen(
  targetUserId: string,
  motivoSuspensao: string,
  dias: number
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Apenas a Administradora pode suspender contas.');
  }
  const target = (snap.citizens || []).find((c) => c.userId === targetUserId);
  if (!target) throw new Error('Jogador não encontrado.');
  if (target.isRoyalty || target.userId === me.userId) {
    throw new Error('Não é permitido suspender a conta da Administradora / Família Real.');
  }

  const cleanReason = motivoSuspensao.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Informe o motivo da suspensão.');
  }
  const daysNum = Math.max(1, Math.min(3650, Math.floor(Number(dias) || 1)));
  const suspensoAte = Date.now() + daysNum * 86_400_000;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', target.userId), {
    suspenso: true,
    suspended: true,
    motivoSuspensao: cleanReason,
    suspensoAte,
    suspensoDias: daysNum,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === target.userId
      ? {
          ...c,
          suspenso: true,
          suspended: true,
          motivoSuspensao: cleanReason,
          suspensoAte,
          suspensoDias: daysNum,
        }
      : c
  );

  return buildUpdatedSnapshot({ citizens: nextCitizens });
}

export async function fsUnsuspendCitizen(targetUserId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Apenas a Administradora pode remover suspensões.');
  }
  const target = (snap.citizens || []).find((c) => c.userId === targetUserId);
  if (!target) throw new Error('Jogador não encontrado.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', target.userId), {
    suspenso: false,
    suspended: false,
    motivoSuspensao: '',
    suspensoAte: 0,
    suspensoDias: 0,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === target.userId
      ? {
          ...c,
          suspenso: false,
          suspended: false,
          motivoSuspensao: '',
          suspensoAte: undefined,
          suspensoDias: undefined,
        }
      : c
  );

  return buildUpdatedSnapshot({ citizens: nextCitizens });
}

function stripUserFromWorldOffices(world: WorldState, uid: string): WorldState {
  const next: WorldState = { ...world };
  if (next.pmUserId === uid) {
    next.pmUserId = null;
    next.pmName = '';
  }
  if (next.deputyPmUserId === uid) {
    next.deputyPmUserId = null;
    next.deputyPmName = '';
  }
  if (next.speakerCommonsUserId === uid) {
    next.speakerCommonsUserId = null;
    next.speakerCommonsName = '';
  }
  if (next.viceSpeakerCommonsUserId === uid) {
    next.viceSpeakerCommonsUserId = null;
    next.viceSpeakerCommonsName = '';
  }
  if (next.lordSpeakerUserId === uid) {
    next.lordSpeakerUserId = null;
    next.lordSpeakerName = '';
  }
  if (next.viceLordSpeakerUserId === uid) {
    next.viceLordSpeakerUserId = null;
    next.viceLordSpeakerName = '';
  }
  if (next.supremeCourtPresidentId === uid) {
    next.supremeCourtPresidentId = null;
    next.supremeCourtPresidentName = '';
  }
  if (next.centralBankGovernorId === uid) {
    next.centralBankGovernorId = null;
    next.centralBankGovernorName = '';
  }
  if (next.centralBankViceGovernorId === uid) {
    next.centralBankViceGovernorId = null;
    next.centralBankViceGovernorName = '';
  }
  if (next.scotlandYardPresidentId === uid) {
    next.scotlandYardPresidentId = null;
    next.scotlandYardPresidentName = '';
  }
  if (next.scotlandYardVicePresidentId === uid) {
    next.scotlandYardVicePresidentId = null;
    next.scotlandYardVicePresidentName = '';
  }
  if (next.electoralCommissionPresidentId === uid) {
    next.electoralCommissionPresidentId = null;
    next.electoralCommissionPresidentName = '';
  }
  if (next.electoralCommissionVicePresidentId === uid) {
    next.electoralCommissionVicePresidentId = null;
    next.electoralCommissionVicePresidentName = '';
  }
  if (next.auditOfficePresidentId === uid) {
    next.auditOfficePresidentId = null;
    next.auditOfficePresidentName = '';
  }
  if (next.auditOfficeVicePresidentId === uid) {
    next.auditOfficeVicePresidentId = null;
    next.auditOfficeVicePresidentName = '';
  }
  next.commonsSeats = (next.commonsSeats || []).filter((s) => s.userId !== uid);
  next.lordsSeats = (next.lordsSeats || []).filter((s) => s.userId !== uid);
  next.supremeCourt = (next.supremeCourt || []).filter((s) => s.userId !== uid);
  next.cps = (next.cps || []).filter((s) => s.userId !== uid);
  next.scotlandYard = (next.scotlandYard || []).filter((s) => s.userId !== uid);
  next.auditOffice = (next.auditOffice || []).filter((s) => s.userId !== uid);
  next.electoralCommission = (next.electoralCommission || []).filter((s) => s.userId !== uid);

  if (next.cabinet) {
    const cab = { ...next.cabinet } as Record<string, { userId?: string } | null | undefined>;
    for (const k of Object.keys(cab)) {
      if (cab[k]?.userId === uid) cab[k] = null;
    }
    next.cabinet = cab as WorldState['cabinet'];
  }

  if (next.devolvedSeats) {
    const ds = { ...next.devolvedSeats };
    for (const key of Object.keys(ds) as Array<keyof typeof ds>) {
      ds[key] = (ds[key] || []).filter((s) => s.userId !== uid);
    }
    next.devolvedSeats = ds;
  }

  if (next.nations) {
    const nats = { ...next.nations };
    for (const key of Object.keys(nats) as NationId[]) {
      const nat = nats[key];
      if (!nat) continue;
      const cloned = { ...nat };
      if (cloned.firstMinisterId === uid) {
        cloned.firstMinisterId = null;
        cloned.firstMinisterName = '';
      }
      if (cloned.presidingOfficerId === uid) {
        cloned.presidingOfficerId = null;
        cloned.presidingOfficerName = '';
      }
      if (cloned.cabinet) {
        const rCab = { ...cloned.cabinet } as Record<string, { userId?: string } | null | undefined>;
        for (const rk of Object.keys(rCab)) {
          if (rCab[rk]?.userId === uid) rCab[rk] = null;
        }
        cloned.cabinet = rCab as typeof cloned.cabinet;
      }
      nats[key] = cloned;
    }
    next.nations = nats;
  }

  return next;
}

export async function fsBanCitizenPermanently(
  targetUserId: string,
  motivo: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) {
    throw new Error('Apenas a Administradora pode banir contas permanentemente.');
  }
  const target = (snap.citizens || []).find((c) => c.userId === targetUserId);
  if (!target) throw new Error('Jogador não encontrado.');
  if (target.isRoyalty || target.userId === me.userId) {
    throw new Error('Não é permitido banir a conta da Administradora / Família Real.');
  }
  const cleanEmail = normalizeEmailForModeration(target.email);
  if (!cleanEmail) {
    throw new Error('Esta conta não possui e-mail cadastrado para registrar na lista de banimento.');
  }
  const cleanReason = motivo.trim().slice(0, 300) || 'Banimento permanente determinado pela Administração';

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const docId = emailToBanDocId(cleanEmail);
  const now = Date.now();

  // 1. Salvar e-mail banido na coleção `emails_banidos`
  await firestoreMod.setDoc(firestoreMod.doc(db, 'emails_banidos', docId), {
    email: cleanEmail,
    motivo: cleanReason,
    banidoEm: now,
    banidoPor: me.politicalName,
    nomeAnterior: target.politicalName,
    createdAt: firestoreMod.serverTimestamp(),
  });

  // 2. Liberar todos os cargos, cadeiras e assentos ocupados
  const nextWorld = stripUserFromWorldOffices(snap.world, target.userId);
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    buildMundoDocFromWorld(nextWorld),
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'principais'),
    buildCargosDocFromWorld(nextWorld),
    { merge: true }
  );

  // 3. Excluir definitivamente o documento do jogador em `jogadores`
  await firestoreMod.deleteDoc(firestoreMod.doc(db, 'jogadores', target.userId));

  const nextCitizens = (snap.citizens || []).filter((c) => c.userId !== target.userId);
  await updatePartyCounts(nextCitizens);

  return buildUpdatedSnapshot({
    world: nextWorld,
    citizens: nextCitizens,
  });
}

export async function fsFinalizePlenaryDeliberation(params: {
  institutionId: PlenaryInstitutionId;
  institutionName: string;
  activeVote: PlenaryActiveVote;
  deliberation: PlenaryDeliberationRecord;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { institutionId, institutionName, activeVote, deliberation } = params;
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const now = Date.now();

  if (activeVote.itemType === 'bill' && activeVote.itemId) {
    const bill = (snap.bills || []).find((b) => b.id === activeVote.itemId);
    if (!bill) throw new Error('Proposição legislativa não encontrada.');

    const nextStatus: Bill['status'] = deliberation.approved
      ? institutionId === 'commons' && (bill.nationScope === 'uk' || bill.nationScope === 'england')
        ? 'lords_review'
        : 'awaiting_royal_assent'
      : 'rejected';

    const nextChamber: Bill['chamber'] =
      nextStatus === 'lords_review' ? 'lords' : bill.chamber;

    const mappedNominal: BillNominalVote[] = deliberation.nominalVotes.map((v) => ({
      userId: v.userId,
      nome: v.name,
      party: v.party || '',
      choice:
        v.choice === 'yes' || v.choice === 'grant'
          ? 'aye'
          : v.choice === 'no' || v.choice === 'deny'
          ? 'no'
          : 'abstain',
      votedAt: v.votedAt,
    }));

    const existingNominal = (bill.nominalVotes || []).filter(
      (ev) => !mappedNominal.some((mv) => mv.userId === ev.userId)
    );
    const combinedNominal = [...existingNominal, ...mappedNominal];
    const yesVotes = combinedNominal.filter((v) => v.choice === 'aye').length;
    const noVotes = combinedNominal.filter((v) => v.choice === 'no').length;
    const abstainVotes = combinedNominal.filter((v) => v.choice === 'abstain').length;
    const votedBy = Array.from(new Set(combinedNominal.map((v) => v.userId)));

    await firestoreMod.updateDoc(firestoreMod.doc(db, 'leis', bill.id), {
      status: nextStatus,
      chamber: nextChamber,
      yesVotes,
      noVotes,
      abstainVotes,
      votedBy,
      nominalVotes: combinedNominal,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    });

    const nextBills = (snap.bills || []).map((b) =>
      b.id === bill.id
        ? {
            ...b,
            status: nextStatus,
            chamber: nextChamber,
            yesVotes,
            noVotes,
            abstainVotes,
            votedBy,
            nominalVotes: combinedNominal,
            updatedAt: now,
          }
        : b
    );
    return buildUpdatedSnapshot({ bills: nextBills });
  }

  if (activeVote.itemType === 'court_case' && activeVote.itemId) {
    const list = await getExtrasArray<CourtCase>('courtCases');
    const targetCase = list.find((c) => c.id === activeVote.itemId);
    if (!targetCase) throw new Error('Processo judicial não encontrado.');

    const tie = deliberation.yesOrGrantCount === deliberation.noOrDenyCount;
    const nextStatus: CourtCase['status'] = tie ? 'hearing' : 'ruled';
    const rulingText = `${deliberation.resultLabel} em sessão plenária (${institutionName}) — Placar: ${deliberation.yesOrGrantCount} Deferir / ${deliberation.noOrDenyCount} Indeferir / ${deliberation.abstainCount} Abstenções.`.slice(
      0,
      500
    );

    const nextCases = list.map((c) =>
      c.id === targetCase.id
        ? {
            ...c,
            status: nextStatus,
            ruling: rulingText,
            judgeName: `${institutionName} (Plenário)`,
            updatedAt: now,
          }
        : c
    );
    await setExtrasArray('courtCases', nextCases);
    return buildUpdatedSnapshot({ courtCases: nextCases });
  }

  if (
    activeVote.itemType === 'election_candidate' &&
    activeVote.electionId &&
    activeVote.candidateUserId
  ) {
    const elRef = firestoreMod.doc(db, 'eleicoes', activeVote.electionId);
    const elSnap = await firestoreMod.getDoc(elRef);
    if (!elSnap.exists()) throw new Error('Eleição não encontrada.');
    const elData = elSnap.data() as Election;
    const tie = deliberation.yesOrGrantCount === deliberation.noOrDenyCount;
    if (!tie) {
      const candStatus: ElectionCandidate['status'] = deliberation.approved ? 'approved' : 'rejected';
      const reason = `Decisão colegiada em plenário (${institutionName}): ${deliberation.yesOrGrantCount} Deferir / ${deliberation.noOrDenyCount} Indeferir / ${deliberation.abstainCount} Abstenções.`;
      const nextCandidates = (elData.candidates || []).map((cand) =>
        cand.userId === activeVote.candidateUserId
          ? {
              ...cand,
              status: candStatus,
              judgmentReason: reason,
              judgedBy: me.politicalName,
              judgedAt: now,
            }
          : cand
      );
      await firestoreMod.updateDoc(elRef, {
        candidates: nextCandidates,
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      });
      const nextElections = (snap.elections || []).map((el) =>
        el.id === activeVote.electionId ? { ...el, candidates: nextCandidates, updatedAt: now } : el
      );
      return buildUpdatedSnapshot({ elections: nextElections });
    }
  }

  return snap;
}

export async function fsPublishPlenaryMinutes(
  minutesItem: SessionMinutes
): Promise<GameSnapshot> {
  const { snap } = requireSnapshotAndMe();
  const currentMinutes = snap.world.sessionMinutes || [];
  const nextMinutes = [minutesItem, ...currentMinutes].slice(0, 100);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      sessionMinutes: nextMinutes,
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return buildUpdatedSnapshot({
    world: { ...snap.world, sessionMinutes: nextMinutes },
  });
}

export async function fsUpdateRegionalTaxRates(
  nationId: NationId,
  patch: {
    taxRatePct?: number;
    propertyTaxGBP?: number;
    regionalServiceFeeGBP?: number;
    reason?: string;
  }
): Promise<GameSnapshot> {
  const devId = requireDevolvedNation(nationId);
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty) assertNotImprisoned(me);

  const natState = getOrInitDevolvedNation(snap.world, devId);
  const isFM = natState.firstMinisterId === me.userId;
  const isRegFinance = natState.cabinet?.finance?.userId === me.userId;
  if (!isFM && !isRegFinance) {
    throw new Error(
      `Somente o(a) Primeiro-Ministro(a) Regional ou o(a) Secretário(a) de Finanças em exercício de ${getNation(devId).name} pode alterar as alíquotas regionais.`
    );
  }

  const parsedRate =
    patch.taxRatePct !== undefined ? parseFlexibleDecimal(patch.taxRatePct) : NaN;
  const nextTaxRate = Number.isFinite(parsedRate)
    ? Math.min(60, Math.max(1, Math.round(parsedRate * 100) / 100))
    : natState.taxRate ?? 20;

  const parsedProp =
    patch.propertyTaxGBP !== undefined ? parseFlexibleDecimal(patch.propertyTaxGBP) : NaN;
  const nextPropertyTaxGBP = Number.isFinite(parsedProp)
    ? Math.max(0, Math.round(parsedProp * 100) / 100)
    : natState.propertyTaxGBP ?? getTaxRates(snap.world.taxRates).propertyTaxGBP;

  const parsedServiceFee =
    patch.regionalServiceFeeGBP !== undefined
      ? parseFlexibleDecimal(patch.regionalServiceFeeGBP)
      : NaN;
  const nextServiceFeeGBP = Number.isFinite(parsedServiceFee)
    ? Math.max(0, Math.round(parsedServiceFee * 100) / 100)
    : natState.regionalServiceFeeGBP ?? 250;

  const nextWorld = await saveDevolvedNation(snap.world, devId, {
    ...natState,
    taxRate: nextTaxRate,
    propertyTaxGBP: nextPropertyTaxGBP,
    regionalServiceFeeGBP: nextServiceFeeGBP,
  });

  const natName = getNation(devId).name;
  const reasonText = patch.reason?.trim() ? ` Justificativa: ${patch.reason.trim()}.` : '';
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'regional_gazette',
    nationScope: devId,
    title: `Receita Regional de ${natName} · Alíquotas Atualizadas`,
    body: `${me.politicalName} atualizou a tributação de ${natName}: Alíquota Regional (IVA/Serviços) ${nextTaxRate}% · Imposto Residencial ${formatGBP(nextPropertyTaxGBP)}/mês · Taxa de Serviços Regionais ${formatGBP(nextServiceFeeGBP)}.${reasonText}`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  });

  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsJudgeBarEthics(payload: {
  targetUserId: string;
  infractionTitle: string;
  summary: string;
  penalty: BarEthicsPenalty;
  suspendedDays?: number;
  decisionNote: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isBarPresident = snap.world.barPresidentId === me.userId;
  if (!isBarPresident && !me.isRoyalty) {
    throw new Error('Apenas a Presidência da Ordem dos Advogados ou a Administradora podem julgar processos no Tribunal de Ética.');
  }
  const targetCit = (snap.citizens || []).find(
    (c) =>
      c.userId === payload.targetUserId &&
      !c.isRoyalty &&
      (Boolean(c.approvedBar) ||
        (snap.barExams || []).some((ex) =>
          (ex.attempts || []).some((a) => a.userId === c.userId && a.passed)
        ))
  );
  if (!targetCit) {
    throw new Error('Selecione um(a) advogado(a) inscrito(a) no Quadro Oficial da Ordem.');
  }
  const infractionTitle = payload.infractionTitle.trim().slice(0, 120);
  const summary = payload.summary.trim().slice(0, 600);
  const decisionNote = payload.decisionNote.trim().slice(0, 600);
  if (infractionTitle.length < 3 || decisionNote.length < 3) {
    throw new Error('Informe a infração ética e a fundamentação da decisão.');
  }

  const now = Date.now();
  const days =
    payload.penalty === 'suspended'
      ? Math.max(1, Math.min(365, Math.round(Number(payload.suspendedDays) || 7)))
      : undefined;
  const suspendedUntilAt = days ? now + days * 24 * 60 * 60 * 1000 : null;
  const existing = snap.world.barEthicsCases || [];
  const item: BarEthicsCase = {
    id: genId('ethics'),
    number: `TED-${String(existing.length + 1).padStart(3, '0')}/2026`,
    targetUserId: targetCit.userId,
    targetName: targetCit.politicalName,
    targetRegCode: getBarRegCode(targetCit),
    infractionTitle,
    summary: summary || infractionTitle,
    penalty: payload.penalty,
    ...(days ? { suspendedDays: days } : {}),
    suspendedUntilAt,
    decisionNote,
    decidedById: me.userId,
    decidedByName: me.politicalName,
    createdAt: now,
    updatedAt: now,
  };
  const barEthicsCases = [item, ...existing];

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      barEthicsCases,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  const penaltyLabel =
    payload.penalty === 'warning'
      ? 'Advertência Ética'
      : payload.penalty === 'suspended'
      ? `Suspensão Temporária (${days} dia(s))`
      : payload.penalty === 'revoked'
      ? 'Cassação da Carteira da Ordem'
      : 'Reabilitação / Absolvição';

  const ethicsGaz: GazetteEntry = {
    id: genId('gaz'),
    type: 'bar_association',
    title: `Tribunal de Ética da Ordem · ${item.number} (${penaltyLabel})`,
    body: `Advogado(a): ${targetCit.politicalName} (${item.targetRegCode}) · Infração: ${infractionTitle} · Decisão (${me.politicalName}): ${decisionNote}`,
    authorId: me.userId,
    authorName: 'Ordem dos Advogados do Reino Unido',
    createdAt: now,
  };
  await pushGazetteDoc(ethicsGaz);

  await pushNotificationDoc(
    targetCit.userId,
    `Tribunal de Ética da Ordem · ${penaltyLabel}`,
    `Processo ${item.number}: ${infractionTitle}. Decisão: ${decisionNote}`,
    'powers'
  );

  return buildUpdatedSnapshot({
    world: { ...snap.world, barEthicsCases },
    gazette: [ethicsGaz, ...(snap.gazette || [])],
  });
}

export async function fsPublishBarNote(payload: {
  title: string;
  body: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (snap.world.barPresidentId !== me.userId) {
    throw new Error('Somente a Presidência da Ordem dos Advogados pode publicar Notas Institucionais.');
  }
  const cleanTitle = payload.title.trim().slice(0, 140);
  const cleanBody = payload.body.trim().slice(0, 2000);
  if (cleanTitle.length < 3 || cleanBody.length < 5) {
    throw new Error('Informe o título e o texto oficial da Nota Institucional.');
  }

  const now = Date.now();
  const att = cleanAttachmentInput(payload);
  const existing = snap.world.barNotes || [];
  const note: BarInstitutionalNote = {
    id: genId('barnote'),
    number: `OAB-UK-${String(existing.length + 1).padStart(3, '0')}/2026`,
    title: cleanTitle,
    body: cleanBody,
    authorId: me.userId,
    authorName: me.politicalName,
    ...att,
    createdAt: now,
  };
  const barNotes = [note, ...existing];

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      barNotes,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  const noteGaz: GazetteEntry = {
    id: genId('gaz'),
    type: 'bar_association',
    title: `Nota Institucional da Ordem dos Advogados · ${cleanTitle}`,
    body: `${note.number} (${me.politicalName}) — ${cleanBody}`,
    authorId: me.userId,
    authorName: 'Ordem dos Advogados do Reino Unido',
    ...att,
    createdAt: now,
  };
  await pushGazetteDoc(noteGaz);

  return buildUpdatedSnapshot({
    world: { ...snap.world, barNotes },
    gazette: [noteGaz, ...(snap.gazette || [])],
  });
}

// ==================== PRESTAÇÃO DE CONTAS (TRIBUNAL DE CONTAS NACIONAL) ====================

const ACCOUNTABILITY_JURISDICTION_LABELS: Record<AccountabilityJurisdiction, string> = {
  uk: 'Reino Unido',
  scotland: 'Escócia',
  wales: 'País de Gales',
  northern_ireland: 'Irlanda do Norte',
};

export async function fsSubmitAccountabilityReport(payload: {
  jurisdiction: AccountabilityJurisdiction;
  revenueGBP: number;
  executedExpensesGBP: number;
  transfersGBP: number;
  netBalanceGBP: number;
  budgetReferenceGBP: number;
  justification: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const jurisdiction = payload.jurisdiction;
  const label = ACCOUNTABILITY_JURISDICTION_LABELS[jurisdiction];
  if (!label) throw new Error('Jurisdição de prestação de contas inválida.');

  const isUnionPm = snap.world.pmUserId === me.userId;
  const isTreasurySec = snap.world.cabinet?.treasury?.userId === me.userId;
  const isRegionalFm =
    jurisdiction !== 'uk' && snap.world.nations?.[jurisdiction]?.firstMinisterId === me.userId;

  const canSubmit =
    me.isRoyalty || (jurisdiction === 'uk' ? isUnionPm || isTreasurySec : isRegionalFm);

  if (!canSubmit) {
    throw new Error(
      jurisdiction === 'uk'
        ? 'Somente o Primeiro-Ministro do Reino Unido, o Ministro da Fazenda ou a Administradora podem prestar contas do Reino Unido.'
        : `Somente o Primeiro-Ministro de ${label} ou a Administradora podem prestar contas de ${label}.`
    );
  }

  const justification = (payload.justification || '').trim().slice(0, 1000);
  if (justification.length < 5) {
    throw new Error('Descreva a justificativa ou resumo da execução fiscal antes de enviar.');
  }

  const submittedByRole =
    jurisdiction === 'uk'
      ? isUnionPm
        ? 'Primeiro-Ministro do Reino Unido'
        : isTreasurySec
        ? 'Ministro da Fazenda / Tesouro'
        : 'Administração Real'
      : isRegionalFm
      ? `Primeiro-Ministro — ${label}`
      : 'Administração Real';

  const now = Date.now();
  const existing = snap.world.accountabilityReports || [];
  const report: AccountabilityReport = {
    id: genId('acc'),
    number: `PC-${String(existing.length + 1).padStart(3, '0')}/2026`,
    jurisdiction,
    jurisdictionLabel: label,
    submittedById: me.userId,
    submittedByName: me.politicalName,
    submittedByRole,
    revenueGBP: Math.max(0, Math.round(Number(payload.revenueGBP) || 0)),
    executedExpensesGBP: Math.max(0, Math.round(Number(payload.executedExpensesGBP) || 0)),
    transfersGBP: Math.max(0, Math.round(Number(payload.transfersGBP) || 0)),
    netBalanceGBP: Math.round(Number(payload.netBalanceGBP) || 0),
    budgetReferenceGBP: Math.max(0, Math.round(Number(payload.budgetReferenceGBP) || 0)),
    justification,
    verdict: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  const accountabilityReports = [report, ...existing];
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      accountabilityReports,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Prestação de Contas ${report.number} — ${label}`,
    body: `${me.politicalName} (${submittedByRole}) enviou a Prestação de Contas oficial de ${label} ao Tribunal de Contas Nacional. Receitas: ${formatGBP(report.revenueGBP)} · Despesas executadas: ${formatGBP(report.executedExpensesGBP)} · Repasses: ${formatGBP(report.transfersGBP)}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });

  return buildUpdatedSnapshot({
    world: { ...snap.world, accountabilityReports },
  });
}

export async function fsJudgeAccountabilityReport(payload: {
  reportId: string;
  verdict: Exclude<AccountabilityVerdict, 'pending'>;
  rulingNote: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty && !isAuditOfficeMember(snap.world, me.userId)) {
    throw new Error('Somente o Controlador e Auditor-Geral, membros do Tribunal de Contas Nacional ou a Administradora podem julgar Prestações de Contas.');
  }

  const rulingNote = (payload.rulingNote || '').trim().slice(0, 800);
  if (rulingNote.length < 5) {
    throw new Error('Informe a fundamentação técnica do parecer do Tribunal de Contas Nacional.');
  }

  const existing = snap.world.accountabilityReports || [];
  const idx = existing.findIndex((r) => r.id === payload.reportId);
  if (idx === -1) throw new Error('Prestação de contas não encontrada.');

  const now = Date.now();
  const target = existing[idx];
  const updated: AccountabilityReport = {
    ...target,
    verdict: payload.verdict,
    rulingNote,
    auditorId: me.userId,
    auditorName: me.politicalName,
    ruledAt: now,
    updatedAt: now,
  };
  const accountabilityReports = [...existing];
  accountabilityReports[idx] = updated;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      accountabilityReports,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  const verdictText =
    payload.verdict === 'approved'
      ? 'Contas Aprovadas (Regulares)'
      : payload.verdict === 'reservations'
      ? 'Contas Aprovadas com Ressalvas'
      : 'Contas Rejeitadas (Irregulares)';

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title: `Parecer do Tribunal de Contas ${target.number} — ${target.jurisdictionLabel} (${verdictText})`,
    body: `Relatoria de ${me.politicalName}: ${rulingNote}`,
    authorId: me.userId,
    authorName: `Tribunal de Contas Nacional · ${me.politicalName}`,
    createdAt: now,
  });

  return buildUpdatedSnapshot({
    world: { ...snap.world, accountabilityReports },
  });
}

export async function fsSignBarLicense(targetUserId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (snap.world.barPresidentId !== me.userId) {
    throw new Error('Somente o Presidente da Ordem dos Advogados pode assinar carteiras profissionais.');
  }
  const targetCit = (snap.citizens || []).find(
    (c) =>
      c.userId === targetUserId &&
      !c.isRoyalty &&
      (Boolean(c.approvedBar) ||
        (snap.barExams || []).some((ex) =>
          (ex.attempts || []).some((a) => a.userId === c.userId && a.passed)
        ))
  );
  if (!targetCit) {
    throw new Error('Advogado(a) habilitado(a) não encontrado(a) para assinatura da carteira.');
  }

  const now = Date.now();
  const signerName =
    resolveOfficialCitizenName(me, snap.notaryDocs || []).fullDisplay || me.politicalName;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'jogadores', targetCit.userId),
    {
      barLicenseSignedBy: signerName,
      barLicenseSignedById: me.userId,
      barLicenseSignedAt: now,
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );

  const updatedTarget: Citizen = {
    ...targetCit,
    barLicenseSignedBy: signerName,
    barLicenseSignedById: me.userId,
    barLicenseSignedAt: now,
    updatedAt: now,
  };
  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === targetCit.userId ? updatedTarget : c
  );
  const nextCurrentUser = me.userId === targetCit.userId ? updatedTarget : me;

  if (targetCit.userId !== me.userId) {
    await pushNotificationDoc(
      targetCit.userId,
      'Carteira da Ordem Assinada',
      `O Presidente da Ordem dos Advogados (${signerName}) assinou oficialmente sua Carteira de Identidade Profissional.`,
      'more'
    );
  }

  return buildUpdatedSnapshot({
    citizens: nextCitizens,
    currentUser: nextCurrentUser,
  });
}

// ============================================================================
// QUEDA E SUCESSÃO DO PRIMEIRO-MINISTRO
// Fluxo A: Rebelião Interna Partidária (Líder do Partido Governista / PM)
// Fluxo B: Moção de Desconfiança na Câmara dos Comuns (Queda do Governo)
// ============================================================================

async function pushOfficialPoliticalFeedPost(params: {
  authorId: string;
  authorName: string;
  authorParty?: string;
  label: string;
  badge: string;
  content: string;
  tag?: string;
  now?: number;
}): Promise<void> {
  try {
    const { firestoreMod, db } = getActiveBundleOrThrow();
    const id = genId('post');
    const createdAtMs = params.now || Date.now();
    await firestoreMod.setDoc(firestoreMod.doc(db, 'posts', id), {
      id,
      authorId: params.authorId,
      authorName: params.authorName,
      authorParty: params.authorParty || 'IND',
      authorVerified: true,
      postAsType: 'downing_street',
      postAsLabel: params.label,
      postAsBadge: params.badge,
      content: params.content.slice(0, 500),
      imageUrl: '',
      tag: params.tag || 'politica',
      likesCount: 0,
      likedBy: [],
      comments: [],
      createdAtMs,
      createdAt: firestoreMod.serverTimestamp(),
    });
  } catch {
    // non-fatal feed announcement
  }
}

async function syncPmOfficialResidenceTransition(params: {
  snap: GameSnapshot;
  oldPmUserId?: string | null;
  newPmUserId?: string | null;
  now: number;
}): Promise<{ citizens: Citizen[]; currentUser: Citizen | null }> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const { snap, oldPmUserId, newPmUserId, now } = params;
  let nextCitizens = [...(snap.citizens || [])];
  let nextCurrentUser = snap.currentUser;

  // 1. Desvincula 10 Downing Street do antigo PM (sem tocar em imóveis privados)
  if (oldPmUserId && oldPmUserId !== newPmUserId) {
    const docId = getResolvedPlayerDocId(oldPmUserId);
    const oldRef = firestoreMod.doc(db, 'jogadores', docId);
    const oldSnap = await firestoreMod.getDoc(oldRef).catch(() => null);
    const localOld = nextCitizens.find((c) => c.userId === oldPmUserId);
    const oldData = oldSnap && oldSnap.exists() ? (oldSnap.data() as Record<string, unknown>) : null;
    const currentResId = String(oldData?.residencePropertyId ?? localOld?.residencePropertyId ?? '');

    if (currentResId === DOWNING_STREET_PROPERTY_ID) {
      const origNation = ((oldData?.originalNation as NationId) ||
        localOld?.originalNation ||
        'england') as NationId;
      const origConst = String(
        oldData?.originalConstituency ||
          localOld?.originalConstituency ||
          getCitiesForNation(origNation)[0] ||
          'Westminster & Londres'
      );
      await firestoreMod.updateDoc(oldRef, {
        residencePropertyId: '',
        residencePropertyName: '',
        nation: origNation,
        constituency: origConst,
        originalNation: origNation,
        originalConstituency: origConst,
        updatedAtMs: now,
        updatedAt: firestoreMod.serverTimestamp(),
      }).catch(() => {});

      nextCitizens = nextCitizens.map((c) =>
        c.userId === oldPmUserId
          ? {
              ...c,
              residencePropertyId: undefined,
              residencePropertyName: undefined,
              nation: origNation,
              constituency: origConst,
              originalNation: origNation,
              originalConstituency: origConst,
              updatedAt: now,
            }
          : c
      );
      if (nextCurrentUser?.userId === oldPmUserId) {
        nextCurrentUser =
          nextCitizens.find((c) => c.userId === oldPmUserId) || nextCurrentUser;
      }
    }
  }

  // 2. Vincula 10 Downing Street como residência oficial ativa do novo PM (preservando imóveis privados)
  if (newPmUserId) {
    const docId = getResolvedPlayerDocId(newPmUserId);
    const newRef = firestoreMod.doc(db, 'jogadores', docId);
    const newSnap = await firestoreMod.getDoc(newRef).catch(() => null);
    const localNew = nextCitizens.find((c) => c.userId === newPmUserId);
    const newData = newSnap && newSnap.exists() ? (newSnap.data() as Record<string, unknown>) : null;
    const origNation = ((newData?.originalNation as NationId) ||
      localNew?.originalNation ||
      (newData?.nation as NationId) ||
      localNew?.nation ||
      'england') as NationId;
    const origConst = String(
      newData?.originalConstituency ||
        localNew?.originalConstituency ||
        newData?.constituency ||
        localNew?.constituency ||
        getCitiesForNation(origNation)[0] ||
        'Westminster & Londres'
    );

    await firestoreMod.updateDoc(newRef, {
      originalNation: origNation,
      originalConstituency: origConst,
      residencePropertyId: DOWNING_STREET_PROPERTY_ID,
      residencePropertyName: DOWNING_STREET_PROPERTY_NAME,
      nation: 'england',
      constituency: 'Westminster & Londres',
      updatedAtMs: now,
      updatedAt: firestoreMod.serverTimestamp(),
    }).catch(() => {});

    nextCitizens = nextCitizens.map((c) =>
      c.userId === newPmUserId
        ? {
            ...c,
            originalNation: origNation,
            originalConstituency: origConst,
            residencePropertyId: DOWNING_STREET_PROPERTY_ID,
            residencePropertyName: DOWNING_STREET_PROPERTY_NAME,
            nation: 'england',
            constituency: 'Westminster & Londres',
            updatedAt: now,
          }
        : c
    );
    if (nextCurrentUser?.userId === newPmUserId) {
      nextCurrentUser =
        nextCitizens.find((c) => c.userId === newPmUserId) || nextCurrentUser;
    }
  }

  return { citizens: nextCitizens, currentUser: nextCurrentUser };
}

function getOrInitPartyRecord(world: WorldState, code: string): PartyRecord {
  const norm = code.trim().toUpperCase();
  const existing = world.parties?.[norm];
  if (existing) return existing;
  return { code: norm, alliances: [] };
}

function appendPartyHistory(
  rec: PartyRecord,
  entry: Omit<PartyHistoryEntry, 'id'>
): PartyHistoryEntry[] {
  const next: PartyHistoryEntry = { id: genId('phist'), ...entry };
  return [next, ...(rec.history || [])].slice(0, 40);
}

async function persistWorldAndCargosForSuccession(world: WorldState): Promise<void> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'cargos', 'westminster'),
    { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { ...buildMundoDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
}

async function installNewPrimeMinisterWithTransition(params: {
  snap: GameSnapshot;
  world: WorldState;
  newPmUserId: string;
  newPmName: string;
  newPmParty?: string;
  oldPmUserId?: string | null;
  oldPmName?: string | null;
  title: string;
  body: string;
  actorId: string;
  actorName: string;
  now: number;
}): Promise<GameSnapshot> {
  const {
    snap,
    newPmUserId,
    newPmName,
    newPmParty,
    oldPmUserId,
    oldPmName,
    title,
    body,
    actorId,
    actorName,
    now,
  } = params;
  if (!hasCommonsSeat(params.world, newPmUserId) || isLordsOnlyMember(params.world, newPmUserId)) {
    throw new Error(
      'Apenas deputados com assento ativo na Câmara dos Comuns podem assumir o cargo de Primeiro-Ministro.'
    );
  }
  const nextWorld = withRecordedMandate(
    removeUserFromCommons(
      {
        ...params.world,
        pmUserId: newPmUserId,
        pmName: newPmName,
        pmNomination: null,
        parliamentDissolved: false,
      },
      newPmUserId
    ),
    'pm',
    newPmUserId,
    newPmName,
    'unionExecutiveDays',
    now
  );

  await persistWorldAndCargosForSuccession(nextWorld);

  const resTransition = await syncPmOfficialResidenceTransition({
    snap,
    oldPmUserId: oldPmUserId ?? snap.world.pmUserId,
    newPmUserId,
    now,
  });

  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title,
    body,
    authorId: actorId,
    authorName: actorName,
    createdAt: now,
  });

  await pushOfficialPoliticalFeedPost({
    authorId: newPmUserId,
    authorName: newPmName,
    authorParty: newPmParty,
    label: '10 Downing Street · Transição de Governo',
    badge: 'Anúncio Oficial',
    content: `${title} — ${body}`,
    tag: 'politica',
    now,
  });

  if (oldPmUserId && oldPmUserId !== newPmUserId) {
    await pushNotificationDoc(
      oldPmUserId,
      'Transição de Governo em 10 Downing Street',
      `${newPmName} assumiu como Primeiro-Ministro(a). Seus poderes executivos e a residência oficial 10 Downing Street foram transferidos sem afetar seus bens privados.`,
      'powers'
    ).catch(() => {});
  }
  await pushNotificationDoc(
    newPmUserId,
    'Posse em 10 Downing Street',
    `Você assumiu oficialmente como Primeiro-Ministro(a) do Reino Unido! As permissões do Gabinete, decretos executivos e a residência oficial 10 Downing Street já estão ativos.${oldPmName ? ` (Antecessor(a): ${oldPmName})` : ''}`,
    'powers'
  ).catch(() => {});

  return buildUpdatedSnapshot({
    world: nextWorld,
    citizens: resTransition.citizens,
    currentUser: resTransition.currentUser,
  });
}

async function resolvePartyRebellionInternal(
  snap: GameSnapshot,
  partyCode: string,
  now: number,
  actorId: string,
  actorName: string
): Promise<GameSnapshot> {
  const normCode = partyCode.trim().toUpperCase();
  const partyRec = snap.world.parties?.[normCode] || getOrInitPartyRecord(snap.world, normCode);
  const motion = partyRec.rebellionMotion;
  if (!motion || motion.status !== 'open') {
    return snap;
  }

  const yesCount = Object.values(motion.votes || {}).filter((v) => v === 'yes').length;
  const noCount = Object.values(motion.votes || {}).filter((v) => v === 'no').length;
  const totalEligible = Math.max(motion.eligibleMpIds.length, 1);
  const approved = yesCount > totalEligible / 2;
  const cooldownUntil = now + PM_SUCCESSION_COOLDOWN_MS;

  const resolvedMotion: PartyRebellionMotion = {
    ...motion,
    status: approved ? 'approved' : 'rejected',
    yesCount,
    noCount,
    resolvedAt: now,
  };

  let nextWorld: WorldState = {
    ...snap.world,
    pmSuccessionCooldownUntil: cooldownUntil,
  };
  let nextCitizens = snap.citizens || [];
  let nextCurrentUser = snap.currentUser;

  if (approved) {
    const oldPmId = snap.world.pmUserId || motion.targetPmUserId;
    const oldPmName = snap.world.pmName || motion.targetPmName;
    const leadershipElection: PartyLeadershipElection = {
      id: genId('plead'),
      partyCode: normCode,
      triggeredByMotionId: motion.id,
      deposedPmUserId: oldPmId,
      deposedPmName: oldPmName,
      status: 'open',
      startedAt: now,
      endsAt: now + PM_LEADERSHIP_ELECTION_DURATION_MS,
      candidates: [],
      votes: {},
    };

    const nextPartyRec: PartyRecord = {
      ...partyRec,
      presidentId: null,
      presidentName: null,
      rebellionMotion: resolvedMotion,
      leadershipElection,
      history: appendPartyHistory(partyRec, {
        type: 'rebellion',
        text: `Rebelião Interna aprovada (${yesCount} Sim / ${noCount} Não): ${oldPmName} perdeu a Liderança de ${normCode} e o cargo de Primeiro-Ministro (manteve seu assento nos Comuns). Eleição Interna de Liderança aberta por 24h.`,
        actorId,
        actorName,
        createdAt: now,
      }),
    };

    nextWorld = {
      ...nextWorld,
      pmUserId: null,
      pmName: null,
      pmNomination: null,
      parties: {
        ...(nextWorld.parties || {}),
        [normCode]: nextPartyRec,
      },
    };

    await persistWorldAndCargosForSuccession(nextWorld);

    const resTransition = await syncPmOfficialResidenceTransition({
      snap,
      oldPmUserId: oldPmId,
      newPmUserId: null,
      now,
    });
    nextCitizens = resTransition.citizens;
    nextCurrentUser = resTransition.currentUser;

    const title = `Queda do Líder de ${normCode} e do Primeiro-Ministro`;
    const body = `Por ${yesCount} voto(s) a favor e ${noCount} contra na bancada de ${normCode} nos Comuns, a Moção de Desconfiança Interna foi APROVADA. ${oldPmName} deixou a liderança partidária e 10 Downing Street, mantendo seu assento parlamentar. A Eleição Interna de Liderança está aberta por 24 horas.`;

    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'downing_street',
      title,
      body,
      authorId: actorId,
      authorName: actorName,
      createdAt: now,
    });
    await pushOfficialPoliticalFeedPost({
      authorId: actorId,
      authorName: actorName,
      authorParty: normCode,
      label: `${getParty(normCode).name} · Rebelião Interna`,
      badge: 'Queda de Liderança',
      content: `${title} — ${body}`,
      tag: 'politica',
      now,
    });
    await pushNotificationDoc(
      oldPmId,
      'Moção de Desconfiança Interna Aprovada',
      `Sua bancada (${normCode}) aprovou sua saída da Liderança do Partido e de 10 Downing Street (${yesCount}x${noCount}). Seu assento nos Comuns e seus bens privados permanecem preservados.`,
      'powers'
    ).catch(() => {});
  } else {
    const nextPartyRec: PartyRecord = {
      ...partyRec,
      rebellionMotion: resolvedMotion,
      history: appendPartyHistory(partyRec, {
        type: 'rebellion',
        text: `Moção de Desconfiança Interna rejeitada (${yesCount} Sim / ${noCount} Não): ${motion.targetPmName} permanece na Liderança de ${normCode} e como Primeiro-Ministro. Cooldown de 7 dias ativado.`,
        actorId,
        actorName,
        createdAt: now,
      }),
    };
    nextWorld = {
      ...nextWorld,
      parties: {
        ...(nextWorld.parties || {}),
        [normCode]: nextPartyRec,
      },
    };
    await persistWorldAndCargosForSuccession(nextWorld);

    const title = `Moção de Desconfiança Interna Rejeitada (${normCode})`;
    const body = `Com ${yesCount} voto(s) Sim e ${noCount} Não, a rebelião interna em ${normCode} não atingiu mais de 50% da bancada nos Comuns. ${motion.targetPmName} permanece como Líder do Partido e Primeiro-Ministro. Nova moção só poderá ser aberta após 7 dias.`;
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'downing_street',
      title,
      body,
      authorId: actorId,
      authorName: actorName,
      createdAt: now,
    });
    await pushOfficialPoliticalFeedPost({
      authorId: actorId,
      authorName: actorName,
      authorParty: normCode,
      label: `${getParty(normCode).name} · Rebelião Interna`,
      badge: 'Votação Encerrada',
      content: `${title} — ${body}`,
      tag: 'politica',
      now,
    });
  }

  return buildUpdatedSnapshot({
    world: nextWorld,
    citizens: nextCitizens,
    currentUser: nextCurrentUser,
  });
}

async function resolvePartyLeadershipElectionInternal(
  snap: GameSnapshot,
  partyCode: string,
  now: number,
  actorId: string,
  actorName: string
): Promise<GameSnapshot> {
  const normCode = partyCode.trim().toUpperCase();
  const partyRec = snap.world.parties?.[normCode] || getOrInitPartyRecord(snap.world, normCode);
  const el = partyRec.leadershipElection;
  if (!el || el.status !== 'open') return snap;

  const eligibleCandidates = (el.candidates || []).filter(
    (c) => hasCommonsSeat(snap.world, c.userId) && !isLordsOnlyMember(snap.world, c.userId)
  );
  let winnerUserId: string | null = null;
  let winnerName: string | null = null;
  let resolutionMethod: PartyLeadershipElection['resolutionMethod'] = 'vacant';

  if (eligibleCandidates.length === 1) {
    winnerUserId = eligibleCandidates[0].userId;
    winnerName = eligibleCandidates[0].nome;
    resolutionMethod = 'single_candidate';
  } else if (eligibleCandidates.length > 1) {
    const counts = new Map<string, number>();
    for (const c of eligibleCandidates) counts.set(c.userId, 0);
    for (const candId of Object.values(el.votes || {})) {
      if (counts.has(candId)) {
        counts.set(candId, (counts.get(candId) || 0) + 1);
      }
    }
    const ranked = [...eligibleCandidates].sort((a, b) => {
      const diff = (counts.get(b.userId) || 0) - (counts.get(a.userId) || 0);
      if (diff !== 0) return diff;
      if (a.userId === partyRec.vicePresidentId) return -1;
      if (b.userId === partyRec.vicePresidentId) return 1;
      return a.registeredAt - b.registeredAt;
    });
    winnerUserId = ranked[0].userId;
    winnerName = ranked[0].nome;
    resolutionMethod = 'votes';
  } else {
    // Ninguém se candidatou: vice-líder assume (se possuir assento nos Comuns)
    if (
      partyRec.vicePresidentId &&
      hasCommonsSeat(snap.world, partyRec.vicePresidentId) &&
      !isLordsOnlyMember(snap.world, partyRec.vicePresidentId)
    ) {
      winnerUserId = partyRec.vicePresidentId;
      winnerName =
        partyRec.vicePresidentName ||
        (snap.citizens || []).find((c) => c.userId === partyRec.vicePresidentId)?.politicalName ||
        'Vice-Líder';
      resolutionMethod = 'vice_leader';
    } else {
      const partySeats = getPartyCommonsSeats(snap.world, normCode).filter(
        (s) => !isLordsOnlyMember(snap.world, s.userId)
      );
      const fallbackSeat =
        partySeats.find((s) => s.userId !== el.deposedPmUserId) || partySeats[0];
      if (fallbackSeat) {
        winnerUserId = fallbackSeat.userId;
        winnerName = fallbackSeat.nome;
        resolutionMethod = 'senior_mp';
      }
    }
  }

  const closedElection: PartyLeadershipElection = {
    ...el,
    status: 'closed',
    closedAt: now,
    winnerUserId,
    winnerName,
    resolutionMethod,
  };

  const methodLabel =
    resolutionMethod === 'votes'
      ? 'por eleição interna da legenda'
      : resolutionMethod === 'single_candidate'
      ? 'como candidato único após o prazo de 24h'
      : resolutionMethod === 'vice_leader'
      ? 'na condição de vice-líder (sem candidaturas inscritas)'
      : 'como deputado(a) decano(a) da bancada (vice-líder sem assento nos Comuns)';

  const nextPartyRec: PartyRecord = {
    ...partyRec,
    ...(winnerUserId ? { presidentId: winnerUserId, presidentName: winnerName } : {}),
    leadershipElection: closedElection,
    history: appendPartyHistory(partyRec, {
      type: 'leadership_election',
      text: winnerUserId
        ? `${winnerName} foi proclamado(a) novo(a) Líder de ${normCode} e Primeiro-Ministro(a) ${methodLabel}.`
        : `Eleição interna de ${normCode} encerrada sem deputado(a) elegível nos Comuns.`,
      actorId,
      actorName,
      createdAt: now,
    }),
  };

  const updatedWorld: WorldState = {
    ...snap.world,
    parties: {
      ...(snap.world.parties || {}),
      [normCode]: nextPartyRec,
    },
  };

  if (!winnerUserId || !winnerName) {
    await persistWorldAndCargosForSuccession(updatedWorld);
    return buildUpdatedSnapshot({ world: updatedWorld });
  }

  return installNewPrimeMinisterWithTransition({
    snap,
    world: updatedWorld,
    newPmUserId: winnerUserId,
    newPmName: winnerName,
    newPmParty: normCode,
    oldPmUserId: el.deposedPmUserId,
    oldPmName: el.deposedPmName,
    title: `Novo(a) Líder de ${normCode} e Primeiro-Ministro(a): ${winnerName}`,
    body: `${winnerName} (${normCode}) foi proclamado(a) ${methodLabel}, assumindo imediatamente a liderança partidária, o gabinete executivo e 10 Downing Street.`,
    actorId,
    actorName,
    now,
  });
}

export async function fsOpenPartyRebellion(
  partyCode: string,
  reason?: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Monarca não participa de rebeliões partidárias.');
  const normCode = partyCode.trim().toUpperCase();
  if ((me.party || '').trim().toUpperCase() !== normCode) {
    throw new Error('Somente filiados da legenda podem acessar esta ação.');
  }
  if (!hasCommonsSeat(snap.world, me.userId)) {
    throw new Error(
      'Apenas deputados com assento ativo na Câmara dos Comuns podem abrir uma Moção de Desconfiança Interna.'
    );
  }
  if (!isRulingMajorityParty(snap.world, normCode, snap.citizens || [])) {
    throw new Error(
      'A Moção de Desconfiança Interna contra o Primeiro-Ministro só está disponível no partido governista.'
    );
  }
  if (!snap.world.pmUserId) {
    throw new Error('Não há Primeiro-Ministro em exercício no momento.');
  }
  const pmSeat = (snap.world.commonsSeats || []).find((s) => s.userId === snap.world.pmUserId);
  const pmCit = (snap.citizens || []).find((c) => c.userId === snap.world.pmUserId);
  const pmParty = (pmSeat?.party || pmCit?.party || '').trim().toUpperCase();
  if (pmParty !== normCode) {
    throw new Error('O Primeiro-Ministro atual não pertence a este partido.');
  }
  const now = Date.now();
  const cooldownLeft = getPmSuccessionCooldownRemainingMs(snap.world, now);
  if (cooldownLeft > 0) {
    const daysLeft = Math.ceil(cooldownLeft / 86_400_000);
    throw new Error(
      `Há uma trava de resfriamento de 7 dias ativa. Aguarde mais ${daysLeft} dia(s) para abrir nova moção.`
    );
  }
  const partyRec = snap.world.parties?.[normCode] || getOrInitPartyRecord(snap.world, normCode);
  if (partyRec.rebellionMotion?.status === 'open') {
    throw new Error('Já existe uma Moção de Desconfiança Interna aberta neste partido.');
  }
  if (partyRec.leadershipElection?.status === 'open') {
    throw new Error('Já existe uma Eleição Interna de Liderança em andamento neste partido.');
  }
  const eligibleMpIds = getPartyCommonsSeats(snap.world, normCode).map((s) => s.userId);
  if (eligibleMpIds.length === 0) {
    throw new Error('Não há deputados deste partido na Câmara dos Comuns.');
  }

  const cleanReason = (reason || '').trim().slice(0, 320);
  const motion: PartyRebellionMotion = {
    id: genId('preb'),
    partyCode: normCode,
    targetPmUserId: snap.world.pmUserId,
    targetPmName: snap.world.pmName || pmCit?.politicalName || 'Primeiro-Ministro',
    openedById: me.userId,
    openedByName: me.politicalName,
    ...(cleanReason ? { reason: cleanReason } : {}),
    status: 'open',
    startedAt: now,
    endsAt: now + PM_MOTION_DURATION_MS,
    eligibleMpIds,
    votes: {},
    yesCount: 0,
    noCount: 0,
  };

  const nextPartyRec: PartyRecord = {
    ...partyRec,
    rebellionMotion: motion,
    history: appendPartyHistory(partyRec, {
      type: 'rebellion',
      text: `${me.politicalName} abriu uma Moção de Desconfiança Interna contra ${motion.targetPmName} (votação aberta por 24h na bancada de ${normCode} nos Comuns).`,
      actorId: me.userId,
      actorName: me.politicalName,
      createdAt: now,
    }),
  };

  const nextWorld: WorldState = {
    ...snap.world,
    parties: {
      ...(snap.world.parties || {}),
      [normCode]: nextPartyRec,
    },
  };
  await persistWorldAndCargosForSuccession(nextWorld);

  const title = `Rebelião Interna Aberta em ${normCode}`;
  const body = `O deputado(a) ${me.politicalName} protocolou uma Moção de Desconfiança Interna contra o Líder do Partido e Primeiro-Ministro ${motion.targetPmName}.${cleanReason ? ` Motivo: "${cleanReason}".` : ''} Apenas os ${eligibleMpIds.length} deputado(s) de ${normCode} na Câmara dos Comuns votam nas próximas 24 horas.`;
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'downing_street',
    title,
    body,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });
  await pushOfficialPoliticalFeedPost({
    authorId: me.userId,
    authorName: me.politicalName,
    authorParty: normCode,
    label: `${getParty(normCode).name} · Bancada nos Comuns`,
    badge: 'Moção Interna (24h)',
    content: `${title} — ${body}`,
    tag: 'politica',
    now,
  });
  for (const mpId of eligibleMpIds) {
    if (mpId !== me.userId) {
      await pushNotificationDoc(
        mpId,
        `Rebelião Interna em ${normCode}`,
        `${me.politicalName} abriu votação de desconfiança contra ${motion.targetPmName}. Vote Sim/Não em Meu Partido nas próximas 24h.`,
        'parties'
      ).catch(() => {});
    }
  }
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsVotePartyRebellion(
  partyCode: string,
  approve: boolean
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const normCode = partyCode.trim().toUpperCase();
  const partyRec = snap.world.parties?.[normCode] || getOrInitPartyRecord(snap.world, normCode);
  const motion = partyRec.rebellionMotion;
  if (!motion || motion.status !== 'open') {
    throw new Error('Não há Moção de Desconfiança Interna aberta neste partido.');
  }
  if (
    !hasCommonsSeat(snap.world, me.userId) ||
    !motion.eligibleMpIds.includes(me.userId)
  ) {
    throw new Error(
      'Apenas deputados da Câmara dos Comuns pertencentes ao partido do Primeiro-Ministro podem votar.'
    );
  }
  const now = Date.now();
  const nextVotes: Record<string, 'yes' | 'no'> = {
    ...(motion.votes || {}),
    [me.userId]: approve ? 'yes' : 'no',
  };
  const yesCount = Object.values(nextVotes).filter((v) => v === 'yes').length;
  const noCount = Object.values(nextVotes).filter((v) => v === 'no').length;

  const updatedMotion: PartyRebellionMotion = {
    ...motion,
    votes: nextVotes,
    yesCount,
    noCount,
  };
  const nextWorld: WorldState = {
    ...snap.world,
    parties: {
      ...(snap.world.parties || {}),
      [normCode]: { ...partyRec, rebellionMotion: updatedMotion },
    },
  };
  const updatedSnap = buildUpdatedSnapshot({ world: nextWorld });

  const totalEligible = Math.max(motion.eligibleMpIds.length, 1);
  const mathematicallyDecided =
    yesCount > totalEligible / 2 ||
    noCount >= Math.ceil(totalEligible / 2) ||
    yesCount + noCount >= totalEligible ||
    now >= motion.endsAt;

  if (mathematicallyDecided) {
    return resolvePartyRebellionInternal(updatedSnap, normCode, now, me.userId, me.politicalName);
  }
  await persistWorldAndCargosForSuccession(nextWorld);
  return updatedSnap;
}

export async function fsCandidatePartyLeadership(partyCode: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Monarca não pode se candidatar à liderança partidária.');
  const normCode = partyCode.trim().toUpperCase();
  if ((me.party || '').trim().toUpperCase() !== normCode) {
    throw new Error('Somente deputados filiados a este partido podem se candidatar.');
  }
  if (!hasCommonsSeat(snap.world, me.userId) || isLordsOnlyMember(snap.world, me.userId)) {
    throw new Error(
      'Apenas deputados com assento ativo na Câmara dos Comuns são elegíveis para liderar o partido e assumir como Primeiro-Ministro.'
    );
  }
  const partyRec = snap.world.parties?.[normCode] || getOrInitPartyRecord(snap.world, normCode);
  const el = partyRec.leadershipElection;
  if (!el || el.status !== 'open') {
    throw new Error('Não há Eleição Interna de Liderança aberta neste partido.');
  }
  const now = Date.now();
  if (now >= el.endsAt) {
    return resolvePartyLeadershipElectionInternal(snap, normCode, now, me.userId, me.politicalName);
  }
  if (el.candidates.some((c) => c.userId === me.userId)) {
    throw new Error('Você já está inscrito(a) como candidato(a) nesta eleição de liderança.');
  }
  const nextEl: PartyLeadershipElection = {
    ...el,
    candidates: [
      ...el.candidates,
      { userId: me.userId, nome: me.politicalName, party: normCode, registeredAt: now },
    ],
  };
  const nextWorld: WorldState = {
    ...snap.world,
    parties: {
      ...(snap.world.parties || {}),
      [normCode]: { ...partyRec, leadershipElection: nextEl },
    },
  };
  await persistWorldAndCargosForSuccession(nextWorld);
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsVotePartyLeadership(
  partyCode: string,
  candidateUserId: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const normCode = partyCode.trim().toUpperCase();
  if ((me.party || '').trim().toUpperCase() !== normCode) {
    throw new Error('Apenas membros e deputados deste partido podem votar.');
  }
  const partyRec = snap.world.parties?.[normCode] || getOrInitPartyRecord(snap.world, normCode);
  const el = partyRec.leadershipElection;
  if (!el || el.status !== 'open') {
    throw new Error('Não há Eleição Interna de Liderança aberta neste partido.');
  }
  const now = Date.now();
  if (now >= el.endsAt) {
    return resolvePartyLeadershipElectionInternal(snap, normCode, now, me.userId, me.politicalName);
  }
  if (!el.candidates.some((c) => c.userId === candidateUserId)) {
    throw new Error('Candidato(a) inválido(a).');
  }
  const nextEl: PartyLeadershipElection = {
    ...el,
    votes: { ...(el.votes || {}), [me.userId]: candidateUserId },
  };
  const nextWorld: WorldState = {
    ...snap.world,
    parties: {
      ...(snap.world.parties || {}),
      [normCode]: { ...partyRec, leadershipElection: nextEl },
    },
  };
  await persistWorldAndCargosForSuccession(nextWorld);
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsFinalizePartyLeadershipElection(partyCode: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const normCode = partyCode.trim().toUpperCase();
  const partyRec = snap.world.parties?.[normCode] || getOrInitPartyRecord(snap.world, normCode);
  const el = partyRec.leadershipElection;
  if (!el || el.status !== 'open') {
    throw new Error('Não há Eleição Interna de Liderança aberta para apuração.');
  }
  if (Date.now() < el.endsAt && !me.isRoyalty) {
    throw new Error('Aguarde o encerramento do prazo de 24 horas para apurar a eleição.');
  }
  return resolvePartyLeadershipElectionInternal(
    snap,
    normCode,
    Date.now(),
    me.userId,
    me.politicalName
  );
}

// ---------- FLUXO B: Moção de Desconfiança na Câmara dos Comuns ----------

async function resolveCommonsNoConfidenceInternal(
  snap: GameSnapshot,
  now: number,
  actorId: string,
  actorName: string
): Promise<GameSnapshot> {
  const motion = snap.world.commonsNoConfidence;
  if (!motion || motion.status !== 'open') return snap;

  const yesCount = Object.values(motion.votes || {}).filter((v) => v === 'yes').length;
  const noCount = Object.values(motion.votes || {}).filter((v) => v === 'no').length;
  const approved = yesCount >= COMMONS_ABSOLUTE_MAJORITY;
  const cooldownUntil = now + PM_SUCCESSION_COOLDOWN_MS;

  const resolvedMotion: CommonsNoConfidenceMotion = {
    ...motion,
    status: approved ? 'approved' : 'rejected',
    yesCount,
    noCount,
    resolvedAt: now,
  };
  const nextHistory = [resolvedMotion, ...(snap.world.commonsNoConfidenceHistory || [])].slice(0, 20);

  if (approved) {
    const oldPmId = snap.world.pmUserId || motion.targetPmUserId;
    const oldPmName = snap.world.pmName || motion.targetPmName;
    const deposedMinisters = Object.values(snap.world.cabinet || {})
      .map((m) => m.userId)
      .filter(Boolean);
    const formation: GovernmentFormationWindow = {
      id: genId('govform'),
      triggeredByMotionId: motion.id,
      previousPmUserId: oldPmId,
      previousPmName: oldPmName,
      status: 'open',
      startedAt: now,
      deadlineAt: now + PM_GOVERNMENT_FORMATION_DURATION_MS,
      majorityNeeded: COMMONS_ABSOLUTE_MAJORITY,
      eligibleMpIds: (snap.world.commonsSeats || []).map((s) => s.userId),
      invites: [],
      bids: {},
    };

    const nextWorld: WorldState = {
      ...snap.world,
      pmUserId: null,
      pmName: null,
      deputyPmUserId: null,
      deputyPmName: null,
      cabinet: {},
      pmNomination: null,
      pmSuccessionCooldownUntil: cooldownUntil,
      commonsNoConfidence: resolvedMotion,
      commonsNoConfidenceHistory: nextHistory,
      governmentFormation: formation,
    };

    await persistWorldAndCargosForSuccession(nextWorld);

    const resTransition = await syncPmOfficialResidenceTransition({
      snap,
      oldPmUserId: oldPmId,
      newPmUserId: null,
      now,
    });

    const title = 'Queda do Governo: Moção de Desconfiança Aprovada!';
    const body = `Por ${yesCount} voto(s) Sim e ${noCount} Não na Câmara dos Comuns, a Moção de Desconfiança foi APROVADA. O Primeiro-Ministro ${oldPmName} e todos os Ministros perderam imediatamente seus cargos executivos e 10 Downing Street foi desocupada. Abre-se uma janela de 48 horas para formar novo governo (apoio de 4 de 7 deputados).`;
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'act_of_parliament',
      title,
      body,
      authorId: actorId,
      authorName: actorName,
      createdAt: now,
    });
    await pushOfficialPoliticalFeedPost({
      authorId: actorId,
      authorName: actorName,
      label: 'Câmara dos Comuns · Queda do Gabinete',
      badge: 'Moção Aprovada (48h)',
      content: `${title} — ${body}`,
      tag: 'politica',
      now,
    });
    for (const uid of Array.from(new Set([oldPmId, ...deposedMinisters]))) {
      await pushNotificationDoc(
        uid,
        'Queda do Gabinete nos Comuns',
        `A Moção de Desconfiança foi aprovada (${yesCount}x${noCount}). Todos os cargos executivos foram encerrados sem afetar bens privados ou documentos.`,
        'powers'
      ).catch(() => {});
    }
    return buildUpdatedSnapshot({
      world: nextWorld,
      citizens: resTransition.citizens,
      currentUser: resTransition.currentUser,
    });
  }

  // Rejeitada
  const nextWorld: WorldState = {
    ...snap.world,
    pmSuccessionCooldownUntil: cooldownUntil,
    commonsNoConfidence: resolvedMotion,
    commonsNoConfidenceHistory: nextHistory,
  };
  await persistWorldAndCargosForSuccession(nextWorld);
  const title = 'Moção de Desconfiança Rejeitada nos Comuns';
  const body = `Com ${yesCount} voto(s) Sim e ${noCount} Não, a Moção de Desconfiança contra o Governo ${motion.targetPmName} foi REJEITADA. O Gabinete permanece em funções e uma nova moção só poderá ser aberta após 7 dias.`;
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'act_of_parliament',
    title,
    body,
    authorId: actorId,
    authorName: actorName,
    createdAt: now,
  });
  await pushOfficialPoliticalFeedPost({
    authorId: actorId,
    authorName: actorName,
    label: 'Câmara dos Comuns · Plenário',
    badge: 'Moção Rejeitada',
    content: `${title} — ${body}`,
    tag: 'politica',
    now,
  });
  return buildUpdatedSnapshot({ world: nextWorld });
}

async function dissolveCommonsAndCallExtraordinaryElection(
  snap: GameSnapshot,
  now: number,
  actorId: string,
  actorName: string
): Promise<GameSnapshot> {
  const formation = snap.world.governmentFormation;
  if (!formation || formation.status !== 'open') return snap;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const schedule = buildExtraordinaryElectionSchedule(new Date(now));
  const electionId = genId('elec');
  const extraordinaryElection: Election = {
    id: electionId,
    title: 'Eleição Geral Extraordinária — Câmara dos Comuns',
    office: 'commons_mps',
    seatsCount: COMMONS_SEATS_CAPACITY,
    nationScope: 'uk',
    contestedHouses: ['commons'],
    round: 1,
    status: 'candidacy',
    ...schedule,
    createdBy: actorId,
    candidates: [],
    votesByHouse: {},
    totalVotesByHouse: {},
    votesByNation: {},
    winnersByHouse: {},
    hasVoted: false,
    votedHouses: [],
    createdAt: now,
    updatedAt: now,
  };

  await firestoreMod.setDoc(firestoreMod.doc(db, 'eleicoes', electionId), {
    ...extraordinaryElection,
    createdAtMs: now,
    updatedAtMs: now,
    createdAt: firestoreMod.serverTimestamp(),
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const nextFormation: GovernmentFormationWindow = {
    ...formation,
    status: 'dissolved',
    resolvedAt: now,
    extraordinaryElectionId: electionId,
  };
  const nextWorld: WorldState = {
    ...snap.world,
    parliamentDissolved: true,
    governmentFormation: nextFormation,
  };
  await persistWorldAndCargosForSuccession(nextWorld);

  const title = 'Dissolução dos Comuns & Eleição Geral Extraordinária';
  const body = `O prazo de 48 horas expirou sem que nenhum líder reunisse apoio de 4 dos 7 deputados da Câmara dos Comuns. A Casa dos Comuns foi automaticamente dissolvida e uma Eleição Geral Extraordinária foi convocada (horário de Brasília): Candidaturas de ${fmtStageDatePt(schedule.candidacyStart)} até ${fmtStageDatePt(schedule.candidacyEnd)} · Votação de ${fmtStageDatePt(schedule.votingStart)} até ${fmtStageDatePt(schedule.votingEnd)}.`;
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'electoral_commission',
    title,
    body,
    authorId: actorId,
    authorName: actorName,
    createdAt: now,
  });
  await pushOfficialPoliticalFeedPost({
    authorId: actorId,
    authorName: actorName,
    label: 'Parlamento & Comissão Eleitoral',
    badge: 'Eleição Extraordinária',
    content: `${title} — ${body}`,
    tag: 'eleicoes',
    now,
  });

  return buildUpdatedSnapshot({
    world: nextWorld,
    elections: [extraordinaryElection, ...(snap.elections || [])],
  });
}

export async function fsOpenCommonsNoConfidence(reason?: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Monarca não protocola moções partidárias nos Comuns.');
  if (!hasCommonsSeat(snap.world, me.userId)) {
    throw new Error(
      'Apenas um dos 7 deputados da Câmara dos Comuns pode protocolar uma Moção de Desconfiança contra o Governo.'
    );
  }
  if (snap.world.parliamentDissolved) {
    throw new Error('A Câmara dos Comuns está dissolvida aguardando Eleição Geral Extraordinária.');
  }
  if (!snap.world.pmUserId) {
    throw new Error('Não há Primeiro-Ministro em exercício para ser alvo de moção.');
  }
  const now = Date.now();
  const cooldownLeft = getPmSuccessionCooldownRemainingMs(snap.world, now);
  if (cooldownLeft > 0) {
    const daysLeft = Math.ceil(cooldownLeft / 86_400_000);
    throw new Error(
      `Há uma trava de resfriamento de 7 dias ativa. Aguarde mais ${daysLeft} dia(s) para protocolar nova moção.`
    );
  }
  if (snap.world.commonsNoConfidence?.status === 'open') {
    throw new Error('Já existe uma Moção de Desconfiança aberta na Câmara dos Comuns.');
  }
  if (snap.world.governmentFormation?.status === 'open') {
    throw new Error('Já há uma janela de formação de novo governo em andamento.');
  }

  const eligibleMpIds = (snap.world.commonsSeats || []).map((s) => s.userId);
  if (eligibleMpIds.length === 0) {
    throw new Error('A Câmara dos Comuns não possui deputados ativos.');
  }
  const pmCit = (snap.citizens || []).find((c) => c.userId === snap.world.pmUserId);
  const cleanReason = (reason || '').trim().slice(0, 320);

  const motion: CommonsNoConfidenceMotion = {
    id: genId('noconf'),
    targetPmUserId: snap.world.pmUserId,
    targetPmName: snap.world.pmName || pmCit?.politicalName || 'Primeiro-Ministro',
    targetPmParty: pmCit?.party,
    openedById: me.userId,
    openedByName: me.politicalName,
    openedByParty: me.party,
    ...(cleanReason ? { reason: cleanReason } : {}),
    status: 'open',
    startedAt: now,
    endsAt: now + PM_MOTION_DURATION_MS,
    eligibleMpIds,
    votes: {},
    yesCount: 0,
    noCount: 0,
  };

  const nextWorld: WorldState = {
    ...snap.world,
    commonsNoConfidence: motion,
  };
  await persistWorldAndCargosForSuccession(nextWorld);

  const title = 'Moção de Desconfiança Protocolada nos Comuns';
  const body = `O deputado(a) ${me.politicalName} (${getPartyCodeOrLabel(me.party)}) protocolou uma Moção de Desconfiança contra o Governo ${motion.targetPmName}.${cleanReason ? ` Justificativa: "${cleanReason}".` : ''} Todos os 7 deputados têm 24 horas para votar (aprovação com 4 ou mais votos "Sim").`;
  await pushGazetteDoc({
    id: genId('gaz'),
    type: 'act_of_parliament',
    title,
    body,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: now,
  });
  await pushOfficialPoliticalFeedPost({
    authorId: me.userId,
    authorName: me.politicalName,
    authorParty: me.party,
    label: 'Câmara dos Comuns · Ordem do Dia',
    badge: 'Desconfiança (24h)',
    content: `${title} — ${body}`,
    tag: 'politica',
    now,
  });
  for (const mpId of eligibleMpIds) {
    if (mpId !== me.userId) {
      await pushNotificationDoc(
        mpId,
        'Moção de Desconfiança nos Comuns',
        `${me.politicalName} abriu votação contra o Governo ${motion.targetPmName}. Vote Sim/Não na Câmara dos Comuns nas próximas 24h.`,
        'powers'
      ).catch(() => {});
    }
  }
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsVoteCommonsNoConfidence(approve: boolean): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const motion = snap.world.commonsNoConfidence;
  if (!motion || motion.status !== 'open') {
    throw new Error('Não há Moção de Desconfiança aberta na Câmara dos Comuns.');
  }
  if (!hasCommonsSeat(snap.world, me.userId)) {
    throw new Error(
      'Apenas os 7 deputados com assento ativo na Câmara dos Comuns podem votar esta moção.'
    );
  }
  const now = Date.now();
  const nextVotes: Record<string, 'yes' | 'no'> = {
    ...(motion.votes || {}),
    [me.userId]: approve ? 'yes' : 'no',
  };
  const yesCount = Object.values(nextVotes).filter((v) => v === 'yes').length;
  const noCount = Object.values(nextVotes).filter((v) => v === 'no').length;

  const updatedMotion: CommonsNoConfidenceMotion = {
    ...motion,
    votes: nextVotes,
    yesCount,
    noCount,
  };
  const nextWorld: WorldState = {
    ...snap.world,
    commonsNoConfidence: updatedMotion,
  };
  const updatedSnap = buildUpdatedSnapshot({ world: nextWorld });

  const totalEligible = Math.max(motion.eligibleMpIds.length, 1);
  if (
    yesCount >= COMMONS_ABSOLUTE_MAJORITY ||
    noCount >= COMMONS_ABSOLUTE_MAJORITY ||
    yesCount + noCount >= totalEligible ||
    now >= motion.endsAt
  ) {
    return resolveCommonsNoConfidenceInternal(updatedSnap, now, me.userId, me.politicalName);
  }
  await persistWorldAndCargosForSuccession(nextWorld);
  return updatedSnap;
}

async function applySupportToFormationLeader(
  snap: GameSnapshot,
  supporterId: string,
  leaderUserId: string,
  now: number,
  updatedInvites?: GovernmentFormationInvite[]
): Promise<GameSnapshot> {
  const formation = snap.world.governmentFormation;
  if (!formation || formation.status !== 'open') {
    throw new Error('Não há janela de formação de governo aberta.');
  }
  if (!hasCommonsSeat(snap.world, supporterId)) {
    throw new Error('Apenas deputados da Câmara dos Comuns podem declarar apoio.');
  }
  if (!hasCommonsSeat(snap.world, leaderUserId) || isLordsOnlyMember(snap.world, leaderUserId)) {
    throw new Error('O(a) indicado(a) precisa ocupar assento ativo na Câmara dos Comuns.');
  }
  const leaderSeat = (snap.world.commonsSeats || []).find((s) => s.userId === leaderUserId);
  const leaderCit = (snap.citizens || []).find((c) => c.userId === leaderUserId);
  const leaderName = leaderCit?.politicalName || leaderSeat?.nome || 'Deputado(a)';
  const leaderParty = leaderCit?.party || leaderSeat?.party || 'IND';

  // Remove o apoiador de qualquer outro bloco anterior para garantir 1 apoio formal por deputado
  const nextBids: GovernmentFormationWindow['bids'] = {};
  for (const [lid, bid] of Object.entries(formation.bids || {})) {
    const filtered = (bid.supporterIds || []).filter(
      (id) => id !== supporterId && hasCommonsSeat(snap.world, id)
    );
    nextBids[lid] = { ...bid, supporterIds: filtered };
  }
  const existingTargetBid = nextBids[leaderUserId] || {
    leaderUserId,
    leaderName,
    leaderParty,
    supporterIds: [leaderUserId],
    updatedAt: now,
  };
  const nextSupporters = Array.from(
    new Set(
      [...existingTargetBid.supporterIds, leaderUserId, supporterId].filter((id) =>
        hasCommonsSeat(snap.world, id)
      )
    )
  );
  nextBids[leaderUserId] = {
    ...existingTargetBid,
    leaderName,
    leaderParty,
    supporterIds: nextSupporters,
    updatedAt: now,
  };

  const formed = nextSupporters.length >= formation.majorityNeeded;
  const nextFormation: GovernmentFormationWindow = {
    ...formation,
    invites: updatedInvites ?? formation.invites,
    bids: nextBids,
    ...(formed
      ? {
          status: 'formed' as const,
          resolvedAt: now,
          winnerUserId: leaderUserId,
          winnerName: leaderName,
        }
      : {}),
  };

  const nextWorld: WorldState = {
    ...snap.world,
    governmentFormation: nextFormation,
  };

  if (formed) {
    return installNewPrimeMinisterWithTransition({
      snap,
      world: nextWorld,
      newPmUserId: leaderUserId,
      newPmName: leaderName,
      newPmParty: leaderParty,
      oldPmUserId: formation.previousPmUserId,
      oldPmName: formation.previousPmName,
      title: `Novo Governo Formado: ${leaderName} é o(a) Primeiro-Ministro(a)!`,
      body: `Dentro do prazo de 48 horas, ${leaderName} (${getPartyCodeOrLabel(leaderParty)}) reuniu o apoio formal de ${nextSupporters.length} dos 7 deputados da Câmara dos Comuns e assumiu imediatamente como Primeiro-Ministro(a) em 10 Downing Street.`,
      actorId: supporterId,
      actorName: (snap.citizens || []).find((c) => c.userId === supporterId)?.politicalName || leaderName,
      now,
    });
  }

  await persistWorldAndCargosForSuccession(nextWorld);
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsSendGovernmentFormationInvite(
  targetUserId: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const formation = snap.world.governmentFormation;
  if (!formation || formation.status !== 'open') {
    throw new Error('Não há janela de formação de governo aberta.');
  }
  const now = Date.now();
  if (now >= formation.deadlineAt) {
    return dissolveCommonsAndCallExtraordinaryElection(snap, now, me.userId, me.politicalName);
  }
  if (!hasCommonsSeat(snap.world, me.userId) || isLordsOnlyMember(snap.world, me.userId)) {
    throw new Error('Apenas deputados da Câmara dos Comuns podem articular nova maioria.');
  }
  if (targetUserId === me.userId) {
    return applySupportToFormationLeader(snap, me.userId, me.userId, now);
  }
  if (!hasCommonsSeat(snap.world, targetUserId)) {
    throw new Error('O destinatário precisa ocupar um dos 7 assentos da Câmara dos Comuns.');
  }
  const targetSeat = (snap.world.commonsSeats || []).find((s) => s.userId === targetUserId);
  const targetCit = (snap.citizens || []).find((c) => c.userId === targetUserId);
  const targetName = targetCit?.politicalName || targetSeat?.nome || 'Deputado(a)';
  const targetParty = targetCit?.party || targetSeat?.party || 'IND';

  const existingPending = formation.invites.find(
    (inv) =>
      inv.fromUserId === me.userId && inv.toUserId === targetUserId && inv.status === 'pending'
  );
  if (existingPending) {
    throw new Error(`Você já enviou um convite de coalizão pendente para ${targetName}.`);
  }

  const invite: GovernmentFormationInvite = {
    id: genId('govinv'),
    fromUserId: me.userId,
    fromName: me.politicalName,
    fromParty: me.party,
    toUserId: targetUserId,
    toName: targetName,
    toParty: targetParty,
    status: 'pending',
    createdAt: now,
  };
  const nextInvites = [invite, ...formation.invites];
  const myBid = formation.bids?.[me.userId] || {
    leaderUserId: me.userId,
    leaderName: me.politicalName,
    leaderParty: me.party,
    supporterIds: [me.userId],
    updatedAt: now,
  };
  const nextFormation: GovernmentFormationWindow = {
    ...formation,
    invites: nextInvites,
    bids: {
      ...(formation.bids || {}),
      [me.userId]: {
        ...myBid,
        supporterIds: Array.from(new Set([...(myBid.supporterIds || []), me.userId])),
      },
    },
  };
  const nextWorld: WorldState = {
    ...snap.world,
    governmentFormation: nextFormation,
  };
  await persistWorldAndCargosForSuccession(nextWorld);
  await pushNotificationDoc(
    targetUserId,
    'Convite de Coalizão para Novo Governo',
    `${me.politicalName} (${getPartyCodeOrLabel(me.party)}) convidou você para apoiar a formação de maioria na Câmara dos Comuns (meta: 4 de 7 deputados).`,
    'powers'
  ).catch(() => {});
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsRespondGovernmentFormationInvite(
  inviteId: string,
  accept: boolean
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const formation = snap.world.governmentFormation;
  if (!formation || formation.status !== 'open') {
    throw new Error('Janela de formação de governo encerrada.');
  }
  const now = Date.now();
  if (now >= formation.deadlineAt) {
    return dissolveCommonsAndCallExtraordinaryElection(snap, now, me.userId, me.politicalName);
  }
  const inv = formation.invites.find((i) => i.id === inviteId && i.status === 'pending');
  if (!inv) throw new Error('Convite de coalizão não encontrado.');
  if (inv.toUserId !== me.userId) {
    throw new Error('Somente o(a) deputado(a) convidado(a) pode responder.');
  }

  const nextInvites: GovernmentFormationInvite[] = formation.invites.map((i) =>
    i.id === inviteId
      ? { ...i, status: accept ? 'accepted' : 'rejected', respondedAt: now }
      : i
  );
  if (accept) {
    return applySupportToFormationLeader(snap, me.userId, inv.fromUserId, now, nextInvites);
  }
  const nextWorld: WorldState = {
    ...snap.world,
    governmentFormation: {
      ...formation,
      invites: nextInvites,
    },
  };
  await persistWorldAndCargosForSuccession(nextWorld);
  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsDeclareGovernmentSupport(
  leaderUserId: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const formation = snap.world.governmentFormation;
  if (!formation || formation.status !== 'open') {
    throw new Error('Não há janela de formação de governo aberta.');
  }
  const now = Date.now();
  if (now >= formation.deadlineAt) {
    return dissolveCommonsAndCallExtraordinaryElection(snap, now, me.userId, me.politicalName);
  }
  return applySupportToFormationLeader(snap, me.userId, leaderUserId, now);
}

export async function fsCheckAutoResolvePmSuccession(): Promise<GameSnapshot | null> {
  const snap = getLatestFirestoreSnapshot();
  if (!snap || !snap.currentUser) return null;
  const now = Date.now();
  const actorId = snap.currentUser.userId;
  const actorName = snap.currentUser.politicalName;
  let current = snap;
  let changed = false;

  // 1. Checa rebeliões internas expiradas (24h)
  for (const [code, rec] of Object.entries(current.world.parties || {})) {
    if (rec?.rebellionMotion?.status === 'open' && now >= rec.rebellionMotion.endsAt) {
      current = await resolvePartyRebellionInternal(current, code, now, actorId, actorName);
      changed = true;
    }
    if (rec?.leadershipElection?.status === 'open' && now >= rec.leadershipElection.endsAt) {
      current = await resolvePartyLeadershipElectionInternal(current, code, now, actorId, actorName);
      changed = true;
    }
  }

  // 2. Checa moção de desconfiança nos Comuns expirada (24h)
  if (
    current.world.commonsNoConfidence?.status === 'open' &&
    now >= current.world.commonsNoConfidence.endsAt
  ) {
    current = await resolveCommonsNoConfidenceInternal(current, now, actorId, actorName);
    changed = true;
  }

  // 3. Checa janela de formação de governo expirada (48h) -> Dissolução + Eleição Extraordinária
  if (
    current.world.governmentFormation?.status === 'open' &&
    now >= current.world.governmentFormation.deadlineAt
  ) {
    current = await dissolveCommonsAndCallExtraordinaryElection(current, now, actorId, actorName);
    changed = true;
  }

  return changed ? current : null;
}

// ---------------------------------------------------------------------------
// Sistema Constitucional de Nomeações Ministeriais, Sanção da Coroa e Gazeta Real
// ---------------------------------------------------------------------------

async function persistMinisterialAppointments(
  world: WorldState,
  nextAppointments: MinisterialAppointment[]
): Promise<WorldState> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextWorld: WorldState = {
    ...world,
    ministerialAppointments: nextAppointments,
  };
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    {
      ministerialAppointments: nextAppointments,
      officeMandates: nextWorld.officeMandates || {},
      updatedAt: firestoreMod.serverTimestamp(),
    },
    { merge: true }
  );
  return nextWorld;
}

export async function fsSubmitMinisterialAppointment(payload: {
  scope: 'uk' | NationId;
  ministryId: string;
  nomineeUserId: string;
  holyroodConsent?: boolean;
  dhondtParty?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) {
    throw new Error('A Coroa não submete recomendações ministeriais; cabe ao Chefe de Governo recomendá-las.');
  }

  const scope: 'uk' | NationId = payload.scope === 'england' ? 'uk' : payload.scope;
  const ministries = getSelectableMinistries(scope);
  const meta = ministries.find((m) => m.id === payload.ministryId);
  if (!meta) {
    throw new Error('Secretaria de Estado ou Ministério inválido para este governo.');
  }

  const target = (snap.citizens || []).find((c) => c.userId === payload.nomineeUserId);
  if (!target || target.isRoyalty) {
    throw new Error('Cidadão indicado inválido.');
  }

  const now = Date.now();
  const gameDateLabel = formatCurrentGameDateLabel(snap.world);
  const instrumentType: ConstitutionalInstrumentType = getConstitutionalInstrument(meta.id, scope);
  const instMeta = formatConstitutionalInstrument(instrumentType);
  const monarchForms = getMonarchForms(resolveMonarchGender(snap.citizens || [], snap.world));
  const monarch = resolveMonarchCitizen(snap.citizens || [], snap.world);
  const scopeMeta = getGovernmentScopeLabel(scope);

  let recommenderRole = scopeMeta.pmTitle;
  let status: MinisterialAppointment['status'] = 'awaiting_royal_assent';
  let fmSignedByUserId: string | null = null;
  let fmSignedByName: string | null = null;
  let fmSignedAt: number | null = null;
  let dfmSignedByUserId: string | null = null;
  let dfmSignedByName: string | null = null;
  let dfmSignedAt: number | null = null;
  let dhondtParty: string | undefined;
  let dhondtQuota: number | undefined;
  let holyroodConsent: boolean | undefined;

  if (scope === 'uk') {
    if (snap.world.pmUserId !== me.userId) {
      throw new Error('Somente o(a) Primeiro-Ministro(a) do Reino Unido pode submeter recomendações de Gabinete em Westminster.');
    }
    recommenderRole = 'Primeiro-Ministro';
  } else if (scope === 'scotland') {
    const natState = getOrInitDevolvedNation(snap.world, 'scotland');
    if (natState.firstMinisterId !== me.userId) {
      throw new Error('Somente o(a) Primeiro-Ministro(a) da Escócia pode submeter nomeações de Edimburgo.');
    }
    if (target.nation !== 'scotland') {
      throw new Error('O cidadão indicado precisa residir na Escócia.');
    }
    if (!payload.holyroodConsent) {
      throw new Error('Registre a concordância do Parlamento Escocês (Holyrood) antes de enviar para Sanção Real.');
    }
    holyroodConsent = true;
    recommenderRole = 'Primeiro-Ministro da Escócia';
  } else if (scope === 'wales') {
    const natState = getOrInitDevolvedNation(snap.world, 'wales');
    if (natState.firstMinisterId !== me.userId) {
      throw new Error('Somente o(a) Primeiro-Ministro(a) do País de Gales pode submeter nomeações de Cardiff.');
    }
    if (target.nation !== 'wales') {
      throw new Error('O cidadão indicado precisa residir no País de Gales.');
    }
    recommenderRole = 'Primeiro-Ministro do País de Gales';
  } else if (scope === 'northern_ireland') {
    const natState = getOrInitDevolvedNation(snap.world, 'northern_ireland');
    if (target.nation !== 'northern_ireland') {
      throw new Error('O cidadão indicado precisa residir na Irlanda do Norte.');
    }
    const isFm = natState.firstMinisterId === me.userId;
    const isDfm = natState.deputyFirstMinisterId === me.userId;
    const quotas = calculateNiDhondtQuotas(snap.world);
    const partyKey = payload.dhondtParty || target.party || me.party;
    const partyQuotaRow = quotas.find((q) => q.partyCode === partyKey);
    const partyRec = snap.world.parties?.[partyKey];
    const isPartyLeader = Boolean(
      partyRec &&
        (partyRec.presidentId === me.userId || partyRec.vicePresidentId === me.userId) &&
        (partyQuotaRow?.quotas || 0) > 0
    );

    if (!isFm && !isDfm && !isPartyLeader) {
      throw new Error(
        'Somente o Primeiro-Ministro, o Vice-Primeiro-Ministro ou líderes de partidos com cota D\'Hondt em Stormont podem indicar ministros da Irlanda do Norte.'
      );
    }

    dhondtParty = partyKey;
    dhondtQuota = partyQuotaRow?.quotas || 0;
    status = 'awaiting_deputy_signature';

    if (isFm) {
      fmSignedByUserId = me.userId;
      fmSignedByName = me.politicalName;
      fmSignedAt = now;
      recommenderRole = 'Primeiro-Ministro da Irlanda do Norte';
    } else if (isDfm) {
      dfmSignedByUserId = me.userId;
      dfmSignedByName = me.politicalName;
      dfmSignedAt = now;
      recommenderRole = 'Vice-Primeiro-Ministro da Irlanda do Norte';
    } else {
      recommenderRole = `Líder Partidário (Cota D'Hondt · ${getParty(partyKey).shortName})`;
    }

    // If only one office (FM or DFM) is currently filled and it matches the signer, still require dual signature
    if (fmSignedByUserId && dfmSignedByUserId) {
      status = 'awaiting_royal_assent';
    }
  }

  const appointment: MinisterialAppointment = {
    id: genId('appt'),
    scope,
    ministryId: meta.id,
    ministryTitle: meta.title,
    ministryDepartment: meta.department,
    nomineeUserId: target.userId,
    nomineeName: target.politicalName,
    nomineeParty: target.party,
    recommenderUserId: me.userId,
    recommenderName: me.politicalName,
    recommenderRole,
    ...(holyroodConsent !== undefined ? { holyroodConsent } : {}),
    ...(dhondtParty ? { dhondtParty } : {}),
    ...(dhondtQuota !== undefined ? { dhondtQuota } : {}),
    fmSignedByUserId,
    fmSignedByName,
    fmSignedAt,
    dfmSignedByUserId,
    dfmSignedByName,
    dfmSignedAt,
    instrumentType,
    status,
    gameDateLabel,
    createdAt: now,
    updatedAt: now,
  };

  const prevList = Array.isArray(snap.world.ministerialAppointments)
    ? snap.world.ministerialAppointments
    : [];
  const nextList = [appointment, ...prevList];
  const nextWorld = await persistMinisterialAppointments(snap.world, nextList);

  if (status === 'awaiting_royal_assent' && monarch) {
    await pushNotificationDoc(
      monarch.userId,
      `Despacho da Coroa: ${scopeMeta.short}`,
      `${me.politicalName} submeteu a recomendação de ${target.politicalName} para ${meta.title} (${instMeta.label}) à apreciação de ${monarchForms.majesty}.`,
      'powers:crown'
    ).catch(() => {});
  } else if (status === 'awaiting_deputy_signature' && scope === 'northern_ireland') {
    const natState = getOrInitDevolvedNation(snap.world, 'northern_ireland');
    const pendingRecipients = [
      !fmSignedByUserId ? natState.firstMinisterId : null,
      !dfmSignedByUserId ? natState.deputyFirstMinisterId : null,
    ].filter((uid): uid is string => Boolean(uid && uid !== me.userId));
    for (const uid of pendingRecipients) {
      await pushNotificationDoc(
        uid,
        'Assinatura Dupla Obrigatória — Stormont',
        `A nomeação de ${target.politicalName} para ${meta.title} (D'Hondt) aguarda sua co-assinatura conjunta para seguir à Coroa.`,
        'nations'
      ).catch(() => {});
    }
  }

  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsCosignNiMinisterialAppointment(
  appointmentId: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) {
    throw new Error('A assinatura conjunta de Stormont compete exclusivamente ao Primeiro-Ministro e ao Vice-Primeiro-Ministro da Irlanda do Norte.');
  }

  const prevList = Array.isArray(snap.world.ministerialAppointments)
    ? snap.world.ministerialAppointments
    : [];
  const idx = prevList.findIndex((a) => a.id === appointmentId);
  if (idx === -1) throw new Error('Nomeação não encontrada.');
  const appt = prevList[idx];
  if (appt.scope !== 'northern_ireland') {
    throw new Error('Assinatura dupla aplica-se somente ao Executivo da Irlanda do Norte.');
  }
  if (appt.status !== 'awaiting_deputy_signature') {
    throw new Error('Esta nomeação não está mais aguardando assinatura dupla.');
  }

  const natState = getOrInitDevolvedNation(snap.world, 'northern_ireland');
  const isFm = natState.firstMinisterId === me.userId;
  const isDfm = natState.deputyFirstMinisterId === me.userId;
  if (!isFm && !isDfm) {
    throw new Error('Somente o Primeiro-Ministro ou o Vice-Primeiro-Ministro da Irlanda do Norte pode assinar este despacho conjunto.');
  }

  const now = Date.now();
  const updated: MinisterialAppointment = {
    ...appt,
    fmSignedByUserId: isFm ? me.userId : appt.fmSignedByUserId ?? null,
    fmSignedByName: isFm ? me.politicalName : appt.fmSignedByName ?? null,
    fmSignedAt: isFm ? now : appt.fmSignedAt ?? null,
    dfmSignedByUserId: isDfm ? me.userId : appt.dfmSignedByUserId ?? null,
    dfmSignedByName: isDfm ? me.politicalName : appt.dfmSignedByName ?? null,
    dfmSignedAt: isDfm ? now : appt.dfmSignedAt ?? null,
    updatedAt: now,
  };

  if (updated.fmSignedByUserId && updated.dfmSignedByUserId) {
    updated.status = 'awaiting_royal_assent';
  }

  const nextList = [...prevList];
  nextList[idx] = updated;
  const nextWorld = await persistMinisterialAppointments(snap.world, nextList);

  if (updated.status === 'awaiting_royal_assent') {
    const monarch = resolveMonarchCitizen(snap.citizens || [], snap.world);
    const monarchForms = getMonarchForms(resolveMonarchGender(snap.citizens || [], snap.world));
    if (monarch) {
      await pushNotificationDoc(
        monarch.userId,
        'Despacho da Coroa: Irlanda do Norte (Stormont)',
        `Assinatura dupla concluída (${updated.fmSignedByName} e ${updated.dfmSignedByName}) para nomear ${updated.nomineeName} como ${updated.ministryTitle}. Aguardando registro de ${monarchForms.majesty}.`,
        'powers:crown'
      ).catch(() => {});
    }
  }

  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsSanctionMinisterialAppointment(
  appointmentId: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isMonarchOrRoyal = Boolean(me.isRoyalty || isMonarchCitizen(me));
  if (!isMonarchOrRoyal) {
    throw new Error('Somente o Monarca (Rei ou Rainha) pode conceder a Sanção Real e entregar os Selos de Ofício.');
  }

  const prevList = Array.isArray(snap.world.ministerialAppointments)
    ? snap.world.ministerialAppointments
    : [];
  const idx = prevList.findIndex((a) => a.id === appointmentId);
  if (idx === -1) throw new Error('Despacho de nomeação não encontrado.');
  const appt = prevList[idx];
  if (appt.status !== 'awaiting_royal_assent') {
    throw new Error('Este despacho não está aguardando Sanção Real.');
  }

  const target = (snap.citizens || []).find((c) => c.userId === appt.nomineeUserId);
  if (!target || target.isRoyalty) {
    throw new Error('Cidadão nomeado não localizado ou inelegível.');
  }

  const monarchGender = normalizeGender(me.gender || resolveMonarchGender(snap.citizens || [], snap.world));
  const monarchForms = getMonarchForms(monarchGender);
  const now = Date.now();
  const { firestoreMod, db } = getActiveBundleOrThrow();
  let world: WorldState = { ...snap.world };

  // 1. Atribuir cargo imediatamente ao jogador nomeado
  if (appt.scope === 'uk' || appt.scope === 'england') {
    world = {
      ...world,
      cabinet: {
        ...(world.cabinet || {}),
        [appt.ministryId]: {
          userId: target.userId,
          nome: target.politicalName,
          party: target.party,
          appointedDay: world.day,
        },
      },
    };
    world = withRecordedMandate(
      world,
      `cabinet:${appt.ministryId}`,
      target.userId,
      target.politicalName,
      'unionExecutiveDays'
    );
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
  } else {
    const devId = requireDevolvedNation(appt.scope);
    const natState = getOrInitDevolvedNation(world, devId);
    const prevEntry = natState.cabinet?.[appt.ministryId as RegionalMinistryId];
    const nextCabinet: Partial<Record<RegionalMinistryId, RegionalCabinetEntry>> = {
      ...(natState.cabinet || {}),
      [appt.ministryId as RegionalMinistryId]: {
        userId: target.userId,
        nome: target.politicalName,
        party: target.party,
        appointedDay: world.day,
        budgetGBP: prevEntry?.budgetGBP || 0,
      },
    };
    world = withRecordedMandate(
      world,
      `regionalCab:${devId}:${appt.ministryId}`,
      target.userId,
      target.politicalName,
      'regionalExecutiveDays'
    );
    world = await saveDevolvedNation(world, devId, { ...natState, cabinet: nextCabinet });
  }

  // 2. Publicar automaticamente na Gazeta Real (aba "Nomeações")
  const gazCopy = buildMinisterialGazetteCopy(appt, monarchGender);
  const gazId = genId('gaz');
  await pushGazetteDoc({
    id: gazId,
    type: appt.scope === 'uk' || appt.scope === 'england' ? 'royal_proclamation' : 'regional_gazette',
    nationScope: appt.scope,
    appointmentScope: appt.scope,
    appointmentId: appt.id,
    isMinisterialAppointment: true,
    instrumentType: appt.instrumentType,
    title: gazCopy.title,
    body: gazCopy.body,
    authorId: me.userId,
    authorName: `${monarchForms.majesty} (${me.politicalName})`,
    createdAt: now,
  });

  // 3. Arquivar despacho como sancionado
  const sanctionedAppt: MinisterialAppointment = {
    ...appt,
    status: 'sanctioned',
    sanctionedByUserId: me.userId,
    sanctionedByName: me.politicalName,
    sanctionedByGender: monarchGender,
    sanctionedAt: now,
    gazetteEntryId: gazId,
    updatedAt: now,
  };
  const nextList = [...prevList];
  nextList[idx] = sanctionedAppt;
  const nextWorld = await persistMinisterialAppointments(world, nextList);

  // 4. Notificações imediatas ao nomeado e ao Primeiro-Ministro proponente
  const instLabel = formatConstitutionalInstrument(appt.instrumentType).short;
  await pushNotificationDoc(
    target.userId,
    `Selos de Ofício Entregues — ${getGovernmentScopeLabel(appt.scope).short}`,
    `${monarchForms.majestyShort} concedeu-lhe os Selos de Ofício de ${appt.ministryTitle} (${instLabel}). Confira na Gazeta Real.`,
    'gazette'
  ).catch(() => {});

  if (appt.recommenderUserId && appt.recommenderUserId !== target.userId) {
    await pushNotificationDoc(
      appt.recommenderUserId,
      `Sanção Real Concedida — ${getGovernmentScopeLabel(appt.scope).short}`,
      `${monarchForms.majestyShort} sancionou sua recomendação de ${target.politicalName} para ${appt.ministryTitle}. A publicação oficial já está na Gazeta Real.`,
      'gazette'
    ).catch(() => {});
  }

  return buildUpdatedSnapshot({ world: nextWorld });
}

export async function fsRequestMinisterialAppointmentRevision(
  appointmentId: string,
  note: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isMonarchOrRoyal = Boolean(me.isRoyalty || isMonarchCitizen(me));
  if (!isMonarchOrRoyal) {
    throw new Error('Somente o Monarca (Rei ou Rainha) pode solicitar revisão ao Primeiro-Ministro.');
  }

  const prevList = Array.isArray(snap.world.ministerialAppointments)
    ? snap.world.ministerialAppointments
    : [];
  const idx = prevList.findIndex((a) => a.id === appointmentId);
  if (idx === -1) throw new Error('Despacho não encontrado.');
  const appt = prevList[idx];
  if (appt.status !== 'awaiting_royal_assent') {
    throw new Error('Apenas despachos pendentes de Sanção Real podem retornar para revisão.');
  }

  const monarchGender = normalizeGender(me.gender || resolveMonarchGender(snap.citizens || [], snap.world));
  const monarchForms = getMonarchForms(monarchGender);
  const cleanNote = note.trim() || `${monarchForms.majestyShort} solicita revisão e reconfirmação da recomendação apresentada.`;
  const now = Date.now();

  const nextList = [...prevList];
  nextList[idx] = {
    ...appt,
    status: 'revision_requested',
    revisionNote: cleanNote,
    updatedAt: now,
  };
  const nextWorld = await persistMinisterialAppointments(snap.world, nextList);

  if (appt.recommenderUserId) {
    await pushNotificationDoc(
      appt.recommenderUserId,
      `Revisão Solicitada ${monarchForms.byMonarch}`,
      `${monarchForms.majestyShort} devolveu a recomendação de ${appt.nomineeName} (${appt.ministryTitle}) para revisão: "${cleanNote}"`,
      appt.scope === 'uk' || appt.scope === 'england' ? 'powers:executive' : 'nations'
    ).catch(() => {});
  }

  return buildUpdatedSnapshot({ world: nextWorld });
}



