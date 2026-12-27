import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { Citizen } from '../types/game';
import {
  isValidProfileImageUrl,
  recoverBrowserProfileMedia,
  saveBrowserProfileMediaBackup,
} from '../utils/profileMedia';
import { docToCitizen, registerResolvedPlayerDocId, writeStoredPlayerUid } from './firestoreSync';

export const WILLIAM_WINDSOR_EMAIL = 'joaovictortav947@gmail.com';
export const RODRIGO_WINDSOR_EMAIL = 'lpsoares290830@gmail.com';
export const ROYAL_ADMIN_EMAIL = 'ruthzinha2002@gmail.com';

export interface RecoveryResult {
  citizen: Citizen;
  isNew: boolean;
  isRoyalty: boolean;
}

export function normalizePlayerEmail(val: unknown): string {
  return String(val || '').trim().toLowerCase();
}

export function extractAllEmailsFromDoc(data: Record<string, unknown>): string[] {
  const rawFields = [
    data.email,
    data.Email,
    data['e-mail'],
    data.realEmail,
    data.userEmail,
    data.emailAddress,
    data.mail,
  ];
  const emails: string[] = [];
  for (const field of rawFields) {
    const norm = normalizePlayerEmail(field);
    if (norm && norm.includes('@') && !emails.includes(norm)) {
      emails.push(norm);
    }
  }
  return emails;
}

function normalizeHandleKey(val: unknown): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '');
}

function extractBalance(data: Record<string, unknown>): number {
  const candidates = [data.balanceGBP, data.balance, data.dinheiro, data.saldo];
  let best = 0;
  let found = false;
  for (const val of candidates) {
    if (typeof val === 'number' && !Number.isNaN(val)) {
      if (!found || val > best) {
        best = val;
        found = true;
      }
    } else if (typeof val === 'string' && val.trim() !== '') {
      const n = Number(val);
      if (!Number.isNaN(n) && (!found || n > best)) {
        best = n;
        found = true;
      }
    }
  }
  return found ? best : 0;
}

function isCamilaOrAdminDoc(data: Record<string, unknown>, cleanEmail: string, isAdminUser: boolean): boolean {
  const docEmails = extractAllEmailsFromDoc(data);
  const politicalName = String(data.politicalName || data.nome || data.Nome || data.name || '').toLowerCase();
  const royalRole = String(data.royalHouseRole || '').toLowerCase();
  const royalTitle = String(data.royalTitle || '').toLowerCase();
  const isRoyalty = data.isRoyalty === true || data.isRoyalty === 'true';

  if (cleanEmail && docEmails.includes(cleanEmail)) return true;
  if (politicalName.includes('camila windsor')) return true;
  if (isAdminUser) {
    return (
      isRoyalty ||
      politicalName.includes('camila') ||
      royalRole.includes('monarca') ||
      royalTitle.includes('majestade')
    );
  }
  return false;
}

function isWilliamWindsorDoc(data: Record<string, unknown>, docId: string, cleanEmail: string): boolean {
  const docEmails = extractAllEmailsFromDoc(data);
  const handle = normalizeHandleKey(data.handle);
  const politicalName = String(
    data.politicalName || data.nome || data.Nome || data.name || data.Name || data.displayName || ''
  )
    .trim()
    .toLowerCase();
  if (docEmails.includes(WILLIAM_WINDSOR_EMAIL) || (cleanEmail === WILLIAM_WINDSOR_EMAIL && docEmails.includes(cleanEmail))) {
    return true;
  }
  if (handle === 'williamwindsor' || handle === 'william_windsor') return true;
  if (politicalName.includes('william windsor')) return true;
  if (docId.toLowerCase().includes('williamwindsor')) return true;
  return false;
}

function isRodrigoWindsorDoc(data: Record<string, unknown>, docId: string, cleanEmail: string): boolean {
  const docEmails = extractAllEmailsFromDoc(data);
  const handle = normalizeHandleKey(data.handle);
  const politicalName = String(
    data.politicalName || data.nome || data.Nome || data.name || data.Name || data.displayName || ''
  )
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (docEmails.includes(RODRIGO_WINDSOR_EMAIL) || (cleanEmail === RODRIGO_WINDSOR_EMAIL && docEmails.includes(cleanEmail))) {
    return true;
  }
  if (handle === 'rodrigowindsor' || handle === 'rodrigo_windsor' || handle.includes('rodrigowindsor')) return true;
  if (politicalName.includes('rodrigo windsor')) return true;
  if (docId.toLowerCase().includes('rodrigowindsor')) return true;
  return false;
}

function mergeNonDestructiveArrays(primaryArr: unknown, fallbackArr: unknown): unknown[] {
  const a = Array.isArray(primaryArr) ? primaryArr : [];
  const b = Array.isArray(fallbackArr) ? fallbackArr : [];
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  const result = [...a];
  for (const item of b) {
    if (typeof item === 'string' || typeof item === 'number') {
      if (!result.includes(item)) result.push(item);
    } else if (item && typeof item === 'object') {
      const id = (item as Record<string, unknown>).id || (item as Record<string, unknown>).userId || (item as Record<string, unknown>).bankId;
      if (id && !result.some((r) => r && typeof r === 'object' && (((r as Record<string, unknown>).id === id) || ((r as Record<string, unknown>).userId === id) || ((r as Record<string, unknown>).bankId === id)))) {
        result.push(item);
      }
    }
  }
  return result;
}

function mergeStringField(primaryVal: unknown, fallbackVal: unknown): string {
  const p = typeof primaryVal === 'string' ? primaryVal.trim() : '';
  const f = typeof fallbackVal === 'string' ? fallbackVal.trim() : '';
  return p || f;
}

function isWilliamIdentityMatch(name?: unknown, handle?: unknown, id?: unknown): boolean {
  const n = String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const h = normalizeHandleKey(handle);
  const idLower = String(id || '').trim().toLowerCase();
  if (h === 'williamwindsor' || h === 'william_windsor' || h.includes('williamwindsor')) return true;
  if (n.includes('william windsor')) return true;
  if (idLower.includes('williamwindsor')) return true;
  return false;
}

function toSafeMillis(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  if (val && typeof val === 'object' && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    try {
      const ms = (val as { toMillis: () => number }).toMillis();
      if (Number.isFinite(ms) && ms > 0) return ms;
    } catch {
      // ignore
    }
  }
  return 0;
}

/**
 * Reconstrói de forma não-destrutiva o documento `jogadores/{originalUserId}` de William Windsor
 * a partir de vestígios preservados em `posts`, `extras` (`propertyRentals`, `notaryDocs`, `companies`,
 * `bar_exams`), `leis` e `candidatos`, caso o documento original tenha sumido de `jogadores`/`citizens`.
 */
async function reconstructSpecialPlayerFromArchive(
  target: 'william' | 'rodrigo',
  authUid?: string
): Promise<Citizen | null> {
  const isTargetWilliam = target === 'william';
  const targetEmail = isTargetWilliam ? WILLIAM_WINDSOR_EMAIL : RODRIGO_WINDSOR_EMAIL;
  const targetName = isTargetWilliam ? 'William Windsor' : 'Rodrigo Windsor';
  const targetHandle = isTargetWilliam ? 'williamwindsor' : 'rodrigowindsor';
  const targetFirstName = isTargetWilliam ? 'william' : 'rodrigo';
  const matchesTarget = (name?: unknown, handle?: unknown, id?: unknown) =>
    isTargetWilliam
      ? isWilliamIdentityMatch(name, handle, id)
      : isRodrigoIdentityMatch(name, handle, id);

  try {
    const [postsSnap, extrasSnap, billsSnap, candsSnap] = await Promise.all([
      getDocs(collection(db, 'posts')).catch(() => null),
      getDocs(collection(db, 'extras')).catch(() => null),
      getDocs(collection(db, 'leis')).catch(() => null),
      getDocs(collection(db, 'candidatos')).catch(() => null),
    ]);

    type Evidence = {
      userId: string;
      politicalName: string;
      handle: string;
      avatarUrl: string;
      party: string;
      nation: Citizen['nation'];
      constituency: string;
      ukIdNumber: string;
      ownedProperties: string[];
      approvedBar: boolean;
      barApprovedAt?: number;
      earliestCreatedAt: number;
      priority: number;
    };

    const byId = new Map<string, Evidence>();
    const ensure = (rawId: string, priorityBoost: number): Evidence => {
      const id = rawId.trim();
      const existing = byId.get(id);
      if (existing) {
        existing.priority += priorityBoost;
        return existing;
      }
      const created: Evidence = {
        userId: id,
        politicalName: targetName,
        handle: targetHandle,
        avatarUrl: '',
        party: 'IND',
        nation: 'england',
        constituency: 'Westminster & Londres',
        ukIdNumber: '',
        ownedProperties: [],
        approvedBar: false,
        earliestCreatedAt: 0,
        priority: priorityBoost,
      };
      byId.set(id, created);
      return created;
    };

    const considerTime = (ev: Evidence, ms: number) => {
      if (ms > 0 && (ev.earliestCreatedAt === 0 || ms < ev.earliestCreatedAt)) {
        ev.earliestCreatedAt = ms;
      }
    };

    // 1. Imóveis anunciados em extras/propertyRentals (maior prioridade)
    const rentalDoc = extrasSnap?.docs.find((d) => d.id === 'propertyRentals');
    const rentalItems = rentalDoc ? (rentalDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(rentalItems)) {
      for (const raw of rentalItems) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const ownerId = String(item.ownerId || '').trim();
        const ownerName = String(item.ownerName || '').trim();
        if (!ownerId || !matchesTarget(ownerName, '', ownerId)) continue;
        const ev = ensure(ownerId, 200);
        if (ownerName) ev.politicalName = ownerName;
        const propId = String(item.propertyId || '').trim();
        if (propId && !ev.ownedProperties.includes(propId)) {
          ev.ownedProperties.push(propId);
        }
        considerTime(ev, toSafeMillis(item.createdAtMs ?? item.createdAt));
      }
    }

    // 2. Publicações na Rede Britânia (preserva foto, handle, partido e nome originais)
    if (postsSnap) {
      for (const d of postsSnap.docs) {
        const p = d.data() as Record<string, unknown>;
        const aid = String(p.authorId || '').trim();
        if (!aid) continue;
        if (
          !matchesTarget(p.authorName, p.authorHandle, aid) &&
          !byId.has(aid)
        ) {
          continue;
        }
        const ev = ensure(aid, 100);
        const pName = String(p.authorName || '').trim();
        if (pName && pName.toLowerCase().includes(targetFirstName)) ev.politicalName = pName;
        const pHandle = String(p.authorHandle || '').trim();
        if (pHandle) ev.handle = pHandle;
        const pAvatar = String(p.authorAvatarUrl || p.authorAvatar || '').trim();
        if (!ev.avatarUrl && isValidProfileImageUrl(pAvatar)) ev.avatarUrl = pAvatar;
        const pParty = String(p.authorParty || '').trim();
        if (pParty && pParty !== 'IND' && ev.party === 'IND') ev.party = pParty;
        considerTime(ev, toSafeMillis(p.createdAtMs ?? p.createdAt));
      }
    }

    // 3. Empresas
    const compDoc = extrasSnap?.docs.find((d) => d.id === 'companies');
    const compItems = compDoc ? (compDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(compItems)) {
      for (const raw of compItems) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const oid = String(item.ownerId || '').trim();
        const oName = String(item.ownerName || '').trim();
        if (oid && (matchesTarget(oName, '', oid) || byId.has(oid))) {
          const ev = ensure(oid, 60);
          if (oName && oName.toLowerCase().includes(targetFirstName)) ev.politicalName = oName;
          considerTime(ev, toSafeMillis(item.createdAtMs ?? item.createdAt));
        }
      }
    }

    // 4. Documentos oficiais do Cartório (resgata ukIdNumber e nome)
    const notaryDoc = extrasSnap?.docs.find((d) => d.id === 'notaryDocs');
    const notaryItems = notaryDoc ? (notaryDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(notaryItems)) {
      for (const raw of notaryItems) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const hid = String(item.holderUserId || '').trim();
        const parties = String(item.parties || '').trim();
        const title = String(item.title || '').trim();
        const docType = String(item.type || '').trim();
        const matches =
          (hid && byId.has(hid)) ||
          matchesTarget(parties, '', hid) ||
          matchesTarget(title, '', '');
        if (!matches) continue;
        const targetId = hid || (byId.size > 0 ? Array.from(byId.keys())[0] : '');
        if (!targetId) continue;
        const ev = ensure(targetId, 40);
        if (docType === 'identidade_eleitoral') {
          const code = String(item.crownNumber || item.protocol || '').trim();
          if (code && !ev.ukIdNumber) ev.ukIdNumber = code;
        }
        considerTime(ev, toSafeMillis(item.createdAt));
      }
    }

    // 5. Exame da Ordem dos Advogados
    const barDoc = extrasSnap?.docs.find((d) => d.id === 'bar_exams');
    const barItems = barDoc ? (barDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(barItems)) {
      for (const raw of barItems) {
        if (!raw || typeof raw !== 'object') continue;
        const ex = raw as { attempts?: unknown[] };
        for (const attRaw of ex.attempts || []) {
          if (!attRaw || typeof attRaw !== 'object') continue;
          const att = attRaw as Record<string, unknown>;
          const uid = String(att.userId || '').trim();
          const uname = String(att.userName || '').trim();
          if (uid && (byId.has(uid) || matchesTarget(uname, '', uid))) {
            const ev = ensure(uid, 20);
            if (att.passed === true) {
              ev.approvedBar = true;
              const subAt = toSafeMillis(att.submittedAt);
              if (subAt > 0 && (!ev.barApprovedAt || subAt < ev.barApprovedAt)) {
                ev.barApprovedAt = subAt;
              }
            }
          }
        }
      }
    }

    // 6. Projetos de Lei
    if (billsSnap) {
      for (const d of billsSnap.docs) {
        const b = d.data() as Record<string, unknown>;
        const aid = String(b.authorId || '').trim();
        if (aid && (byId.has(aid) || matchesTarget(b.authorName, '', aid))) {
          const ev = ensure(aid, 30);
          const bParty = String(b.authorParty || '').trim();
          if (bParty && bParty !== 'IND' && ev.party === 'IND') ev.party = bParty;
          considerTime(ev, toSafeMillis(b.createdAtMs ?? b.createdAt));
        }
      }
    }

    // 7. Candidaturas
    if (candsSnap) {
      for (const d of candsSnap.docs) {
        const c = d.data() as Record<string, unknown>;
        const uid = String(c.userId || '').trim();
        if (uid && (byId.has(uid) || matchesTarget(c.politicalName, '', uid))) {
          const ev = ensure(uid, 30);
          const cParty = String(c.party || '').trim();
          if (cParty && cParty !== 'IND' && ev.party === 'IND') ev.party = cParty;
          const nat = String(c.nation || '').trim();
          if (['england', 'scotland', 'wales', 'northern_ireland'].includes(nat)) {
            ev.nation = nat as Citizen['nation'];
          }
          const cons = String(c.constituency || '').trim();
          if (cons) ev.constituency = cons;
          considerTime(ev, toSafeMillis(c.createdAt));
        }
      }
    }

    if (byId.size === 0) return null;

    const ranked = Array.from(byId.values()).sort((a, b) => {
      if (b.ownedProperties.length !== a.ownedProperties.length) {
        return b.ownedProperties.length - a.ownedProperties.length;
      }
      if (b.priority !== a.priority) return b.priority - a.priority;
      return (a.earliestCreatedAt || 0) - (b.earliestCreatedAt || 0);
    });
    const best = ranked[0];

    // Mescla propriedades/foto/ukIdNumber/approvedBar de eventuais outros registros do mesmo nome
    for (const extra of ranked.slice(1)) {
      for (const pid of extra.ownedProperties) {
        if (!best.ownedProperties.includes(pid)) best.ownedProperties.push(pid);
      }
      if (!best.avatarUrl && extra.avatarUrl) best.avatarUrl = extra.avatarUrl;
      if (!best.ukIdNumber && extra.ukIdNumber) best.ukIdNumber = extra.ukIdNumber;
      if (!best.approvedBar && extra.approvedBar) {
        best.approvedBar = true;
        best.barApprovedAt = extra.barApprovedAt;
      }
      if (extra.earliestCreatedAt > 0 && (best.earliestCreatedAt === 0 || extra.earliestCreatedAt < best.earliestCreatedAt)) {
        best.earliestCreatedAt = extra.earliestCreatedAt;
      }
    }

    const createdMs = best.earliestCreatedAt || Date.now();
    const restoredPayload: Record<string, unknown> = {
      userId: best.userId,
      ...(authUid ? { uid: authUid } : {}),
      email: targetEmail,
      politicalName: best.politicalName || targetName,
      handle: best.handle || targetHandle,
      party: best.party || 'IND',
      nation: best.nation || 'england',
      constituency: best.constituency || 'Westminster & Londres',
      originalNation: best.nation || 'england',
      originalConstituency: best.constituency || 'Westminster & Londres',
      avatar: 'user',
      ...(best.avatarUrl ? { avatarUrl: best.avatarUrl } : {}),
      ...(best.ukIdNumber ? { ukIdNumber: best.ukIdNumber } : {}),
      ownedProperties: best.ownedProperties,
      approvedBar: best.approvedBar,
      ...(best.barApprovedAt ? { barApprovedAt: best.barApprovedAt } : {}),
      balanceGBP: 1500,
      savingsGBP: 0,
      creditScore: 700,
      isRoyalty: false,
      approvalStatus: 'approved',
      status: 'aprovado',
      aprovado: true,
      suspended: false,
      suspenso: false,
      roleBadge: 'Cidadão Eleitor',
      createdAtMs: createdMs,
      createdAt: serverTimestamp(),
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'jogadores', best.userId), restoredPayload, { merge: true });
    registerResolvedPlayerDocId(best.userId, best.userId);
    return docToCitizen(best.userId, restoredPayload);
  } catch (err) {
    console.warn(`Erro ao reconstruir conta de ${targetName} pelo acervo:`, err);
    return null;
  }
}

/**
 * Rotina automática e não-destrutiva de migração, reconexão de e-mail e prevenção de duplicatas:
 * 1. Normaliza sempre o e-mail (`trim().toLowerCase()`).
 * 2. Varre TODAS as coleções (`jogadores`, `citizens` e `citizens_private`).
 * 3. Reconecta automaticamente a conta de William Windsor (`@williamwindsor`) ao e-mail `joaovictortav947@gmail.com`
 *    preservando seu `userId` original (para manter 100% das postagens, cargos e registros ativos).
 * 4. Consolida Camila Windsor (`ruthzinha2002@gmail.com`) mantendo o perfil mais antigo e com maior saldo.
 * 5. Para qualquer jogador, faz merge não-destrutivo de fotos (avatar/capa), bio, documentos e saldos sem apagar dados reais.
 */
export async function recoverAndDeduplicatePlayer(user: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}): Promise<Citizen | null> {
  const cleanEmail = normalizePlayerEmail(user.email);
  if (!cleanEmail) return null;

  const isAdminEmail = cleanEmail === ROYAL_ADMIN_EMAIL;
  const isWilliamEmail = cleanEmail === WILLIAM_WINDSOR_EMAIL;
  const isRodrigoEmail = cleanEmail === RODRIGO_WINDSOR_EMAIL;
  const isSpecialHistoryEmail = isWilliamEmail || isRodrigoEmail;

  let snap;
  try {
    snap = await getDocs(collection(db, 'jogadores'));
  } catch (err) {
    console.warn('Erro ao consultar jogadores no Firestore:', err);
    return null;
  }

  const [legacyCitizensSnap, privateCitizensSnap, postsSnap, extrasRentalsSnap] = await Promise.all([
    getDocs(collection(db, 'citizens')).catch(() => null),
    getDocs(collection(db, 'citizens_private')).catch(() => null),
    isSpecialHistoryEmail ? getDocs(collection(db, 'posts')).catch(() => null) : Promise.resolve(null),
    isSpecialHistoryEmail ? getDocs(collection(db, 'extras')).catch(() => null) : Promise.resolve(null),
  ]);

  const rentalsCountByOwner = new Map<string, number>();
  if (extrasRentalsSnap) {
    const rentalDoc = extrasRentalsSnap.docs.find((d) => d.id === 'propertyRentals');
    const items = rentalDoc ? (rentalDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(items)) {
      for (const item of items) {
        const oid = String((item as Record<string, unknown>)?.ownerId || '').trim();
        if (oid) rentalsCountByOwner.set(oid, (rentalsCountByOwner.get(oid) || 0) + 1);
      }
    }
  }

  // Mapeia userId encontrado em citizens_private para o e-mail normalizado
  const privateEmailUserIds = new Set<string>();
  if (privateCitizensSnap) {
    for (const d of privateCitizensSnap.docs) {
      const pData = d.data() as Record<string, unknown>;
      const pEmails = extractAllEmailsFromDoc(pData);
      if (pEmails.includes(cleanEmail)) {
        privateEmailUserIds.add(d.id);
        if (typeof pData.userId === 'string' && pData.userId) {
          privateEmailUserIds.add(pData.userId);
        }
      }
    }
  }

  // Conta postagens existentes por authorId para identificar com precisão o perfil original do William Windsor
  const postsCountByAuthor = new Map<string, number>();
  if (postsSnap) {
    for (const p of postsSnap.docs) {
      const authorId = String((p.data() as Record<string, unknown>).authorId || '').trim();
      if (authorId) {
        postsCountByAuthor.set(authorId, (postsCountByAuthor.get(authorId) || 0) + 1);
      }
    }
  }

  interface CandidateDoc {
    id: string;
    sourceCollection: 'jogadores' | 'citizens';
    data: Record<string, unknown>;
    citizen: Citizen;
    balance: number;
    score: number;
    createdAt: number;
    postsCount: number;
    isCamilaOrRoyalty: boolean;
    isWilliamProfile: boolean;
    isRodrigoProfile: boolean;
  }

  const emailMatchedDocs: CandidateDoc[] = [];
  const allCamilaDocs: CandidateDoc[] = [];
  const allWilliamDocs: CandidateDoc[] = [];
  const allRodrigoDocs: CandidateDoc[] = [];
  let uidDoc: CandidateDoc | null = null;

  const processSnapDocs = (
    docsList: typeof snap.docs,
    sourceCollection: 'jogadores' | 'citizens'
  ) => {
    for (const d of docsList) {
      const data = d.data() as Record<string, unknown>;
      const docEmails = extractAllEmailsFromDoc(data);
      const politicalName = String(
        data.politicalName || data.nome || data.Nome || data.name || data.Name || ''
      ).toLowerCase();
      const handle = normalizeHandleKey(data.handle);
      const royalRole = String(data.royalHouseRole || '').toLowerCase();
      const cit = docToCitizen(d.id, data);
      const balance = extractBalance(data);
      const postsCount = Math.max(
        postsCountByAuthor.get(d.id) || 0,
        postsCountByAuthor.get(cit.userId) || 0
      );

      const rentalsOwnedCount = Math.max(
        rentalsCountByOwner.get(d.id) || 0,
        rentalsCountByOwner.get(cit.userId) || 0
      );
      const exactWilliamName = politicalName.trim() === 'william windsor';
      const exactRodrigoName = politicalName.trim() === 'rodrigo windsor';

      let score = sourceCollection === 'jogadores' ? 5 : 0;
      if (cit.royalHouseRole === 'Monarca Soberano(a)' || royalRole.includes('monarca')) score += 100;
      if (cit.isRoyalty) score += 50;
      if (cit.isRoyalMember) score += 30;
      if (politicalName.includes('camila windsor')) score += 30;
      if (exactWilliamName || exactRodrigoName) score += 120;
      if (handle === 'williamwindsor' || handle === 'rodrigowindsor') score += 80;
      if (politicalName.includes('william windsor') || politicalName.includes('rodrigo windsor')) score += 50;
      if (rentalsOwnedCount > 0) score += 200 + rentalsOwnedCount * 40;
      if (postsCount > 0) score += 100 + Math.min(postsCount * 10, 50);
      if (cit.ukIdNumber && cit.ukIdNumber.trim()) score += 30;
      if (cit.ownedProperties && cit.ownedProperties.length > 0) score += 30 + cit.ownedProperties.length * 20;
      if (cit.ownedProperties && cit.ownedProperties.includes('prop_kensington')) score += 10;
      if (cit.approvedBar) score += 15;
      if ((cit.universityDiplomas || []).length > 0) score += 10;
      if ((cit.bankAccounts || []).length > 0) score += 10;
      if ((cit.familyLinks || []).length > 0) score += 10;
      if (isValidProfileImageUrl(cit.avatarUrl)) score += 12;
      if (isValidProfileImageUrl(cit.coverUrl)) score += 12;
      if (cit.bio && cit.bio.trim().length > 10 && !cit.bio.includes('Cidadão(ã) ativo(a)')) score += 8;

      const ts = cit.createdAt || (typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now());
      const isCamila = isCamilaOrAdminDoc(data, cleanEmail, isAdminEmail);
      const isWilliam = isWilliamWindsorDoc(data, d.id, cleanEmail);
      const isRodrigo = isRodrigoWindsorDoc(data, d.id, cleanEmail);

      const candidate: CandidateDoc = {
        id: d.id,
        sourceCollection,
        data,
        citizen: cit,
        balance,
        score,
        createdAt: ts,
        postsCount,
        isCamilaOrRoyalty: isCamila && (cit.isRoyalty || politicalName.includes('camila windsor')),
        isWilliamProfile: isWilliam,
        isRodrigoProfile: isRodrigo,
      };

      if (sourceCollection === 'jogadores' && (d.id === user.uid || data.userId === user.uid || data.uid === user.uid)) {
        uidDoc = candidate;
      }
      if (docEmails.includes(cleanEmail) || privateEmailUserIds.has(d.id) || privateEmailUserIds.has(cit.userId)) {
        emailMatchedDocs.push(candidate);
      }
      if (isCamila) {
        allCamilaDocs.push(candidate);
      }
      if (isWilliam) {
        allWilliamDocs.push(candidate);
      }
      if (isRodrigo) {
        allRodrigoDocs.push(candidate);
      }
    }
  };

  processSnapDocs(snap.docs, 'jogadores');
  if (legacyCitizensSnap) {
    processSnapDocs(legacyCitizensSnap.docs, 'citizens');
  }

  const userIsCamilaOrAdmin =
    isAdminEmail ||
    emailMatchedDocs.some((c) => c.isCamilaOrRoyalty) ||
    (user.displayName || '').toLowerCase().includes('camila windsor');

  const userIsWilliam =
    isWilliamEmail ||
    emailMatchedDocs.some((c) => c.isWilliamProfile);

  const userIsRodrigo =
    isRodrigoEmail ||
    emailMatchedDocs.some((c) => c.isRodrigoProfile);

  const rawCandidates = userIsCamilaOrAdmin
    ? [...allCamilaDocs]
    : userIsWilliam
    ? [...allWilliamDocs, ...emailMatchedDocs]
    : userIsRodrigo
    ? [...allRodrigoDocs, ...emailMatchedDocs]
    : [...emailMatchedDocs];

  // Deduplica lista de candidatas por (sourceCollection, id)
  const candidates: CandidateDoc[] = [];
  for (const cand of rawCandidates) {
    if (!candidates.some((x) => x.sourceCollection === cand.sourceCollection && x.id === cand.id)) {
      candidates.push(cand);
    }
  }

  if (uidDoc && !candidates.some((c) => c.id === uidDoc!.id && c.sourceCollection === 'jogadores')) {
    if (candidates.length > 0 && (userIsCamilaOrAdmin || userIsWilliam || userIsRodrigo)) {
      candidates.push(uidDoc);
    }
  }

  if (candidates.length === 0) {
    if (isWilliamEmail || isRodrigoEmail) {
      const reconstructed = await reconstructSpecialPlayerFromArchive(
        isWilliamEmail ? 'william' : 'rodrigo',
        user.uid
      );
      if (reconstructed) {
        writeStoredPlayerUid(reconstructed.userId);
        saveBrowserProfileMediaBackup(reconstructed);
        try {
          window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(reconstructed));
        } catch {
          // ignore
        }
        return reconstructed;
      }
    }
    return null;
  }

  // Ordena para eleger o perfil original mais completo:
  // - Para William/Rodrigo Windsor: prioriza quem tem posts/cargos e perfil mais antigo/rico.
  // - Para Camila / demais jogadores: prioriza maior saldo, createdAt mais antigo e maior riqueza de dados.
  candidates.sort((a, b) => {
    if ((userIsWilliam || userIsRodrigo) && !userIsCamilaOrAdmin) {
      if (b.postsCount !== a.postsCount) return b.postsCount - a.postsCount;
      if (b.score !== a.score) return b.score - a.score;
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      return b.balance - a.balance;
    }
    if (b.balance !== a.balance) return b.balance - a.balance;
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    return b.score - a.score;
  });

  const primary = candidates[0];
  const duplicates = candidates.slice(1);

  // Resgata avatarUrl e coverUrl não vazios dentre TODAS as candidatas, backup local do navegador e Firebase Auth
  let rescuedAvatarUrl =
    candidates.find((c) => isValidProfileImageUrl(c.citizen.avatarUrl))?.citizen.avatarUrl || '';
  let rescuedCoverUrl =
    candidates.find((c) => isValidProfileImageUrl(c.citizen.coverUrl))?.citizen.coverUrl || '';

  if (!rescuedAvatarUrl || !rescuedCoverUrl) {
    const browserRecovered = await recoverBrowserProfileMedia({
      userId: primary.citizen.userId,
      uid: user.uid,
      email: cleanEmail,
    }).catch(() => ({} as { avatarUrl?: string; coverUrl?: string }));
    if (!rescuedAvatarUrl && isValidProfileImageUrl(browserRecovered.avatarUrl)) {
      rescuedAvatarUrl = browserRecovered.avatarUrl;
    }
    if (!rescuedCoverUrl && isValidProfileImageUrl(browserRecovered.coverUrl)) {
      rescuedCoverUrl = browserRecovered.coverUrl;
    }
  }

  if (!rescuedAvatarUrl && isValidProfileImageUrl(user.photoURL)) {
    rescuedAvatarUrl = user.photoURL.trim();
  }

  // Merge não-destrutivo de campos importantes das duplicatas
  let mergedBio = primary.citizen.bio || '';
  let mergedSlogan = primary.citizen.slogan || '';
  let mergedUkId = primary.citizen.ukIdNumber || '';
  let mergedHandle = primary.citizen.handle || '';
  let mergedBalance = primary.balance;
  let mergedSavings = primary.citizen.savingsGBP || 0;
  let mergedApprovedBar = Boolean(primary.citizen.approvedBar);
  let mergedIsRoyalty = Boolean(primary.citizen.isRoyalty);
  let mergedIsRoyalMember = Boolean(primary.citizen.isRoyalMember);
  let mergedRoyalTitle = primary.citizen.royalTitle || '';
  let mergedRoyalHouseRole = primary.citizen.royalHouseRole || '';
  let mergedCourses = primary.citizen.coursesCompleted || [];
  let mergedDiplomas = primary.citizen.universityDiplomas || [];
  let mergedProps = primary.citizen.ownedProperties || [];
  let mergedFamilyLinks = primary.citizen.familyLinks || [];
  let mergedFollowing = primary.citizen.followingIds || [];
  let mergedBankAccounts = primary.citizen.bankAccounts || [];
  let earliestCreatedAt = primary.createdAt;

  for (const dup of duplicates) {
    mergedBio = mergeStringField(mergedBio, dup.citizen.bio);
    mergedSlogan = mergeStringField(mergedSlogan, dup.citizen.slogan);
    mergedUkId = mergeStringField(mergedUkId, dup.citizen.ukIdNumber);
    mergedHandle = mergeStringField(mergedHandle, dup.citizen.handle);
    if (dup.balance > mergedBalance) mergedBalance = dup.balance;
    if ((dup.citizen.savingsGBP || 0) > mergedSavings) mergedSavings = dup.citizen.savingsGBP || 0;
    mergedApprovedBar = mergedApprovedBar || Boolean(dup.citizen.approvedBar);
    mergedIsRoyalty = mergedIsRoyalty || Boolean(dup.citizen.isRoyalty);
    mergedIsRoyalMember = mergedIsRoyalMember || Boolean(dup.citizen.isRoyalMember);
    mergedRoyalTitle = mergeStringField(mergedRoyalTitle, dup.citizen.royalTitle);
    mergedRoyalHouseRole = mergeStringField(mergedRoyalHouseRole, dup.citizen.royalHouseRole);
    mergedCourses = mergeNonDestructiveArrays(mergedCourses, dup.citizen.coursesCompleted) as string[];
    mergedDiplomas = mergeNonDestructiveArrays(mergedDiplomas, dup.citizen.universityDiplomas) as NonNullable<Citizen['universityDiplomas']>;
    mergedProps = mergeNonDestructiveArrays(mergedProps, dup.citizen.ownedProperties) as string[];
    mergedFamilyLinks = mergeNonDestructiveArrays(mergedFamilyLinks, dup.citizen.familyLinks) as NonNullable<Citizen['familyLinks']>;
    mergedFollowing = mergeNonDestructiveArrays(mergedFollowing, dup.citizen.followingIds) as string[];
    mergedBankAccounts = mergeNonDestructiveArrays(mergedBankAccounts, dup.citizen.bankAccounts) as NonNullable<Citizen['bankAccounts']>;
    if (dup.createdAt && dup.createdAt < earliestCreatedAt) {
      earliestCreatedAt = dup.createdAt;
    }
  }

  // Preserva o userId ORIGINAL do perfil para manter 100% das postagens, cargos e registros ativos
  const preservedUserId = userIsCamilaOrAdmin ? user.uid : (primary.citizen.userId || primary.id);
  const canonicalDocId = userIsCamilaOrAdmin
    ? user.uid
    : primary.sourceCollection === 'jogadores'
    ? primary.id
    : preservedUserId;

  const migratedPayload: Record<string, unknown> = {
    ...primary.data,
    userId: preservedUserId,
    uid: user.uid,
    email: cleanEmail,
    ...(rescuedAvatarUrl ? { avatarUrl: rescuedAvatarUrl } : {}),
    ...(rescuedCoverUrl ? { coverUrl: rescuedCoverUrl } : {}),
    ...(mergedBio ? { bio: mergedBio } : {}),
    ...(mergedSlogan ? { slogan: mergedSlogan } : {}),
    ...(mergedUkId ? { ukIdNumber: mergedUkId } : {}),
    ...(mergedHandle ? { handle: mergedHandle } : {}),
    balanceGBP: mergedBalance > 0 ? mergedBalance : primary.citizen.balanceGBP,
    savingsGBP: mergedSavings,
    approvedBar: mergedApprovedBar,
    isRoyalty: userIsCamilaOrAdmin ? true : mergedIsRoyalty,
    isRoyalMember: userIsCamilaOrAdmin ? true : mergedIsRoyalMember,
    ...(mergedRoyalTitle ? { royalTitle: mergedRoyalTitle } : {}),
    ...(mergedRoyalHouseRole ? { royalHouseRole: mergedRoyalHouseRole } : {}),
    coursesCompleted: mergedCourses,
    universityDiplomas: mergedDiplomas,
    ownedProperties: mergedProps,
    familyLinks: mergedFamilyLinks,
    followingIds: mergedFollowing,
    bankAccounts: mergedBankAccounts,
    createdAt: primary.data.createdAt || serverTimestamp(),
    createdAtMs: earliestCreatedAt,
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  };

  if (userIsCamilaOrAdmin) {
    migratedPayload.approvalStatus = 'approved';
    migratedPayload.status = 'aprovado';
    migratedPayload.aprovado = true;
  } else if (userIsWilliam || userIsRodrigo) {
    migratedPayload.approvalStatus = 'approved';
    migratedPayload.status = 'aprovado';
    migratedPayload.aprovado = true;
    const suspensoAte = Number(primary.data.suspensoAte || 0);
    if ((primary.citizen.suspended || primary.citizen.suspenso) && suspensoAte <= Date.now()) {
      migratedPayload.suspended = false;
      migratedPayload.suspenso = false;
      migratedPayload.motivoSuspensao = '';
      migratedPayload.suspensoAte = 0;
      migratedPayload.suspensoDias = 0;
    }
  }

  let finalDocId = canonicalDocId;
  try {
    await setDoc(doc(db, 'jogadores', canonicalDocId), migratedPayload, { merge: true });
    finalDocId = canonicalDocId;
  } catch (migErr) {
    console.warn('Erro ao consolidar conta em canonicalDocId, tentando updateDoc:', migErr);
    if (primary.sourceCollection === 'jogadores') {
      try {
        await updateDoc(doc(db, 'jogadores', primary.id), {
          uid: user.uid,
          email: cleanEmail,
          ...(rescuedAvatarUrl ? { avatarUrl: rescuedAvatarUrl } : {}),
          ...(rescuedCoverUrl ? { coverUrl: rescuedCoverUrl } : {}),
          updatedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
        finalDocId = primary.id;
      } catch (upErr) {
        console.warn('Erro ao atualizar uid/email no doc original:', upErr);
      }
    }
  }

  // Blindagem definitiva: nunca excluir documentos de `jogadores` automaticamente.
  // Todos os registros existentes são preservados intactos; apenas mesclamos campos ausentes.

  if (userIsCamilaOrAdmin) {
    try {
      await setDoc(
        doc(db, 'mundo_estado', 'reino_unido'),
        {
          adminClaimed: true,
          adminUserId: finalDocId,
          adminUid: user.uid,
          adminEmail: cleanEmail,
          monarchName: `${primary.citizen.politicalName || 'Rainha Camila Windsor'} · Família Real do Reino Unido`,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (mundoErr) {
      console.warn('Erro ao vincular monarca em mundo_estado:', mundoErr);
    }

    try {
      await setDoc(
        doc(db, 'admins', user.uid),
        {
          userId: user.uid,
          email: cleanEmail,
          role: 'monarch_admin',
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch {
      // ignore
    }
  }

  const finalCitizen: Citizen = {
    ...primary.citizen,
    userId: preservedUserId,
    uid: user.uid,
    email: cleanEmail,
    avatarUrl: rescuedAvatarUrl || primary.citizen.avatarUrl || '',
    coverUrl: rescuedCoverUrl || primary.citizen.coverUrl || '',
    bio: mergedBio || primary.citizen.bio || '',
    slogan: mergedSlogan || primary.citizen.slogan || '',
    ukIdNumber: mergedUkId || primary.citizen.ukIdNumber || '',
    handle: mergedHandle || primary.citizen.handle,
    balanceGBP: mergedBalance > 0 ? mergedBalance : primary.citizen.balanceGBP,
    savingsGBP: mergedSavings,
    approvedBar: mergedApprovedBar,
    isRoyalty: userIsCamilaOrAdmin ? true : mergedIsRoyalty,
    isRoyalMember: userIsCamilaOrAdmin ? true : mergedIsRoyalMember,
    royalTitle: mergedRoyalTitle,
    royalHouseRole: mergedRoyalHouseRole,
    coursesCompleted: mergedCourses,
    universityDiplomas: mergedDiplomas,
    ownedProperties: mergedProps,
    familyLinks: mergedFamilyLinks,
    followingIds: mergedFollowing,
    bankAccounts: mergedBankAccounts,
    createdAt: earliestCreatedAt,
    ...(userIsCamilaOrAdmin
      ? {
          isRoyalty: true,
          isRoyalMember: true,
          approvalStatus: 'approved' as const,
        }
      : {}),
  };

  registerResolvedPlayerDocId(finalCitizen.userId, finalDocId);
  writeStoredPlayerUid(finalCitizen.userId);
  saveBrowserProfileMediaBackup(finalCitizen);
  try {
    window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(finalCitizen));
  } catch {
    // ignore storage restriction
  }
  return finalCitizen;
}

export interface MissingPlayersRecoveryResult {
  healedCount: number;
  reconstructedNames: string[];
}

function normalizeNameKey(val: unknown): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isRealPlayerId(rawId: unknown, fictionalIds?: Set<string>): boolean {
  const id = String(rawId || '').trim();
  if (!id || id.length < 3) return false;
  if (fictionalIds?.has(id)) return false;
  const lower = id.toLowerCase();
  if (
    lower.startsWith('fic_') ||
    lower.startsWith('fictional') ||
    lower.startsWith('official_') ||
    lower.startsWith('npc_') ||
    lower.startsWith('bot_')
  ) {
    return false;
  }
  const blockedIds = new Set([
    'system',
    'sistema',
    'treasury',
    'tesouro',
    'monarch',
    'monarca',
    'admin',
    'administrador',
    'bot',
    'npc',
    'royal_system',
    'reino_unido',
    'crown',
    'coroa',
    'palace',
    'palacio',
    'anonymous',
    'anonimo',
    'unknown',
  ]);
  return !blockedIds.has(lower);
}

function isRealPlayerName(rawName: unknown): boolean {
  const clean = String(rawName || '').trim();
  if (clean.length < 3) return false;
  const norm = normalizeNameKey(clean);
  if (norm.length < 3) return false;
  const blockedExact = new Set([
    'cidadao',
    'cidadao eleitor',
    'usuario',
    'sistema',
    'admin',
    'administrador',
    'monarca',
    'tesouro',
    'tesouro real',
    'reino unido',
    'imprensa',
    'governo',
    'parlamento',
    'jornal',
    'anonimo',
    'sem nome',
    'jogador',
    'coroa',
    'coroa britanica',
    'casa real',
    'chancelaria',
    'cartorio',
  ]);
  if (blockedExact.has(norm)) return false;
  return true;
}

function extractSafeSingleNameFromDoc(raw: unknown): string {
  const text = String(raw || '').trim();
  if (!text) return '';
  // Ignora textos com múltiplos nomes/partes ou rótulos de certidão
  if (/[,;/|&·]/.test(text) || /\s+e\s+/i.test(text) || /\s+x\s+/i.test(text)) {
    return '';
  }
  const cleaned = text
    .replace(
      /^(?:titular|filh[oa]|registrad[oa]|pai(?:\s+biol[oó]gico|\s+adotivo)?|m[aã]e(?:\s+biol[oó]gica|\s+adotiva)?|certid[aã]o\s+de\s+\w+|identidade\s+\w+|passaporte\s+\w+)\s*[:\-–—]\s*/i,
      ''
    )
    .trim();
  return isRealPlayerName(cleaned) ? cleaned : '';
}

function deriveHandleFromName(name: string, fallbackId: string): string {
  const fromName = normalizeHandleKey(
    String(name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  );
  if (fromName.length >= 3) return fromName.slice(0, 28);
  const fromId = normalizeHandleKey(fallbackId);
  if (fromId.length >= 3) return fromId.slice(0, 28);
  return 'cidadao';
}

function isRodrigoIdentityMatch(name?: unknown, handle?: unknown, id?: unknown): boolean {
  const n = normalizeNameKey(name);
  const h = normalizeHandleKey(handle);
  const idLower = String(id || '').trim().toLowerCase();
  if (h === 'rodrigowindsor' || h === 'rodrigo_windsor' || h.includes('rodrigowindsor')) return true;
  if (n.includes('rodrigo windsor')) return true;
  if (idLower.includes('rodrigowindsor')) return true;
  return false;
}

/**
 * Rotina automática e não-destrutiva de cura e reconstrução para TODOS os jogadores
 * (incluindo William Windsor, Rodrigo Windsor e qualquer outro cidadão real cujo
 * documento em `jogadores` tenha sido apagado, ficado apenas em `citizens` legado,
 * ou perdido foto/propriedades/status aprovado).
 *
 * Regras de segurança:
 * - Respeita integralmente `emails_banidos` (jamais recria ou desbloqueia contas banidas).
 * - Ignora IDs fictícios (`fic_*` / `extras/fictionalPeople`), contas de sistema e posts institucionais.
 * - Nunca executa `deleteDoc` e nunca sobrescreve `balanceGBP`, `avatarUrl` ou `coverUrl` válidos existentes.
 */
export async function healAndReconstructMissingPlayers(): Promise<MissingPlayersRecoveryResult> {
  const result: MissingPlayersRecoveryResult = { healedCount: 0, reconstructedNames: [] };
  const nowMs = Date.now();
  try {
    const [jogadoresSnap, legacySnap, bannedSnap, postsSnap, extrasSnap, billsSnap, candsSnap] =
      await Promise.all([
        getDocs(collection(db, 'jogadores')),
        getDocs(collection(db, 'citizens')).catch(() => null),
        getDocs(collection(db, 'emails_banidos')).catch(() => null),
        getDocs(collection(db, 'posts')).catch(() => null),
        getDocs(collection(db, 'extras')).catch(() => null),
        getDocs(collection(db, 'leis')).catch(() => null),
        getDocs(collection(db, 'candidatos')).catch(() => null),
      ]);

    // 1. Lista de banidos permanentes (nunca recriar nem desbloquear)
    const bannedEmails = new Set<string>();
    const bannedNames = new Set<string>();
    if (bannedSnap) {
      for (const bd of bannedSnap.docs) {
        const bData = bd.data() as Record<string, unknown>;
        const bEmail = normalizePlayerEmail(bData.email);
        if (bEmail) bannedEmails.add(bEmail);
        const bName = normalizeNameKey(bData.nomeAnterior);
        if (bName) bannedNames.add(bName);
      }
    }

    const isBannedIdentity = (emails: string[], name?: string): boolean => {
      for (const em of emails) {
        if (em && bannedEmails.has(normalizePlayerEmail(em))) return true;
      }
      const normName = normalizeNameKey(name);
      if (normName && bannedNames.has(normName)) return true;
      return false;
    };

    // 2. IDs de personagens fictícios em extras/fictionalPeople
    const fictionalIds = new Set<string>();
    const fictionalDoc = extrasSnap?.docs.find((d) => d.id === 'fictionalPeople');
    const fictionalItems = fictionalDoc ? (fictionalDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(fictionalItems)) {
      for (const raw of fictionalItems) {
        if (raw && typeof raw === 'object') {
          const fid = String((raw as Record<string, unknown>).id || '').trim();
          if (fid) fictionalIds.add(fid);
        }
      }
    }

    // 3. Indexar todos os jogadores existentes em `jogadores`
    type ExistingEntry = {
      docId: string;
      data: Record<string, unknown>;
      citizen: Citizen;
      emails: string[];
      normName: string;
      handleKey: string;
    };

    const existingEntries: ExistingEntry[] = [];
    const existingById = new Map<string, ExistingEntry>();
    const existingByNormName = new Map<string, ExistingEntry[]>();
    const existingByHandle = new Map<string, ExistingEntry[]>();
    const existingByEmail = new Map<string, ExistingEntry[]>();

    for (const d of jogadoresSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const citizen = docToCitizen(d.id, data);
      const emails = extractAllEmailsFromDoc(data);
      const normName = normalizeNameKey(citizen.politicalName);
      const handleKey = normalizeHandleKey(citizen.handle);
      const entry: ExistingEntry = {
        docId: d.id,
        data,
        citizen,
        emails,
        normName,
        handleKey,
      };
      existingEntries.push(entry);
      existingById.set(d.id, entry);
      if (citizen.userId) existingById.set(citizen.userId, entry);
      if (normName && isRealPlayerName(citizen.politicalName)) {
        const list = existingByNormName.get(normName) || [];
        list.push(entry);
        existingByNormName.set(normName, list);
      }
      if (handleKey.length >= 4) {
        const list = existingByHandle.get(handleKey) || [];
        list.push(entry);
        existingByHandle.set(handleKey, list);
      }
      for (const em of emails) {
        const list = existingByEmail.get(em) || [];
        list.push(entry);
        existingByEmail.set(em, list);
      }
    }

    // 4. Coletar evidências de TODOS os jogadores reais em todas as fontes preservadas
    type PlayerEvidence = {
      userId: string;
      politicalName: string;
      handle: string;
      emails: string[];
      avatarUrl: string;
      coverUrl: string;
      party: string;
      nation: Citizen['nation'];
      constituency: string;
      ukIdNumber: string;
      ownedProperties: string[];
      approvedBar: boolean;
      barApprovedAt?: number;
      earliestCreatedAt: number;
      legacyData: Record<string, unknown> | null;
      legacyCitizen: Citizen | null;
      personalPostsCount: number;
      anyPostsCount: number;
      rentalsCount: number;
      notaryCount: number;
      companiesCount: number;
      billsCount: number;
      candsCount: number;
      barAttemptsCount: number;
      priority: number;
    };

    const evidenceById = new Map<string, PlayerEvidence>();

    const ensureEvidence = (rawId: unknown, priorityBoost: number): PlayerEvidence | null => {
      const id = String(rawId || '').trim();
      if (!isRealPlayerId(id, fictionalIds)) return null;
      const existing = evidenceById.get(id);
      if (existing) {
        existing.priority += priorityBoost;
        return existing;
      }
      const created: PlayerEvidence = {
        userId: id,
        politicalName: '',
        handle: '',
        emails: [],
        avatarUrl: '',
        coverUrl: '',
        party: 'IND',
        nation: 'england',
        constituency: 'Westminster & Londres',
        ukIdNumber: '',
        ownedProperties: [],
        approvedBar: false,
        earliestCreatedAt: 0,
        legacyData: null,
        legacyCitizen: null,
        personalPostsCount: 0,
        anyPostsCount: 0,
        rentalsCount: 0,
        notaryCount: 0,
        companiesCount: 0,
        billsCount: 0,
        candsCount: 0,
        barAttemptsCount: 0,
        priority: priorityBoost,
      };
      evidenceById.set(id, created);
      return created;
    };

    const setIfBetterName = (ev: PlayerEvidence, rawName: unknown) => {
      const clean = String(rawName || '').trim();
      if (!isRealPlayerName(clean)) return;
      if (!ev.politicalName) {
        ev.politicalName = clean;
        return;
      }
      // Prefere nome completo (com sobrenome) em vez de apenas primeiro nome
      const curWords = ev.politicalName.split(/\s+/).length;
      const nextWords = clean.split(/\s+/).length;
      if (curWords < 2 && nextWords >= 2) {
        ev.politicalName = clean;
      } else if (nextWords === curWords && clean.length > ev.politicalName.length && !clean.includes('·')) {
        ev.politicalName = clean;
      }
    };

    const considerTime = (ev: PlayerEvidence, ms: number) => {
      if (ms > 0 && (ev.earliestCreatedAt === 0 || ms < ev.earliestCreatedAt)) {
        ev.earliestCreatedAt = ms;
      }
    };

    const addEmails = (ev: PlayerEvidence, list: string[]) => {
      for (const em of list) {
        const norm = normalizePlayerEmail(em);
        if (norm && norm.includes('@') && !ev.emails.includes(norm)) {
          ev.emails.push(norm);
        }
      }
    };

    // 4a. Coleção legada `citizens`
    if (legacySnap) {
      for (const d of legacySnap.docs) {
        const data = d.data() as Record<string, unknown>;
        const cit = docToCitizen(d.id, data);
        const ev = ensureEvidence(cit.userId || d.id, 300);
        if (!ev) continue;
        ev.legacyData = data;
        ev.legacyCitizen = cit;
        setIfBetterName(ev, cit.politicalName);
        if (cit.handle && !ev.handle) ev.handle = cit.handle;
        addEmails(ev, extractAllEmailsFromDoc(data));
        if (isValidProfileImageUrl(cit.avatarUrl) && !ev.avatarUrl) ev.avatarUrl = cit.avatarUrl;
        if (isValidProfileImageUrl(cit.coverUrl) && !ev.coverUrl) ev.coverUrl = cit.coverUrl;
        if (cit.party && cit.party !== 'IND' && ev.party === 'IND') ev.party = cit.party;
        if (['england', 'scotland', 'wales', 'northern_ireland'].includes(cit.nation)) {
          ev.nation = cit.nation;
        }
        if (cit.constituency) ev.constituency = cit.constituency;
        if (cit.ukIdNumber && !ev.ukIdNumber) ev.ukIdNumber = cit.ukIdNumber;
        if (cit.approvedBar) {
          ev.approvedBar = true;
          if (cit.barApprovedAt && (!ev.barApprovedAt || cit.barApprovedAt < ev.barApprovedAt)) {
            ev.barApprovedAt = cit.barApprovedAt;
          }
        }
        for (const pid of cit.ownedProperties || []) {
          if (pid && !ev.ownedProperties.includes(pid)) ev.ownedProperties.push(pid);
        }
        considerTime(ev, cit.createdAt || toSafeMillis(data.createdAtMs ?? data.createdAt));
      }
    }

    // 4b. Imóveis em `extras/propertyRentals`
    const rentalDoc = extrasSnap?.docs.find((d) => d.id === 'propertyRentals');
    const rentalItems = rentalDoc ? (rentalDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(rentalItems)) {
      for (const raw of rentalItems) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const ownerEv = ensureEvidence(item.ownerId, 160);
        if (ownerEv) {
          ownerEv.rentalsCount += 1;
          setIfBetterName(ownerEv, item.ownerName);
          const propId = String(item.propertyId || '').trim();
          if (propId && !ownerEv.ownedProperties.includes(propId)) {
            ownerEv.ownedProperties.push(propId);
          }
          considerTime(ownerEv, toSafeMillis(item.createdAtMs ?? item.createdAt));
        }
        const tenantEv = ensureEvidence(item.tenantId, 40);
        if (tenantEv) {
          setIfBetterName(tenantEv, item.tenantName);
          considerTime(tenantEv, toSafeMillis(item.rentedAt ?? item.createdAtMs ?? item.createdAt));
        }
      }
    }

    // 4c. Publicações em `posts` (preserva foto, handle, partido e nome apenas de posts pessoais!)
    if (postsSnap) {
      for (const d of postsSnap.docs) {
        const p = d.data() as Record<string, unknown>;
        const ev = ensureEvidence(p.authorId, 80);
        if (!ev) continue;
        ev.anyPostsCount += 1;
        const postAsType = String(p.postAsType || 'personal').trim().toLowerCase();
        const isPersonal = !postAsType || postAsType === 'personal';
        if (isPersonal) {
          ev.personalPostsCount += 1;
          setIfBetterName(ev, p.authorName);
          const pHandle = String(p.authorHandle || '').trim();
          if (pHandle && !ev.handle) ev.handle = pHandle;
          const pAvatar = String(p.authorAvatarUrl || p.authorAvatar || '').trim();
          if (!ev.avatarUrl && isValidProfileImageUrl(pAvatar)) ev.avatarUrl = pAvatar;
          const pParty = String(p.authorParty || '').trim();
          if (pParty && pParty !== 'IND' && ev.party === 'IND') ev.party = pParty;
        }
        considerTime(ev, toSafeMillis(p.createdAtMs ?? p.createdAt));
      }
    }

    // 4d. Empresas em `extras/companies`
    const compDoc = extrasSnap?.docs.find((d) => d.id === 'companies');
    const compItems = compDoc ? (compDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(compItems)) {
      for (const raw of compItems) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const ownerEv = ensureEvidence(item.ownerId, 60);
        if (ownerEv) {
          ownerEv.companiesCount += 1;
          setIfBetterName(ownerEv, item.ownerName);
          considerTime(ownerEv, toSafeMillis(item.createdAtMs ?? item.createdAt));
        }
        const presEv = ensureEvidence(item.presidentId, 40);
        if (presEv) {
          presEv.companiesCount += 1;
          setIfBetterName(presEv, item.presidentName);
          considerTime(presEv, toSafeMillis(item.createdAtMs ?? item.createdAt));
        }
      }
    }

    // 4e. Documentos oficiais em `extras/notaryDocs` (ignorando personagens fictícios `fic_*`)
    const notaryDoc = extrasSnap?.docs.find((d) => d.id === 'notaryDocs');
    const notaryItems = notaryDoc ? (notaryDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(notaryItems)) {
      for (const raw of notaryItems) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const docType = String(item.type || '').trim();
        const createdMs = toSafeMillis(item.createdAt);

        const holderEv = ensureEvidence(item.holderUserId, 50);
        if (holderEv) {
          holderEv.notaryCount += 1;
          if (docType === 'identidade_eleitoral') {
            const code = String(item.crownNumber || item.protocol || '').trim();
            if (code && !holderEv.ukIdNumber) holderEv.ukIdNumber = code;
          }
          const safeName = extractSafeSingleNameFromDoc(item.parties);
          if (safeName) setIfBetterName(holderEv, safeName);
          considerTime(holderEv, createdMs);
        }

        const birth = item.birthDetails as
          | {
              childUserId?: unknown;
              childName?: unknown;
              parents?: Array<{ userId?: unknown; name?: unknown }>;
            }
          | undefined;
        if (birth && typeof birth === 'object') {
          const childEv = ensureEvidence(birth.childUserId, 70);
          if (childEv) {
            childEv.notaryCount += 1;
            setIfBetterName(childEv, birth.childName);
            considerTime(childEv, createdMs);
          }
          if (Array.isArray(birth.parents)) {
            for (const par of birth.parents) {
              if (!par || typeof par !== 'object') continue;
              const parEv = ensureEvidence(par.userId, 50);
              if (parEv) {
                parEv.notaryCount += 1;
                setIfBetterName(parEv, par.name);
                considerTime(parEv, createdMs);
              }
            }
          }
        }
      }
    }

    // 4f. Exame da Ordem dos Advogados em `extras/bar_exams`
    const barDoc = extrasSnap?.docs.find((d) => d.id === 'bar_exams');
    const barItems = barDoc ? (barDoc.data() as { items?: unknown[] }).items : null;
    if (Array.isArray(barItems)) {
      for (const raw of barItems) {
        if (!raw || typeof raw !== 'object') continue;
        const ex = raw as { attempts?: unknown[] };
        for (const attRaw of ex.attempts || []) {
          if (!attRaw || typeof attRaw !== 'object') continue;
          const att = attRaw as Record<string, unknown>;
          const ev = ensureEvidence(att.userId, 30);
          if (!ev) continue;
          ev.barAttemptsCount += 1;
          setIfBetterName(ev, att.userName);
          if (att.passed === true) {
            ev.approvedBar = true;
            const subAt = toSafeMillis(att.submittedAt);
            if (subAt > 0 && (!ev.barApprovedAt || subAt < ev.barApprovedAt)) {
              ev.barApprovedAt = subAt;
            }
          }
          considerTime(ev, toSafeMillis(att.submittedAt));
        }
      }
    }

    // 4g. Projetos de Lei em `leis`
    if (billsSnap) {
      for (const d of billsSnap.docs) {
        const b = d.data() as Record<string, unknown>;
        const ev = ensureEvidence(b.authorId, 45);
        if (!ev) continue;
        ev.billsCount += 1;
        setIfBetterName(ev, b.authorName);
        const bParty = String(b.authorParty || '').trim();
        if (bParty && bParty !== 'IND' && ev.party === 'IND') ev.party = bParty;
        considerTime(ev, toSafeMillis(b.createdAtMs ?? b.createdAt));
      }
    }

    // 4h. Candidaturas em `candidatos`
    if (candsSnap) {
      for (const d of candsSnap.docs) {
        const c = d.data() as Record<string, unknown>;
        const ev = ensureEvidence(c.userId, 55);
        if (!ev) continue;
        ev.candsCount += 1;
        setIfBetterName(ev, c.politicalName);
        const cParty = String(c.party || '').trim();
        if (cParty && cParty !== 'IND' && ev.party === 'IND') ev.party = cParty;
        const nat = String(c.nation || '').trim();
        if (['england', 'scotland', 'wales', 'northern_ireland'].includes(nat)) {
          ev.nation = nat as Citizen['nation'];
        }
        const cons = String(c.constituency || '').trim();
        if (cons) ev.constituency = cons;
        const cAvatar = String(c.avatarUrl || '').trim();
        if (!ev.avatarUrl && isValidProfileImageUrl(cAvatar)) ev.avatarUrl = cAvatar;
        considerTime(ev, toSafeMillis(c.createdAt));
      }
    }

    const hasStrongEvidence = (ev: PlayerEvidence): boolean =>
      Boolean(
        ev.legacyData ||
          ev.personalPostsCount > 0 ||
          ev.rentalsCount > 0 ||
          ev.companiesCount > 0 ||
          ev.notaryCount > 0 ||
          ev.billsCount > 0 ||
          ev.candsCount > 0 ||
          ev.barAttemptsCount > 0
      );

    // 5. Curar jogadores JÁ existentes em `jogadores` (sem sobrescrever saldos nem fotos válidas)
    for (const entry of existingEntries) {
      if (isBannedIdentity(entry.emails, entry.citizen.politicalName)) continue;

      const patch: Record<string, unknown> = {};
      const isWilliam = isWilliamWindsorDoc(entry.data, entry.docId, WILLIAM_WINDSOR_EMAIL);
      const isRodrigo = isRodrigoIdentityMatch(
        entry.citizen.politicalName,
        entry.citizen.handle,
        entry.citizen.userId || entry.docId
      );

      // Reúne evidências pelo mesmo docId/userId ou mesmo nome exato/handle
      const relatedEvs: PlayerEvidence[] = [];
      const evByDoc = evidenceById.get(entry.docId);
      if (evByDoc) relatedEvs.push(evByDoc);
      const evByUid = entry.citizen.userId ? evidenceById.get(entry.citizen.userId) : undefined;
      if (evByUid && !relatedEvs.includes(evByUid)) relatedEvs.push(evByUid);
      for (const ev of evidenceById.values()) {
        if (relatedEvs.includes(ev)) continue;
        const evNormName = normalizeNameKey(ev.politicalName);
        const evHandle = normalizeHandleKey(ev.handle);
        if (
          (entry.normName && evNormName && entry.normName === evNormName) ||
          (entry.handleKey.length >= 4 && evHandle === entry.handleKey)
        ) {
          relatedEvs.push(ev);
        }
      }

      if (isWilliam && !entry.emails.includes(WILLIAM_WINDSOR_EMAIL)) {
        patch.email = WILLIAM_WINDSOR_EMAIL;
      }
      if (isRodrigo && !entry.emails.includes(RODRIGO_WINDSOR_EMAIL)) {
        patch.email = RODRIGO_WINDSOR_EMAIL;
      }

      const rescuedAvatar =
        relatedEvs.find((ev) => isValidProfileImageUrl(ev.avatarUrl))?.avatarUrl || '';
      if (rescuedAvatar && !isValidProfileImageUrl(entry.data.avatarUrl)) {
        patch.avatarUrl = rescuedAvatar;
      }

      const rescuedCover =
        relatedEvs.find((ev) => isValidProfileImageUrl(ev.coverUrl))?.coverUrl || '';
      if (rescuedCover && !isValidProfileImageUrl(entry.data.coverUrl)) {
        patch.coverUrl = rescuedCover;
      }

      const rescuedUkId = relatedEvs.find((ev) => ev.ukIdNumber)?.ukIdNumber || '';
      if (rescuedUkId && !entry.citizen.ukIdNumber) {
        patch.ukIdNumber = rescuedUkId;
      }

      if (!entry.citizen.approvedBar && relatedEvs.some((ev) => ev.approvedBar)) {
        patch.approvedBar = true;
        const barAt = relatedEvs.find((ev) => ev.barApprovedAt)?.barApprovedAt;
        if (barAt) patch.barApprovedAt = barAt;
      }

      const mergedProps = Array.from(
        new Set([
          ...(entry.citizen.ownedProperties || []),
          ...relatedEvs.flatMap((ev) => ev.ownedProperties),
        ])
      );
      if (mergedProps.length > (entry.citizen.ownedProperties || []).length) {
        patch.ownedProperties = mergedProps;
      }

      const hasHistory = relatedEvs.some(hasStrongEvidence);
      const suspensoAte = Number(entry.data.suspensoAte || 0);
      const hasActiveTimedSuspension = suspensoAte > nowMs;
      const hasReason = Boolean(String(entry.data.motivoSuspensao || '').trim());
      const flaggedSuspended = Boolean(entry.citizen.suspended || entry.citizen.suspenso);

      if (
        flaggedSuspended &&
        !hasActiveTimedSuspension &&
        (!hasReason || isWilliam || isRodrigo)
      ) {
        patch.suspended = false;
        patch.suspenso = false;
        patch.motivoSuspensao = '';
        patch.suspensoAte = 0;
        patch.suspensoDias = 0;
      }

      if (
        entry.citizen.approvalStatus !== 'approved' &&
        (hasHistory || isWilliam || isRodrigo)
      ) {
        patch.approvalStatus = 'approved';
        patch.status = 'aprovado';
        patch.aprovado = true;
      }

      if (Object.keys(patch).length > 0) {
        patch.updatedAtMs = nowMs;
        patch.updatedAt = serverTimestamp();
        await setDoc(doc(db, 'jogadores', entry.docId), patch, { merge: true });
        registerResolvedPlayerDocId(entry.citizen.userId || entry.docId, entry.docId);
        result.healedCount += 1;
        if (entry.citizen.politicalName && !result.reconstructedNames.includes(entry.citizen.politicalName)) {
          if (patch.approvalStatus === 'approved' || patch.suspended === false || patch.email) {
            result.reconstructedNames.push(entry.citizen.politicalName);
          }
        }
      }
    }

    // 6. Reconstruir jogadores AUSENTES em `jogadores` a partir de `citizens` legado e do acervo
    const missingByGroupKey = new Map<string, PlayerEvidence[]>();

    for (const ev of evidenceById.values()) {
      if (existingById.has(ev.userId)) continue;
      if (isBannedIdentity(ev.emails, ev.politicalName)) continue;
      if (!hasStrongEvidence(ev)) continue;

      const normName = normalizeNameKey(ev.politicalName);
      const handleKey = normalizeHandleKey(ev.handle);

      // Se já existe um jogador em `jogadores` com o mesmo e-mail, nome exato ou handle, não duplica!
      const alreadyExists =
        ev.emails.some((em) => existingByEmail.has(em)) ||
        (normName && isRealPlayerName(ev.politicalName) && existingByNormName.has(normName)) ||
        (handleKey.length >= 4 && existingByHandle.has(handleKey));
      if (alreadyExists) continue;

      // Exige nome real válido (ou registro legado/William/Rodrigo)
      const isSpecial =
        isWilliamIdentityMatch(ev.politicalName, ev.handle, ev.userId) ||
        isRodrigoIdentityMatch(ev.politicalName, ev.handle, ev.userId);
      if (!ev.legacyData && !isRealPlayerName(ev.politicalName) && !isSpecial) continue;

      const groupKey =
        (normName && isRealPlayerName(ev.politicalName) ? `name:${normName}` : '') ||
        (handleKey.length >= 4 ? `handle:${handleKey}` : '') ||
        `id:${ev.userId}`;

      const list = missingByGroupKey.get(groupKey) || [];
      list.push(ev);
      missingByGroupKey.set(groupKey, list);
    }

    for (const group of missingByGroupKey.values()) {
      group.sort((a, b) => {
        const aLegacy = a.legacyData ? 1 : 0;
        const bLegacy = b.legacyData ? 1 : 0;
        if (bLegacy !== aLegacy) return bLegacy - aLegacy;
        if (b.rentalsCount !== a.rentalsCount) return b.rentalsCount - a.rentalsCount;
        if (b.personalPostsCount !== a.personalPostsCount) return b.personalPostsCount - a.personalPostsCount;
        if (b.priority !== a.priority) return b.priority - a.priority;
        return (a.earliestCreatedAt || 0) - (b.earliestCreatedAt || 0);
      });

      const best = group[0];
      const extras = group.slice(1);

      // Mescla evidências de múltiplos IDs órfãos do mesmo cidadão
      let politicalName = best.politicalName;
      let handle = best.handle;
      let avatarUrl = best.avatarUrl;
      let coverUrl = best.coverUrl;
      let ukIdNumber = best.ukIdNumber;
      let party = best.party;
      let nation = best.nation;
      let constituency = best.constituency;
      let approvedBar = best.approvedBar;
      let barApprovedAt = best.barApprovedAt;
      let earliestCreatedAt = best.earliestCreatedAt;
      const ownedProperties = [...best.ownedProperties];
      const emails = [...best.emails];

      for (const ex of extras) {
        if (!politicalName && ex.politicalName) politicalName = ex.politicalName;
        if (!handle && ex.handle) handle = ex.handle;
        if (!avatarUrl && isValidProfileImageUrl(ex.avatarUrl)) avatarUrl = ex.avatarUrl;
        if (!coverUrl && isValidProfileImageUrl(ex.coverUrl)) coverUrl = ex.coverUrl;
        if (!ukIdNumber && ex.ukIdNumber) ukIdNumber = ex.ukIdNumber;
        if (party === 'IND' && ex.party && ex.party !== 'IND') party = ex.party;
        if (nation === 'england' && ex.nation !== 'england') nation = ex.nation;
        if (constituency === 'Westminster & Londres' && ex.constituency) constituency = ex.constituency;
        if (!approvedBar && ex.approvedBar) {
          approvedBar = true;
          barApprovedAt = ex.barApprovedAt;
        }
        if (
          ex.earliestCreatedAt > 0 &&
          (earliestCreatedAt === 0 || ex.earliestCreatedAt < earliestCreatedAt)
        ) {
          earliestCreatedAt = ex.earliestCreatedAt;
        }
        for (const pid of ex.ownedProperties) {
          if (pid && !ownedProperties.includes(pid)) ownedProperties.push(pid);
        }
        for (const em of ex.emails) {
          if (em && !emails.includes(em)) emails.push(em);
        }
      }

      const isWilliam = isWilliamIdentityMatch(politicalName, handle, best.userId);
      const isRodrigo = isRodrigoIdentityMatch(politicalName, handle, best.userId);
      if (!politicalName) {
        if (isWilliam) politicalName = 'William Windsor';
        else if (isRodrigo) politicalName = 'Rodrigo Windsor';
      }
      if (!isRealPlayerName(politicalName)) continue;

      if (isBannedIdentity(emails, politicalName)) continue;

      const resolvedEmail = isWilliam
        ? WILLIAM_WINDSOR_EMAIL
        : isRodrigo
        ? RODRIGO_WINDSOR_EMAIL
        : emails[0] || '';
      const resolvedHandle = handle || deriveHandleFromName(politicalName, best.userId);
      const createdMs = earliestCreatedAt || nowMs;

      const restoredPayload: Record<string, unknown> = {
        ...(best.legacyData || {}),
        userId: best.userId,
        ...(resolvedEmail ? { email: resolvedEmail } : {}),
        politicalName,
        handle: resolvedHandle,
        party: party || 'IND',
        nation: nation || 'england',
        constituency: constituency || 'Westminster & Londres',
        originalNation:
          (best.legacyData?.originalNation as string) || nation || 'england',
        originalConstituency:
          (best.legacyData?.originalConstituency as string) || constituency || 'Westminster & Londres',
        avatar: (best.legacyData?.avatar as string) || 'user',
        ...(avatarUrl ? { avatarUrl } : {}),
        ...(coverUrl ? { coverUrl } : {}),
        ...(ukIdNumber ? { ukIdNumber } : {}),
        ownedProperties,
        approvedBar,
        ...(barApprovedAt ? { barApprovedAt } : {}),
        balanceGBP: best.legacyCitizen ? Math.max(0, best.legacyCitizen.balanceGBP || 0) : 1500,
        savingsGBP: best.legacyCitizen ? Math.max(0, best.legacyCitizen.savingsGBP || 0) : 0,
        creditScore: best.legacyCitizen?.creditScore || 700,
        isRoyalty: Boolean(best.legacyCitizen?.isRoyalty),
        approvalStatus: 'approved',
        status: 'aprovado',
        aprovado: true,
        suspended: false,
        suspenso: false,
        roleBadge: best.legacyCitizen?.roleBadge || 'Cidadão Eleitor',
        createdAtMs: createdMs,
        createdAt: best.legacyData?.createdAt || serverTimestamp(),
        updatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'jogadores', best.userId), restoredPayload, { merge: true });
      registerResolvedPlayerDocId(best.userId, best.userId);
      result.reconstructedNames.push(politicalName);
    }

    // Blindagem definitiva: nunca excluir documentos de `jogadores` automaticamente.
    return result;
  } catch (err) {
    console.warn('Erro ao curar/reconstruir perfis ausentes:', err);
    return result;
  }
}

/**
 * Wrapper retrocompatível que executa a cura/reconstrução geral de TODOS os jogadores
 * ausentes ou dessincronizados (incluindo William Windsor e Rodrigo Windsor).
 */
export async function healWilliamWindsorAccountLink(): Promise<boolean> {
  const res = await healAndReconstructMissingPlayers();
  return res.healedCount > 0 || res.reconstructedNames.length > 0;
}
