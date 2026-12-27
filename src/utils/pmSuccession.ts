import type { Citizen, SeatHolder, WorldState } from '../types/game';
import { getBrasiliaNowComparableMs } from './electionCalendar';

export const DOWNING_STREET_PROPERTY_ID = 'official_10_downing_street';
export const DOWNING_STREET_PROPERTY_NAME = '10 Downing Street';

export const PM_MOTION_DURATION_MS = 24 * 60 * 60 * 1000;
export const PM_LEADERSHIP_ELECTION_DURATION_MS = 24 * 60 * 60 * 1000;
export const PM_GOVERNMENT_FORMATION_DURATION_MS = 48 * 60 * 60 * 1000;
export const PM_SUCCESSION_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
export const COMMONS_ABSOLUTE_MAJORITY = 4;

export function hasCommonsSeat(world: WorldState, userId?: string | null): boolean {
  if (!userId) return false;
  return (world.commonsSeats || []).some((s) => s.userId === userId);
}

export function isLordsOnlyMember(world: WorldState, userId?: string | null): boolean {
  if (!userId) return false;
  const inLords = (world.lordsSeats || []).some((s) => s.userId === userId);
  const inCommons = hasCommonsSeat(world, userId);
  return inLords && !inCommons;
}

export function getPartyCommonsSeats(world: WorldState, partyCode?: string | null): SeatHolder[] {
  if (!partyCode || partyCode === 'IND') return [];
  const norm = partyCode.trim().toUpperCase();
  return (world.commonsSeats || []).filter((s) => (s.party || '').trim().toUpperCase() === norm);
}

export function getRulingCommonsPartyCode(
  world: WorldState,
  citizens: Citizen[] = []
): string | null {
  const seats = world.commonsSeats || [];
  if (seats.length === 0) return null;

  // Prioriza o partido do PM atual (se estiver nos Comuns)
  if (world.pmUserId) {
    const pmSeat = seats.find((s) => s.userId === world.pmUserId);
    const pmCit = citizens.find((c) => c.userId === world.pmUserId);
    const pmParty = (pmSeat?.party || pmCit?.party || '').trim().toUpperCase();
    if (pmParty && pmParty !== 'IND') {
      return pmParty;
    }
  }

  // Fallback: partido com maior bancada nos Comuns
  const counts = new Map<string, number>();
  for (const s of seats) {
    const p = (s.party || '').trim().toUpperCase();
    if (!p || p === 'IND') continue;
    counts.set(p, (counts.get(p) || 0) + 1);
  }
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  return sorted[0]?.[0] || null;
}

export function getMajorityCommonsPartyCode(world: WorldState): string | null {
  const seats = world.commonsSeats || [];
  if (seats.length === 0) return null;
  const counts = new Map<string, number>();
  for (const s of seats) {
    const p = (s.party || '').trim().toUpperCase();
    if (!p || p === 'IND') continue;
    counts.set(p, (counts.get(p) || 0) + 1);
  }
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0) return null;
  // Empate no topo: ainda assim identifica o partido governista pelo PM atual
  return sorted[0][0];
}

export function isRulingMajorityParty(
  world: WorldState,
  partyCode: string,
  citizens: Citizen[] = []
): boolean {
  const norm = (partyCode || '').trim().toUpperCase();
  if (!norm || norm === 'IND') return false;
  const seats = world.commonsSeats || [];

  if (world.pmUserId) {
    const pmSeat = seats.find((s) => s.userId === world.pmUserId);
    const pmCit = citizens.find((c) => c.userId === world.pmUserId);
    const pmParty = (pmSeat?.party || pmCit?.party || '').trim().toUpperCase();
    if (pmParty === norm) return true;
  }

  const rulingCode = getRulingCommonsPartyCode(world, citizens);
  if (rulingCode === norm) return true;

  const partySeats = getPartyCommonsSeats(world, norm);
  if (partySeats.length === 0) return false;
  const majorityParty = getMajorityCommonsPartyCode(world);
  return majorityParty === norm;
}

export function getPmSuccessionCooldownRemainingMs(
  world: WorldState,
  nowMs: number = Date.now()
): number {
  const until = Number(world.pmSuccessionCooldownUntil || 0);
  if (!Number.isFinite(until) || until <= nowMs) return 0;
  return until - nowMs;
}

export function formatSuccessionDuration(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

function formatUtcLikeToLocalInput(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const h = String(dt.getUTCHours()).padStart(2, '0');
  const mi = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${y}-${mo}-${d}T${h}:${mi}`;
}

/**
 * Gera um cronograma eleitoral extraordinário completo no horário de Brasília (America/Sao_Paulo).
 * Candidaturas: 24h | Julgamento: 12h | Campanha: 24h | Votação: 24h.
 */
export function buildExtraordinaryElectionSchedule(now: Date = new Date()): {
  candidacyStart: string;
  candidacyEnd: string;
  judgmentStart: string;
  judgmentEnd: string;
  campaignStart: string;
  campaignEnd: string;
  votingStart: string;
  votingEnd: string;
} {
  const baseBrMs = getBrasiliaNowComparableMs(now);
  const H = 60 * 60 * 1000;
  return {
    candidacyStart: formatUtcLikeToLocalInput(baseBrMs),
    candidacyEnd: formatUtcLikeToLocalInput(baseBrMs + 24 * H),
    judgmentStart: formatUtcLikeToLocalInput(baseBrMs + 24 * H),
    judgmentEnd: formatUtcLikeToLocalInput(baseBrMs + 36 * H),
    campaignStart: formatUtcLikeToLocalInput(baseBrMs + 36 * H),
    campaignEnd: formatUtcLikeToLocalInput(baseBrMs + 60 * H),
    votingStart: formatUtcLikeToLocalInput(baseBrMs + 60 * H),
    votingEnd: formatUtcLikeToLocalInput(baseBrMs + 84 * H),
  };
}
