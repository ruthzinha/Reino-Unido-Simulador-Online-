import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import type { Citizen } from '../types/game';
import { docToCitizen, writeStoredPlayerUid } from './firestoreSync';

export interface RecoveryResult {
  citizen: Citizen;
  isNew: boolean;
  isRoyalty: boolean;
}

/**
 * Recupera conta existente por e-mail, limpa registros duplicados da monarca mantendo o mais antigo,
 * e atualiza o uid para o user.uid atual sem criar novas contas duplicadas.
 */
export async function recoverAndDeduplicatePlayer(user: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
}): Promise<Citizen | null> {
  const cleanEmail = (user.email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  const isAdmin = cleanEmail === 'ruthzinha2002@gmail.com';

  let snap;
  try {
    snap = await getDocs(collection(db, 'jogadores'));
  } catch (err) {
    console.warn('Erro ao consultar jogadores no Firestore:', err);
    return null;
  }

  // 1. Caso da Administradora / Monarca: deduplicação e recuperação do registro mais antigo
  if (isAdmin) {
    interface MonarchCandidate {
      id: string;
      data: Record<string, unknown>;
      citizen: Citizen;
      score: number;
      createdAt: number;
    }

    const candidates: MonarchCandidate[] = [];

    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const docEmail = String(data.email || data.Email || data['e-mail'] || '').trim().toLowerCase();
      const politicalName = String(data.politicalName || data.nome || data.Nome || '').toLowerCase();
      const royalRole = String(data.royalHouseRole || '').toLowerCase();
      const royalTitle = String(data.royalTitle || '').toLowerCase();
      const isRoyalty = Boolean(data.isRoyalty);

      const isMonarchMatch =
        docEmail === cleanEmail ||
        isRoyalty ||
        politicalName.includes('camila') ||
        politicalName.includes('windsor') ||
        royalRole.includes('monarca') ||
        royalTitle.includes('majestade');

      if (isMonarchMatch) {
        const cit = docToCitizen(d.id, data);
        let score = 0;
        if (cit.royalHouseRole === 'Monarca Soberano(a)') score += 100;
        if (cit.isRoyalty) score += 50;
        if (cit.politicalName.toLowerCase().includes('camila')) score += 20;
        if (cit.balanceGBP && cit.balanceGBP >= 50000) score += 10;
        if (cit.ownedProperties && cit.ownedProperties.includes('prop_kensington')) score += 10;

        const ts = cit.createdAt || (typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now());
        candidates.push({
          id: d.id,
          data,
          citizen: cit,
          score,
          createdAt: ts,
        });
      }
    }

    if (candidates.length > 0) {
      // Ordena para encontrar o registro MAIS ANTIGO com dados originais da monarca:
      // Primeiro por maior score institucional, depois pelo menor createdAt (mais antigo)
      candidates.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.createdAt - b.createdAt;
      });

      const oldest = candidates[0];
      const duplicates = candidates.slice(1);

      // Exclui automaticamente os registros duplicados mais recentes no Firestore
      for (const dup of duplicates) {
        if (dup.id !== user.uid) {
          try {
            await deleteDoc(doc(db, 'jogadores', dup.id));
            console.log(`[Deduplicação Monarca] Registro duplicado excluído: ${dup.id} (${dup.citizen.politicalName})`);
          } catch (delErr) {
            console.warn(`Erro ao excluir duplicata ${dup.id}:`, delErr);
          }
        }
      }

      // Garante que o registro mantido tenha o e-mail atualizado e o uid atual do usuário
      const updatedData: Record<string, unknown> = {
        ...oldest.data,
        userId: user.uid,
        email: cleanEmail,
        isRoyalty: true,
        isRoyalMember: true,
        approvalStatus: 'approved',
        status: 'aprovado',
        aprovado: true,
        updatedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      };

      // Se o ID original for diferente do UID atual, salva sob o novo UID e remove o ID antigo
      if (oldest.id !== user.uid) {
        try {
          await setDoc(doc(db, 'jogadores', user.uid), updatedData, { merge: true });
          await deleteDoc(doc(db, 'jogadores', oldest.id));
          console.log(`[Deduplicação Monarca] Migrado de ${oldest.id} para ${user.uid}`);
        } catch (migErr) {
          console.warn('Erro ao migrar doc da monarca para novo UID:', migErr);
        }
      } else {
        try {
          await updateDoc(doc(db, 'jogadores', user.uid), {
            email: cleanEmail,
            updatedAt: serverTimestamp(),
          });
        } catch (upErr) {
          console.warn('Erro ao atualizar doc da monarca:', upErr);
        }
      }

      // Atualiza o mundo_estado com o adminUserId correto
      try {
        await setDoc(
          doc(db, 'mundo_estado', 'reino_unido'),
          {
            adminClaimed: true,
            adminUserId: user.uid,
            adminEmail: cleanEmail,
            monarchName: `${oldest.citizen.politicalName || 'Rainha Camila Windsor'} · Família Real do Reino Unido`,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (mundoErr) {
        console.warn('Erro ao vincular monarca em mundo_estado:', mundoErr);
      }

      // Salva em admins/{uid} para assegurar que regras de segurança reconheçam imediatamente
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

      const finalCitizen: Citizen = {
        ...oldest.citizen,
        userId: user.uid,
        email: cleanEmail,
        isRoyalty: true,
        isRoyalMember: true,
        approvalStatus: 'approved',
      };

      writeStoredPlayerUid(user.uid);
      window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(finalCitizen));
      return finalCitizen;
    }
  }

  // 2. Busca pelo campo email para qualquer jogador existente (sem criar novo doc por UID)
  for (const d of snap.docs) {
    const data = d.data() as Record<string, unknown>;
    const docEmail = String(data.email || data.Email || data['e-mail'] || '').trim().toLowerCase();
    if (docEmail && docEmail === cleanEmail) {
      const cit = docToCitizen(d.id, data);

      // Se o UID do Auth for diferente do ID do documento salvo, migra para o UID atual
      if (d.id !== user.uid) {
        try {
          await setDoc(
            doc(db, 'jogadores', user.uid),
            {
              ...data,
              userId: user.uid,
              email: cleanEmail,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          await deleteDoc(doc(db, 'jogadores', d.id));
        } catch (migErr) {
          console.warn('Erro ao sincronizar UID do jogador:', migErr);
        }
        cit.userId = user.uid;
      }

      writeStoredPlayerUid(user.uid);
      window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(cit));
      return cit;
    }
  }

  return null;
}
