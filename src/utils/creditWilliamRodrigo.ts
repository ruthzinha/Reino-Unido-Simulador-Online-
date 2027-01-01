import type { GameSnapshot } from '../types/game';

export const TARGET_CREDIT_NAMES = ['william', 'rodrigo'];
export const CREDIT_AMOUNT_GBP = 7000;
export const CREDIT_MARKER_KEY = 'credit_7000_applied_v1';

export async function ensureWilliamAndRodrigoCredit(snap: GameSnapshot): Promise<GameSnapshot> {
  // Crédito único já encerrado; mantido como no-op para impedir reaplicações em logins/recargas.
  return snap;
}
