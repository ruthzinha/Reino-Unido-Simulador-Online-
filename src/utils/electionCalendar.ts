import {
  COMMONS_SEATS_CAPACITY,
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
  seats?: number;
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
    id: 'scotland',
    label: 'Parlamento Escocês',
    shortLabel: 'Parlamento Escocês',
    office: 'fm_scotland',
    nationScope: 'scotland',
    group: 'regional',
  },
  {
    id: 'wales',
    label: 'Parlamento Galês',
    shortLabel: 'Parlamento Galês',
    office: 'fm_wales',
    nationScope: 'wales',
    group: 'regional',
  },
  {
    id: 'northern_ireland',
    label: 'Assembleia da Irlanda do Norte',
    shortLabel: 'Assembleia da Irlanda do Norte',
    office: 'fm_ni',
    nationScope: 'northern_ireland',
    group: 'regional',
  },
];

export const UNION_HOUSE_IDS: ElectionContestedHouseId[] = ['commons', 'lords'];
export const REGIONAL_HOUSE_IDS: ElectionContestedHouseId[] = [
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

export function getElectionHouseTags(el: Election): string[] {
  if (Array.isArray(el.contestedHouses) && el.contestedHouses.length > 0) {
    return el.contestedHouses.map((id) => getContestedHouseLabel(id));
  }
  switch (el.office) {
    case 'commons_mps':
    case 'pm_commons':
      return ['Câmara dos Comuns'];
    case 'lords_peers':
      return ['Casa dos Lordes'];
    case 'fm_scotland':
      return ['Parlamento Escocês'];
    case 'fm_wales':
      return ['Parlamento Galês'];
    case 'fm_ni':
      return ['Assembleia da Irlanda do Norte'];
    default:
      if (el.nationScope === 'scotland') return ['Parlamento Escocês'];
      if (el.nationScope === 'wales') return ['Parlamento Galês'];
      if (el.nationScope === 'northern_ireland') return ['Assembleia da Irlanda do Norte'];
      return ['Câmara dos Comuns'];
  }
}

export function getOfficialOfficeLabelPt(office: ElectionOffice): string {
  switch (office) {
    case 'commons_mps':
      return `Câmara dos Comuns (${COMMONS_SEATS_CAPACITY} cadeiras)`;
    case 'lords_peers':
      return `Casa dos Lordes (${LORDS_SEATS_CAPACITY} cadeiras)`;
    case 'pm_commons':
      return 'Chefia de Governo (Câmara dos Comuns)';
    case 'fm_scotland':
      return 'Parlamento Escocês';
    case 'fm_wales':
      return 'Parlamento Galês';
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
