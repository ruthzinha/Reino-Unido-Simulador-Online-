import type { Citizen } from '../types/game';

export interface BannedEmailRecord {
  id: string;
  email: string;
  motivo: string;
  banidoEm: number;
  banidoPor?: string;
  nomeAnterior?: string;
}

export function normalizeEmailForModeration(email?: string): string {
  return String(email || '').trim().toLowerCase();
}

export function emailToBanDocId(email: string): string {
  const norm = normalizeEmailForModeration(email);
  return norm.replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 120) || 'email_banido';
}

export function getCitizenPrisonUntilMs(c?: Partial<Citizen> | null): number {
  if (!c) return 0;
  const val = Number(c.presoAte || 0);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function parseStrictModerationFlag(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0 && !Number.isNaN(val);
  if (typeof val === 'string') {
    const norm = val.trim().toLowerCase();
    return norm === 'true' || norm === '1' || norm === 'sim' || norm === 'yes';
  }
  return false;
}

export function isCitizenCurrentlyImprisoned(
  c?: Partial<Citizen> | null,
  nowMs: number = Date.now()
): boolean {
  if (!c || c.isRoyalty) return false;
  const flag = parseStrictModerationFlag(c.preso) || parseStrictModerationFlag(c.imprisoned);
  if (!flag) return false;
  const untilMs = getCitizenPrisonUntilMs(c);
  if (untilMs > 0 && nowMs >= untilMs) return false;
  return true;
}

export function isCitizenPrisonExpired(
  c?: Partial<Citizen> | null,
  nowMs: number = Date.now()
): boolean {
  if (!c) return false;
  const flag = parseStrictModerationFlag(c.preso) || parseStrictModerationFlag(c.imprisoned);
  const untilMs = getCitizenPrisonUntilMs(c);
  return flag && untilMs > 0 && nowMs >= untilMs;
}

export function getCitizenSuspendedUntilMs(c?: Partial<Citizen> | null): number {
  if (!c) return 0;
  const val = Number(c.suspensoAte || 0);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function isCitizenCurrentlySuspended(
  c?: Partial<Citizen> | null,
  nowMs: number = Date.now()
): boolean {
  if (!c || c.isRoyalty) return false;
  const flag = parseStrictModerationFlag(c.suspenso) || parseStrictModerationFlag(c.suspended);
  if (!flag) return false;
  const untilMs = getCitizenSuspendedUntilMs(c);
  if (untilMs > 0 && nowMs >= untilMs) return false;
  return true;
}

export function isCitizenSuspensionExpired(
  c?: Partial<Citizen> | null,
  nowMs: number = Date.now()
): boolean {
  if (!c) return false;
  const flag = parseStrictModerationFlag(c.suspenso) || parseStrictModerationFlag(c.suspended);
  const untilMs = getCitizenSuspendedUntilMs(c);
  return flag && untilMs > 0 && nowMs >= untilMs;
}

export function formatRemainingCountdown(
  targetMs?: number,
  nowMs: number = Date.now()
): string {
  if (!targetMs || targetMs <= 0) return 'Prazo indeterminado';
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) return 'Liberado';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
  if (hours > 0) return `${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
  return `${pad(mins)}m ${pad(secs)}s`;
}

export function formatDateTimePtBR(ms?: number): string {
  if (!ms || ms <= 0) return 'A definir';
  try {
    return new Date(ms).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(ms).toLocaleString('pt-BR');
  }
}

export function getPrisonReasonText(c?: Partial<Citizen> | null): string {
  if (!c) return '';
  return (c.motivoPrisao || c.prisonReason || 'Determinação da Polícia Metropolitana / Justiça').trim();
}

export function getSuspensionReasonText(c?: Partial<Citizen> | null): string {
  if (!c) return '';
  return (c.motivoSuspensao || 'Violação das normas do simulador').trim();
}
