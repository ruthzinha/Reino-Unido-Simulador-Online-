import {
  COMMONS_SEATS_CAPACITY,
  DEVOLVED_SEATS_CAPACITY,
  LORDS_SEATS_CAPACITY,
  isUnaffiliatedParty,
  type NationId,
} from '../data/ukData';
import type {
  Election,
  ElectionCandidate,
  ElectionContestedHouseId,
  ElectionOffice,
} from '../types/game';

export interface ContestedHouseOption {
  id: ElectionContestedHouseId;
  label: string;
  shortLabel: string;
  office: ElectionOffice;
  nationScope: 'uk' | NationId;
  group: 'union' | 'regional';
  seats: number;
}

export const CONTESTED_HOUSE_OPTIONS: ContestedHouseOption[] = [
  {
    id: 'commons',
    label: `Câmara dos Comuns (${COMMONS_SEATS_CAPACITY} cadeiras)`,
    shortLabel: 'Câmara dos Comuns',
    office: 'commons_mps',
    nationScope: 'uk',
    group: 'union',
    seats: COMMONS_SEATS_CAPACITY,
  },
  {
    id: 'lords',
    label: `Casa dos Lordes (${LORDS_SEATS_CAPACITY} cadeiras)`,
    shortLabel: 'Casa dos Lordes',
    office: 'lords_peers',
    nationScope: 'uk',
    group: 'union',
    seats: LORDS_SEATS_CAPACITY,
  },
  {
    id: 'england',
    label: `Assembleia da Inglaterra (${DEVOLVED_SEATS_CAPACITY} cadeiras)`,
    shortLabel: 'Assembleia da Inglaterra',
    office: 'fm_england',
    nationScope: 'england',
    group: 'regional',
    seats: DEVOLVED_SEATS_CAPACITY,
  },
  {
    id: 'scotland',
    label: `Parlamento da Escócia (${DEVOLVED_SEATS_CAPACITY} cadeiras)`,
    shortLabel: 'Parlamento da Escócia',
    office: 'fm_scotland',
    nationScope: 'scotland',
    group: 'regional',
    seats: DEVOLVED_SEATS_CAPACITY,
  },
  {
    id: 'wales',
    label: `Parlamento do País de Gales (${DEVOLVED_SEATS_CAPACITY} cadeiras)`,
    shortLabel: 'Parlamento do País de Gales',
    office: 'fm_wales',
    nationScope: 'wales',
    group: 'regional',
    seats: DEVOLVED_SEATS_CAPACITY,
  },
  {
    id: 'northern_ireland',
    label: `Assembleia da Irlanda do Norte (${DEVOLVED_SEATS_CAPACITY} cadeiras)`,
    shortLabel: 'Assembleia da Irlanda do Norte',
    office: 'fm_ni',
    nationScope: 'northern_ireland',
    group: 'regional',
    seats: DEVOLVED_SEATS_CAPACITY,
  },
];

export const UNION_HOUSE_IDS: ElectionContestedHouseId[] = ['commons', 'lords'];
export const REGIONAL_HOUSE_IDS: ElectionContestedHouseId[] = [
  'england',
  'scotland',
  'wales',
  'northern_ireland',
];
export const ALL_HOUSE_IDS: ElectionContestedHouseId[] = [
  ...UNION_HOUSE_IDS,
  ...REGIONAL_HOUSE_IDS,
];

export function getContestedHouseLabel(id: ElectionContestedHouseId): string {
  return CONTESTED_HOUSE_OPTIONS.find((h) => h.id === id)?.shortLabel || id;
}

export function getHouseOption(id: ElectionContestedHouseId): ContestedHouseOption {
  return CONTESTED_HOUSE_OPTIONS.find((h) => h.id === id) || CONTESTED_HOUSE_OPTIONS[0];
}

export function getHouseNationScope(id: ElectionContestedHouseId): 'uk' | NationId {
  return getHouseOption(id).nationScope;
}

export function getHouseSeatCapacity(id: ElectionContestedHouseId): number {
  return getHouseOption(id).seats;
}

export function getHouseOffice(id: ElectionContestedHouseId): ElectionOffice {
  return getHouseOption(id).office;
}

export function isRegionalHouseId(id: ElectionContestedHouseId): id is NationId {
  return id === 'england' || id === 'scotland' || id === 'wales' || id === 'northern_ireland';
}

export function getHouseIdFromOffice(office?: ElectionOffice): ElectionContestedHouseId {
  switch (office) {
    case 'lords_peers':
      return 'lords';
    case 'fm_england':
      return 'england';
    case 'fm_scotland':
      return 'scotland';
    case 'fm_wales':
      return 'wales';
    case 'fm_ni':
      return 'northern_ireland';
    case 'commons_mps':
    case 'pm_commons':
    default:
      return 'commons';
  }
}

export function normalizeLegacyCommonsLabel(raw: string): string {
  return (raw || '')
    .replace(/Casa dos Comuns/gi, 'Câmara dos Comuns')
    .replace(/C[âa]mara dos Lordes/gi, 'Casa dos Lordes');
}

export function sanitizeElectionTitlePt(raw: string): string {
  return normalizeLegacyCommonsLabel(raw || '')
    .replace(/Casa dos Lordes\s*\(\s*Casa Alta\s*\)/gi, 'Casa dos Lordes')
    .replace(/\(\s*(?:11|9)\s*(?:Assentos?|Cadeiras?)\s*\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function getElectionContestedHouseIds(el: Election): ElectionContestedHouseId[] {
  if (Array.isArray(el.contestedHouses) && el.contestedHouses.length > 0) {
    return Array.from(new Set(el.contestedHouses));
  }
  switch (el.office) {
    case 'commons_mps':
    case 'pm_commons':
      return ['commons'];
    case 'lords_peers':
      return ['lords'];
    case 'fm_england':
      return ['england'];
    case 'fm_scotland':
      return ['scotland'];
    case 'fm_wales':
      return ['wales'];
    case 'fm_ni':
      return ['northern_ireland'];
    default:
      if (el.nationScope === 'england') return ['england'];
      if (el.nationScope === 'scotland') return ['scotland'];
      if (el.nationScope === 'wales') return ['wales'];
      if (el.nationScope === 'northern_ireland') return ['northern_ireland'];
      return ['commons'];
  }
}

export function getElectionSeatCountPt(el: Election): number {
  const houses = getElectionContestedHouseIds(el);
  if (houses.length > 1) {
    return houses.reduce((acc, h) => acc + getHouseSeatCapacity(h), 0);
  }
  if (houses.length === 1) {
    return getHouseSeatCapacity(houses[0]);
  }
  if (el.seatsCount === 11 || el.seatsCount === 9) return COMMONS_SEATS_CAPACITY;
  return el.seatsCount || COMMONS_SEATS_CAPACITY;
}

function joinHouseLabelsPt(labels: string[]): string {
  if (labels.length === 0) return 'Pleito Oficial';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} e ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} e ${labels[labels.length - 1]}`;
}

/**
 * Formats a clear human-readable summary of all contested houses and seat counts.
 * Example for Commons + Lords: "Câmara dos Comuns e Casa dos Lordes • 14 cadeiras no total (7 por casa)".
 */
export function formatElectionHousesAndSeatsPt(el: Election): string {
  const houses = getElectionContestedHouseIds(el);
  const labels = houses.map((id) => getContestedHouseLabel(id));
  const totalSeats = getElectionSeatCountPt(el);
  const housesText = joinHouseLabelsPt(labels);

  if (houses.length > 1) {
    const capacities = houses.map((id) => getHouseSeatCapacity(id));
    const allEqual = capacities.every((cap) => cap === capacities[0]);
    if (allEqual) {
      return `${housesText} • ${totalSeats} cadeiras no total (${capacities[0]} por casa)`;
    }
    return `${housesText} • ${totalSeats} cadeiras no total`;
  }

  return `${housesText} • ${totalSeats} ${totalSeats === 1 ? 'cadeira' : 'cadeiras'}`;
}

export function isExcludedFromCalendar(el: Election): boolean {
  if (el.office === 'pm_commons') return true;
  const norm = (el.title || '').toLowerCase();
  return norm.includes('primeiro-ministro') || norm.includes('primeiro ministro');
}

export function getScopeBadgeFromHouseIds(ids: ElectionContestedHouseId[]): string {
  const hasUnion = ids.some((id) => UNION_HOUSE_IDS.includes(id));
  const regionalIds = ids.filter((id) => REGIONAL_HOUSE_IDS.includes(id));
  const hasAllRegionals = REGIONAL_HOUSE_IDS.every((r) => regionalIds.includes(r));

  if (hasUnion && regionalIds.length === 0) {
    return 'Abrangência: Somente União (Westminster)';
  }
  if (hasUnion && regionalIds.length > 0) {
    return 'Abrangência: União & Parlamentos Regionais';
  }
  if (!hasUnion && hasAllRegionals) {
    return 'Abrangência: Todos os Parlamentos Regionais';
  }
  if (!hasUnion && regionalIds.length === 1) {
    const reg = regionalIds[0];
    const nationName =
      reg === 'england'
        ? 'Inglaterra'
        : reg === 'scotland'
        ? 'Escócia'
        : reg === 'wales'
        ? 'País de Gales'
        : 'Irlanda do Norte';
    return `Abrangência: Regional Exclusiva • ${nationName}`;
  }
  return 'Abrangência: Parlamentos Regionais';
}

export function getCalendarScopeBadgeLabel(el: Election): string {
  return getScopeBadgeFromHouseIds(getElectionContestedHouseIds(el));
}

export function pickUnifiedCalendarElection(elections: Election[]): Election | null {
  const eligible = elections.filter((el) => !isExcludedFromCalendar(el));
  if (eligible.length === 0) return null;

  const byLatest = (a: Election, b: Election) =>
    (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);

  const activeUnified = eligible
    .filter(
      (el) =>
        el.status !== 'finished' &&
        Array.isArray(el.contestedHouses) &&
        el.contestedHouses.length > 0
    )
    .sort(byLatest);
  if (activeUnified.length > 0) return activeUnified[0];

  const activeAny = eligible.filter((el) => el.status !== 'finished').sort(byLatest);
  if (activeAny.length > 0) return activeAny[0];

  const unifiedAny = eligible
    .filter((el) => Array.isArray(el.contestedHouses) && el.contestedHouses.length > 0)
    .sort(byLatest);
  if (unifiedAny.length > 0) return unifiedAny[0];

  return [...eligible].sort(byLatest)[0];
}

export function getElectionHouseTags(el: Election): string[] {
  return getElectionContestedHouseIds(el).map((id) => getContestedHouseLabel(id));
}

export function getOfficialOfficeLabelPt(office: ElectionOffice): string {
  switch (office) {
    case 'commons_mps':
      return `Câmara dos Comuns (${COMMONS_SEATS_CAPACITY} cadeiras)`;
    case 'lords_peers':
      return `Casa dos Lordes (${LORDS_SEATS_CAPACITY} cadeiras)`;
    case 'pm_commons':
      return 'Câmara dos Comuns (Legado)';
    case 'fm_england':
      return 'Assembleia da Inglaterra';
    case 'fm_scotland':
      return 'Parlamento da Escócia';
    case 'fm_wales':
      return 'Parlamento do País de Gales';
    case 'fm_ni':
      return 'Assembleia da Irlanda do Norte';
    case 'mayor_london':
      return 'Jurisdição da União';
    default:
      return 'Pleito Oficial';
  }
}

/**
 * Returns the current wall-clock time parts in America/Sao_Paulo (Horário de Brasília)
 * as a comparable UTC-like timestamp so datetime-local strings entered by the Commission
 * are compared directly against Brasília's official clock.
 */
export function getBrasiliaNowComparableMs(now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const map: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = Number(p.value);
    }
    const hour = map.hour === 24 ? 0 : map.hour || 0;
    return Date.UTC(map.year || 2026, (map.month || 1) - 1, map.day || 1, hour, map.minute || 0, map.second || 0);
  } catch {
    return now.getTime();
  }
}

export function getBrasiliaClockFormatted(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
  } catch {
    return now.toLocaleString('pt-BR');
  }
}

/**
 * Returns the current wall-clock time parts in Europe/London as a comparable UTC-like timestamp.
 */
export function getLondonNowComparableMs(now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const map: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = Number(p.value);
    }
    const hour = map.hour === 24 ? 0 : map.hour || 0;
    return Date.UTC(map.year || 2026, (map.month || 1) - 1, map.day || 1, hour, map.minute || 0, map.second || 0);
  } catch {
    return now.getTime();
  }
}

export function getLondonClockFormatted(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'Europe/London',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
  } catch {
    return now.toLocaleString('pt-BR');
  }
}

/**
 * Normalizes any stored date string ("YYYY-MM-DDTHH:mm", "YYYY-MM-DD HH:mm",
 * "DD/MM/YYYY HH:mm", or full ISO timestamp) into "YYYY-MM-DDTHH:mm" in Brasília time
 * (America/Sao_Paulo) for <input type="datetime-local"> controls.
 */
export function toDatetimeLocalInputValue(raw?: string): string {
  if (!raw || !raw.trim()) return '';
  const s = raw.trim();

  const isoLocal = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2})?)?$/);
  if (isoLocal) {
    const [, y, mo, d, h = '00', mi = '00'] = isoLocal;
    return `${y}-${mo}-${d}T${h}:${mi}`;
  }

  const brMatch = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(?:às\s+)?(\d{2}):(\d{2}))?$/i);
  if (brMatch) {
    const [, d, mo, y, h = '00', mi = '00'] = brMatch;
    return `${y}-${mo}-${d}T${h}:${mi}`;
  }

  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    const brasiliaMs = getBrasiliaNowComparableMs(new Date(parsed));
    const dt = new Date(brasiliaMs);
    const y = dt.getUTCFullYear();
    const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    const h = String(dt.getUTCHours()).padStart(2, '0');
    const mi = String(dt.getUTCMinutes()).padStart(2, '0');
    return `${y}-${mo}-${d}T${h}:${mi}`;
  }

  return '';
}

export interface ElectionScheduleFields {
  candidacyStart: string;
  candidacyEnd: string;
  judgmentStart: string;
  judgmentEnd: string;
  campaignStart: string;
  campaignEnd: string;
  votingStart: string;
  votingEnd: string;
}

export function formatComparableMsToLocalInput(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const h = String(dt.getUTCHours()).padStart(2, '0');
  const mi = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${y}-${mo}-${d}T${h}:${mi}`;
}

/**
 * Generates a complete sequential 4-stage electoral schedule starting today (now)
 * in Brasília time (America/Sao_Paulo):
 * Candidacy: 24h | Judgment: 12h | Campaign: 24h | Voting: 24h.
 */
export function buildDefaultElectionSchedule(now: Date = new Date()): ElectionScheduleFields {
  const baseBrMs = getBrasiliaNowComparableMs(now);
  const H = 60 * 60 * 1000;
  return {
    candidacyStart: formatComparableMsToLocalInput(baseBrMs),
    candidacyEnd: formatComparableMsToLocalInput(baseBrMs + 24 * H),
    judgmentStart: formatComparableMsToLocalInput(baseBrMs + 24 * H),
    judgmentEnd: formatComparableMsToLocalInput(baseBrMs + 36 * H),
    campaignStart: formatComparableMsToLocalInput(baseBrMs + 36 * H),
    campaignEnd: formatComparableMsToLocalInput(baseBrMs + 60 * H),
    votingStart: formatComparableMsToLocalInput(baseBrMs + 60 * H),
    votingEnd: formatComparableMsToLocalInput(baseBrMs + 84 * H),
  };
}

/**
 * When the Electoral Commission manually opens the polls (`status: 'voting'`),
 * ensures the Brasília voting window includes "now" so voters are never locked
 * out by a future `votingStart` or expired `votingEnd`.
 * Returns `null` when the current window is already open.
 */
export function buildImmediateVotingWindowPatch(
  el: Pick<Election, 'votingStart' | 'votingEnd'>,
  now: Date = new Date()
): { votingStart: string; votingEnd: string } | null {
  const nowBrMs = getBrasiliaNowComparableMs(now);
  const startMs = parseElectionDateTimeMs(el.votingStart);
  const endMs = parseElectionDateTimeMs(el.votingEnd);
  const H = 60 * 60 * 1000;

  if (
    startMs !== null &&
    endMs !== null &&
    nowBrMs >= startMs &&
    nowBrMs <= endMs
  ) {
    return null;
  }

  const originalDurationMs =
    startMs !== null && endMs !== null && endMs > startMs ? endMs - startMs : 24 * H;
  const safeDurationMs = Math.max(H, originalDurationMs);

  const nextStartMs =
    startMs !== null && startMs <= nowBrMs ? startMs : nowBrMs;
  const nextEndMs =
    endMs !== null && endMs > nowBrMs && nextStartMs <= nowBrMs
      ? endMs
      : nextStartMs + safeDurationMs;

  return {
    votingStart: formatComparableMsToLocalInput(nextStartMs),
    votingEnd: formatComparableMsToLocalInput(nextEndMs),
  };
}

/**
 * Validates that every configured stage has start < end and that stages follow
 * chronological order without going backwards in time.
 */
export function validateElectionSchedule(
  schedule: Partial<ElectionScheduleFields>
): { valid: boolean; error: string | null } {
  const pairs: Array<{
    label: string;
    start?: string;
    end?: string;
    startMs: number | null;
    endMs: number | null;
  }> = [
    {
      label: 'Registro de Candidaturas',
      start: schedule.candidacyStart,
      end: schedule.candidacyEnd,
      startMs: parseElectionDateTimeMs(schedule.candidacyStart),
      endMs: parseElectionDateTimeMs(schedule.candidacyEnd),
    },
    {
      label: 'Julgamento de Candidaturas',
      start: schedule.judgmentStart,
      end: schedule.judgmentEnd,
      startMs: parseElectionDateTimeMs(schedule.judgmentStart),
      endMs: parseElectionDateTimeMs(schedule.judgmentEnd),
    },
    {
      label: 'Campanha Eleitoral',
      start: schedule.campaignStart,
      end: schedule.campaignEnd,
      startMs: parseElectionDateTimeMs(schedule.campaignStart),
      endMs: parseElectionDateTimeMs(schedule.campaignEnd),
    },
    {
      label: 'Votação / Urnas',
      start: schedule.votingStart,
      end: schedule.votingEnd,
      startMs: parseElectionDateTimeMs(schedule.votingStart),
      endMs: parseElectionDateTimeMs(schedule.votingEnd),
    },
  ];

  let prevEndMs: number | null = null;
  let prevLabel = '';

  for (const stage of pairs) {
    if (stage.start && stage.start.trim() && stage.startMs === null) {
      return { valid: false, error: `Data de início inválida em "${stage.label}".` };
    }
    if (stage.end && stage.end.trim() && stage.endMs === null) {
      return { valid: false, error: `Data de término inválida em "${stage.label}".` };
    }
    if (stage.startMs !== null && stage.endMs !== null && stage.endMs <= stage.startMs) {
      return {
        valid: false,
        error: `Em "${stage.label}", a data de término deve ser posterior à data de início.`,
      };
    }
    if (prevEndMs !== null && stage.startMs !== null && stage.startMs < prevEndMs) {
      return {
        valid: false,
        error: `A etapa "${stage.label}" não pode iniciar antes do término de "${prevLabel}".`,
      };
    }
    if (stage.endMs !== null) {
      prevEndMs = stage.endMs;
      prevLabel = stage.label;
    } else if (stage.startMs !== null) {
      prevEndMs = stage.startMs;
      prevLabel = stage.label;
    }
  }

  return { valid: true, error: null };
}

/**
 * Parses a datetime-local string ("YYYY-MM-DDTHH:mm") or Brazilian date ("DD/MM/YYYY HH:mm")
 * into the same comparable UTC-like millisecond space as getBrasiliaNowComparableMs().
 */
export function parseElectionDateTimeMs(raw?: string): number | null {
  if (!raw || !raw.trim()) return null;
  const s = raw.trim();

  // ISO datetime-local: YYYY-MM-DDTHH:mm(:ss)?
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (isoMatch) {
    const [, y, mo, d, h = '00', mi = '00', se = '00'] = isoMatch;
    return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(se));
  }

  // DD/MM/YYYY HH:mm
  const brMatch = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(?:às\s+)?(\d{2}):(\d{2}))?$/i);
  if (brMatch) {
    const [, d, mo, y, h = '00', mi = '00'] = brMatch;
    return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), 0);
  }

  // Full ISO timestamp with timezone offset (Z or ±HH:mm) -> convert instant to Brasília wall clock
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return getBrasiliaNowComparableMs(new Date(parsed));
  }

  return null;
}

export function formatElectionDateTimePt(raw?: string): string {
  if (!raw || !raw.trim()) return 'A definir';
  const s = raw.trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (isoMatch && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    const [, y, mo, d, h, mi] = isoMatch;
    return h && mi ? `${d}/${mo}/${y} às ${h}:${mi}` : `${d}/${mo}/${y}`;
  }
  const normalized = toDatetimeLocalInputValue(s);
  if (normalized) {
    const m = normalized.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
    if (m) return `${m[3]}/${m[2]}/${m[1]} às ${m[4]}:${m[5]}`;
  }
  return s;
}

export type StageBadgeStatus = 'AGUARDANDO' | 'EM ANDAMENTO' | 'ENCERRADO';

export interface ElectionTimelineStage {
  key: 'candidacy' | 'judgment' | 'campaign' | 'voting';
  number: number;
  title: string;
  startRaw: string;
  endRaw: string;
  startLabel: string;
  endLabel: string;
  status: StageBadgeStatus;
  badgeClass: string;
  dotClass: string;
}

function resolveStageBadge(
  key: ElectionTimelineStage['key'],
  electionStatus: Election['status'],
  startRaw: string,
  endRaw: string,
  brasiliaNowMs: number
): StageBadgeStatus {
  if (electionStatus === 'finished') return 'ENCERRADO';

  const startMs = parseElectionDateTimeMs(startRaw);
  const endMs = parseElectionDateTimeMs(endRaw);

  if (startMs !== null || endMs !== null) {
    if (endMs !== null && brasiliaNowMs > endMs) return 'ENCERRADO';
    if (startMs !== null && brasiliaNowMs < startMs) return 'AGUARDANDO';
    if (startMs !== null && brasiliaNowMs >= startMs && (endMs === null || brasiliaNowMs <= endMs)) {
      return 'EM ANDAMENTO';
    }
    if (startMs === null && endMs !== null && brasiliaNowMs <= endMs) {
      return 'EM ANDAMENTO';
    }
  }

  // Fallback by election status when dates are not specified
  if (key === 'candidacy') {
    return electionStatus === 'candidacy' ? 'EM ANDAMENTO' : 'ENCERRADO';
  }
  if (key === 'judgment') {
    return electionStatus === 'candidacy' ? 'AGUARDANDO' : 'ENCERRADO';
  }
  if (key === 'campaign') {
    if (electionStatus === 'campaign') return 'EM ANDAMENTO';
    return electionStatus === 'voting' ? 'ENCERRADO' : 'AGUARDANDO';
  }
  return electionStatus === 'voting' ? 'EM ANDAMENTO' : 'AGUARDANDO';
}

function styleForStatus(status: StageBadgeStatus): { badgeClass: string; dotClass: string } {
  switch (status) {
    case 'EM ANDAMENTO':
      return {
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50',
        dotClass: 'bg-emerald-400 ring-4 ring-emerald-400/20 border-[#172554]',
      };
    case 'ENCERRADO':
      return {
        badgeClass: 'bg-slate-700/60 text-slate-300 border border-slate-500/40',
        dotClass: 'bg-slate-500 border-[#172554]',
      };
    case 'AGUARDANDO':
    default:
      return {
        badgeClass: 'bg-sky-500/15 text-sky-300 border border-sky-400/40',
        dotClass: 'bg-[#121F46] border-[#d4af37]/70',
      };
  }
}

export function buildElectionTimelineStages(
  el: Election,
  now: Date = new Date()
): ElectionTimelineStage[] {
  const brasiliaNowMs = getBrasiliaNowComparableMs(now);
  const defs: Array<{
    key: ElectionTimelineStage['key'];
    number: number;
    title: string;
    startRaw: string;
    endRaw: string;
  }> = [
    {
      key: 'candidacy',
      number: 1,
      title: 'Registro de Candidaturas',
      startRaw: el.candidacyStart || '',
      endRaw: el.candidacyEnd || '',
    },
    {
      key: 'judgment',
      number: 2,
      title: 'Julgamento de Candidaturas',
      startRaw: el.judgmentStart || '',
      endRaw: el.judgmentEnd || '',
    },
    {
      key: 'campaign',
      number: 3,
      title: 'Campanha Eleitoral',
      startRaw: el.campaignStart || '',
      endRaw: el.campaignEnd || '',
    },
    {
      key: 'voting',
      number: 4,
      title: 'Votação / Urnas',
      startRaw: el.votingStart || '',
      endRaw: el.votingEnd || '',
    },
  ];

  return defs.map((d) => {
    const status = resolveStageBadge(d.key, el.status, d.startRaw, d.endRaw, brasiliaNowMs);
    const styles = styleForStatus(status);
    return {
      ...d,
      startLabel: formatElectionDateTimePt(d.startRaw),
      endLabel: formatElectionDateTimePt(d.endRaw),
      status,
      ...styles,
    };
  });
}

export interface ElectionActionGate {
  allowed: boolean;
  status: StageBadgeStatus;
  reason: string | null;
}

export interface ElectionStageGateResult {
  stages: ElectionTimelineStage[];
  candidacy: ElectionActionGate;
  voting: ElectionActionGate;
}

/**
 * Evaluates whether candidacy registration and ballot voting are currently unlocked
 * according to both the election's active phase and the official Brasília schedule dates
 * (America/Sao_Paulo).
 */
export function getElectionStageGate(
  el: Election | null | undefined,
  now: Date = new Date()
): ElectionStageGateResult {
  if (!el) {
    return {
      stages: [],
      candidacy: {
        allowed: false,
        status: 'ENCERRADO',
        reason: 'Nenhuma eleição selecionada.',
      },
      voting: {
        allowed: false,
        status: 'ENCERRADO',
        reason: 'Nenhuma eleição selecionada.',
      },
    };
  }

  const stages = buildElectionTimelineStages(el, now);
  const candStage = stages[0];
  const voteStage = stages[3];

  let candidacy: ElectionActionGate;
  if (el.status === 'finished') {
    candidacy = {
      allowed: false,
      status: 'ENCERRADO',
      reason: 'Este pleito já foi encerrado.',
    };
  } else if (el.status !== 'candidacy') {
    candidacy = {
      allowed: false,
      status: candStage.status,
      reason: 'O período de registro de candidaturas não está aberto na fase atual deste pleito.',
    };
  } else if (candStage.status === 'AGUARDANDO') {
    candidacy = {
      allowed: false,
      status: 'AGUARDANDO',
      reason: `O registro de candidaturas abre em ${candStage.startLabel} (Horário de Brasília).`,
    };
  } else if (candStage.status === 'ENCERRADO') {
    candidacy = {
      allowed: false,
      status: 'ENCERRADO',
      reason: `O prazo de registro de candidaturas encerrou em ${candStage.endLabel} (Horário de Brasília).`,
    };
  } else {
    candidacy = {
      allowed: true,
      status: 'EM ANDAMENTO',
      reason: null,
    };
  }

  let voting: ElectionActionGate;
  if (el.status === 'finished') {
    voting = {
      allowed: false,
      status: 'ENCERRADO',
      reason: 'A votação deste pleito já foi encerrada.',
    };
  } else if (el.status !== 'voting') {
    voting = {
      allowed: false,
      status: voteStage.status,
      reason:
        voteStage.status === 'AGUARDANDO' && voteStage.startRaw
          ? `As urnas abrem em ${voteStage.startLabel} (Horário de Brasília).`
          : 'As urnas ainda não foram abertas pela Comissão Eleitoral.',
    };
  } else if (voteStage.status === 'AGUARDANDO') {
    voting = {
      allowed: false,
      status: 'AGUARDANDO',
      reason: `As urnas abrem em ${voteStage.startLabel} (Horário de Brasília).`,
    };
  } else if (voteStage.status === 'ENCERRADO') {
    voting = {
      allowed: false,
      status: 'ENCERRADO',
      reason: `O horário oficial de votação encerrou em ${voteStage.endLabel} (Horário de Brasília).`,
    };
  } else {
    voting = {
      allowed: true,
      status: 'EM ANDAMENTO',
      reason: null,
    };
  }

  return { stages, candidacy, voting };
}

export interface OverdueElectionAlert {
  stageKey: 'candidacy' | 'judgment' | 'campaign' | 'voting';
  stageTitle: string;
  deadlineLabel: string;
  message: string;
  recommendedAction: 'campaign' | 'voting' | 'finished';
  recommendedLabel: string;
}

/**
 * Checks whether the current Brasília wall-clock time (America/Sao_Paulo) has passed the scheduled end
 * of the election's active manual stage, prompting the Commission/Admin to advance or close it.
 */
export function getOverdueElectionAlert(
  el: Election | null | undefined,
  now: Date = new Date()
): OverdueElectionAlert | null {
  if (!el || el.status === 'finished') return null;
  const brasiliaNowMs = getBrasiliaNowComparableMs(now);

  if (el.status === 'candidacy') {
    const judgEnd = parseElectionDateTimeMs(el.judgmentEnd);
    const candEnd = parseElectionDateTimeMs(el.candidacyEnd);
    if (judgEnd !== null && brasiliaNowMs > judgEnd) {
      return {
        stageKey: 'judgment',
        stageTitle: 'Julgamento de Candidaturas',
        deadlineLabel: formatElectionDateTimePt(el.judgmentEnd),
        message: `O prazo de Julgamento de Candidaturas encerrou em ${formatElectionDateTimePt(el.judgmentEnd)} (Horário de Brasília). Revise as pendências e avance o pleito para Campanha ou Votação.`,
        recommendedAction: 'campaign',
        recommendedLabel: 'Iniciar Campanha',
      };
    }
    if (candEnd !== null && brasiliaNowMs > candEnd) {
      if (judgEnd !== null && brasiliaNowMs <= judgEnd) {
        return {
          stageKey: 'judgment',
          stageTitle: 'Julgamento de Candidaturas',
          deadlineLabel: formatElectionDateTimePt(el.judgmentEnd),
          message: `O prazo de inscrições encerrou em ${formatElectionDateTimePt(el.candidacyEnd)} (Horário de Brasília). O julgamento das candidaturas está aberto até ${formatElectionDateTimePt(el.judgmentEnd)}.`,
          recommendedAction: 'campaign',
          recommendedLabel: 'Iniciar Campanha',
        };
      }
      return {
        stageKey: 'candidacy',
        stageTitle: 'Registro de Candidaturas',
        deadlineLabel: formatElectionDateTimePt(el.candidacyEnd),
        message: `O prazo de Registro de Candidaturas encerrou em ${formatElectionDateTimePt(el.candidacyEnd)} (Horário de Brasília). Julgue os inscritos e avance para a próxima etapa.`,
        recommendedAction: 'campaign',
        recommendedLabel: 'Iniciar Campanha',
      };
    }
  }

  if (el.status === 'campaign') {
    const campEnd = parseElectionDateTimeMs(el.campaignEnd);
    if (campEnd !== null && brasiliaNowMs > campEnd) {
      return {
        stageKey: 'campaign',
        stageTitle: 'Campanha Eleitoral',
        deadlineLabel: formatElectionDateTimePt(el.campaignEnd),
        message: `O prazo da Campanha Eleitoral encerrou em ${formatElectionDateTimePt(el.campaignEnd)} (Horário de Brasília). Abra as urnas para votação ou ajuste o calendário.`,
        recommendedAction: 'voting',
        recommendedLabel: 'Abrir Urnas para Votação',
      };
    }
  }

  if (el.status === 'voting') {
    const voteEnd = parseElectionDateTimeMs(el.votingEnd);
    if (voteEnd !== null && brasiliaNowMs > voteEnd) {
      return {
        stageKey: 'voting',
        stageTitle: 'Votação / Urnas',
        deadlineLabel: formatElectionDateTimePt(el.votingEnd),
        message: `O horário previsto para encerramento das urnas (${formatElectionDateTimePt(el.votingEnd)} — Brasília) já passou. Encerre a votação para apurar os votos oficiais e empossar os eleitos.`,
        recommendedAction: 'finished',
        recommendedLabel: 'Apurar & Empossar Eleitos',
      };
    }
  }

  return null;
}

export interface HouseTallyReleaseState {
  released: boolean;
  status: 'LIBERADA' | 'AGENDADA' | 'AGUARDANDO';
  scheduledRaw: string;
  scheduledLabel: string | null;
}

/**
 * Evaluates whether a house's final election tally (winners, vote counts, percentages)
 * has been released publicly by the Electoral Commission either manually (`released: true`)
 * or automatically once the Brasília clock reaches the scheduled `releaseAt`.
 * Legacy finished elections with no `tallyReleaseByHouse` map remain publicly visible.
 */
export function getHouseTallyReleaseState(
  el: Election | null | undefined,
  houseId: ElectionContestedHouseId,
  now: Date = new Date()
): HouseTallyReleaseState {
  if (!el || el.status !== 'finished') {
    return {
      released: false,
      status: 'AGUARDANDO',
      scheduledRaw: '',
      scheduledLabel: null,
    };
  }

  // Legacy finished elections created before house-by-house release stay visible
  if (!el.tallyReleaseByHouse) {
    return {
      released: true,
      status: 'LIBERADA',
      scheduledRaw: '',
      scheduledLabel: null,
    };
  }

  const entry = el.tallyReleaseByHouse[houseId];
  const scheduledRaw = entry?.releaseAt?.trim() || '';
  const scheduledLabel = scheduledRaw ? formatElectionDateTimePt(scheduledRaw) : null;

  if (entry?.released === true) {
    return {
      released: true,
      status: 'LIBERADA',
      scheduledRaw,
      scheduledLabel,
    };
  }

  if (scheduledRaw) {
    const releaseMs = parseElectionDateTimeMs(scheduledRaw);
    if (releaseMs !== null) {
      const brasiliaNowMs = getBrasiliaNowComparableMs(now);
      if (brasiliaNowMs >= releaseMs) {
        return {
          released: true,
          status: 'LIBERADA',
          scheduledRaw,
          scheduledLabel,
        };
      }
      return {
        released: false,
        status: 'AGENDADA',
        scheduledRaw,
        scheduledLabel,
      };
    }
  }

  return {
    released: false,
    status: 'AGUARDANDO',
    scheduledRaw,
    scheduledLabel,
  };
}

/**
 * Deduplicates election candidates by `(houseId, userId)` so legacy docs
 * (`electionId__userId`) and modern docs (`electionId__houseId__userId`)
 * never double-count votes or render the same candidate twice.
 */
export function dedupeElectionCandidates(
  candidates: ElectionCandidate[],
  fallbackHouse: ElectionContestedHouseId,
  electionId?: string
): ElectionCandidate[] {
  const map = new Map<string, ElectionCandidate>();

  const score = (c: ElectionCandidate): number => {
    const house = (c.houseId || fallbackHouse) as ElectionContestedHouseId;
    const isModernId = Boolean(electionId && c.id === `${electionId}__${house}__${c.userId}`);
    const statusScore =
      c.status === 'approved'
        ? 4
        : c.status === 'pending'
        ? 3
        : c.status === 'rejected'
        ? 2
        : 1;
    return statusScore * 10 + (isModernId ? 5 : 0);
  };

  for (const raw of candidates || []) {
    const house = (raw.houseId || fallbackHouse) as ElectionContestedHouseId;
    const normalized: ElectionCandidate = {
      ...raw,
      houseId: house,
      votesCount: Number(raw.votesCount || 0),
    };
    const key = `${house}__${normalized.userId}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, normalized);
      continue;
    }
    const prevScore = score(prev);
    const nextScore = score(normalized);
    if (
      nextScore > prevScore ||
      (nextScore === prevScore && (normalized.createdAt || 0) >= (prev.createdAt || 0))
    ) {
      map.set(key, normalized);
    }
  }

  return Array.from(map.values());
}

/**
 * Canonical single-source vote count lookup for a candidate inside a specific house.
 */
export function getCandidateVotesForHouse(
  election: Election | null | undefined,
  houseId: ElectionContestedHouseId,
  candidate: Pick<ElectionCandidate, 'userId' | 'votesCount'>
): number {
  const houseVotesMap = election?.votesByHouse?.[houseId];
  if (houseVotesMap && typeof houseVotesMap[candidate.userId] === 'number') {
    return houseVotesMap[candidate.userId];
  }
  return Number(candidate.votesCount || 0);
}

export interface CommonsPartyStanding {
  party: string;
  seats: number;
  votes: number;
}

export interface CommonsMajoritySummary {
  totalSeats: number;
  majorityNeeded: number;
  leadingParty: string | null;
  leadingSeats: number;
  leadingVotes: number;
  runnerUpSeats: number;
  runnerUpVotes: number;
  hasAbsoluteMajority: boolean;
  hasClearLead: boolean;
  isExactTie: boolean;
  ranking: CommonsPartyStanding[];
}

/**
 * Determines the winning party in the Câmara dos Comuns from elected seats,
 * breaking seat ties by total valid votes cast in the Câmara dos Comuns.
 */
export function computeCommonsMajoritySummary(
  election: Election | null | undefined
): CommonsMajoritySummary {
  if (!election) {
    return {
      totalSeats: 0,
      majorityNeeded: 1,
      leadingParty: null,
      leadingSeats: 0,
      leadingVotes: 0,
      runnerUpSeats: 0,
      runnerUpVotes: 0,
      hasAbsoluteMajority: false,
      hasClearLead: false,
      isExactTie: false,
      ranking: [],
    };
  }

  const fallbackHouse = getHouseIdFromOffice(election.office);
  const winners =
    election.winnersByHouse?.commons ||
    (election.winners || []).filter((w) => (w.houseId || fallbackHouse) === 'commons');

  const commonsCands = dedupeElectionCandidates(
    election.candidates || [],
    fallbackHouse,
    election.id
  ).filter(
    (c) =>
      (c.houseId || fallbackHouse) === 'commons' &&
      c.status === 'approved' &&
      !isUnaffiliatedParty(c.party)
  );

  const partySeats: Record<string, number> = {};
  const partyVotes: Record<string, number> = {};

  for (const w of winners) {
    if (!w.party || isUnaffiliatedParty(w.party)) continue;
    partySeats[w.party] = (partySeats[w.party] || 0) + 1;
  }

  for (const c of commonsCands) {
    if (!c.party || isUnaffiliatedParty(c.party)) continue;
    partyVotes[c.party] = (partyVotes[c.party] || 0) + getCandidateVotesForHouse(election, 'commons', c);
    if (partySeats[c.party] === undefined) partySeats[c.party] = 0;
  }

  const ranking: CommonsPartyStanding[] = Object.keys(partySeats)
    .map((party) => ({
      party,
      seats: partySeats[party] || 0,
      votes: partyVotes[party] || 0,
    }))
    .filter((entry) => entry.seats > 0 || entry.votes > 0)
    .sort((a, b) => {
      if (b.seats !== a.seats) return b.seats - a.seats;
      if (b.votes !== a.votes) return b.votes - a.votes;
      return a.party.localeCompare(b.party);
    });

  const totalSeats = winners.filter((w) => w.party && !isUnaffiliatedParty(w.party)).length;
  const majorityNeeded = Math.floor(totalSeats / 2) + 1;
  const top = ranking[0] || null;
  const runnerUp = ranking[1] || null;

  const hasAbsoluteMajority = Boolean(top && totalSeats > 0 && top.seats >= majorityNeeded);
  const isExactTie = Boolean(
    top &&
      runnerUp &&
      top.seats === runnerUp.seats &&
      top.votes === runnerUp.votes
  );
  const hasClearLead = Boolean(
    top &&
      !isExactTie &&
      (hasAbsoluteMajority ||
        !runnerUp ||
        top.seats > runnerUp.seats ||
        top.votes > runnerUp.votes)
  );

  return {
    totalSeats,
    majorityNeeded,
    leadingParty: top?.party || null,
    leadingSeats: top?.seats || 0,
    leadingVotes: top?.votes || 0,
    runnerUpSeats: runnerUp?.seats || 0,
    runnerUpVotes: runnerUp?.votes || 0,
    hasAbsoluteMajority,
    hasClearLead,
    isExactTie,
    ranking,
  };
}
