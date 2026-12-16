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
import { docToCitizen, writeStoredPlayerUid } from './firestoreSync';

export interface RecoveryResult {
  citizen: Citizen;
  isNew: boolean;
  isRoyalty: boolean;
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
  const docEmail = String(data.email || data.Email || data['e-mail'] || '').trim().toLowerCase();
  const politicalName = String(data.politicalName || data.nome || data.Nome || data.name || '').toLowerCase();
  const royalRole = String(data.royalHouseRole || '').toLowerCase();
  const royalTitle = String(data.royalTitle || '').toLowerCase();
  const isRoyalty = Boolean(data.isRoyalty);

  if (docEmail && docEmail === cleanEmail) return true;
  if (politicalName.includes('camila windsor')) return true;
  if (isAdminUser) {
    return (
      isRoyalty ||
      politicalName.includes('camila') ||
      politicalName.includes('windsor') ||
      royalRole.includes('monarca') ||
      royalTitle.includes('majestade')
    );
  }
  return false;
}

/**
 * Rotina automática de migração de conta e prevenção de contas duplicadas:
 * 1. Para Camila Windsor / Administradora: procura todos os documentos em `jogadores` com nome "Camila Windsor"
 *    ou com o e-mail atual, seleciona a conta com MAIOR saldo de dinheiro e createdAt MAIS ANTIGO,
 *    grava nela `email: "ruthzinha2002@gmail.com"` e `userId: user.uid` (consolidando em `jogadores/${user.uid}`
 *    e substituindo eventual conta vazia anterior nesse ID) e apaga todas as demais duplicatas com `deleteDoc`.
 * 2. Para qualquer jogador: busca primeiro pelo campo `email` normalizado, consolida no `user.uid` atual
 *    e remove duplicatas sem nunca criar segundo perfil.
 */
export async function recoverAndDeduplicatePlayer(user: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
}): Promise<Citizen | null> {
  const cleanEmail = (user.email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  const isAdminEmail = cleanEmail === 'ruthzinha2002@gmail.com';

  let snap;
  try {
    snap = await getDocs(collection(db, 'jogadores'));
  } catch (err) {
    console.warn('Erro ao consultar jogadores no Firestore:', err);
    return null;
  }

  interface CandidateDoc {
    id: string;
    data: Record<string, unknown>;
    citizen: Citizen;
    balance: number;
    score: number;
    createdAt: number;
    isCamilaOrRoyalty: boolean;
  }

  const emailMatchedDocs: CandidateDoc[] = [];
  const allCamilaDocs: CandidateDoc[] = [];
  let uidDoc: CandidateDoc | null = null;

  for (const d of snap.docs) {
    const data = d.data() as Record<string, unknown>;
    const docEmail = String(data.email || data.Email || data['e-mail'] || '').trim().toLowerCase();
    const politicalName = String(data.politicalName || data.nome || data.Nome || data.name || '').toLowerCase();
    const royalRole = String(data.royalHouseRole || '').toLowerCase();
    const cit = docToCitizen(d.id, data);
    const balance = extractBalance(data);

    let score = 0;
    if (cit.royalHouseRole === 'Monarca Soberano(a)' || royalRole.includes('monarca')) score += 100;
    if (cit.isRoyalty) score += 50;
    if (politicalName.includes('camila windsor')) score += 30;
    if (cit.ownedProperties && cit.ownedProperties.includes('prop_kensington')) score += 10;

    const ts = cit.createdAt || (typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now());
    const isCamila = isCamilaOrAdminDoc(data, cleanEmail, isAdminEmail);

    const candidate: CandidateDoc = {
      id: d.id,
      data,
      citizen: cit,
      balance,
      score,
      createdAt: ts,
      isCamilaOrRoyalty: isCamila && (cit.isRoyalty || politicalName.includes('camila windsor')),
    };

    if (d.id === user.uid || data.userId === user.uid) {
      uidDoc = candidate;
    }
    if (docEmail && docEmail === cleanEmail) {
      emailMatchedDocs.push(candidate);
    }
    if (isCamila) {
      allCamilaDocs.push(candidate);
    }
  }

  const userIsCamilaOrAdmin =
    isAdminEmail ||
    emailMatchedDocs.some((c) => c.isCamilaOrRoyalty) ||
    (user.displayName || '').toLowerCase().includes('camila windsor');

  const candidates = userIsCamilaOrAdmin ? [...allCamilaDocs] : [...emailMatchedDocs];
  if (uidDoc && !candidates.some((c) => c.id === uidDoc!.id)) {
    // Inclui documento vazio/anterior no user.uid para consolidação limpa caso haja outro perfil válido
    if (candidates.length > 0) {
      candidates.push(uidDoc);
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  // Seleciona a conta com MAIOR saldo de dinheiro e registro MAIS ANTIGO (createdAt mais antigo)
  candidates.sort((a, b) => {
    if (b.balance !== a.balance) return b.balance - a.balance;
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    return b.score - a.score;
  });

  const primary = candidates[0];
  const duplicates = candidates.slice(1);

  // Consolida a conta escolhida no documento de user.uid (ex: dPkcodrJZUeEoodwpzoNrkzFfUI2)
  // definindo email = cleanEmail e userId = user.uid, preservando saldo e createdAt originais
  const migratedPayload: Record<string, unknown> = {
    ...primary.data,
    userId: user.uid,
    uid: user.uid,
    email: cleanEmail,
    balanceGBP: primary.balance > 0 ? primary.balance : primary.citizen.balanceGBP,
    createdAt: primary.data.createdAt || serverTimestamp(),
    createdAtMs: primary.createdAt,
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  };

  if (userIsCamilaOrAdmin) {
    migratedPayload.isRoyalty = true;
    migratedPayload.isRoyalMember = true;
    migratedPayload.approvalStatus = 'approved';
    migratedPayload.status = 'aprovado';
    migratedPayload.aprovado = true;
  }

  let finalDocId = primary.id;
  if (userIsCamilaOrAdmin || primary.id === user.uid) {
    try {
      await setDoc(doc(db, 'jogadores', user.uid), migratedPayload);
      finalDocId = user.uid;
    } catch (migErr) {
      console.warn('Erro ao gravar conta consolidada em user.uid, atualizando doc original:', migErr);
    }
  }

  if (finalDocId === primary.id) {
    try {
      await updateDoc(doc(db, 'jogadores', primary.id), {
        uid: user.uid,
        email: cleanEmail,
        updatedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    } catch (upErr) {
      console.warn('Erro ao atualizar uid/email no doc original:', upErr);
    }
  }

  // Apaga o documento de origem antigo (caso tenha sido migrado para user.uid) e todas as duplicatas
  if (finalDocId === user.uid && primary.id !== user.uid) {
    try {
      await deleteDoc(doc(db, 'jogadores', primary.id));
    } catch (delOldErr) {
      console.warn(`Erro ao remover doc antigo migrado ${primary.id}:`, delOldErr);
    }
  }

  for (const dup of duplicates) {
    if (dup.id !== finalDocId) {
      try {
        await deleteDoc(doc(db, 'jogadores', dup.id));
        console.log(
          `[Migração/Deduplicação] Conta duplicada excluída: ${dup.id} (${dup.citizen.politicalName}, saldo ${dup.balance})`
        );
      } catch (delErr) {
        console.warn(`Erro ao excluir duplicata ${dup.id}:`, delErr);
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
    userId: finalDocId,
    uid: user.uid,
    email: cleanEmail,
    balanceGBP: primary.balance > 0 ? primary.balance : primary.citizen.balanceGBP,
    ...(userIsCamilaOrAdmin
      ? {
          isRoyalty: true,
          isRoyalMember: true,
          approvalStatus: 'approved' as const,
        }
      : {}),
  };

  writeStoredPlayerUid(finalDocId);
  try {
    window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(finalCitizen));
  } catch {
    // ignore storage restriction
  }
  return finalCitizen;
}
