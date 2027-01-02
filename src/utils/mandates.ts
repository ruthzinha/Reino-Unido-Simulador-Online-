import type { Citizen, MandateDurationsConfig, WorldState } from '../types/game';

export const DEFAULT_MANDATE_DURATIONS: MandateDurationsConfig = {
  unionLegislativeDays: 30,
  regionalLegislativeDays: 30,
  unionExecutiveDays: 30,
  regionalExecutiveDays: 30,
  leadershipBoardDays: 30,
  electoralCommissionDays: 30,
};

export type MandateCategory = keyof MandateDurationsConfig;

export const MANDATE_CATEGORY_LABELS: Record<MandateCategory, string> = {
  unionLegislativeDays: 'Legislativo da União (Comuns e Lordes)',
  regionalLegislativeDays: 'Legislativos Regionais (Escócia, Gales, NI)',
  unionExecutiveDays: 'Executivo Nacional (10 Downing Street & Gabinete)',
  regionalExecutiveDays: 'Executivos Regionais (Primeiro-Ministro Regional)',
  leadershipBoardDays: 'Mesas Diretoras & Lideranças de Órgãos',
  electoralCommissionDays: 'Conselho da Comissão Eleitoral',
};

export function getMandateDurations(world?: WorldState | MandateDurationsConfig | null): MandateDurationsConfig {
  const raw = (world && typeof world === 'object' && 'mandateDurations' in world) ? (world as WorldState).mandateDurations : world;
  const clampDays = (val: unknown, fallback = 30): number => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 1) return fallback;
    return Math.min(365, Math.max(1, Math.round(n)));
  };
  const r = raw as Partial<MandateDurationsConfig> | undefined;
  return {
    unionLegislativeDays: clampDays(r?.unionLegislativeDays, DEFAULT_MANDATE_DURATIONS.unionLegislativeDays),
    regionalLegislativeDays: clampDays(r?.regionalLegislativeDays, DEFAULT_MANDATE_DURATIONS.regionalLegislativeDays),
    unionExecutiveDays: clampDays(r?.unionExecutiveDays, DEFAULT_MANDATE_DURATIONS.unionExecutiveDays),
    regionalExecutiveDays: clampDays(r?.regionalExecutiveDays, DEFAULT_MANDATE_DURATIONS.regionalExecutiveDays),
    leadershipBoardDays: clampDays(r?.leadershipBoardDays, DEFAULT_MANDATE_DURATIONS.leadershipBoardDays),
    electoralCommissionDays: clampDays(r?.electoralCommissionDays, DEFAULT_MANDATE_DURATIONS.electoralCommissionDays),
  };
}

export function isElectoralCommissionVacant(world?: WorldState | null): boolean {
  if (!world) return true;
  const members = world.electoralCommission || [];
  return (
    members.length === 0 &&
    !world.electoralCommissionPresidentId &&
    !world.electoralCommissionVicePresidentId
  );
}

export function isElectoralCommissionMember(world?: WorldState | null, userId?: string | null): boolean {
  if (!world || !userId) return false;
  return (
    world.electoralCommissionPresidentId === userId ||
    world.electoralCommissionVicePresidentId === userId ||
    (world.electoralCommission || []).some((m) => m.userId === userId)
  );
}

/**
 * A definição dos dias de mandato pertence à Comissão Eleitoral.
 * Quando não houver nenhum membro ativo na Comissão Eleitoral,
 * a Administração (isRoyalAdmin) pode definir e alterar diretamente.
 */
export function canEditMandateDurations(
  world: WorldState,
  me: Citizen,
  isRoyalAdmin: boolean
): boolean {
  if (isElectoralCommissionMember(world, me.userId)) return true;
  if (isRoyalAdmin && isElectoralCommissionVacant(world)) return true;
  return false;
}

export function formatShortPtDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString('pt-BR');
  }
}

export const MANDATE_EPOCH_START_MS = Date.UTC(2027, 0, 2, 12, 0, 0); // 02/01/2027 (timezone-safe noon UTC)

export function getOfficeMandateInfo(
  world: WorldState,
  officeKey: string,
  category: MandateCategory,
  fallbackStartedAt?: number
): {
  startedAt: number;
  endsAt: number;
  durationDays: number;
  elapsedDays: number;
  remainingDays: number;
  startedAtLabel: string;
  endsAtLabel: string;
  shortCountLabel: string;
  summaryLabel: string;
} {
  const durations = getMandateDurations(world);
  const durationDays = durations[category] || 30;
  const rec = world.officeMandates?.[officeKey];
  const rawStartedAt = rec?.startedAt || fallbackStartedAt || MANDATE_EPOCH_START_MS;
  const startedAt = Math.max(rawStartedAt, MANDATE_EPOCH_START_MS);
  const endsAt = startedAt + durationDays * 86_400_000;
  const nowRef = Math.max(Date.now(), startedAt);
  const elapsedDays = Math.min(
    durationDays,
    Math.max(1, Math.floor((nowRef - startedAt) / 86_400_000) + 1)
  );
  const remainingDays = Math.max(0, Math.ceil((endsAt - nowRef) / 86_400_000));
  const startedAtLabel = formatShortPtDate(startedAt);
  const endsAtLabel = formatShortPtDate(endsAt);
  const shortCountLabel = `Dia ${elapsedDays}/${durationDays} · Restam ${remainingDays}d`;
  return {
    startedAt,
    endsAt,
    durationDays,
    elapsedDays,
    remainingDays,
    startedAtLabel,
    endsAtLabel,
    shortCountLabel,
    summaryLabel: `${shortCountLabel} · Início: ${startedAtLabel} · Término: ${endsAtLabel}`,
  };
}
