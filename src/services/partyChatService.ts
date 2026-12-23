import type { Citizen, PartyChatMessage } from '../types/game';
import { getActiveBundleOrThrow } from './firestoreSync';

/** 7-day auto-destruction TTL for private party chat messages */
export const PARTY_CHAT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function tsToMs(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export function subscribePartyChat(
  partyCode: string,
  onMessages: (msgs: PartyChatMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  const colRef = firestoreMod.collection(db, 'partidos_chat', partyCode, 'mensagens');
  const purgedIds = new Set<string>();

  return firestoreMod.onSnapshot(
    colRef,
    (snap) => {
      const now = Date.now();
      const active: PartyChatMessage[] = [];
      const expiredDocIds: string[] = [];

      snap.forEach((docSnap) => {
        const d = docSnap.data() || {};
        const createdAtMs = tsToMs(d.createdAtMs ?? d.createdAt, now);
        const expiresAtMs = tsToMs(d.expiresAt ?? d.expiresAtMs, createdAtMs + PARTY_CHAT_TTL_MS);

        if (expiresAtMs <= now) {
          expiredDocIds.push(docSnap.id);
          return;
        }

        active.push({
          id: docSnap.id,
          partyCode: String(d.partyCode || partyCode),
          authorId: String(d.authorId || ''),
          authorName: String(d.authorName || 'Filiado'),
          authorRoleLabel: String(d.authorRoleLabel || 'Filiado'),
          authorAvatar: typeof d.authorAvatar === 'string' ? d.authorAvatar : '',
          authorAvatarUrl: typeof d.authorAvatarUrl === 'string' ? d.authorAvatarUrl : '',
          text: String(d.text || ''),
          createdAtMs,
          expiresAtMs,
        });
      });

      active.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onMessages(active);

      // Silent automatic purge of expired messages (> 7 days)
      expiredDocIds.forEach((docId) => {
        if (purgedIds.has(docId)) return;
        purgedIds.add(docId);
        firestoreMod
          .deleteDoc(firestoreMod.doc(db, 'partidos_chat', partyCode, 'mensagens', docId))
          .catch(() => {
            // Silently ignore if another member already deleted it or permissions changed
          });
      });
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error('Sem acesso ao chat interno do partido.'));
    }
  );
}

export async function sendPartyChatMessage(
  partyCode: string,
  me: Citizen,
  authorRoleLabel: string,
  rawText: string
): Promise<void> {
  const text = rawText.trim();
  if (!text) throw new Error('Digite uma mensagem antes de enviar.');
  if (text.length > 1000) throw new Error('A mensagem deve ter no máximo 1000 caracteres.');
  if (me.party !== partyCode || partyCode === 'IND') {
    throw new Error('Apenas filiados oficiais deste partido podem enviar mensagens.');
  }

  const { firestoreMod, db } = getActiveBundleOrThrow();
  const msgId = `pmsg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = Date.now();
  const expiresAtMs = now + PARTY_CHAT_TTL_MS;

  await firestoreMod.setDoc(
    firestoreMod.doc(db, 'partidos_chat', partyCode, 'mensagens', msgId),
    {
      id: msgId,
      partyCode,
      authorId: me.userId,
      authorName: me.politicalName,
      authorRoleLabel: authorRoleLabel || 'Filiado',
      authorAvatar: me.avatar || '',
      authorAvatarUrl: me.avatarUrl || '',
      text,
      createdAtMs: now,
      expiresAtMs,
      createdAt: firestoreMod.serverTimestamp(),
      expiresAt: firestoreMod.Timestamp.fromMillis(expiresAtMs),
    }
  );
}

export async function deletePartyChatMessage(
  partyCode: string,
  messageId: string
): Promise<void> {
  const { firestoreMod, db } = getActiveBundleOrThrow();
  await firestoreMod.deleteDoc(
    firestoreMod.doc(db, 'partidos_chat', partyCode, 'mensagens', messageId)
  );
}
