import { collection, doc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { Citizen, GameSnapshot, BankAccount } from '../types/game';
import { getResolvedPlayerDocId } from '../services/firestoreSync';

export const TARGET_CREDIT_NAMES = ['william', 'rodrigo'];
export const CREDIT_AMOUNT_GBP = 7000;
export const CREDIT_MARKER_KEY = 'credit_7000_applied_v1';

export async function ensureWilliamAndRodrigoCredit(snap: GameSnapshot): Promise<GameSnapshot> {
  const citizens = snap.citizens || [];
  let updated = false;
  let nextCitizens = [...citizens];
  let nextCurrentUser = snap.currentUser;

  const { firestoreMod } = getActiveBundleOrThrow() || {};
  if (!firestoreMod) return snap;

  for (const c of nextCitizens) {
    const norm = String(c.politicalName || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const isTarget = TARGET_CREDIT_NAMES.some((n) => norm.includes(n));
    if (!isTarget) continue;

    const privData = (c as unknown as Record<string, unknown>);
    if (privData[CREDIT_MARKER_KEY] === true) continue;

    const newBalance = (c.balanceGBP || 0) + CREDIT_AMOUNT_GBP;
    const docId = getResolvedPlayerDocId(c.userId);
    const playerRef = doc(db, 'jogadores', docId);

    const now = Date.now();
    const patch = {
      balanceGBP: newBalance,
      [CREDIT_MARKER_KEY]: true,
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(playerRef, patch);
    } catch {
      try {
        await setDoc(playerRef, patch, { merge: true });
      } catch {
        // ignore
      }
    }

    const updatedCit: Citizen = {
      ...c,
      balanceGBP: newBalance,
      ...({ [CREDIT_MARKER_KEY]: true } as any),
      updatedAt: now,
    };

    nextCitizens = nextCitizens.map((item) => (item.userId === c.userId ? updatedCit : item));
    if (nextCurrentUser?.userId === c.userId) {
      nextCurrentUser = updatedCit;
    }
    updated = true;
  }

  if (!updated) return snap;
  return {
    ...snap,
    citizens: nextCitizens,
    currentUser: nextCurrentUser,
  };
}

function getActiveBundleOrThrow() {
  return { firestoreMod: { collection, doc, getDocs, setDoc, updateDoc, serverTimestamp }, db };
}
