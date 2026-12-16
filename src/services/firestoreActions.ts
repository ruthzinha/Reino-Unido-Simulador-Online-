import {
  COMMONS_SEATS_CAPACITY,
  DEVOLVED_SEATS_CAPACITY,
  INSTITUTION_CAPACITIES,
  LORDS_SEATS_CAPACITY,
  MINUTA_TYPES,
  OXFORD_COURSES,
  UK_MINISTRIES,
  UK_NATIONS,
  UK_PARTIES,
  UK_PROPERTIES_CATALOG,
  canPartyRunInScope,
  formatGBP,
  getNation,
  getNotaryFees,
  getParty,
  getSectorLabel,
  isPeerageTitle,
  isRoyalExclusiveTitle,
  type NationId,
  type UniversityDiscipline,
} from '../data/ukData';
import type {
  AgoraPost,
  AppNotification,
  ApprovalRating,
  AuditReport,
  BankAccount,
  BankTransaction,
  Bill,
  BirthCertificateMetadata,
  BirthCertificateParentRecord,
  BudgetAuditOpinion,
  CentralBankMinute,
  ChatMessage,
  ChristmasClaim,
  Citizen,
  Company,
  CompanySector,
  IncorporationCertificate,
  CourtCase,
  CpsComplaint,
  Election,
  ElectionCandidate,
  ElectionOffice,
  ElectronicSignature,
  ExecutiveDecree,
  GameSnapshot,
  GazetteEntry,
  GovernmentBudget,
  LegalArticle,
  LegislativeHouseId,
  LegislativeSession,
  LotteryTicket,
  MinisterialMinuta,
  MinutaType,
  NotaryDocument,
  NotaryFeesConfig,
  OpinionPoll,
  OpenContract,
  ParliamentaryCPI,
  PartyRecord,
  PoliceInquiry,
  PostAuthorProfileType,
  PropertyRentalListing,
  PublicTender,
  RoyalSealStamp,
  SabatinaEntry,
  SeatHolder,
  SessionMinutes,
  SiblingRequest,
  UniversityDiploma,
  WorldState,
} from '../types/game';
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
  OperationType,
  handleFirestoreError,
} from './firebaseCdn';
import {
  buildCargosDocFromWorld,
  buildMundoDocFromWorld,
  citizenToFirestoreDoc,
  defaultWorldState,
  docToCitizen,
  getActiveBundleOrThrow,
  getLatestFirestoreSnapshot,
  readStoredPlayerUid,
  writeStoredPlayerUid,
} from './firestoreSync';
import { recoverAndDeduplicatePlayer } from './playerRecovery';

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

function assertNotImprisoned(me: Citizen): void {
  if (me.imprisoned && !me.isRoyalty) {
    throw new Error('Você está cumprindo pena no Sistema Penitenciário e está impedido(a) de votar, candidatar-se ou publicar até obter soltura ou Habeas Corpus.');
  }
}

function isSupremeJudge(world: WorldState, uid: string): boolean {
  return world.supremeCourtPresidentId === uid || (world.supremeCourt || []).some((j) => j.userId === uid);
}

function isCpsMember(world: WorldState, uid: string): boolean {
  return (world.cps || []).some((s) => s.userId === uid);
}

function isScotlandYardMember(world: WorldState, uid: string): boolean {
  return (world.scotlandYard || []).some((s) => s.userId === uid);
}

function isAuditOfficeMember(world: WorldState, uid: string): boolean {
  return (world.auditOffice || []).some((s) => s.userId === uid);
}

function isProsecutorOrPolice(world: WorldState, uid: string): boolean {
  return isCpsMember(world, uid) || isScotlandYardMember(world, uid);
}

function isElectoralCommissioner(world: WorldState, uid: string): boolean {
  return (world.electoralCommission || []).some((s) => s.userId === uid);
}

function isCommonsMember(world: WorldState, uid: string): boolean {
  return (world.commonsSeats || []).some((s) => s.userId === uid);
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
      label: 'Câmara dos Lordes',
      seats: world.lordsSeats || [],
      presidingIds: [world.lordSpeakerUserId, world.pmUserId].filter(Boolean) as string[],
    };
  }
  const nat = getNation(house);
  const fmId = world.nations?.[house]?.firstMinisterId;
  return {
    label: nat.assemblyName,
    seats: world.devolvedSeats?.[house] || [],
    presidingIds: [fmId, world.pmUserId].filter(Boolean) as string[],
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
  if (me.suspended && !me.isRoyalty) {
    throw new Error('Cidadania suspensa pela Administração Real.');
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

async function setExtrasArray<T>(key: string, items: T[]): Promise<void> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'extras', key), {
      items,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `extras/${key}`);
  }
}

async function pushGazetteDoc(entry: GazetteEntry): Promise<void> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'noticias', entry.id), {
      ...entry,
      createdAtMs: entry.createdAt || Date.now(),
      createdAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `noticias/${entry.id}`);
  }
}

async function pushNotificationDoc(toUserId: string, title: string, body: string, tabTarget?: string): Promise<void> {
  const list = await getExtrasArray<AppNotification>('notifications');
  list.unshift({
    id: genId('notif'),
    toUserId,
    title,
    body,
    tabTarget,
    readBy: [],
    createdAt: Date.now(),
  });
  if (list.length > 80) list.length = 80;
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
  return { ...base, ...patch };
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
}): Promise<GameSnapshot> {
  const { firestoreMod, db, auth } = getActiveBundleOrThrow();
  const { collection, doc, getDoc, getDocs, setDoc, serverTimestamp } = firestoreMod;

  let rawName = (payload.name || '').trim().slice(0, 80);
  let rawEmail = (payload.email || '').trim().toLowerCase().slice(0, 120);
  if (!rawEmail && rawName.includes('@')) {
    rawEmail = rawName.toLowerCase();
    rawName = '';
  }

  // Antes de qualquer criação, verifica e unifica contas existentes por e-mail / Camila Windsor (evita duplicatas)
  if (rawEmail) {
    const recovered = await recoverAndDeduplicatePlayer({
      uid: auth.currentUser?.uid || genId('cit'),
      email: rawEmail,
      displayName: rawName || null,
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

  const allCitizens = jogadoresSnap.docs.map((d) => docToCitizen(d.id, d.data() as Record<string, unknown>));
  const royalAdmin = allCitizens
    .filter((c) => c.isRoyalty || c.politicalName.toLowerCase().includes('camila windsor'))
    .sort((a, b) => (b.balanceGBP || 0) - (a.balanceGBP || 0))[0];
  const mundoSnap = await getDoc(doc(db, 'mundo_estado', 'reino_unido')).catch(() => null);
  const mundoData = mundoSnap && mundoSnap.exists() ? (mundoSnap.data() as Record<string, unknown>) : {};
  const adminEmail = typeof mundoData.adminEmail === 'string' && mundoData.adminEmail
    ? mundoData.adminEmail.toLowerCase()
    : 'ruthzinha2002@gmail.com';
  const wantsRoyalAdminClaim = Boolean(payload.claimRoyalAdmin) || (rawEmail !== '' && rawEmail === adminEmail);

  const nation: NationId = UK_NATIONS.some((n) => n.id === payload.nation) ? (payload.nation as NationId) : 'england';
  const gender = normalizeGender(payload.gender);
  const party = 'IND';
  const constituency = (payload.constituency || '').trim().slice(0, 80) || 'Westminster & Londres';
  const avatar = (payload.avatar || '').trim().slice(0, 16) || (!royalAdmin && wantsRoyalAdminClaim ? '👑' : '🇬🇧');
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
      ukIdNumber: formatUkIdNumber(uid, now),
      handle: makeHandle(displayName),
      email: ownerEmail,
      party: 'IND',
      nation,
      constituency,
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
      await setDoc(doc(db, 'jogadores', uid), citizenToFirestoreDoc(royalCitizen, serverTimestamp()));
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
    // Primeiro, consultar o banco de dados buscando pelo campo email em todos os documentos de jogadores
    for (const d of jogadoresSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const docEmail = String(data.email || data.Email || data['e-mail'] || '').trim().toLowerCase();
      if (docEmail && docEmail === rawEmail) {
        const matched = docToCitizen(d.id, data);
        writeStoredPlayerUid(matched.userId);
        return buildUpdatedSnapshot({
          adminClaimed: Boolean(royalAdmin || matched.isRoyalty),
          currentUser: matched,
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

    // Re-login existing citizen by normalized email
    const byEmail = allCitizens.find((c) => c.email && c.email.trim().toLowerCase() === rawEmail);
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
    writeStoredPlayerUid(byName.userId);
    return buildUpdatedSnapshot({
      adminClaimed: Boolean(royalAdmin),
      currentUser: byName,
      citizens: allCitizens,
    });
  }

  // New player registration -> ALWAYS saved to Firestore collection `jogadores` with status: 'pendente'
  const uid = auth.currentUser?.uid || genId('cit');
  const newCitizen: Citizen = {
    userId: uid,
    politicalName: cleanName,
    gender,
    ukIdNumber: formatUkIdNumber(uid, now),
    handle: makeHandle(cleanName),
    email: rawEmail || undefined,
    party,
    nation,
    constituency,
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
    balanceGBP: 1500,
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
    const docPayload = {
      ...citizenToFirestoreDoc(newCitizen, serverTimestamp()),
      status: 'pendente',
      aprovado: false,
      approvalStatus: 'pending',
      dataCadastro: serverTimestamp(),
    };
    await setDoc(doc(db, 'jogadores', uid), docPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `jogadores/${uid}`);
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
  return buildUpdatedSnapshot({
    adminClaimed: Boolean(royalAdmin),
    currentUser: newCitizen,
    citizens: [...allCitizens, newCitizen],
  });
}

export async function fsCheckPlayerApproval(userId: string, email?: string): Promise<GameSnapshot | null> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const { doc, getDoc, collection, getDocs } = firestoreMod;

  let playerDoc = await getDoc(doc(db, 'jogadores', userId)).catch(() => null);
  let docData: Record<string, unknown> | null =
    playerDoc && playerDoc.exists() ? (playerDoc.data() as Record<string, unknown>) : null;
  let foundId = userId;

  if (!docData && email) {
    const cleanEmail = email.trim().toLowerCase();
    const snap = await getDocs(collection(db, 'jogadores')).catch(() => null);
    if (snap) {
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>;
        const docEmail = String(data.email || data.Email || data['e-mail'] || '').trim().toLowerCase();
        if (docEmail && docEmail === cleanEmail) {
          docData = data;
          foundId = d.id;
          break;
        }
      }
    }
  }

  if (!docData) return null;

  const updatedCitizen = docToCitizen(foundId, docData);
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
  return buildUpdatedSnapshot({ citizens: updatedCitizens });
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
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();

  const updated: Citizen = {
    ...me,
    politicalName: patch.politicalName.trim().slice(0, 60) || me.politicalName,
    gender: patch.gender ? normalizeGender(patch.gender) : normalizeGender(me.gender),
    ukIdNumber: me.ukIdNumber || formatUkIdNumber(me.userId, me.createdAt),
    handle: patch.handle ? makeHandle(patch.handle) : me.handle,
    party: UK_PARTIES.some((p) => p.code === patch.party) ? patch.party : me.party,
    nation: patch.nation,
    constituency: patch.constituency.trim().slice(0, 80) || me.constituency,
    slogan: patch.slogan.trim().slice(0, 140),
    bio: patch.bio.trim().slice(0, 400),
    avatar: patch.avatar || me.avatar,
    avatarUrl: patch.avatarUrl !== undefined ? patch.avatarUrl : me.avatarUrl,
    updatedAt: Date.now(),
  };

  try {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'jogadores', me.userId),
      citizenToFirestoreDoc(updated, firestoreMod.serverTimestamp()),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `jogadores/${me.userId}`);
  }

  const nextCitizens = (snap.citizens || []).map((c) => (c.userId === me.userId ? updated : c));
  await updatePartyCounts(nextCitizens);
  return buildUpdatedSnapshot({ currentUser: updated, citizens: nextCitizens });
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
    vacatedLabels.push('Primeiro-Ministro / Chefe de Governo');
  }
  if (next.deputyPmUserId === uid) {
    next.deputyPmUserId = null;
    next.deputyPmName = null;
    vacatedLabels.push('Vice-Primeiro-Ministro');
  }
  if (next.speakerCommonsUserId === uid) {
    next.speakerCommonsUserId = null;
    next.speakerCommonsName = null;
    vacatedLabels.push('Presidência da Câmara dos Comuns');
  }
  if (next.lordSpeakerUserId === uid) {
    next.lordSpeakerUserId = null;
    next.lordSpeakerName = null;
    vacatedLabels.push('Presidência da Câmara dos Lordes');
  }
  if (next.supremeCourtPresidentId === uid) {
    next.supremeCourtPresidentId = null;
    next.supremeCourtPresidentName = null;
    vacatedLabels.push('Presidência da Suprema Corte');
  }
  if (next.centralBankGovernorId === uid) {
    next.centralBankGovernorId = null;
    next.centralBankGovernorName = null;
    vacatedLabels.push('Presidência do Banco Central');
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
  next.lordsSeats = filterSeat(next.lordsSeats || [], 'Câmara dos Lordes');
  next.supremeCourt = filterSeat(next.supremeCourt || [], 'Suprema Corte');
  next.cps = filterSeat(next.cps || [], 'Promotoria da Coroa');
  next.scotlandYard = filterSeat(next.scotlandYard || [], 'Polícia Metropolitana');
  next.auditOffice = filterSeat(next.auditOffice || [], 'Tribunal de Contas');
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
  for (const nat of ['scotland', 'wales', 'northern_ireland'] as NationId[]) {
    next.devolvedSeats[nat] = filterSeat(next.devolvedSeats[nat] || [], `Parlamento Regional (${getNation(nat).name})`);
    if (next.nations?.[nat]?.firstMinisterId === uid) {
      next.nations[nat] = { ...next.nations[nat], firstMinisterId: null, firstMinisterName: null };
      vacatedLabels.push(`Primeiro-Ministro Regional (${getNation(nat).name})`);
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
    vacatedLabels.push('Câmara dos Lordes');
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
    type: cleanedWorld.pmUserId === null && vacatedLabels.some((l) => l.includes('Primeiro-Ministro')) ? 'downing_street' : 'act_of_parliament',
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
  if (payload.nationScope !== 'uk' && payload.nationScope !== me.nation) {
    throw new Error('Você só pode protocolar projetos regionais da região onde reside atualmente.');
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

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const voteId = `lei__${billId}__${me.userId}`;
  const voteRef = firestoreMod.doc(db, 'votos', voteId);
  const existingVote = await firestoreMod.getDoc(voteRef);
  if (existingVote.exists()) throw new Error('Você já registrou seu voto neste projeto.');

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
          }
        : b
    ),
  });
}

export async function fsUpdateBillStatus(billId: string, status: Bill['status']): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const bill = snap.bills?.find((b) => b.id === billId);
  if (!bill) throw new Error('Projeto de lei não encontrado.');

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

export async function fsCreateElection(payload: {
  title: string;
  office: ElectionOffice;
  nationScope: 'uk' | NationId;
  candidacyStart?: string;
  candidacyEnd?: string;
  campaignStart?: string;
  campaignEnd?: string;
  votingStart?: string;
  votingEnd?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const id = genId('elec');
  const seatsCount =
    payload.office === 'commons_mps'
      ? COMMONS_SEATS_CAPACITY
      : payload.office === 'lords_peers'
      ? LORDS_SEATS_CAPACITY
      : payload.office === 'fm_scotland' || payload.office === 'fm_wales' || payload.office === 'fm_ni'
      ? DEVOLVED_SEATS_CAPACITY
      : 1;
  const elec: Election = {
    id,
    title: payload.title.trim().slice(0, 120),
    office: payload.office,
    seatsCount,
    nationScope: payload.nationScope,
    status: 'candidacy',
    candidacyStart: payload.candidacyStart || '',
    candidacyEnd: payload.candidacyEnd || '',
    campaignStart: payload.campaignStart || '',
    campaignEnd: payload.campaignEnd || '',
    votingStart: payload.votingStart || '',
    votingEnd: payload.votingEnd || '',
    createdBy: me.userId,
    candidates: [],
    hasVoted: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'eleicoes', id), {
      ...elec,
      createdAtMs: elec.createdAt,
      updatedAtMs: elec.updatedAt,
      createdAt: firestoreMod.serverTimestamp(),
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `eleicoes/${id}`);
  }

  const calendarText = [
    `Candidaturas: ${elec.candidacyStart || 'Aberto'} até ${elec.candidacyEnd || 'A definir'}`,
    `Campanha: ${elec.campaignStart || 'A definir'} até ${elec.campaignEnd || 'A definir'}`,
    `Votação: ${elec.votingStart || 'A definir'} até ${elec.votingEnd || 'A definir'}`,
  ].join(' · ');

  const gazetteEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'electoral_commission',
    title: `Calendário & Convocação Eleitoral: ${elec.title}`,
    body: `A Comissão Eleitoral do Reino Unido abriu candidaturas (${seatsCount} vaga(s)) para ${elec.title}. ${calendarText}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  await pushGazetteDoc(gazetteEntry);

  return buildUpdatedSnapshot({
    elections: [elec, ...(snap.elections || [])],
    gazette: [gazetteEntry, ...(snap.gazette || [])],
  });
}

function assertCanManageElections(world: WorldState, me: Citizen): void {
  const hasMembers = (world.electoralCommission || []).length > 0;
  const isComm = isElectoralCommissioner(world, me.userId);
  if (hasMembers) {
    if (!isComm || me.isRoyalty) {
      throw new Error(
        'Apenas membros da Comissão Eleitoral do Reino Unido podem abrir eleições, editar o calendário e julgar candidaturas.'
      );
    }
  } else if (!isComm && !me.isRoyalty) {
    throw new Error(
      'Apenas membros da Comissão Eleitoral (ou o Administrador enquanto a comissão estiver vazia) podem abrir eleições e editar o calendário.'
    );
  }
}

export async function fsUpdateElectionCalendar(
  electionId: string,
  payload: {
    title?: string;
    candidacyStart?: string;
    candidacyEnd?: string;
    campaignStart?: string;
    campaignEnd?: string;
    votingStart?: string;
    votingEnd?: string;
  }
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');

  const patch = {
    title: (payload.title || elec.title).trim().slice(0, 120) || elec.title,
    candidacyStart: payload.candidacyStart ?? elec.candidacyStart ?? '',
    candidacyEnd: payload.candidacyEnd ?? elec.candidacyEnd ?? '',
    campaignStart: payload.campaignStart ?? elec.campaignStart ?? '',
    campaignEnd: payload.campaignEnd ?? elec.campaignEnd ?? '',
    votingStart: payload.votingStart ?? elec.votingStart ?? '',
    votingEnd: payload.votingEnd ?? elec.votingEnd ?? '',
    updatedAt: Date.now(),
  };

  const { firestoreMod, db } = getActiveBundleOrThrow();
  try {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'eleicoes', electionId), {
      ...patch,
      updatedAtMs: patch.updatedAt,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `eleicoes/${electionId}`);
  }

  const calendarText = [
    `Candidaturas: ${patch.candidacyStart || 'Aberto'} até ${patch.candidacyEnd || 'A definir'}`,
    `Campanha: ${patch.campaignStart || 'A definir'} até ${patch.campaignEnd || 'A definir'}`,
    `Votação: ${patch.votingStart || 'A definir'} até ${patch.votingEnd || 'A definir'}`,
  ].join(' · ');

  const gazetteEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'electoral_commission',
    title: `Calendário Eleitoral Atualizado: ${patch.title}`,
    body: `A Comissão Eleitoral atualizou o calendário oficial de ${patch.title}. ${calendarText}.`,
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  await pushGazetteDoc(gazetteEntry);

  return buildUpdatedSnapshot({
    elections: (snap.elections || []).map((e) => (e.id === electionId ? { ...e, ...patch } : e)),
    gazette: [gazetteEntry, ...(snap.gazette || [])],
  });
}

export async function fsJudgeElectionCandidate(
  electionId: string,
  candidateUserId: string,
  decision: 'approved' | 'rejected' | 'revoked',
  reason: string
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');
  const cand = (elec.candidates || []).find((c) => c.userId === candidateUserId);
  if (!cand) throw new Error('Candidatura não encontrada.');

  const cleanReason = reason.trim().slice(0, 400);
  if ((decision === 'rejected' || decision === 'revoked') && cleanReason.length < 3) {
    throw new Error('Informe uma justificativa oficial para indeferir ou cassar a candidatura.');
  }
  const finalReason =
    cleanReason || 'Candidatura regular nos termos da legislação eleitoral do Reino Unido.';
  const now = Date.now();

  const nextCandidates: ElectionCandidate[] = (elec.candidates || []).map((c) =>
    c.userId === candidateUserId
      ? {
          ...c,
          status: decision,
          judgmentReason: finalReason,
          judgedBy: me.politicalName,
          judgedAt: now,
        }
      : c
  );

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const batch = firestoreMod.writeBatch(db);
  batch.set(
    firestoreMod.doc(db, 'candidatos', `${electionId}__${candidateUserId}`),
    {
      status: decision,
      judgmentReason: finalReason,
      judgedBy: me.politicalName,
      judgedAt: now,
      electionId,
      userId: candidateUserId,
    },
    { merge: true }
  );
  batch.update(firestoreMod.doc(db, 'eleicoes', electionId), {
    candidates: nextCandidates,
    updatedAtMs: now,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `eleicoes/${electionId}`);
  }

  const decisionLabel =
    decision === 'approved' ? 'DEFERIDA' : decision === 'rejected' ? 'INDEFERIDA' : 'CASSADA';
  const partyTag = !cand.party || cand.party === 'IND' ? 'Sem partido' : cand.party;
  const gazetteEntry: GazetteEntry = {
    id: genId('gaz'),
    type: 'electoral_commission',
    title: `Candidatura ${decisionLabel}: ${cand.politicalName} (${partyTag})`,
    body: `Pleito: ${elec.title}. Decisão da Comissão Eleitoral: Candidatura ${decisionLabel}. Justificativa: ${finalReason}`,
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

export async function fsRegisterAsCandidate(electionId: string, manifesto: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Família Real não concorre a cargos eletivos.');
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');
  if (elec.status !== 'candidacy') throw new Error('Período de candidaturas encerrado.');

  if (elec.office === 'lords_peers' && !isPeerageTitle(me.royalTitle) && !isLordsMember(snap.world, me)) {
    throw new Error('Apenas jogadores agraciados pelo Monarca com o título temporário de "Par do Reino (Barão/Baronesa)" podem concorrer à Câmara dos Lordes.');
  }
  const scopeCheck = canPartyRunInScope(me.party, elec.nationScope);
  if (!scopeCheck.ok) {
    throw new Error(scopeCheck.reason || 'Seu partido não participa desta esfera eleitoral.');
  }
  if (elec.nationScope !== 'uk' && me.nation !== elec.nationScope) {
    throw new Error('Apenas cidadãos registrados nesta Região podem disputar eleições regionais locais.');
  }

  const candId = `${electionId}__${me.userId}`;
  const candidate: ElectionCandidate = {
    userId: me.userId,
    politicalName: me.politicalName,
    party: me.party,
    nation: me.nation,
    constituency: me.constituency || 'Westminster',
    manifesto: manifesto.trim().slice(0, 240) || 'Compromisso com o Reino Unido.',
    votesCount: 0,
    status: 'pending',
    createdAt: Date.now(),
  };

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextCandidates = [
    ...(elec.candidates || []).filter((c) => c.userId !== me.userId),
    candidate,
  ];

  const batch = firestoreMod.writeBatch(db);
  batch.set(firestoreMod.doc(db, 'candidatos', candId), {
    ...candidate,
    electionId,
    createdAtMs: candidate.createdAt,
    createdAt: firestoreMod.serverTimestamp(),
  });
  batch.update(firestoreMod.doc(db, 'eleicoes', electionId), {
    candidates: nextCandidates,
    updatedAtMs: Date.now(),
    updatedAt: firestoreMod.serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `candidatos/${candId}`);
  }

  return buildUpdatedSnapshot({
    elections: (snap.elections || []).map((e) =>
      e.id === electionId ? { ...e, candidates: nextCandidates } : e
    ),
  });
}

export async function fsCastElectionBallot(electionId: string, candidateId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.isRoyalty) throw new Error('A Coroa mantém neutralidade e não vota nas urnas.');
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');
  if (elec.status !== 'voting') throw new Error('As urnas ainda não estão abertas para votação.');

  const targetCandidate = (elec.candidates || []).find((c) => c.userId === candidateId);
  if (!targetCandidate) throw new Error('Candidatura não encontrada.');
  if (targetCandidate.status === 'rejected' || targetCandidate.status === 'revoked') {
    throw new Error('Não é possível votar nesta candidatura pois ela foi indeferida ou cassada pela Comissão Eleitoral.');
  }

  const voteId = `eleicao__${electionId}__${me.userId}`;
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const voteRef = firestoreMod.doc(db, 'votos', voteId);
  const existing = await firestoreMod.getDoc(voteRef);
  if (existing.exists() || elec.hasVoted) throw new Error('Você já votou nesta eleição.');

  const candRef = firestoreMod.doc(db, 'candidatos', `${electionId}__${candidateId}`);
  const nextCandidates = (elec.candidates || []).map((c) =>
    c.userId === candidateId ? { ...c, votesCount: (c.votesCount || 0) + 1 } : c
  );
  const prevVotesByNation = elec.votesByNation || {};
  const prevNatMap = prevVotesByNation[me.nation] || {};
  const nextVotesByNation: Partial<Record<NationId, Record<string, number>>> = {
    ...prevVotesByNation,
    [me.nation]: {
      ...prevNatMap,
      [candidateId]: (prevNatMap[candidateId] || 0) + 1,
    },
  };

  const batch = firestoreMod.writeBatch(db);
  batch.set(voteRef, {
    id: voteId,
    kind: 'eleicao',
    targetId: electionId,
    userId: me.userId,
    candidateId,
    nation: me.nation,
    createdAtMs: Date.now(),
    createdAt: firestoreMod.serverTimestamp(),
  });
  batch.set(
    candRef,
    { votesCount: firestoreMod.increment(1), electionId, userId: candidateId },
    { merge: true }
  );
  batch.update(firestoreMod.doc(db, 'eleicoes', electionId), {
    candidates: nextCandidates,
    votesByNation: nextVotesByNation,
    updatedAtMs: Date.now(),
    updatedAt: firestoreMod.serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `votos/${voteId}`);
  }

  return buildUpdatedSnapshot({
    elections: (snap.elections || []).map((e) =>
      e.id === electionId
        ? { ...e, candidates: nextCandidates, votesByNation: nextVotesByNation, hasVoted: true }
        : e
    ),
  });
}

export async function fsAdvanceElectionPhase(
  electionId: string,
  status: Election['status']
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertCanManageElections(snap.world, me);
  const elec = snap.elections?.find((e) => e.id === electionId);
  if (!elec) throw new Error('Eleição não encontrada.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  let updatedWorld: WorldState = { ...snap.world };
  const sortedCands = [...(elec.candidates || [])]
    .filter((c) => c.status !== 'rejected' && c.status !== 'revoked')
    .sort((a, b) => (b.votesCount || 0) - (a.votesCount || 0));

  const electionPatch: Partial<Election> = { status, updatedAt: Date.now() };
  if (status === 'finished' && sortedCands.length > 0) {
    const seats = elec.seatsCount || 1;
    const elected = sortedCands.slice(0, seats);
    const winners = elected.map((c) => ({
      userId: c.userId,
      politicalName: c.politicalName,
      party: c.party,
      votesCount: c.votesCount || 0,
    }));
    const top = winners[0];
    electionPatch.winnerId = top.userId;
    electionPatch.winnerName = top.politicalName;
    electionPatch.winnerParty = top.party;
    electionPatch.winners = winners;

    const toSeat = (c: ElectionCandidate, roleTitle?: string): SeatHolder => ({
      userId: c.userId,
      nome: c.politicalName,
      party: c.party,
      nation: c.nation,
      constituency: c.constituency,
      roleTitle,
      appointedDay: updatedWorld.day,
    });

    if (elec.office === 'pm_commons') {
      updatedWorld.pmUserId = top.userId;
      updatedWorld.pmName = top.politicalName;
      updatedWorld.parliamentDissolved = false;
    } else if (elec.office === 'commons_mps') {
      updatedWorld.commonsSeats = elected.map((c) => toSeat(c, 'Deputado(a) dos Comuns'));
      updatedWorld.parliamentDissolved = false;

      const partyCounts: Record<string, number> = {};
      for (const s of elected) {
        if (s.party && s.party !== 'IND') {
          partyCounts[s.party] = (partyCounts[s.party] || 0) + 1;
        }
      }
      const totalSeats = elected.length;
      const majorityNeeded = Math.floor(totalSeats / 2) + 1;
      const sortedParties = Object.entries(partyCounts).sort((a, b) => b[1] - a[1]);
      const [topParty, topSeats] = sortedParties[0] || ['', 0];
      if (topParty && topSeats >= majorityNeeded) {
        const partyRec = updatedWorld.parties?.[topParty];
        const presCit = partyRec?.presidentId ? snap.citizens?.find((c) => c.userId === partyRec.presidentId) : undefined;
        const fallbackMp = elected.find((e) => e.party === topParty);
        const pmUid = presCit?.userId || fallbackMp?.userId || top.userId;
        const pmName = presCit?.politicalName || fallbackMp?.politicalName || top.politicalName;
        updatedWorld.pmUserId = pmUid;
        updatedWorld.pmName = pmName;
        updatedWorld.hungParliament = null;
      } else if (topParty) {
        updatedWorld.hungParliament = {
          electionId: elec.id,
          leadingParty: topParty,
          leadingSeats: topSeats,
          totalSeats,
          majorityNeeded,
          deadlineAt: Date.now() + 48 * 3600 * 1000,
          proposals: [],
          coalitionParties: [topParty],
          resolved: false,
        };
      }
    } else if (elec.office === 'lords_peers') {
      const prevLordsIds = (snap.world.lordsSeats || []).map((s) => s.userId);
      const electedIds = new Set(elected.map((c) => c.userId));
      updatedWorld.lordsSeats = elected.map((c) => toSeat(c, 'Par dos Lordes'));
      for (const c of elected) {
        await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', c.userId), {
          lordsMandateCycle: updatedWorld.cycle,
          updatedAt: firestoreMod.serverTimestamp(),
        }).catch(() => {});
      }
      // Remove temporary Par do Reino title from losing candidates or unseated prior Lords
      const revokeIds = new Set<string>([
        ...(elec.candidates || []).map((c) => c.userId).filter((uid) => !electedIds.has(uid)),
        ...prevLordsIds.filter((uid) => !electedIds.has(uid)),
      ]);
      for (const uid of revokeIds) {
        const cit = (snap.citizens || []).find((x) => x.userId === uid);
        if (cit && isPeerageTitle(cit.royalTitle)) {
          await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', uid), {
            royalTitle: '',
            lordsMandateCycle: 0,
            updatedAt: firestoreMod.serverTimestamp(),
          }).catch(() => {});
          await pushNotificationDoc(
            uid,
            'Título Temporário dos Lordes Encerrado',
            'Como você não foi eleito(a) ou seu mandato na Câmara dos Lordes terminou neste pleito, o título temporário de "Par do Reino (Barão/Baronesa)" foi encerrado automaticamente.',
            'powers'
          );
        }
      }
    } else if ((elec.office === 'fm_scotland' || elec.office === 'fm_wales' || elec.office === 'fm_ni') && updatedWorld.nations) {
      const nat: NationId =
        elec.office === 'fm_scotland' ? 'scotland' : elec.office === 'fm_wales' ? 'wales' : 'northern_ireland';
      updatedWorld.nations[nat] = {
        ...updatedWorld.nations[nat],
        firstMinisterId: top.userId,
        firstMinisterName: top.politicalName,
      };
      updatedWorld.devolvedSeats = {
        ...updatedWorld.devolvedSeats,
        [nat]: elected.map((c) => toSeat(c, 'Deputado Regional')),
      };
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

    const topPartyTag = !top.party || top.party === 'IND' ? 'Sem partido' : top.party;
    await pushGazetteDoc({
      id: genId('gaz'),
      type: 'electoral_commission',
      title: `Resultado Oficial: ${elec.title}`,
      body: `Vencedor(a): ${top.politicalName} (${topPartyTag}) com ${top.votesCount} voto(s).`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
  } else if (status === 'finished' && elec.office === 'lords_peers') {
    updatedWorld.lordsSeats = [];
    for (const cit of snap.citizens || []) {
      if (isPeerageTitle(cit.royalTitle) || (cit.lordsMandateCycle && cit.lordsMandateCycle > 0)) {
        await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', cit.userId), {
          royalTitle: isPeerageTitle(cit.royalTitle) ? '' : cit.royalTitle || '',
          lordsMandateCycle: 0,
          updatedAt: firestoreMod.serverTimestamp(),
        }).catch(() => {});
      }
    }
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(updatedWorld), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
  }

  try {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'eleicoes', electionId), {
      ...electionPatch,
      updatedAtMs: Date.now(),
      updatedAt: firestoreMod.serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `eleicoes/${electionId}`);
  }

  const nextCitizensAfterElec =
    status === 'finished' && elec.office === 'lords_peers'
      ? (snap.citizens || []).map((cit) => {
          const isWinner = sortedCands.slice(0, elec.seatsCount || 1).some((w) => w.userId === cit.userId);
          if (isWinner) {
            return { ...cit, lordsMandateCycle: updatedWorld.cycle };
          }
          if (isPeerageTitle(cit.royalTitle) || (cit.lordsMandateCycle && cit.lordsMandateCycle > 0)) {
            return {
              ...cit,
              lordsMandateCycle: undefined,
              royalTitle: isPeerageTitle(cit.royalTitle) ? '' : cit.royalTitle,
            };
          }
          return cit;
        })
      : snap.citizens;

  return buildUpdatedSnapshot({
    world: updatedWorld,
    citizens: nextCitizensAfterElec,
    elections: (snap.elections || []).map((e) => (e.id === electionId ? { ...e, ...electionPatch } : e)),
  });
}

export async function fsPublishGazette(
  type: GazetteEntry['type'],
  title: string,
  body: string,
  opts?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }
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
  const isRegional = (['england', 'scotland', 'wales', 'northern_ireland'] as NationId[]).some(
    (nat) =>
      w.nations?.[nat]?.firstMinisterId === me.userId ||
      (w.devolvedSeats?.[nat] || []).some((s) => s.userId === me.userId)
  );
  const isJudge = isSupremeJudge(w, me.userId);
  const isComm =
    isElectoralCommissioner(w, me.userId) || (me.isRoyalty && (w.electoralCommission || []).length === 0);

  if ((type === 'royal_proclamation' || type === 'royal_assent') && !isCrown) {
    throw new Error('Apenas a Família Real publica na seção da Coroa da Gazeta Oficial do Reino Unido.');
  }
  if (type === 'downing_street' && !isPMOrMinister) {
    throw new Error('Apenas o Primeiro-Ministro ou Ministros publicam na seção de 10 Downing Street da Gazeta Oficial do Reino Unido.');
  }
  if (type === 'act_of_parliament' && !isParliament) {
    throw new Error('Apenas Deputados, Lordes ou Presidentes das Casas publicam na seção do Parlamento da Gazeta Oficial do Reino Unido.');
  }
  if (type === 'regional_gazette' && !isRegional) {
    throw new Error('Apenas Primeiros-Ministros Regionais ou Deputados Regionais publicam na seção Regional da Gazeta Oficial do Reino Unido.');
  }
  if (type === 'supreme_court' && !isJudge) {
    throw new Error('Apenas Juízes da Suprema Corte publicam na seção da Suprema Corte da Gazeta Oficial do Reino Unido.');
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
    authorName: me.politicalName,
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
    if (w.pmUserId !== me.userId) {
      throw new Error('Apenas o(a) Chefe de Governo pode publicar pelo Perfil Oficial do Governo.');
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
      (w.supremeCourt || []).some((m) => m.userId === me.userId);
    if (!isJudge) {
      throw new Error('Apenas membros da Suprema Corte publicam pelo perfil oficial do Tribunal.');
    }
    postAsLabel = 'Suprema Corte do Reino Unido';
    postAsBadge = 'Poder Judiciário';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'speaker_commons') {
    if (w.speakerCommonsUserId !== me.userId) {
      throw new Error('Apenas a Presidência da Câmara dos Comuns publica por este perfil.');
    }
    postAsLabel = 'Câmara dos Comuns · Presidência';
    postAsBadge = 'Poder Legislativo';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'speaker_lords') {
    if (w.lordSpeakerUserId !== me.userId) {
      throw new Error('Apenas a Presidência da Câmara dos Lordes publica por este perfil.');
    }
    postAsLabel = 'Câmara dos Lordes · Presidência';
    postAsBadge = 'Poder Legislativo';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'regional_gov') {
    const natEntry = Object.entries(w.nations || {}).find(
      ([nid, n]) => nid === postAsId && n.firstMinisterId === me.userId
    );
    if (!natEntry) {
      throw new Error('Você não titulariza este Governo Regional.');
    }
    postAsLabel = `Governo Regional · ${getNation(natEntry[0]).name}`;
    postAsBadge = 'Governo Regional';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'central_bank') {
    const isCb =
      w.centralBankGovernorId === me.userId ||
      (w.monetaryCommittee || []).some((m) => m.userId === me.userId);
    if (!isCb) {
      throw new Error('Apenas membros do Banco Central publicam por este perfil oficial.');
    }
    postAsLabel = 'Banco Central do Reino Unido';
    postAsBadge = 'Comitê Monetário';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'cps') {
    if (!(w.cps || []).some((m) => m.userId === me.userId)) {
      throw new Error('Apenas membros da Promotoria da Coroa publicam por este perfil.');
    }
    postAsLabel = 'Promotoria da Coroa';
    postAsBadge = 'Ministério Público';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'scotland_yard') {
    if (!(w.scotlandYard || []).some((m) => m.userId === me.userId)) {
      throw new Error('Apenas membros da Polícia Metropolitana publicam por este perfil.');
    }
    postAsLabel = 'Polícia Metropolitana';
    postAsBadge = 'Segurança Pública';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'electoral_commission') {
    if (!(w.electoralCommission || []).some((m) => m.userId === me.userId)) {
      throw new Error('Apenas membros da Comissão Eleitoral publicam por este perfil.');
    }
    postAsLabel = 'Comissão Eleitoral do Reino Unido';
    postAsBadge = 'Autoridade Eleitoral';
    isOfficialInstitutionPost = true;
  } else if (postAsType === 'audit_office') {
    if (!(w.auditOffice || []).some((m) => m.userId === me.userId)) {
      throw new Error('Apenas membros do Tribunal de Contas Nacional publicam por este perfil.');
    }
    postAsLabel = 'Tribunal de Contas Nacional';
    postAsBadge = 'Controle & Orçamento';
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

  const fullContent = content.trim().slice(0, 5000);
  const firestoreSummaryContent = fullContent.slice(0, 500);
  const att = cleanAttachmentInput(opts);
  const post: AgoraPost = {
    id,
    authorId: me.userId,
    authorName: me.politicalName,
    authorHandle: me.handle,
    authorParty: me.party,
    authorTitle: me.royalTitle || me.roleBadge,
    authorAvatar: me.avatar,
    authorAvatarUrl: me.avatarUrl,
    authorVerified: Boolean(me.verified || me.isRoyalty || isOfficialInstitutionPost),
    postAsType,
    ...(postAsId ? { postAsId } : {}),
    ...(postAsLabel ? { postAsLabel } : {}),
    ...(postAsBadge ? { postAsBadge } : {}),
    journalCompanyId: journal?.id,
    journalName: journal?.name,
    content: fullContent,
    imageUrl: imageUrl || '',
    ...att,
    tag: journal ? 'imprensa' : postAsType === 'crown' ? 'coroa' : tag,
    likesCount: 0,
    likedBy: [],
    comments: [],
    createdAt: Date.now(),
  };

  try {
    await firestoreMod.setDoc(firestoreMod.doc(db, 'posts', id), {
      ...post,
      content: firestoreSummaryContent,
      createdAtMs: post.createdAt,
      createdAt: firestoreMod.serverTimestamp(),
    });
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

  return buildUpdatedSnapshot({ posts: [post, ...(snap.posts || [])] });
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
  return buildUpdatedSnapshot({ posts: (snap.posts || []).filter((p) => p.id !== postId) });
}

export async function fsSendChatMessage(channelId: string, text: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const id = genId('msg');
  const msg: ChatMessage = {
    id,
    channelId,
    authorId: me.userId,
    authorName: me.politicalName,
    authorParty: me.party,
    authorTitle: me.royalTitle || me.roleBadge,
    text: text.trim().slice(0, 400),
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
    chats: { ...(snap.chats || {}), [channelId]: [...prevChan, msg] },
  });
}

export async function fsClaimHouseSpeaker(house: 'commons' | 'lords'): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.isRoyalty) throw new Error('Os Presidentes das Casas são escolhidos pelos parlamentares.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const world = { ...snap.world };
  if (house === 'commons') {
    if (!isCommonsMember(world, me.userId)) {
      throw new Error('Apenas Deputados eleitos da Câmara dos Comuns podem presidir os Comuns.');
    }
    if (world.speakerCommonsUserId && world.speakerCommonsUserId !== me.userId) {
      throw new Error('A Presidência da Câmara dos Comuns já está ocupada.');
    }
    world.speakerCommonsUserId = me.userId;
    world.speakerCommonsName = me.politicalName;
  } else {
    if (!isLordsMember(world, me)) {
      throw new Error('Apenas Pares com título nobiliárquico na Câmara dos Lordes podem assumir a Presidência dos Lordes.');
    }
    if (world.lordSpeakerUserId && world.lordSpeakerUserId !== me.userId) {
      throw new Error('A Presidência da Câmara dos Lordes já está ocupada.');
    }
    world.lordSpeakerUserId = me.userId;
    world.lordSpeakerName = me.politicalName;
  }
  try {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'cargos/westminster');
  }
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
  const world: WorldState = {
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
  try {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'cargos', 'westminster'),
      { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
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
  verified?: boolean;
  grantGBP?: number;
  suspended?: boolean;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (!me.isRoyalty && !me.isRoyalMember) throw new Error('Apenas a Família Real pode conceder honrarias.');
  const target = snap.citizens?.find((c) => c.userId === payload.userId);
  if (!target) throw new Error('Cidadão não encontrado.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updated: Citizen = { ...target, updatedAt: Date.now() };
  const world = { ...snap.world };
  if (payload.royalTitle !== undefined) {
    const nextTitle = payload.royalTitle;
    if ((isRoyalExclusiveTitle(nextTitle) || isPeerageTitle(nextTitle)) && !me.isRoyalty) {
      throw new Error('Apenas o Monarca pode conceder títulos exclusivos da Família Real ou o título temporário de Par do Reino (Barão/Baronesa).');
    }
    updated.royalTitle = nextTitle;
    if (isRoyalExclusiveTitle(nextTitle) && !target.isRoyalty) {
      updated.isRoyalMember = true;
      updated.royalHouseRole = nextTitle;
    }
    if (!nextTitle) {
      updated.lordsMandateCycle = undefined;
      if ((world.lordsSeats || []).some((s) => s.userId === target.userId)) {
        world.lordsSeats = (world.lordsSeats || []).filter((s) => s.userId !== target.userId);
        await firestoreMod.setDoc(
          firestoreMod.doc(db, 'cargos', 'westminster'),
          { ...buildCargosDocFromWorld(world), updatedAt: firestoreMod.serverTimestamp() },
          { merge: true }
        );
      }
    }
  }
  if (payload.isRoyalMember !== undefined) updated.isRoyalMember = payload.isRoyalMember;
  if (payload.royalHouseRole !== undefined) {
    if (payload.royalHouseRole && !me.isRoyalty) {
      throw new Error('Apenas o Monarca define papéis oficiais da Família Real.');
    }
    updated.royalHouseRole = payload.royalHouseRole;
    if (payload.royalHouseRole && !target.isRoyalty) {
      updated.isRoyalMember = true;
      if (!updated.royalTitle || isRoyalExclusiveTitle(payload.royalHouseRole)) {
        updated.royalTitle = payload.royalHouseRole;
      }
    }
  }
  if (payload.verified !== undefined) updated.verified = payload.verified;
  if (payload.suspended !== undefined) updated.suspended = payload.suspended;
  if (typeof payload.grantGBP === 'number' && payload.grantGBP > 0) {
    updated.balanceGBP += payload.grantGBP;
  }

  try {
    await firestoreMod.setDoc(
      firestoreMod.doc(db, 'jogadores', target.userId),
      citizenToFirestoreDoc(updated, firestoreMod.serverTimestamp()),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `jogadores/${target.userId}`);
  }

  return buildUpdatedSnapshot({
    world,
    currentUser: target.userId === me.userId ? updated : me,
    citizens: (snap.citizens || []).map((c) => (c.userId === target.userId ? updated : c)),
  });
}

// Secondary domain actions persisted cleanly via Firestore `extras` & `jogadores` & `mundo_estado`
export async function fsSetBankRate(bankRate: number): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const isGovernor = snap.world.centralBankGovernorId === me.userId;
  const isMonetaryMember = (snap.world.monetaryCommittee || []).some((m) => m.userId === me.userId);
  if (!isGovernor && !isMonetaryMember) {
    throw new Error('Apenas o(a) Presidente ou diretoria do Banco Central do Reino Unido define a Taxa Básica de Juros.');
  }
  const cleanRate = Math.min(25, Math.max(0.25, Math.round(bankRate * 100) / 100));
  const delta = cleanRate - (snap.world.bankRate || 4.75);
  const nextInflation = Math.max(0.5, Math.min(18, Math.round(((snap.world.inflation || 2.3) - delta * 0.45) * 10) / 10));
  const nextUnemployment = Math.max(2.0, Math.min(15, Math.round(((snap.world.unemployment || 4.1) + delta * 0.3) * 10) / 10));
  const nextGdp = Math.max(-3.0, Math.min(8.0, Math.round(((snap.world.gdpGrowth || 1.8) - delta * 0.25) * 10) / 10));

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const world = {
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
  return buildUpdatedSnapshot({ world });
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
  const list = await getExtrasArray<ParliamentaryCPI>('cpis');
  const item: ParliamentaryCPI = {
    id: genId('cpi'),
    title: payload.title.trim().slice(0, 120),
    target: payload.target.trim().slice(0, 120),
    reason: payload.reason.trim().slice(0, 400),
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
  const { me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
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
  if (payload.type === 'habeas_corpus' && !me.approvedBar) {
    throw new Error('Apenas advogados habilitados na Ordem dos Advogados podem impetrar Habeas Corpus.');
  }
  const targetCit = payload.targetUserId ? snap.citizens?.find((c) => c.userId === payload.targetUserId) : undefined;
  const list = await getExtrasArray<CourtCase>('courtCases');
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
    lawyerId: me.approvedBar ? me.userId : undefined,
    lawyerName: me.approvedBar ? me.politicalName : undefined,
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
  const { me } = requireSnapshotAndMe();
  if (!me.approvedBar) throw new Error('Apenas advogados aprovados na Ordem dos Advogados podem atuar nos autos.');
  const list = await getExtrasArray<CourtCase>('courtCases');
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
  const list = await getExtrasArray<CourtCase>('courtCases');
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

export async function fsSendBankTransfer(toId: string, amountGBP: number, description: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const amount = Math.round(amountGBP);
  if (amount <= 0 || me.balanceGBP < amount) throw new Error('Saldo insuficiente.');
  const target = snap.citizens?.find((c) => c.userId === toId);
  if (!target) throw new Error('Destinatário não encontrado.');

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const batch = firestoreMod.writeBatch(db);
  batch.update(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: me.balanceGBP - amount,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  batch.update(firestoreMod.doc(db, 'jogadores', target.userId), {
    balanceGBP: target.balanceGBP + amount,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  await batch.commit();

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: me.politicalName,
    toId: target.userId,
    toName: target.politicalName,
    amountGBP: amount,
    category: 'transfer',
    description: description.trim().slice(0, 160) || 'Transferência Bancária',
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTx = [tx, ...txList].slice(0, 120);
  await setExtrasArray('transactions', nextTx);

  const updatedMe = { ...me, balanceGBP: me.balanceGBP - amount };
  return buildUpdatedSnapshot({ currentUser: updatedMe, transactions: nextTx });
}

export async function fsRequestIncorporationCertificate(sector: CompanySector): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const fee = 150;
  if (me.balanceGBP < fee) throw new Error(`Saldo insuficiente para emitir Certificado de Incorporação na Companies House (£${fee}).`);

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: me.balanceGBP - fee,
    updatedAt: firestoreMod.serverTimestamp(),
  });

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
    currentUser: updatedMe,
    incorporationCertificates: next.filter((c) => me.isRoyalty || snap.world.cabinet?.trade?.userId === me.userId || c.userId === me.userId),
  });
}

export async function fsAuthorizeIncorporationCertificate(certId: string, decision: 'approve' | 'reject'): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const tradeUserId = snap.world.cabinet?.trade?.userId;
  const isTradeMinister = tradeUserId === me.userId;
  const canAdminFallback = !tradeUserId && me.isRoyalty;
  if (!isTradeMinister && !canAdminFallback) {
    throw new Error(
      tradeUserId
        ? 'Apenas o(a) Secretário(a) de Negócios, Comércio & Habitação pode aprovar Certificados de Incorporação.'
        : 'Apenas o Administrador da Família Real (enquanto o cargo ministerial estiver vago) pode aprovar Certificados de Incorporação.'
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

export async function fsCreateCompany(name: string, certificateId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const certs = await getExtrasArray<IncorporationCertificate>('incorporation_certificates');
  const cert = certs.find((c) => c.id === certificateId && c.userId === me.userId && c.status === 'approved');
  if (!cert) throw new Error('Certificado de Incorporação (Companies House) aprovado não encontrado ou inválido.');

  const sector = cert.sector;
  if (sector === 'law_firm' && !me.approvedBar) {
    throw new Error('Apenas advogados habilitados na Ordem dos Advogados podem abrir Escritório de Advocacia.');
  }

  const fee = snap.world.companyFoundationFeeGBP || 500;
  if (me.balanceGBP < fee) throw new Error(`Saldo insuficiente para taxa de fundação da empresa (£${fee}).`);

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
          status: 'used' as const,
          companyId: compId,
          companyName: cleanCompName,
        }
      : c
  );
  await setExtrasArray('incorporation_certificates', nextCerts);

  const comp: Company = {
    id: compId,
    companyNumber: cert.crn,
    name: cleanCompName,
    sector,
    ownerId: me.userId,
    ownerName: me.politicalName,
    isStateOwned,
    presidentId: null,
    presidentName: null,
    authorized: true,
    cashGBP: fee,
    capitalGBP: fee,
    totalShares: 1000,
    availableShares: 0,
    sharePriceGBP: 10,
    shareholders: { [me.userId]: 1000 },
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
    nation: me.nation,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const next = [comp, ...list];
  await setExtrasArray('companies', next);
  return buildUpdatedSnapshot({
    currentUser: { ...me, balanceGBP: me.balanceGBP - fee },
    companies: next,
    incorporationCertificates: nextCerts.filter((c) => me.isRoyalty || snap.world.cabinet?.trade?.userId === me.userId || c.userId === me.userId),
  });
}

function getCitizenBankAccounts(c: Citizen): BankAccount[] {
  const existing = Array.isArray(c.bankAccounts) ? c.bankAccounts.filter((a) => a && a.bankId && a.accountNumber) : [];
  if (existing.length > 0) {
    const hasPrimary = existing.some((a) => a.isPrimary);
    return existing.map((a, idx) => ({ ...a, isPrimary: hasPrimary ? Boolean(a.isPrimary) : idx === 0 }));
  }
  if (c.bankId && c.bankAccountNumber) {
    return [
      {
        id: c.bankId,
        bankId: c.bankId,
        bankName: c.bankName || 'Banco Parceiro',
        accountNumber: c.bankAccountNumber,
        isPrimary: true,
        openedAt: c.createdAt || Date.now(),
      },
    ];
  }
  return [];
}

function getCitizenPrimaryBankAccount(c: Citizen): BankAccount | null {
  const accounts = getCitizenBankAccounts(c);
  if (accounts.length === 0) return null;
  return accounts.find((a) => a.isPrimary) || accounts[0];
}

export async function fsOpenBankAccount(compId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const list = await getExtrasArray<Company>('companies');
  const bank = list.find((c) => c.id === compId && c.authorized && (c.sector === 'bank' || c.sector === 'brokerage'));
  if (!bank) throw new Error('Banco ou instituição financeira autorizada não encontrado.');
  const existingAccounts = getCitizenBankAccounts(me);
  if (existingAccounts.some((a) => a.bankId === bank.id)) {
    throw new Error('Você já possui uma conta aberta neste banco.');
  }
  const fee = bank.openingFeeGBP || 0;
  if (me.balanceGBP < fee) throw new Error(`Saldo insuficiente para taxa de abertura (£${fee}).`);
  const accNum = `RU-BCO-${bank.companyNumber.replace(/\D/g, '').slice(-3) || '100'}-${Math.floor(1000 + Math.random() * 8999)}`;
  const newAcc: BankAccount = {
    id: bank.id,
    bankId: bank.id,
    bankName: bank.name,
    accountNumber: accNum,
    isPrimary: existingAccounts.length === 0 || !existingAccounts.some((a) => a.isPrimary),
    openedAt: Date.now(),
  };
  const nextAccounts = [...existingAccounts, newAcc];
  const primaryAcc = nextAccounts.find((a) => a.isPrimary) || newAcc;
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updatedMe: Citizen = {
    ...me,
    balanceGBP: me.balanceGBP - fee,
    bankId: primaryAcc.bankId,
    bankName: primaryAcc.bankName,
    bankAccountNumber: primaryAcc.accountNumber,
    brokerageId: primaryAcc.bankId,
    bankAccounts: nextAccounts,
  };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: updatedMe.balanceGBP,
    bankId: primaryAcc.bankId,
    bankName: primaryAcc.bankName,
    bankAccountNumber: primaryAcc.accountNumber,
    brokerageId: primaryAcc.bankId,
    bankAccounts: nextAccounts,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  const nextList = list.map((c) =>
    c.id === bank.id
      ? {
          ...c,
          cashGBP: (c.cashGBP || 0) + fee,
          clients: Array.from(new Set([...(c.clients || []), me.userId])),
          updatedAt: Date.now(),
        }
      : c
  );
  await setExtrasArray('companies', nextList);
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    companies: nextList,
  });
}

export async function fsSetPrimaryBankAccount(accountId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const accounts = getCitizenBankAccounts(me);
  if (accounts.length === 0) throw new Error('Você ainda não possui contas bancárias abertas.');
  const target = accounts.find((a) => a.id === accountId || a.bankId === accountId);
  if (!target) throw new Error('Conta bancária não encontrada.');
  const nextAccounts = accounts.map((a) => ({ ...a, isPrimary: a.id === target.id }));
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updatedMe: Citizen = {
    ...me,
    bankId: target.bankId,
    bankName: target.bankName,
    bankAccountNumber: target.accountNumber,
    brokerageId: target.bankId,
    bankAccounts: nextAccounts,
  };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    bankId: target.bankId,
    bankName: target.bankName,
    bankAccountNumber: target.accountNumber,
    brokerageId: target.bankId,
    bankAccounts: nextAccounts,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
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

export async function fsCreateOpinionPoll(question: string, options: string[]): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const list = await getExtrasArray<OpinionPoll>('polls');
  const poll: OpinionPoll = {
    id: genId('poll'),
    question: question.trim().slice(0, 160),
    options: options.map((o) => o.trim().slice(0, 80)).filter(Boolean).slice(0, 5),
    votes: {},
    votedBy: [],
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  const next = [poll, ...list];
  await setExtrasArray('polls', next);
  return buildUpdatedSnapshot({ polls: next });
}

export async function fsVoteOpinionPoll(pollId: string, optionIndex: number): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const list = await getExtrasArray<OpinionPoll>('polls');
  const next = list.map((p) => {
    if (p.id !== pollId || p.votedBy.includes(me.userId)) return p;
    const key = String(optionIndex);
    return {
      ...p,
      votes: { ...p.votes, [key]: (p.votes[key] || 0) + 1 },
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
  const list = await getExtrasArray<AppNotification>('notifications');
  const next = list.map((n) =>
    n.readBy.includes(me.userId) ? n : { ...n, readBy: [...n.readBy, me.userId] }
  );
  await setExtrasArray('notifications', next);
  return buildUpdatedSnapshot({
    notifications: next.filter((n) => n.toUserId === 'all' || n.toUserId === me.userId),
  });
}

export async function fsCompleteCourseOrBar(kind: 'course' | 'bar', courseId?: string): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const { firestoreMod, db } = getActiveBundleOrThrow();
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
      graduatedAt: Date.now(),
    };
    updated = {
      ...updated,
      balanceGBP: me.balanceGBP - course.costGBP,
      popularity: me.popularity + course.bonusPopularity,
      coursesCompleted: [...me.coursesCompleted, courseId],
      universityDegree: course.title,
      universityDiplomas: [diploma, ...(me.universityDiplomas || [])],
    };
  } else {
    updated = { ...updated, approvedBar: true };
  }
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'jogadores', me.userId),
    citizenToFirestoreDoc(updated, firestoreMod.serverTimestamp()),
    { merge: true }
  );
  return buildUpdatedSnapshot({ currentUser: updated });
}

export async function fsBuyProperty(propertyId: string): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const prop = UK_PROPERTIES_CATALOG.find((p) => p.id === propertyId);
  if (!prop) throw new Error('Imóvel não encontrado.');
  if (me.ownedProperties.includes(propertyId)) throw new Error('Você já possui este imóvel.');
  if (me.balanceGBP < prop.priceGBP) throw new Error('Saldo insuficiente.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updated: Citizen = {
    ...me,
    balanceGBP: me.balanceGBP - prop.priceGBP,
    ownedProperties: [...me.ownedProperties, propertyId],
  };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: updated.balanceGBP,
    ownedProperties: updated.ownedProperties,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({ currentUser: updated });
}

export async function fsCollectPropertyRent(): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if ((me.lastRentDay || 0) >= snap.world.day) throw new Error('Aluguéis de hoje já recebidos.');
  const rent = me.ownedProperties.reduce((acc, pid) => {
    const p = UK_PROPERTIES_CATALOG.find((x) => x.id === pid);
    return acc + (p?.dailyRentGBP || 0);
  }, 0);
  if (rent <= 0) throw new Error('Você não possui imóveis.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updated: Citizen = { ...me, balanceGBP: me.balanceGBP + rent, lastRentDay: snap.world.day };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: updated.balanceGBP,
    lastRentDay: snap.world.day,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    currentUser: updated,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updated : c)),
  });
}

export async function fsMoveIntoProperty(propertyId: string, listingId?: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const prop = UK_PROPERTIES_CATALOG.find((p) => p.id === propertyId);
  if (!prop) throw new Error('Imóvel não encontrado.');

  const isOwner = (me.ownedProperties || []).includes(propertyId);
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const rentedListing = rentals.find(
    (r) => r.tenantId === me.userId && (listingId ? r.id === listingId : r.propertyId === propertyId)
  );
  if (!isOwner && !rentedListing) {
    throw new Error('Você precisa possuir ou alugar este imóvel antes de morar nele.');
  }

  const residenceKey = rentedListing && !isOwner ? rentedListing.id : propertyId;
  const targetNation = prop.nation;
  const natObj = getNation(targetNation);
  const nextConstituency =
    me.nation === targetNation && me.constituency
      ? me.constituency
      : natObj.defaultConstituencies[0] || me.constituency;

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updatedMe: Citizen = {
    ...me,
    residencePropertyId: residenceKey,
    residencePropertyName: prop.name,
    nation: targetNation,
    constituency: nextConstituency,
    updatedAt: Date.now(),
  };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    residencePropertyId: residenceKey,
    residencePropertyName: prop.name,
    nation: targetNation,
    constituency: nextConstituency,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
  });
}

export async function fsManagePropertyRental(
  propertyId: string,
  payload: { forRent: boolean; rentPriceGBP: number }
): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const prop = UK_PROPERTIES_CATALOG.find((p) => p.id === propertyId);
  if (!prop) throw new Error('Imóvel não encontrado.');
  if (!(me.ownedProperties || []).includes(propertyId)) {
    throw new Error('Você não é o proprietário deste imóvel.');
  }
  const rentPriceGBP = Math.round(Number(payload.rentPriceGBP) || 0);
  if (rentPriceGBP < 10 || rentPriceGBP > 1_000_000) {
    throw new Error('Defina um valor de aluguel válido entre £10 e £1.000.000.');
  }
  if (payload.forRent) {
    const primaryAcc = getCitizenPrimaryBankAccount(me);
    if (!primaryAcc) {
      throw new Error(
        'Configure e defina uma Conta Bancária Principal na aba Banco antes de colocar sua casa para alugar.'
      );
    }
  }

  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listingId = `${me.userId}__${propertyId}`;
  const existing = rentals.find((r) => r.id === listingId);
  const nextListing: PropertyRentalListing = {
    id: listingId,
    propertyId: prop.id,
    propertyName: prop.name,
    location: prop.location,
    nation: prop.nation,
    tier: prop.tier,
    ownerId: me.userId,
    ownerName: me.politicalName,
    forRent: Boolean(payload.forRent),
    rentPriceGBP,
    tenantId: payload.forRent ? existing?.tenantId || null : null,
    tenantName: payload.forRent ? existing?.tenantName || null : null,
    rentedAt: payload.forRent ? existing?.rentedAt : undefined,
    updatedAt: Date.now(),
  };

  const nextRentals = existing
    ? rentals.map((r) => (r.id === listingId ? nextListing : r))
    : [nextListing, ...rentals];
  await setExtrasArray('propertyRentals', nextRentals);
  return buildUpdatedSnapshot({ propertyRentals: nextRentals });
}

export async function fsRentListedProperty(listingId: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const rentals = await getExtrasArray<PropertyRentalListing>('propertyRentals');
  const listing = rentals.find((r) => r.id === listingId);
  if (!listing || !listing.forRent) {
    throw new Error('Este imóvel não está mais disponível para aluguel.');
  }
  if (listing.ownerId === me.userId) {
    throw new Error('Você já é o proprietário deste imóvel.');
  }
  if (listing.tenantId) {
    throw new Error('Esta casa já está alugada por outro cidadão.');
  }
  if (me.balanceGBP < listing.rentPriceGBP) {
    throw new Error(`Saldo insuficiente para pagar o aluguel (£${listing.rentPriceGBP}).`);
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const ownerSnap = await firestoreMod.getDoc(firestoreMod.doc(db, 'jogadores', listing.ownerId));
  const owner = ownerSnap.exists()
    ? docToCitizen(ownerSnap.id, ownerSnap.data() as Record<string, unknown>)
    : (snap.citizens || []).find((c) => c.userId === listing.ownerId);
  if (!owner) {
    throw new Error('Proprietário do imóvel não localizado.');
  }
  const ownerPrimaryAcc = getCitizenPrimaryBankAccount(owner);
  if (!ownerPrimaryAcc) {
    throw new Error(
      'O proprietário ainda não possui uma Conta Bancária Principal definida para receber o aluguel.'
    );
  }

  const nextTenantBalance = me.balanceGBP - listing.rentPriceGBP;
  const nextOwnerBalance = owner.balanceGBP + listing.rentPriceGBP;
  const updatedMe: Citizen = { ...me, balanceGBP: nextTenantBalance, updatedAt: Date.now() };
  const updatedOwner: Citizen = { ...owner, balanceGBP: nextOwnerBalance, updatedAt: Date.now() };

  const batch = firestoreMod.writeBatch(db);
  batch.update(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextTenantBalance,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  batch.update(firestoreMod.doc(db, 'jogadores', owner.userId), {
    balanceGBP: nextOwnerBalance,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  await batch.commit();

  const updatedListing: PropertyRentalListing = {
    ...listing,
    tenantId: me.userId,
    tenantName: me.politicalName,
    rentedAt: Date.now(),
    updatedAt: Date.now(),
  };
  const nextRentals = rentals.map((r) => (r.id === listingId ? updatedListing : r));
  await setExtrasArray('propertyRentals', nextRentals);

  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: me.politicalName,
    toId: owner.userId,
    toName: `${owner.politicalName} · ${ownerPrimaryAcc.bankName}`,
    amountGBP: listing.rentPriceGBP,
    category: 'property',
    description: `Aluguel de ${listing.propertyName} creditado na Conta Principal ${ownerPrimaryAcc.bankName} (${ownerPrimaryAcc.accountNumber})`,
    claimed: true,
    createdAt: Date.now(),
  };
  const nextTx = [tx, ...txList];
  await setExtrasArray('transactions', nextTx);

  await pushNotificationDoc(
    owner.userId,
    'Aluguel Recebido na Conta Principal',
    `${me.politicalName} alugou "${listing.propertyName}" por £${listing.rentPriceGBP}. O valor foi creditado diretamente na sua conta principal (${ownerPrimaryAcc.bankName} · ${ownerPrimaryAcc.accountNumber}).`,
    'more'
  );

  const nextCitizens = (snap.citizens || []).map((c) =>
    c.userId === me.userId ? updatedMe : c.userId === owner.userId ? updatedOwner : c
  );
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: nextCitizens,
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
      ? { ...r, tenantId: null, tenantName: null, rentedAt: undefined, updatedAt: Date.now() }
      : r
  );
  await setExtrasArray('propertyRentals', nextRentals);

  let updatedMe = me;
  if (me.residencePropertyId === listing.id) {
    const { firestoreMod, db } = getActiveBundleOrThrow();
    updatedMe = {
      ...me,
      residencePropertyId: undefined,
      residencePropertyName: undefined,
      updatedAt: Date.now(),
    };
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
      residencePropertyId: '',
      residencePropertyName: '',
      updatedAt: firestoreMod.serverTimestamp(),
    });
  }
  return buildUpdatedSnapshot({
    currentUser: updatedMe,
    citizens: (snap.citizens || []).map((c) => (c.userId === me.userId ? updatedMe : c)),
    propertyRentals: nextRentals,
  });
}

export async function fsCreateNotaryDoc(payload: {
  type: NotaryDocument['type'];
  title: string;
  parties: string;
  body: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  involvedUserIds?: string[];
  birthDetails?: BirthCertificateMetadata;
  skipFee?: boolean;
  feePaidGBP?: number;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const fees = getNotaryFees(snap.world.notaryFees);
  const autoFee =
    payload.type === 'procuracao'
      ? fees.procuracaoGBP
      : payload.type === 'certidao'
      ? fees.certidaoGBP
      : payload.type === 'contrato'
      ? fees.contratoGBP
      : 0;
  const feeToCharge = payload.skipFee ? 0 : autoFee;
  const chargeRes = await chargeNotaryFee(
    snap,
    me,
    feeToCharge,
    `Taxa Cartorial · ${payload.title.trim().slice(0, 80)}`
  );
  const list = await getExtrasArray<NotaryDocument>('notaryDocs');
  const att = cleanAttachmentInput(payload);
  const involved = Array.from(
    new Set([me.userId, ...(payload.involvedUserIds || [])].filter(Boolean))
  );
  const item: NotaryDocument = {
    id: genId('not'),
    protocol: `RU-CART-${String(list.length + 1).padStart(4, '0')}`,
    type: payload.type,
    title: payload.title.trim().slice(0, 120),
    parties: payload.parties.trim().slice(0, 160),
    body: payload.body.trim().slice(0, 1400),
    ...att,
    involvedUserIds: involved,
    feePaidGBP: payload.feePaidGBP ?? chargeRes.feePaid,
    ...(payload.birthDetails ? { birthDetails: payload.birthDetails } : {}),
    authorId: me.userId,
    authorName: me.politicalName,
    createdAt: Date.now(),
  };
  const next = [item, ...list];
  await setExtrasArray('notaryDocs', next);
  return buildUpdatedSnapshot({
    currentUser: chargeRes.nextMe,
    citizens: chargeRes.nextCitizens,
    world: chargeRes.nextWorld,
    notaryDocs: next,
    transactions: chargeRes.nextTransactions,
  });
}

export async function fsPlaceLotteryBet(numbers: number[]): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  if (me.balanceGBP < 20) throw new Error('Saldo insuficiente (£20).');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: me.balanceGBP - 20,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  const list = await getExtrasArray<LotteryTicket>('lotteryTickets');
  const ticket: LotteryTicket = {
    id: genId('lot'),
    userId: me.userId,
    playerName: me.politicalName,
    numbers: numbers.slice(0, 3),
    day: snap.world.day,
    createdAt: Date.now(),
  };
  const next = [ticket, ...list];
  await setExtrasArray('lotteryTickets', next);
  return buildUpdatedSnapshot({
    currentUser: { ...me, balanceGBP: me.balanceGBP - 20 },
    lotteryTickets: next,
  });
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
  const { me } = requireSnapshotAndMe();
  const delta = Math.round(deltaSavings);
  if (delta > 0 && me.balanceGBP < delta) throw new Error('Saldo insuficiente.');
  if (delta < 0 && me.savingsGBP < Math.abs(delta)) throw new Error('Poupança insuficiente.');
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
  return buildUpdatedSnapshot({ currentUser: updated });
}

export async function fsBankLoanAction(action: 'borrow' | 'repay', amountGBP: number): Promise<GameSnapshot> {
  const { me } = requireSnapshotAndMe();
  const amt = Math.round(amountGBP);
  if (amt <= 0) throw new Error('Valor inválido.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  let updated: Citizen;
  if (action === 'borrow') {
    updated = { ...me, balanceGBP: me.balanceGBP + amt, loanGBP: me.loanGBP + amt };
  } else {
    if (me.balanceGBP < amt) throw new Error('Saldo insuficiente.');
    const paid = Math.min(amt, me.loanGBP);
    updated = { ...me, balanceGBP: me.balanceGBP - paid, loanGBP: me.loanGBP - paid };
  }
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: updated.balanceGBP,
    loanGBP: updated.loanGBP,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  return buildUpdatedSnapshot({ currentUser: updated });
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
        const comps = await getExtrasArray<Company>('companies');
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
    world.pmUserId = presCit?.userId || fallbackMp?.userId || me.userId;
    world.pmName = presCit?.politicalName || fallbackMp?.nome || me.politicalName;
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { hungParliament: nextHp, updatedAt: firestoreMod.serverTimestamp() },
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
  if (me.isRoyalty) throw new Error('A Família Real permanece suprapartidária.');
  if (!UK_PARTIES.some((p) => p.code === partyCode)) throw new Error('Partido inválido.');
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const updated = { ...me, party: partyCode, updatedAt: Date.now() };
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    party: partyCode,
    partido: partyCode,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  const nextCitizens = (snap.citizens || []).map((c) => (c.userId === me.userId ? updated : c));
  await updatePartyCounts(nextCitizens);
  return buildUpdatedSnapshot({ currentUser: updated, citizens: nextCitizens });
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

export async function fsPartyBoardOpen(
  code: string,
  durationMinutes: number,
  customEndsAt?: number
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  if (me.party !== code) throw new Error('Apenas filiados deste partido abrem eleição da Mesa Diretora.');
  const membersCount = (snap.citizens || []).filter((c) => c.party === code).length;
  if (membersCount < 3) {
    throw new Error(`São necessários pelo menos 3 filiados no partido para abrir eleição da Mesa Diretora (atual: ${membersCount}/3).`);
  }
  const parties = { ...(snap.world.parties || {}) };
  const rec: PartyRecord = parties[code] || { code, alliances: [] };
  if (rec.boardValid && rec.presidentId) throw new Error('Partido já possui Mesa Diretora regularizada.');
  if (rec.boardElection?.status === 'open') throw new Error('Já existe eleição da Mesa Diretora em aberto.');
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
  const { snap, me } = requireSnapshotAndMe();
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
  parties[code] = {
    ...rec,
    presidentId: wPres?.userId || null,
    presidentName: wPres?.nome || null,
    vicePresidentId: wVice?.userId || null,
    vicePresidentName: wVice?.nome || null,
    secretaryGeneralId: wSec?.userId || null,
    secretaryGeneralName: wSec?.nome || null,
    boardValid: Boolean(wPres),
    boardElection: {
      ...rec.boardElection,
      status: 'closed',
      winners: {
        presidentId: wPres?.userId || '',
        presidentName: wPres?.nome || '',
        vicePresidentId: wVice?.userId || '',
        vicePresidentName: wVice?.nome || '',
        secretaryGeneralId: wSec?.userId || '',
        secretaryGeneralName: wSec?.nome || '',
      },
    },
  };
  const world = await savePartiesMap(snap.world, parties);
  return buildUpdatedSnapshot({ world });
}

export async function fsPartyAlliance(code: string, targetPartyCode: string): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  assertNotImprisoned(me);
  const parties = { ...(snap.world.parties || {}) };
  const rec: PartyRecord = parties[code] || { code, alliances: [] };
  const targetRec: PartyRecord = parties[targetPartyCode] || { code: targetPartyCode, alliances: [] };
  const has = rec.alliances.includes(targetPartyCode);
  parties[code] = {
    ...rec,
    alliances: has ? rec.alliances.filter((x) => x !== targetPartyCode) : [...rec.alliances, targetPartyCode],
  };
  parties[targetPartyCode] = {
    ...targetRec,
    alliances: has ? targetRec.alliances.filter((x) => x !== code) : Array.from(new Set([...targetRec.alliances, code])),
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
  const att = cleanAttachmentInput(payload);
  const budgets: GovernmentBudget[] = [...(snap.world.budgets || [])];
  const existingIdx = payload.reviseBudgetId ? budgets.findIndex((b) => b.id === payload.reviseBudgetId && b.status === 'rejected') : -1;
  if (existingIdx >= 0) {
    budgets[existingIdx] = {
      ...budgets[existingIdx],
      title: payload.title || budgets[existingIdx].title,
      summary: payload.summary || budgets[existingIdx].summary,
      taxRatePct: payload.taxRatePct ?? budgets[existingIdx].taxRatePct ?? 20,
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
      title: (payload.title || `Orçamento do Mandato · Ciclo ${snap.world.cycle}`).slice(0, 120),
      summary: (payload.summary || 'Diretrizes fiscais, salários públicos e repasses às estatais.').slice(0, 500),
      taxRatePct: payload.taxRatePct ?? 20,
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
  for (const s of w.lordsSeats || []) addPay(s.userId, salMap.lords || 0, 'Câmara dos Lordes');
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

  for (const [uid, info] of payouts.entries()) {
    const idx = nextCitizens.findIndex((c) => c.userId === uid);
    if (idx === -1) continue;
    const cit = nextCitizens[idx];
    nextCitizens[idx] = { ...cit, balanceGBP: cit.balanceGBP + info.amount };
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', uid), {
      balanceGBP: cit.balanceGBP + info.amount,
      updatedAt: firestoreMod.serverTimestamp(),
    });
    txList.unshift({
      id: genId('tx'),
      fromId: 'treasury',
      fromName: 'Tesouro do Reino Unido',
      toId: uid,
      toName: cit.politicalName,
      amountGBP: info.amount,
      category: 'salary',
      description: `Folha Orçamentária (${info.label})`,
      claimed: true,
      createdAt: Date.now(),
    });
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
  const nextTreasury = w.treasuryBalance - totalSpent;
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
    body: `${me.politicalName} (Tesouro de Sua Majestade) liquidou £${totalSpent.toLocaleString('pt-BR')} em salários de agentes públicos e repasses às empresas estatais.`,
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
  role: 'reitor' | 'professor' | 'remover',
  salaryGBP = 0
): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const rawList = await getExtrasArray<Company>('companies');
  const list = ensurePublicUniversitiesInList(rawList);
  const idx = list.findIndex((c) => c.id === compId && c.sector === 'education');
  if (idx === -1) throw new Error('Universidade não encontrada.');
  const comp = list[idx];

  if (role === 'reitor') {
    if (!canAppointUniversityRector(comp, snap.world, me)) {
      throw new Error('Sem autorização para nomear o(a) Reitor(a) / Vice-Chanceler desta universidade.');
    }
    const target = snap.citizens?.find((c) => c.userId === targetUserId && !c.isRoyalty);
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
  const feePaid = Math.max(0, Math.round(rawFeeGBP || 0));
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
    throw new Error(`Saldo insuficiente (£${feePaid}) para pagar a taxa do Cartório Público.`);
  }
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const nextBalance = me.balanceGBP - feePaid;
  const nextTreasury = (snap.world.treasuryBalance || 0) + feePaid;
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    balanceGBP: nextBalance,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { treasuryBalance: nextTreasury, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  const txList = await getExtrasArray<BankTransaction>('transactions');
  const tx: BankTransaction = {
    id: genId('tx'),
    fromId: me.userId,
    fromName: me.politicalName,
    toId: 'treasury',
    toName: 'Cartório Público · Tesouro do Reino Unido',
    amountGBP: feePaid,
    category: 'tax',
    description: description.slice(0, 140),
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
  if (me.isRoyalty || snap.world.pmUserId !== me.userId) {
    throw new Error('Somente o(a) Primeiro-Ministro(a) eleito(a) pode nomear ou exonerar o(a) responsável e funcionários do Cartório Público.');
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
    throw new Error('Somente o(a) Responsável pelo Cartório Público (ou o Administrador enquanto vago) pode configurar as taxas cartoriais.');
  }
  const nextFees = getNotaryFees({ ...getNotaryFees(snap.world.notaryFees), ...feesPatch });
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'mundo_estado', 'reino_unido'),
    { notaryFees: nextFees, updatedAt: firestoreMod.serverTimestamp() },
    { merge: true }
  );
  return buildUpdatedSnapshot({ world: { ...snap.world, notaryFees: nextFees } });
}

export async function fsRegisterBirthCertificate(payload: {
  childUserId: string;
  parent1UserId: string;
  parent1Type: 'biologico' | 'adotivo';
  parent2UserId?: string;
  parent2Type?: 'biologico' | 'adotivo';
  inheritedSurname?: string;
  parent1NewSurname?: string;
  parent2NewSurname?: string;
}): Promise<GameSnapshot> {
  const { snap, me } = requireSnapshotAndMe();
  const citizens = snap.citizens || [];
  const child = citizens.find((c) => c.userId === payload.childUserId);
  const parent1 = citizens.find((c) => c.userId === payload.parent1UserId);
  const parent2 = payload.parent2UserId ? citizens.find((c) => c.userId === payload.parent2UserId) : undefined;

  if (!child) throw new Error('Selecione um(a) cidadão(ã) válido(a) para o campo Filho(a).');
  if (!parent1) throw new Error('Selecione ao menos um(a) responsável/genitor(a).');
  if (child.userId === parent1.userId || (parent2 && (child.userId === parent2.userId || parent1.userId === parent2.userId))) {
    throw new Error('Filho(a) e responsáveis devem ser cidadãos distintos.');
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
  const inheritedSurname =
    (payload.inheritedSurname || '').trim().slice(0, 40) ||
    child.familySurname ||
    p1Surname ||
    p2Surname ||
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

  const parentEntries: Array<{ cit: Citizen; type: 'biologico' | 'adotivo'; surname: string }> = [
    { cit: parent1, type: payload.parent1Type, surname: p1Surname },
    ...(parent2 ? [{ cit: parent2, type: payload.parent2Type || 'biologico', surname: p2Surname }] : []),
  ];

  // Update bidirectional familyLinks between child and parents + sibling auto-links
  let nextChildLinks = [...(child.familyLinks || [])];
  const updatedParentLinksMap = new Map<string, Citizen['familyLinks']>();
  const siblingUpdates = new Map<string, Citizen['familyLinks']>();

  for (const entry of parentEntries) {
    const pCit = entry.cit;
    nextChildLinks = nextChildLinks.filter(
      (l) => !(l.relation === 'pai_mae' && l.targetUserId === pCit.userId)
    );
    nextChildLinks.unshift({
      id: genId('fam'),
      type: entry.type,
      relation: 'pai_mae',
      targetUserId: pCit.userId,
      targetName: pCit.politicalName,
      adoptedSurname: inheritedSurname || undefined,
      createdAt: now,
    });

    const pLinks = (pCit.familyLinks || []).filter(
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
    updatedParentLinksMap.set(pCit.userId, pLinks);

    // Auto-link other children of this parent as siblings
    const otherChildrenIds = (pCit.familyLinks || [])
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

  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', child.userId), {
    familyLinks: nextChildLinks,
    familySurname: inheritedSurname,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  for (const entry of parentEntries) {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', entry.cit.userId), {
      familyLinks: updatedParentLinksMap.get(entry.cit.userId) || [],
      familySurname: entry.surname,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  }
  for (const [sibId, sibLinks] of siblingUpdates.entries()) {
    await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', sibId), {
      familyLinks: sibLinks,
      updatedAt: firestoreMod.serverTimestamp(),
    });
  }

  const certCopy = buildIntelligentBirthCertificateCopy({
    childName: child.politicalName,
    childGender: child.gender,
    childSurname: inheritedSurname,
    childUserId: child.userId,
    childCreatedAt: child.createdAt,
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
  const newDoc: NotaryDocument = {
    id: genId('not'),
    protocol: `RU-NASC-${String(docsList.length + 1).padStart(4, '0')}`,
    type: 'nascimento',
    title: certCopy.title,
    parties: certCopy.parties,
    body: certCopy.body,
    involvedUserIds,
    feePaidGBP: chargeRes.feePaid,
    birthDetails: {
      childUserId: child.userId,
      childName: child.politicalName,
      childGender: normalizeGender(child.gender),
      inheritedSurname: inheritedSurname || undefined,
      parents: parentRecords,
    },
    authorId: me.userId,
    authorName: auth.isAdminFallback
      ? `${me.politicalName} (Administração · Cartório)`
      : auth.isStaff
      ? `${me.politicalName} (Tabelião Público)`
      : me.politicalName,
    createdAt: now,
  };
  const nextNotaryDocs = [newDoc, ...docsList];
  await setExtrasArray('notaryDocs', nextNotaryDocs);

  const nextCitizens = chargeRes.nextCitizens.map((c) => {
    if (c.userId === child.userId) {
      return { ...c, familyLinks: nextChildLinks, familySurname: inheritedSurname };
    }
    if (c.userId === parent1.userId) {
      return {
        ...c,
        familyLinks: updatedParentLinksMap.get(parent1.userId) || [],
        familySurname: p1Surname,
      };
    }
    if (parent2 && c.userId === parent2.userId) {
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
    type: 'certidao',
    title: `Registro de Sobrenome Familiar: ${surname}`,
    parties: me.politicalName,
    body: `${me.politicalName} registrou o sobrenome familiar "${surname}" no Cartório Público do Reino Unido.`,
    involvedUserIds: [me.userId],
    feePaidGBP: chargeRes.feePaid,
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
      type: 'casamento',
      title: `Certidão de Casamento Civil: ${partner.politicalName} & ${me.politicalName}`,
      parties: `${partner.politicalName} & ${me.politicalName}`,
      body: `Casamento civil igualitário registrado no Cartório Público do Reino Unido.`,
      involvedUserIds: [me.userId, partner.userId],
      feePaidGBP: chargeRes.feePaid,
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
  if (me.maritalStatus !== 'casado' || !me.spouseId) throw new Error('Você não possui casamento ativo.');
  const fees = getNotaryFees(snap.world.notaryFees);
  const partnerId = me.spouseId;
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
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', partnerId), {
    maritalStatus: 'divorciado',
    spouseId: null,
    spouseName: null,
    updatedAt: firestoreMod.serverTimestamp(),
  }).catch(() => {});

  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const item: NotaryDocument = {
    id: genId('not'),
    protocol: `RU-CART-${String(docsList.length + 1).padStart(4, '0')}`,
    type: 'divorcio',
    title: `Averbação de Divórcio: ${me.politicalName} & ${partnerName}`,
    parties: `${me.politicalName} & ${partnerName}`,
    body: `Dissolução do vínculo matrimonial averbada no Cartório Público do Reino Unido.`,
    involvedUserIds: [me.userId, partnerId],
    feePaidGBP: chargeRes.feePaid,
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
      c.userId === me.userId ? updatedMe : c.userId === partnerId ? { ...c, maritalStatus: 'divorciado', spouseId: null, spouseName: null } : c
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
  const target = snap.citizens?.find((c) => c.userId === targetUserId);
  if (!target || target.userId === me.userId) throw new Error('Cidadão inválido para filiação.');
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

  // Auto-link siblings when parent registers multiple children
  const parentUser = role === 'filho' ? me : target;
  const childUser = role === 'filho' ? target : me;
  const childLinks = role === 'filho' ? targetLinks : myLinks;
  const otherChildrenIds = (parentUser.familyLinks || [])
    .filter((l) => l.relation === 'filho' && l.targetUserId !== childUser.userId)
    .map((l) => l.targetUserId);

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const extraSiblingUpdates = new Map<string, Citizen['familyLinks']>();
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

  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', me.userId), {
    familyLinks: myLinks,
    familySurname: mySurname,
    updatedAt: firestoreMod.serverTimestamp(),
  });
  await firestoreMod.updateDoc(firestoreMod.doc(db, 'jogadores', target.userId), {
    familyLinks: targetLinks,
    familySurname: targetSurname,
    updatedAt: firestoreMod.serverTimestamp(),
  });

  const docsList = await getExtrasArray<NotaryDocument>('notaryDocs');
  const item: NotaryDocument = {
    id: genId('not'),
    protocol: `RU-CART-${String(docsList.length + 1).padStart(4, '0')}`,
    type: 'filiacao',
    title: `Registro de Filiação (${type}): ${me.politicalName} & ${target.politicalName}`,
    parties: `${me.politicalName} · ${target.politicalName}`,
    body: `Vínculo de filiação ${type} registrado no Cartório Público do Reino Unido.`,
    involvedUserIds: [me.userId, target.userId],
    feePaidGBP: chargeRes.feePaid,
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
        : c.userId === target.userId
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
      type: 'irmandade',
      title: `Certidão de Irmandade: ${sib.politicalName} & ${me.politicalName}`,
      parties: `${sib.politicalName} & ${me.politicalName}`,
      body: `Vínculo civil de irmandade reconhecido no Cartório Público do Reino Unido.`,
      involvedUserIds: [me.userId, sib.userId],
      feePaidGBP: chargeRes.feePaid,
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
  if (me.isRoyalty || !isAuditOfficeMember(snap.world, me.userId)) {
    throw new Error('Apenas Auditores do Tribunal de Contas Nacional emitem relatórios de auditoria.');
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
  if (me.isRoyalty || !isAuditOfficeMember(snap.world, me.userId)) {
    throw new Error('Apenas Auditores do Tribunal de Contas Nacional emitem parecer sobre o Orçamento.');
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
  });
}

