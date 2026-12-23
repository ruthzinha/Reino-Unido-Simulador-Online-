import {
  COMMONS_SEATS_CAPACITY,
  DEVOLVED_SEATS_CAPACITY,
  LORDS_SEATS_CAPACITY,
  type NationId,
} from '../data/ukData';
import type { Election, ElectionContestedHouseId, ElectionOffice } from '../types/game';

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
    label: `Casa dos Comuns (${COMMONS_SEATS_CAPACITY} cadeiras)`,
    shortLabel: 'Casa dos Comuns',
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
    .replace(/C[âa]mara dos Comuns/gi, 'Casa dos Comuns')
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
      return `Casa dos Comuns (${COMMONS_SEATS_CAPACITY} cadeiras)`;
    case 'lords_peers':
      return `Casa dos Lordes (${LORDS_SEATS_CAPACITY} cadeiras)`;
    case 'pm_commons':
      return 'Chefia de Governo (Casa dos Comuns)';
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
 * Returns the current wall-clock time parts in Europe/London as a comparable UTC-like timestamp
 * so datetime-local strings entered by the Commission are compared directly against London's clock.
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
 * Parses a datetime-local string ("YYYY-MM-DDTHH:mm") or Brazilian date ("DD/MM/YYYY HH:mm")
 * into the same comparable UTC-like millisecond space as getLondonNowComparableMs().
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

  return null;
}

export function formatElectionDateTimePt(raw?: string): string {
  if (!raw || !raw.trim()) return 'A definir';
  const s = raw.trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (isoMatch) {
    const [, y, mo, d, h, mi] = isoMatch;
    return h && mi ? `${d}/${mo}/${y} às ${h}:${mi}` : `${d}/${mo}/${y}`;
  }
  return s;
}

export type StageBadgeStatus = 'ABERTO' | 'EM JULGAMENTO' | 'AGUARDANDO' | 'FECHADA';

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
  londonNowMs: number
): StageBadgeStatus {
  if (electionStatus === 'finished') return 'FECHADA';

  const startMs = parseElectionDateTimeMs(startRaw);
  const endMs = parseElectionDateTimeMs(endRaw);

  if (startMs !== null || endMs !== null) {
    if (endMs !== null && londonNowMs > endMs) return 'FECHADA';
    if (startMs !== null && londonNowMs < startMs) return 'AGUARDANDO';
    if (startMs !== null && londonNowMs >= startMs && (endMs === null || londonNowMs <= endMs)) {
      return key === 'judgment' ? 'EM JULGAMENTO' : 'ABERTO';
    }
    if (startMs === null && endMs !== null && londonNowMs <= endMs) {
      return key === 'judgment' ? 'EM JULGAMENTO' : 'ABERTO';
    }
  }

  // Fallback by election status when dates are not specified
  if (key === 'candidacy') {
    return electionStatus === 'candidacy' ? 'ABERTO' : 'FECHADA';
  }
  if (key === 'judgment') {
    return electionStatus === 'candidacy' ? 'AGUARDANDO' : 'FECHADA';
  }
  if (key === 'campaign') {
    if (electionStatus === 'campaign') return 'ABERTO';
    return electionStatus === 'voting' ? 'FECHADA' : 'AGUARDANDO';
  }
  return electionStatus === 'voting' ? 'ABERTO' : 'AGUARDANDO';
}

function styleForStatus(status: StageBadgeStatus): { badgeClass: string; dotClass: string } {
  switch (status) {
    case 'ABERTO':
      return {
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50',
        dotClass: 'bg-emerald-400 ring-4 ring-emerald-400/20 border-[#0b1120]',
      };
    case 'EM JULGAMENTO':
      return {
        badgeClass: 'bg-[#d4af37]/20 text-[#f5d77a] border border-[#d4af37]/60',
        dotClass: 'bg-[#d4af37] ring-4 ring-[#d4af37]/25 border-[#0b1120]',
      };
    case 'FECHADA':
      return {
        badgeClass: 'bg-slate-700/60 text-slate-300 border border-slate-500/40',
        dotClass: 'bg-slate-500 border-[#0b1120]',
      };
    case 'AGUARDANDO':
    default:
      return {
        badgeClass: 'bg-sky-500/15 text-sky-300 border border-sky-400/40',
        dotClass: 'bg-[#0b1120] border-[#d4af37]/70',
      };
  }
}

export function buildElectionTimelineStages(
  el: Election,
  now: Date = new Date()
): ElectionTimelineStage[] {
  const londonNowMs = getLondonNowComparableMs(now);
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
    const status = resolveStageBadge(d.key, el.status, d.startRaw, d.endRaw, londonNowMs);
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

export interface OverdueElectionAlert {
  stageKey: 'candidacy' | 'judgment' | 'campaign' | 'voting';
  stageTitle: string;
  deadlineLabel: string;
  message: string;
  recommendedAction: 'campaign' | 'voting' | 'finished';
  recommendedLabel: string;
}

/**
 * Checks whether the current London wall-clock time has passed the scheduled end
 * of the election's active manual stage, prompting the Commission/Admin to advance or close it.
 */
export function getOverdueElectionAlert(
  el: Election | null | undefined,
  now: Date = new Date()
): OverdueElectionAlert | null {
  if (!el || el.status === 'finished') return null;
  const londonNowMs = getLondonNowComparableMs(now);

  if (el.status === 'candidacy') {
    const judgEnd = parseElectionDateTimeMs(el.judgmentEnd);
    const candEnd = parseElectionDateTimeMs(el.candidacyEnd);
    if (judgEnd !== null && londonNowMs > judgEnd) {
      return {
        stageKey: 'judgment',
        stageTitle: 'Julgamento de Candidaturas',
        deadlineLabel: formatElectionDateTimePt(el.judgmentEnd),
        message: `O prazo de Julgamento de Candidaturas encerrou em ${formatElectionDateTimePt(el.judgmentEnd)} (Londres). Revise as pendências e avance o pleito para Campanha ou Votação.`,
        recommendedAction: 'campaign',
        recommendedLabel: 'Iniciar Campanha',
      };
    }
    if (candEnd !== null && londonNowMs > candEnd) {
      return {
        stageKey: 'candidacy',
        stageTitle: 'Registro de Candidaturas',
        deadlineLabel: formatElectionDateTimePt(el.candidacyEnd),
        message: `O prazo de Registro de Candidaturas encerrou em ${formatElectionDateTimePt(el.candidacyEnd)} (Londres). Julgue os inscritos e avance para a próxima etapa.`,
        recommendedAction: 'campaign',
        recommendedLabel: 'Iniciar Campanha',
      };
    }
  }

  if (el.status === 'campaign') {
    const campEnd = parseElectionDateTimeMs(el.campaignEnd);
    if (campEnd !== null && londonNowMs > campEnd) {
      return {
        stageKey: 'campaign',
        stageTitle: 'Campanha Eleitoral',
        deadlineLabel: formatElectionDateTimePt(el.campaignEnd),
        message: `O prazo da Campanha Eleitoral encerrou em ${formatElectionDateTimePt(el.campaignEnd)} (Londres). Abra as urnas para votação ou ajuste o calendário.`,
        recommendedAction: 'voting',
        recommendedLabel: 'Abrir Urnas para Votação',
      };
    }
  }

  if (el.status === 'voting') {
    const voteEnd = parseElectionDateTimeMs(el.votingEnd);
    if (voteEnd !== null && londonNowMs > voteEnd) {
      return {
        stageKey: 'voting',
        stageTitle: 'Votação / Urnas',
        deadlineLabel: formatElectionDateTimePt(el.votingEnd),
        message: `O horário previsto para encerramento das urnas (${formatElectionDateTimePt(el.votingEnd)} em Londres) já passou. Encerre a votação para apurar os votos oficiais e empossar os eleitos.`,
        recommendedAction: 'finished',
        recommendedLabel: 'Apurar & Empossar Eleitos',
      };
    }
  }

  return null;
}

