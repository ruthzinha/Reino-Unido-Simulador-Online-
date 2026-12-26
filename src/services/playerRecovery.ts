import {
  collection,
  deleteDoc,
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

function isDocClearlyEmptyDuplicate(cand: { data: Record<string, unknown>; citizen: Citizen; balance: number; postsCount: number }): boolean {
  if (cand.postsCount > 0) return false;
  if (cand.citizen.isRoyalty || cand.citizen.isRoyalMember) return false;
  if (cand.citizen.approvedBar) return false;
  if (cand.citizen.ukIdNumber && cand.citizen.ukIdNumber.trim()) return false;
  if ((cand.citizen.ownedProperties || []).length > 0) return false;
  if ((cand.citizen.universityDiplomas || []).length > 0) return false;
  if ((cand.citizen.bankAccounts || []).length > 0) return false;
  if ((cand.citizen.familyLinks || []).length > 0) return false;
  if (cand.balance > 1500) return false;
  return true;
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
    isWilliamEmail ? getDocs(collection(db, 'posts')).catch(() => null) : Promise.resolve(null),
    isWilliamEmail ? getDocs(collection(db, 'extras')).catch(() => null) : Promise.resolve(null),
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
  }

  const emailMatchedDocs: CandidateDoc[] = [];
  const allCamilaDocs: CandidateDoc[] = [];
  const allWilliamDocs: CandidateDoc[] = [];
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

      let score = sourceCollection === 'jogadores' ? 5 : 0;
      if (cit.royalHouseRole === 'Monarca Soberano(a)' || royalRole.includes('monarca')) score += 100;
      if (cit.isRoyalty) score += 50;
      if (cit.isRoyalMember) score += 30;
      if (politicalName.includes('camila windsor')) score += 30;
      if (exactWilliamName) score += 120;
      if (handle === 'williamwindsor') score += 80;
      if (politicalName.includes('william windsor')) score += 50;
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

  const rawCandidates = userIsCamilaOrAdmin
    ? [...allCamilaDocs]
    : userIsWilliam
    ? [...allWilliamDocs, ...emailMatchedDocs]
    : [...emailMatchedDocs];

  // Deduplica lista de candidatas por (sourceCollection, id)
  const candidates: CandidateDoc[] = [];
  for (const cand of rawCandidates) {
    if (!candidates.some((x) => x.sourceCollection === cand.sourceCollection && x.id === cand.id)) {
      candidates.push(cand);
    }
  }

  if (uidDoc && !candidates.some((c) => c.id === uidDoc!.id && c.sourceCollection === 'jogadores')) {
    if (candidates.length > 0 && (userIsCamilaOrAdmin || userIsWilliam)) {
      candidates.push(uidDoc);
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  // Ordena para eleger o perfil original mais completo:
  // - Para William Windsor: prioriza quem tem posts/cargos/handle @williamwindsor e perfil mais antigo/rico.
  // - Para Camila / demais jogadores: prioriza maior saldo, createdAt mais antigo e maior riqueza de dados.
  candidates.sort((a, b) => {
    if (userIsWilliam && !userIsCamilaOrAdmin) {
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

  // Somente remove duplicatas antigas de Camila após consolidação OU duplicatas claramente vazias/incompletas criadas por engano
  if (userIsCamilaOrAdmin && finalDocId === user.uid && primary.sourceCollection === 'jogadores' && primary.id !== user.uid) {
    try {
      await deleteDoc(doc(db, 'jogadores', primary.id));
    } catch (delOldErr) {
      console.warn(`Erro ao remover doc antigo migrado ${primary.id}:`, delOldErr);
    }
  }

  for (const dup of duplicates) {
    if (dup.sourceCollection === 'jogadores' && dup.id !== finalDocId) {
      if (userIsCamilaOrAdmin || isDocClearlyEmptyDuplicate(dup)) {
        try {
          await deleteDoc(doc(db, 'jogadores', dup.id));
          console.log(
            `[Migração/Deduplicação] Conta duplicada vazia/antiga removida após merge: ${dup.id} (${dup.citizen.politicalName})`
          );
        } catch (delErr) {
          console.warn(`Erro ao excluir duplicata ${dup.id}:`, delErr);
        }
      }
    }
  }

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

/**
 * Reconcilia automaticamente a conta existente de William Windsor (@williamwindsor)
 * ao e-mail `joaovictortav947@gmail.com` no Firestore (executado em modo não-destrutivo).
 */
export async function healWilliamWindsorAccountLink(): Promise<boolean> {
  try {
    const [snap, postsSnap, extrasSnap] = await Promise.all([
      getDocs(collection(db, 'jogadores')),
      getDocs(collection(db, 'posts')).catch(() => null),
      getDocs(collection(db, 'extras')).catch(() => null),
    ]);
    const postsByAuthor = new Map<string, number>();
    if (postsSnap) {
      for (const p of postsSnap.docs) {
        const aid = String((p.data() as Record<string, unknown>).authorId || '').trim();
        if (aid) postsByAuthor.set(aid, (postsByAuthor.get(aid) || 0) + 1);
      }
    }
    const rentalsByOwner = new Map<string, number>();
    if (extrasSnap) {
      const rentalDoc = extrasSnap.docs.find((d) => d.id === 'propertyRentals');
      const items = rentalDoc ? (rentalDoc.data() as { items?: unknown[] }).items : null;
      if (Array.isArray(items)) {
        for (const item of items) {
          const oid = String((item as Record<string, unknown>)?.ownerId || '').trim();
          if (oid) rentalsByOwner.set(oid, (rentalsByOwner.get(oid) || 0) + 1);
        }
      }
    }

    const matches: Array<{
      id: string;
      data: Record<string, unknown>;
      citizen: Citizen;
      postsCount: number;
      rentalsCount: number;
      score: number;
    }> = [];

    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      if (!isWilliamWindsorDoc(data, d.id, WILLIAM_WINDSOR_EMAIL)) continue;
      const cit = docToCitizen(d.id, data);
      const postsCount = Math.max(postsByAuthor.get(d.id) || 0, postsByAuthor.get(cit.userId) || 0);
      const rentalsCount = Math.max(rentalsByOwner.get(d.id) || 0, rentalsByOwner.get(cit.userId) || 0);
      const handle = normalizeHandleKey(data.handle);
      const pNameNorm = String(cit.politicalName || '').trim().toLowerCase();
      const ownedPropsCount = (cit.ownedProperties || []).length;
      let score = 0;
      if (pNameNorm === 'william windsor') score += 120;
      if (handle === 'williamwindsor') score += 80;
      if (rentalsCount > 0) score += 200 + rentalsCount * 40;
      if (ownedPropsCount > 0) score += 30 + ownedPropsCount * 20;
      if (postsCount > 0) score += 100 + postsCount * 10;
      if (cit.ukIdNumber) score += 30;
      if (isValidProfileImageUrl(cit.avatarUrl)) score += 12;
      if (isValidProfileImageUrl(cit.coverUrl)) score += 12;
      if (cit.approvedBar) score += 15;
      if (cit.isRoyalMember || cit.isRoyalty) score += 25;
      score += Math.min(Math.floor((cit.balanceGBP || 0) / 1000), 20);
      matches.push({ id: d.id, data, citizen: cit, postsCount, rentalsCount, score });
    }

    if (matches.length === 0) return false;
    matches.sort((a, b) => {
      if (b.rentalsCount !== a.rentalsCount) return b.rentalsCount - a.rentalsCount;
      if (b.score !== a.score) return b.score - a.score;
      if (b.postsCount !== a.postsCount) return b.postsCount - a.postsCount;
      return (a.citizen.createdAt || 0) - (b.citizen.createdAt || 0);
    });

    const primary = matches[0];
    const currentEmails = extractAllEmailsFromDoc(primary.data);
    const rescuedAvatar =
      matches.find((m) => isValidProfileImageUrl(m.citizen.avatarUrl))?.citizen.avatarUrl || '';
    const rescuedCover =
      matches.find((m) => isValidProfileImageUrl(m.citizen.coverUrl))?.citizen.coverUrl || '';

    const needsEmail = !currentEmails.includes(WILLIAM_WINDSOR_EMAIL);
    const needsAvatar = Boolean(rescuedAvatar && !isValidProfileImageUrl(primary.data.avatarUrl));
    const needsCover = Boolean(rescuedCover && !isValidProfileImageUrl(primary.data.coverUrl));

    if (needsEmail || needsAvatar || needsCover) {
      await setDoc(
        doc(db, 'jogadores', primary.id),
        {
          email: WILLIAM_WINDSOR_EMAIL,
          ...(needsAvatar ? { avatarUrl: rescuedAvatar } : {}),
          ...(needsCover ? { coverUrl: rescuedCover } : {}),
          updatedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    // Limpa eventual duplicata vazia recém-criada para o mesmo e-mail após garantir o vínculo no perfil original
    for (const dup of matches.slice(1)) {
      if (
        dup.id !== primary.id &&
        isDocClearlyEmptyDuplicate({
          data: dup.data,
          citizen: dup.citizen,
          balance: dup.citizen.balanceGBP || 0,
          postsCount: dup.postsCount,
        })
      ) {
        await deleteDoc(doc(db, 'jogadores', dup.id)).catch(() => {});
      }
    }
    return true;
  } catch {
    return false;
  }
}
