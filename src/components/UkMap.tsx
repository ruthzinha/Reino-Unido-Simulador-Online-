import React, { useEffect, useMemo, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry, LineString, Polygon } from 'geojson';
import worldAtlas from 'world-atlas/countries-50m.json';
import { BarChart3, Compass, Landmark, MapPin, Star, Users, ZoomIn, ZoomOut } from 'lucide-react';
import {
  UK_NATIONS,
  formatGBP,
  getNation,
  getParty,
  getPartyCodeOrLabel,
  isUnaffiliatedParty,
  type NationId,
} from '../data/ukData';
import type { Citizen, Election, ElectionCandidate, WorldState } from '../types/game';
import {
  dedupeElectionCandidates,
  getCandidateVotesForHouse,
  getElectionContestedHouseIds,
  getHouseIdFromOffice,
} from '../utils/electionCalendar';
import { CitizenAvatar, CrownSvg, UnionJackSvg } from './UkSymbols';

interface UkMapProps {
  world: WorldState;
  citizens: Citizen[];
  election?: Election | null;
  initialNation?: NationId;
  onSelectNationPower?: (nationId: NationId) => void;
}

interface DistrictPin {
  matchName: string;
  displayName: string;
  lonLat: [number, number];
  /** Label placement offset in projected SVG pixels relative to pin (guaranteed non-overlapping) */
  dx: number;
  dy: number;
  align: 'left' | 'right' | 'center';
  labelWidth: number;
  isCapital?: boolean;
}

interface NationCandidateTally {
  candidate: ElectionCandidate;
  votes: number;
}

interface NationElectoralSummary {
  nationId: NationId;
  totalVotes: number;
  leader: ElectionCandidate | null;
  leaderVotes: number;
  fillColor: string;
  partyCode: string | null;
  partyLabel: string;
  breakdown: NationCandidateTally[];
}

const NEUTRAL_NO_VOTES_COLOR = '#1e293b';
const UNAFFILIATED_LEADER_COLOR = '#64748B';

function getOfficialLegislatureLabelPt(nationId: NationId): string {
  switch (nationId) {
    case 'scotland':
      return 'Parlamento Escocês';
    case 'wales':
      return 'Parlamento Galês';
    case 'northern_ireland':
      return 'Assembleia da Irlanda do Norte';
    case 'england':
    default:
      return 'Câmara dos Comuns · Governo da União';
  }
}

// Carrega o contorno real do Reino Unido (ISO 826) diretamente do pacote world-atlas (50m)
// sem consumo do Firebase e sem dependências de URLs externas.
const UK_FEATURE: Feature<Geometry> | null = (() => {
  try {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
    const collection = feature(topo, topo.objects.countries) as FeatureCollection<Geometry>;
    return collection.features.find((f) => String(f.id) === '826') || null;
  } catch {
    return null;
  }
})();

// Divisões internas das 4 nações em coordenadas reais [longitude, latitude],
// em sentido horário (padrão esférico obrigatório do d3-geo) para recorte exato
// sobre o contorno cartográfico real da costa britânica (50m).
const NATION_MASKS: Record<NationId, Feature<Polygon>> = {
  // Irlanda do Norte (ilha da Irlanda — estritamente a oeste do Canal do Norte)
  northern_ireland: {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [-8.6, 53.9],
          [-8.6, 55.35],
          [-6.15, 55.35],
          [-5.55, 55.28],
          [-5.32, 55.05],
          [-5.25, 53.9],
          [-8.6, 53.9],
        ],
      ],
    },
  },
  // Escócia (ao norte da fronteira Solway Firth → Cheviot Hills → Berwick e do Canal do Norte)
  scotland: {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [-9.2, 55.35],
          [-9.2, 61.5],
          [0.5, 61.5],
          [0.5, 56.2],
          [-1.5, 55.9],
          [-2.02, 55.78],
          [-2.15, 55.64],
          [-2.32, 55.48],
          [-2.58, 55.28],
          [-2.85, 55.12],
          [-3.12, 54.96],
          [-4.95, 54.96],
          [-4.45, 54.7],
          [-4.45, 54.5],
          [-5.25, 54.5],
          [-5.32, 55.05],
          [-5.55, 55.28],
          [-6.15, 55.35],
          [-9.2, 55.35],
        ],
      ],
    },
  },
  // País de Gales (a oeste da fronteira real Dee → Offa's Dyke → Monmouth → Severn)
  wales: {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [-5.7, 51.1],
          [-5.7, 53.65],
          [-3.18, 53.55],
          [-3.12, 53.24],
          [-2.96, 53.05],
          [-3.06, 52.86],
          [-3.04, 52.56],
          [-3.02, 52.34],
          [-3.1, 52.08],
          [-2.68, 51.81],
          [-2.66, 51.55],
          [-2.85, 51.35],
          [-5.7, 51.1],
        ],
      ],
    },
  },
  // Inglaterra (território exclusivo, sem invadir País de Gales ou Escócia)
  england: {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [-6.6, 49.6],
          [-6.6, 51.05],
          [-5.7, 51.1],
          [-2.85, 51.35],
          [-2.66, 51.55],
          [-2.68, 51.81],
          [-3.1, 52.08],
          [-3.02, 52.34],
          [-3.04, 52.56],
          [-3.06, 52.86],
          [-2.96, 53.05],
          [-3.12, 53.24],
          [-3.18, 53.55],
          [-5.05, 54.5],
          [-4.45, 54.5],
          [-4.45, 54.7],
          [-4.95, 54.96],
          [-3.12, 54.96],
          [-2.85, 55.12],
          [-2.58, 55.28],
          [-2.32, 55.48],
          [-2.15, 55.64],
          [-2.02, 55.78],
          [-1.5, 55.9],
          [2.4, 55.9],
          [2.4, 49.6],
          [-6.6, 49.6],
        ],
      ],
    },
  },
};

// Linhas divisórias internas entre as nações da Grã-Bretanha (recortadas pelo litoral real)
const INTERNAL_BORDERS: Feature<LineString>[] = [
  {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'LineString',
      coordinates: [
        [-3.25, 54.96],
        [-2.85, 55.12],
        [-2.58, 55.28],
        [-2.32, 55.48],
        [-2.15, 55.64],
        [-1.95, 55.8],
      ],
    },
  },
  {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'LineString',
      coordinates: [
        [-3.15, 53.28],
        [-2.96, 53.05],
        [-3.06, 52.86],
        [-3.04, 52.56],
        [-3.02, 52.34],
        [-3.1, 52.08],
        [-2.68, 51.81],
        [-2.62, 51.56],
      ],
    },
  },
];

// Retângulos geográficos em sentido horário (padrão esférico d3-geo) para fitSize centralizado
const REGION_FIT_CONFIG: Record<
  NationId,
  { box: Feature<Polygon>; padX: number; padY: number }
> = {
  england: {
    padX: 46,
    padY: 18,
    box: {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-5.85, 49.95],
            [-5.85, 55.85],
            [1.85, 55.85],
            [1.85, 49.95],
            [-5.85, 49.95],
          ],
        ],
      },
    },
  },
  scotland: {
    padX: 42,
    padY: 16,
    box: {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-7.65, 54.6],
            [-7.65, 60.88],
            [-0.7, 60.88],
            [-0.7, 54.6],
            [-7.65, 54.6],
          ],
        ],
      },
    },
  },
  wales: {
    padX: 42,
    padY: 30,
    box: {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-5.45, 51.32],
            [-5.45, 53.48],
            [-2.62, 53.48],
            [-2.62, 51.32],
            [-5.45, 51.32],
          ],
        ],
      },
    },
  },
  northern_ireland: {
    padX: 40,
    padY: 30,
    box: {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-8.22, 54.02],
            [-8.22, 55.28],
            [-5.4, 55.28],
            [-5.4, 54.02],
            [-8.22, 54.02],
          ],
        ],
      },
    },
  },
};

const NATION_META: Record<
  NationId,
  {
    capitalLonLat: [number, number];
    labelLonLat: [number, number];
    districts: DistrictPin[];
  }
> = {
  scotland: {
    capitalLonLat: [-3.18, 55.95],
    labelLonLat: [-4.05, 57.05],
    districts: [
      {
        matchName: 'Terras Altas',
        displayName: 'Terras Altas',
        lonLat: [-4.22, 57.47],
        dx: -26,
        dy: -10,
        align: 'right',
        labelWidth: 76,
      },
      {
        matchName: 'Aberdeen',
        displayName: 'Aberdeen',
        lonLat: [-2.09, 57.14],
        dx: 24,
        dy: -6,
        align: 'left',
        labelWidth: 64,
      },
      {
        matchName: 'Glasgow Norte',
        displayName: 'Glasgow Norte',
        lonLat: [-4.25, 55.86],
        dx: -24,
        dy: -2,
        align: 'right',
        labelWidth: 86,
      },
      {
        matchName: 'Edimburgo Central',
        displayName: 'Edimburgo Central (Capital)',
        lonLat: [-3.18, 55.95],
        dx: 24,
        dy: 22,
        align: 'left',
        labelWidth: 150,
        isCapital: true,
      },
    ],
  },
  england: {
    capitalLonLat: [-0.12, 51.5],
    labelLonLat: [-1.45, 52.85],
    districts: [
      {
        matchName: 'Liverpool',
        displayName: 'Liverpool',
        lonLat: [-2.99, 53.4],
        dx: -24,
        dy: 4,
        align: 'right',
        labelWidth: 62,
      },
      {
        matchName: 'Manchester Central',
        displayName: 'Manchester Central',
        lonLat: [-2.24, 53.48],
        dx: 24,
        dy: -22,
        align: 'left',
        labelWidth: 108,
      },
      {
        matchName: 'Birmingham Sul',
        displayName: 'Birmingham Sul',
        lonLat: [-1.89, 52.48],
        dx: -28,
        dy: 8,
        align: 'right',
        labelWidth: 92,
      },
      {
        matchName: 'Oxford Leste',
        displayName: 'Oxford Leste',
        lonLat: [-1.25, 51.75],
        dx: -28,
        dy: 28,
        align: 'right',
        labelWidth: 78,
      },
      {
        matchName: 'Westminster & Londres',
        displayName: 'Westminster & Londres (Capital)',
        lonLat: [-0.12, 51.5],
        dx: 0,
        dy: 40,
        align: 'center',
        labelWidth: 170,
        isCapital: true,
      },
    ],
  },
  wales: {
    capitalLonLat: [-3.17, 51.48],
    labelLonLat: [-3.75, 52.4],
    districts: [
      {
        matchName: 'Bangor',
        displayName: 'Bangor',
        lonLat: [-4.12, 53.22],
        dx: -22,
        dy: -12,
        align: 'right',
        labelWidth: 54,
      },
      {
        matchName: 'Swansea Oeste',
        displayName: 'Swansea Oeste',
        lonLat: [-3.94, 51.62],
        dx: -24,
        dy: -16,
        align: 'right',
        labelWidth: 88,
      },
      {
        matchName: 'Newport',
        displayName: 'Newport',
        lonLat: [-2.99, 51.58],
        dx: 22,
        dy: -18,
        align: 'left',
        labelWidth: 58,
      },
      {
        matchName: 'Cardiff Central',
        displayName: 'Cardiff Central (Capital)',
        lonLat: [-3.17, 51.48],
        dx: -6,
        dy: 26,
        align: 'center',
        labelWidth: 138,
        isCapital: true,
      },
    ],
  },
  northern_ireland: {
    capitalLonLat: [-5.93, 54.59],
    labelLonLat: [-6.65, 54.56],
    districts: [
      {
        matchName: 'Derry / Londonderry',
        displayName: 'Derry / Londonderry',
        lonLat: [-7.31, 54.99],
        dx: -8,
        dy: -34,
        align: 'center',
        labelWidth: 114,
      },
      {
        matchName: 'Antrim Norte',
        displayName: 'Antrim Norte',
        lonLat: [-6.21, 54.95],
        dx: 18,
        dy: -32,
        align: 'left',
        labelWidth: 80,
      },
      {
        matchName: 'Belfast Sul',
        displayName: 'Belfast Sul (Capital)',
        lonLat: [-5.93, 54.59],
        dx: 10,
        dy: -24,
        align: 'center',
        labelWidth: 120,
        isCapital: true,
      },
      {
        matchName: 'Vale do Lagan',
        displayName: 'Vale do Lagan',
        lonLat: [-6.05, 54.51],
        dx: -26,
        dy: 28,
        align: 'right',
        labelWidth: 84,
      },
    ],
  },
};

function computeNationSummary(
  election: Election | null | undefined,
  nationId: NationId
): NationElectoralSummary {
  if (!election) {
    return {
      nationId,
      totalVotes: 0,
      leader: null,
      leaderVotes: 0,
      fillColor: NEUTRAL_NO_VOTES_COLOR,
      partyCode: null,
      partyLabel: 'Sem pleito selecionado',
      breakdown: [],
    };
  }

  if (election.status === 'voting') {
    return {
      nationId,
      totalVotes: 0,
      leader: null,
      leaderVotes: 0,
      fillColor: NEUTRAL_NO_VOTES_COLOR,
      partyCode: null,
      partyLabel: 'Voto secreto',
      breakdown: [],
    };
  }

  const contestedHouses = getElectionContestedHouseIds(election);
  const fallbackHouse = getHouseIdFromOffice(election.office);
  const mapHouseId = contestedHouses.includes('commons') ? 'commons' : contestedHouses[0] || fallbackHouse;
  const validCandidates = dedupeElectionCandidates(
    election.candidates || [],
    fallbackHouse,
    election.id
  ).filter(
    (c) =>
      c.status === 'approved' &&
      !isUnaffiliatedParty(c.party) &&
      (c.houseId || fallbackHouse) === mapHouseId
  );
  const candMap = new Map(validCandidates.map((c) => [c.userId, c]));
  const natVotesRecord = election.votesByNation?.[nationId];

  let breakdown: NationCandidateTally[] = [];

  if (natVotesRecord && Object.keys(natVotesRecord).length > 0) {
    breakdown = Object.entries(natVotesRecord)
      .map(([candId, votes]) => {
        const cand = candMap.get(candId);
        return cand && votes > 0 ? { candidate: cand, votes } : null;
      })
      .filter((x): x is NationCandidateTally => Boolean(x))
      .sort((a, b) => b.votes - a.votes);
  }

  if (breakdown.length === 0) {
    if (election.nationScope === nationId) {
      breakdown = validCandidates
        .map((c) => ({ candidate: c, votes: getCandidateVotesForHouse(election, mapHouseId, c) }))
        .filter((x) => x.votes > 0)
        .sort((a, b) => b.votes - a.votes);
    } else if (election.nationScope === 'uk') {
      const sameNationCands = validCandidates
        .filter((c) => c.nation === nationId)
        .map((c) => ({ candidate: c, votes: getCandidateVotesForHouse(election, mapHouseId, c) }))
        .filter((x) => x.votes > 0)
        .sort((a, b) => b.votes - a.votes);

      if (sameNationCands.length > 0) {
        breakdown = sameNationCands;
      } else if (nationId === 'england') {
        breakdown = validCandidates
          .map((c) => ({ candidate: c, votes: getCandidateVotesForHouse(election, mapHouseId, c) }))
          .filter((x) => x.votes > 0)
          .sort((a, b) => b.votes - a.votes);
      }
    }
  }

  const totalVotes = breakdown.reduce((acc, item) => acc + item.votes, 0);
  const top = breakdown[0] || null;

  if (!top || top.votes === 0) {
    return {
      nationId,
      totalVotes: 0,
      leader: null,
      leaderVotes: 0,
      fillColor: NEUTRAL_NO_VOTES_COLOR,
      partyCode: null,
      partyLabel: 'Aguardando votos',
      breakdown,
    };
  }

  const unaffiliated = isUnaffiliatedParty(top.candidate.party);
  const partyObj = getParty(top.candidate.party);
  return {
    nationId,
    totalVotes,
    leader: top.candidate,
    leaderVotes: top.votes,
    fillColor: unaffiliated ? UNAFFILIATED_LEADER_COLOR : partyObj.color,
    partyCode: unaffiliated ? null : partyObj.code,
    partyLabel: unaffiliated ? 'Sem partido' : partyObj.shortName,
    breakdown,
  };
}

export function UkMap({
  world,
  citizens,
  election = null,
  initialNation = 'england',
  onSelectNationPower,
}: UkMapProps) {
  const defaultNation: NationId =
    election && election.nationScope !== 'uk' ? election.nationScope : initialNation;

  const [selectedNation, setSelectedNation] = useState<NationId>(defaultNation);
  const [mapScope, setMapScope] = useState<'uk' | 'region'>(() =>
    election && election.nationScope !== 'uk' ? 'region' : 'uk'
  );
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');

  useEffect(() => {
    if (election && election.nationScope !== 'uk') {
      setSelectedNation(election.nationScope);
      setMapScope('region');
    } else if (election && election.nationScope === 'uk') {
      setMapScope('uk');
    }
  }, [election?.id, election?.nationScope]);

  // Projeção cartográfica real d3-geo (geoMercator) embutida no frontend
  const svgWidth = 420;
  const svgHeight = mapScope === 'uk' ? 470 : 340;

  const mapGeometry = useMemo(() => {
    if (!UK_FEATURE) return null;
    const projection = geoMercator();
    if (mapScope === 'uk') {
      projection.fitExtent(
        [
          [34, 16],
          [svgWidth - 34, svgHeight - 16],
        ],
        UK_FEATURE
      );
    } else {
      const cfg = REGION_FIT_CONFIG[selectedNation];
      const innerW = svgWidth - cfg.padX * 2;
      const innerH = svgHeight - cfg.padY * 2;
      projection.fitSize([innerW, innerH], cfg.box);
      const [tx, ty] = projection.translate();
      projection.translate([tx + cfg.padX, ty + cfg.padY]);
    }
    const pathGen = geoPath(projection);
    const ukClipPath = pathGen(UK_FEATURE) || '';
    const nationPaths: Record<NationId, string> = {
      england: pathGen(NATION_MASKS.england) || '',
      scotland: pathGen(NATION_MASKS.scotland) || '',
      wales: pathGen(NATION_MASKS.wales) || '',
      northern_ireland: pathGen(NATION_MASKS.northern_ireland) || '',
    };
    const borderPaths = INTERNAL_BORDERS.map((b) => pathGen(b) || '').filter(Boolean);

    const project = (lonLat: [number, number]): [number, number] => {
      const pt = projection(lonLat);
      return pt ? [pt[0], pt[1]] : [svgWidth / 2, svgHeight / 2];
    };

    return { ukClipPath, nationPaths, borderPaths, project };
  }, [mapScope, selectedNation, svgHeight]);

  const nationSummaries = useMemo(() => {
    const entries = UK_NATIONS.map((n) => [n.id, computeNationSummary(election, n.id)] as const);
    return Object.fromEntries(entries) as Record<NationId, NationElectoralSummary>;
  }, [election]);

  const activeTotalElectionVotes = useMemo(() => {
    if (!election) return 0;
    const contestedHouses = getElectionContestedHouseIds(election);
    const fallbackHouse = getHouseIdFromOffice(election.office);
    const mapHouseId = contestedHouses.includes('commons') ? 'commons' : contestedHouses[0] || fallbackHouse;
    return dedupeElectionCandidates(election.candidates || [], fallbackHouse, election.id)
      .filter((c) => c.status === 'approved' && !isUnaffiliatedParty(c.party) && (c.houseId || fallbackHouse) === mapHouseId)
      .reduce((acc, c) => acc + getCandidateVotesForHouse(election, mapHouseId, c), 0);
  }, [election]);

  const overallLeader = useMemo(() => {
    if (!election) return null;
    const contestedHouses = getElectionContestedHouseIds(election);
    const fallbackHouse = getHouseIdFromOffice(election.office);
    const mapHouseId = contestedHouses.includes('commons') ? 'commons' : contestedHouses[0] || fallbackHouse;
    const sorted = dedupeElectionCandidates(election.candidates || [], fallbackHouse, election.id)
      .filter((c) => c.status === 'approved' && !isUnaffiliatedParty(c.party) && (c.houseId || fallbackHouse) === mapHouseId)
      .sort(
        (a, b) =>
          getCandidateVotesForHouse(election, mapHouseId, b) -
          getCandidateVotesForHouse(election, mapHouseId, a)
      );
    return sorted[0] && getCandidateVotesForHouse(election, mapHouseId, sorted[0]) > 0 ? sorted[0] : null;
  }, [election]);

  const activePartyLegend = useMemo(() => {
    const seen = new Map<string, { key: string; label: string; color: string }>();
    for (const n of UK_NATIONS) {
      const sum = nationSummaries[n.id];
      if (!sum.leader) continue;
      if (sum.partyCode) {
        if (!seen.has(sum.partyCode)) {
          seen.set(sum.partyCode, {
            key: sum.partyCode,
            label: `${sum.partyCode} · ${sum.partyLabel}`,
            color: sum.fillColor,
          });
        }
      } else if (!seen.has('unaffiliated')) {
        seen.set('unaffiliated', {
          key: 'unaffiliated',
          label: 'Sem partido',
          color: UNAFFILIATED_LEADER_COLOR,
        });
      }
    }
    return Array.from(seen.values());
  }, [nationSummaries]);

  const nationObj = getNation(selectedNation);
  const nationMeta = NATION_META[selectedNation];
  const selectedSummary = nationSummaries[selectedNation];
  const natState = world.nations?.[selectedNation];
  const nationCitizens = citizens.filter((c) => c.nation === selectedNation);
  const devolvedSeats = world.devolvedSeats?.[selectedNation] || [];

  const activeDistrictObj =
    nationMeta.districts.find((d) => d.matchName === selectedDistrict) || nationMeta.districts[0];

  const districtCitizens = nationCitizens.filter(
    (c) => (c.constituency || '').toLowerCase() === activeDistrictObj.matchName.toLowerCase()
  );

  function handleNationClick(id: NationId) {
    setSelectedNation(id);
    setSelectedDistrict(NATION_META[id].districts[0].matchName);
  }

  // Ordem de pintura: Inglaterra (base) -> País de Gales -> Escócia -> Irlanda do Norte
  const renderOrder: NationId[] = ['england', 'wales', 'scotland', 'northern_ireland'];
  const clipId = `ukRealCoastClip_${mapScope}_${selectedNation}`;
  const nationClipId = `ukNationMaskClip_${selectedNation}`;

  return (
    <div className="bg-[#122354] border border-[#d4af37]/35 rounded-3xl overflow-hidden shadow-xl text-white">
      {/* Cabeçalho do Mapa */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-[#122354] via-[#111c36] to-[#122354] border-b border-[#d4af37]/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <UnionJackSvg className="w-7 h-4.5" />
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
              {election ? `Apuração Visual · ${election.title}` : 'Apuração & Geografia Eleitoral'}
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold leading-tight truncate text-white">
              {mapScope === 'uk'
                ? 'Mapa da União · Resultado por Nação'
                : `${getOfficialLegislatureLabelPt(selectedNation)} · ${nationObj.name}`}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#122354]/55 p-1 rounded-xl border border-[#d4af37]/25 shrink-0">
          <button
            type="button"
            onClick={() => setMapScope('uk')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
              mapScope === 'uk'
                ? 'bg-[#d4af37] text-[#0b1120]'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <ZoomOut className="w-3.5 h-3.5" />
            <span>Mapa da União</span>
          </button>
          <button
            type="button"
            onClick={() => setMapScope('region')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
              mapScope === 'region'
                ? 'bg-[#d4af37] text-[#0b1120]'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>Mapa Regional</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Esquerda: Mapa Cartográfico Real (d3-geo + topojson-client + world-atlas 50m) */}
        <div className="lg:col-span-7 p-4 sm:p-5 bg-[#122354] relative flex flex-col justify-between min-h-[420px]">
          <div className="flex flex-wrap items-center justify-between gap-2 z-10 mb-2">
            <div className="flex flex-wrap gap-1.5">
              {UK_NATIONS.map((n) => {
                const natSum = nationSummaries[n.id];
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => handleNationClick(n.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      selectedNation === n.id
                        ? 'bg-[#d4af37] text-[#0b1120] border-[#f5d77a] shadow-xs'
                        : 'bg-white/5 text-slate-100 border-[#d4af37]/25 hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/40"
                      style={{ backgroundColor: natSum.fillColor }}
                    />
                    <span>{n.name}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-[#d4af37]/90">
              <Compass className="w-3.5 h-3.5" />
              <span>{mapScope === 'uk' ? 'Toque em uma nação' : 'Mapa cartográfico regional'}</span>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center rounded-2xl bg-[#070d19] border border-[#d4af37]/20 p-2 overflow-hidden">
            {mapGeometry && (
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full max-h-[430px] drop-shadow-xl transition-all duration-300"
                role="img"
                aria-label={
                  mapScope === 'uk'
                    ? 'Mapa Cartográfico Real do Reino Unido'
                    : `Mapa Regional de ${getOfficialLegislatureLabelPt(selectedNation)}`
                }
              >
                <defs>
                  <pattern id="seaGridRealUk" width="24" height="24" patternUnits="userSpaceOnUse">
                    <path
                      d="M 24 0 L 0 0 0 24"
                      fill="none"
                      stroke="rgba(212,175,55,0.06)"
                      strokeWidth="0.6"
                    />
                  </pattern>
                  <clipPath id={clipId}>
                    <path d={mapGeometry.ukClipPath} />
                  </clipPath>
                  {mapScope === 'region' && (
                    <clipPath id={nationClipId}>
                      <path d={mapGeometry.nationPaths[selectedNation]} />
                    </clipPath>
                  )}
                </defs>

                {/* Fundo oceânico com grade cartográfica sutil */}
                <rect x="0" y="0" width={svgWidth} height={svgHeight} fill="url(#seaGridRealUk)" />

                {/* Silhueta discreta das áreas vizinhas do Reino Unido na visão regional */}
                {mapScope === 'region' && (
                  <path
                    d={mapGeometry.ukClipPath}
                    fill="#0f172a"
                    stroke="#334155"
                    strokeWidth="0.85"
                    opacity="0.32"
                  />
                )}

                {/* Territórios das nações recortados pela costa real ISO 826 */}
                <g clipPath={`url(#${clipId})`}>
                  {mapScope === 'uk' ? (
                    <>
                      {renderOrder.map((nId) => {
                        const sum = nationSummaries[nId];
                        const isSel = selectedNation === nId;
                        return (
                          <path
                            key={nId}
                            d={mapGeometry.nationPaths[nId]}
                            fill={sum.fillColor}
                            fillOpacity={isSel ? 0.96 : 0.85}
                            onClick={() => handleNationClick(nId)}
                            className="cursor-pointer transition-colors duration-300"
                          />
                        );
                      })}

                      {/* Fronteiras internas entre Escócia–Inglaterra e País de Gales–Inglaterra */}
                      {mapGeometry.borderPaths.map((bp, idx) => (
                        <path
                          key={idx}
                          d={bp}
                          fill="none"
                          stroke="#f5d77a"
                          strokeWidth="1.2"
                          strokeDasharray="3 2"
                          strokeOpacity="0.9"
                          pointerEvents="none"
                        />
                      ))}
                    </>
                  ) : (
                    <>
                      {/* Visão Regional: preenchimento exclusivo da nação selecionada */}
                      <path
                        d={mapGeometry.nationPaths[selectedNation]}
                        fill={selectedSummary.fillColor}
                        fillOpacity="0.96"
                        className="transition-colors duration-300"
                      />
                      {/* Borda dourada da fronteira terrestre interna (recortada pela costa real) */}
                      <path
                        d={mapGeometry.nationPaths[selectedNation]}
                        fill="none"
                        stroke="#d4af37"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        pointerEvents="none"
                      />
                    </>
                  )}
                </g>

                {/* Borda dourada da costa real */}
                {mapScope === 'uk' ? (
                  <path
                    d={mapGeometry.ukClipPath}
                    fill="none"
                    stroke="#d4af37"
                    strokeWidth={1.15}
                    strokeOpacity={0.9}
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                ) : (
                  <g clipPath={`url(#${nationClipId})`}>
                    <path
                      d={mapGeometry.ukClipPath}
                      fill="none"
                      stroke="#d4af37"
                      strokeWidth={1.9}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      pointerEvents="none"
                    />
                  </g>
                )}

                {/* Etiquetas das 4 nações no Mapa da União */}
                {mapScope === 'uk' &&
                  UK_NATIONS.map((n) => {
                    const meta = NATION_META[n.id];
                    const sum = nationSummaries[n.id];
                    const [capX, capY] = mapGeometry.project(meta.capitalLonLat);
                    const [rawLblX, rawLblY] = mapGeometry.project(meta.labelLonLat);
                    // Afastamento lateral para evitar sobreposição entre as 4 etiquetas nacionais
                    const offsetX =
                      n.id === 'northern_ireland'
                        ? -58
                        : n.id === 'wales'
                        ? -52
                        : n.id === 'scotland'
                        ? 58
                        : 56;
                    const offsetY = n.id === 'england' ? 18 : n.id === 'scotland' ? -10 : 0;
                    const boxX = Math.max(8, Math.min(svgWidth - 96, rawLblX + offsetX - 44));
                    const boxY = Math.max(8, Math.min(svgHeight - 32, rawLblY + offsetY - 12));
                    const boxCx = boxX + 44;
                    const boxCy = boxY + 12;
                    const badgeText =
                      election?.status === 'voting'
                        ? 'Voto secreto'
                        : sum.leader
                        ? `${sum.partyCode || 'Partido'} (${sum.totalVotes})`
                        : '0 voto(s)';

                    return (
                      <g
                        key={n.id}
                        onClick={() => handleNationClick(n.id)}
                        className="cursor-pointer"
                      >
                        <line
                          x1={capX}
                          y1={capY}
                          x2={boxCx}
                          y2={boxCy}
                          stroke="#d4af37"
                          strokeWidth="0.75"
                          strokeOpacity="0.75"
                          strokeDasharray="2 1.5"
                        />
                        <circle
                          cx={capX}
                          cy={capY}
                          r={n.id === 'england' ? 4.2 : 3.5}
                          fill="#d4af37"
                          stroke="#0b1120"
                          strokeWidth="1.2"
                        />
                        <rect
                          x={boxX}
                          y={boxY}
                          width={88}
                          height={24}
                          rx="4"
                          fill="#0b1120"
                          fillOpacity="0.95"
                          stroke={selectedNation === n.id ? '#f5d77a' : '#d4af37'}
                          strokeWidth={selectedNation === n.id ? 1.2 : 0.75}
                        />
                        <text
                          x={boxCx}
                          y={boxY + 10}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="9.5"
                          fontWeight="700"
                        >
                          {n.name}
                        </text>
                        <text
                          x={boxCx}
                          y={boxY + 20}
                          textAnchor="middle"
                          fill="#f5d77a"
                          fontSize="8"
                          fontWeight="700"
                        >
                          {badgeText}
                        </text>
                      </g>
                    );
                  })}

                {/* Cidades e circunscrições no Mapa Regional (coordenadas lat/lon reais, fonte 10px, #0b1120) */}
                {mapScope === 'region' &&
                  nationMeta.districts.map((dist) => {
                    const [pinX, pinY] = mapGeometry.project(dist.lonLat);
                    const isActiveDist = dist.matchName === activeDistrictObj.matchName;
                    const boxH = 18;
                    const rawBoxX =
                      dist.align === 'right'
                        ? pinX + dist.dx - dist.labelWidth
                        : dist.align === 'left'
                        ? pinX + dist.dx
                        : pinX + dist.dx - dist.labelWidth / 2;
                    const rawBoxY = pinY + dist.dy - boxH / 2;
                    const boxX = Math.max(6, Math.min(svgWidth - dist.labelWidth - 6, rawBoxX));
                    const boxY = Math.max(6, Math.min(svgHeight - boxH - 6, rawBoxY));
                    const boxCx = boxX + dist.labelWidth / 2;
                    const boxCy = boxY + boxH / 2;

                    return (
                      <g
                        key={dist.displayName}
                        onClick={() => setSelectedDistrict(dist.matchName)}
                        className="cursor-pointer"
                      >
                        <line
                          x1={pinX}
                          y1={pinY}
                          x2={boxCx}
                          y2={boxCy}
                          stroke="#d4af37"
                          strokeWidth="0.9"
                          strokeOpacity="0.85"
                          strokeDasharray="2 1.5"
                        />
                        <circle
                          cx={pinX}
                          cy={pinY}
                          r={isActiveDist ? 5 : 3.8}
                          fill={dist.isCapital ? '#d4af37' : isActiveDist ? '#38bdf8' : '#ffffff'}
                          stroke="#0b1120"
                          strokeWidth="1.3"
                        />
                        <rect
                          x={boxX}
                          y={boxY}
                          width={dist.labelWidth}
                          height={boxH}
                          rx="4"
                          fill="#0b1120"
                          fillOpacity="0.96"
                          stroke={isActiveDist ? '#f5d77a' : '#d4af37'}
                          strokeWidth={isActiveDist ? 1.2 : 0.8}
                        />
                        <text
                          x={boxCx}
                          y={boxY + 12.2}
                          textAnchor="middle"
                          fill={dist.isCapital ? '#f5d77a' : '#ffffff'}
                          fontSize="10"
                          fontWeight={isActiveDist || dist.isCapital ? '700' : '600'}
                        >
                          {dist.displayName}
                        </text>
                      </g>
                    );
                  })}
              </svg>
            )}
          </div>

          {/* Legenda */}
          <div className="mt-3 pt-3 border-t border-[#d4af37]/20 space-y-2 text-[11px] text-slate-200">
            <div className="flex flex-wrap items-center gap-3">
              {activePartyLegend.map((item) => (
                <div key={item.key} className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs border border-white/30"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-semibold text-white">{item.label}</span>
                </div>
              ))}
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs border border-[#d4af37]/30"
                  style={{ backgroundColor: NEUTRAL_NO_VOTES_COLOR }}
                />
                <span className="text-slate-300">0 voto(s) apurados</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <CrownSvg className="w-4 h-4" />
                <span>
                  {election ? (
                    <>
                      <strong>Total Geral:</strong>{' '}
                      <span className="font-mono-num">{activeTotalElectionVotes} voto(s)</span>
                      {overallLeader && (
                        <>
                          {' '}
                          · Líder:{' '}
                          <strong className="text-[#f5d77a]">{overallLeader.politicalName}</strong>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <strong>Governo da União:</strong> Primeiro-Ministro ({world.pmName || 'Vago'})
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMapScope(mapScope === 'uk' ? 'region' : 'uk')}
                className="text-[#d4af37] font-bold hover:underline"
              >
                {mapScope === 'uk'
                  ? `Ver Mapa Regional (${nationObj.name}) →`
                  : '← Ver Mapa da União'}
              </button>
            </div>
          </div>
        </div>

        {/* Direita: Painel da Nação e Apuração */}
        <div className="lg:col-span-5 p-5 space-y-4 bg-[#182C61]/85 border-t lg:border-t-0 lg:border-l border-[#d4af37]/20">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-bold text-white border border-white/15"
                  style={{ backgroundColor: selectedSummary.fillColor }}
                >
                  {election?.status === 'voting'
                    ? 'Voto secreto'
                    : selectedSummary.leader
                    ? selectedSummary.partyCode || 'Partido'
                    : '0 voto(s)'}
                </span>
                <span className="text-xs font-bold text-slate-300">
                  Capital: {nationObj.capital}
                </span>
              </div>
              <h4 className="font-display text-xl font-bold mt-1 text-white">
                {selectedNation === 'england'
                  ? nationObj.name
                  : getOfficialLegislatureLabelPt(selectedNation)}
              </h4>
              <div className="text-xs text-[#d4af37]">
                {selectedNation === 'england'
                  ? 'Câmara dos Comuns · Governo da União'
                  : nationObj.name}
              </div>
            </div>
            {onSelectNationPower && nationObj.id !== 'england' && (
              <button
                type="button"
                onClick={() => onSelectNationPower(selectedNation)}
                className="px-3 py-1.5 rounded-xl bg-[#d4af37] text-[#0b1120] text-xs font-bold shrink-0"
              >
                Abrir Parlamento
              </button>
            )}
          </div>

          {/* Apuração Regional */}
          {election && (
            <div className="p-3.5 rounded-2xl bg-[#122354] border border-[#d4af37]/25 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-[#f5d77a]">
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Apuração em {nationObj.name}</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-300">
                  {election.status === 'voting'
                    ? 'Sigiloso'
                    : `${selectedSummary.totalVotes} voto(s)`}
                </span>
              </div>

              {election.status === 'voting' ? (
                <p className="text-[11px] text-amber-200/90">
                  Voto secreto ativo: a contagem e o partido líder em {nationObj.name} serão revelados após o encerramento oficial do pleito.
                </p>
              ) : selectedSummary.breakdown.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Nenhum voto computado para {nationObj.name} neste pleito ainda.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedSummary.breakdown.slice(0, 5).map((item) => {
                    const unaffiliated = isUnaffiliatedParty(item.candidate.party);
                    const pObj = getParty(item.candidate.party);
                    const barColor = unaffiliated ? UNAFFILIATED_LEADER_COLOR : pObj.color;
                    const pct =
                      selectedSummary.totalVotes > 0
                        ? Math.round((item.votes / selectedSummary.totalVotes) * 100)
                        : 0;
                    return (
                      <div key={item.candidate.userId} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {!unaffiliated ? (
                              <span
                                className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white shrink-0"
                                style={{ backgroundColor: pObj.color }}
                              >
                                {pObj.code}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 shrink-0">
                                Sem partido ·
                              </span>
                            )}
                            <span className="font-semibold text-white truncate">
                              {item.candidate.politicalName}
                            </span>
                          </div>
                          <span className="font-mono-num text-[11px] font-bold shrink-0 text-[#f5d77a]">
                            {pct}% ({item.votes})
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full transition-all duration-500"
                            style={{ width: `${pct}%`, backgroundColor: barColor }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Indicadores da Nação */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[#122354] border border-white/10">
              <div className="text-[11px] text-slate-400">Liderança Executiva</div>
              <div className="text-xs font-bold mt-0.5 truncate text-white">
                {selectedNation === 'england'
                  ? world.pmName || 'Governo da União'
                  : natState?.firstMinisterName || 'Vago (Eleição Regional)'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#122354] border border-white/10">
              <div className="text-[11px] text-slate-400">Tesouro &amp; Alíquota</div>
              <div className="text-xs font-bold font-mono-num mt-0.5 text-white">
                {formatGBP(natState?.treasuryBalance || 0)} · {natState?.taxRate ?? 20}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#122354] border border-white/10">
              <div className="text-[11px] text-slate-400">Cidadãos na Região</div>
              <div className="text-xs font-bold font-mono-num mt-0.5 flex items-center gap-1 text-white">
                <Users className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>{nationCitizens.length} jogador(es)</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#122354] border border-white/10">
              <div className="text-[11px] text-slate-400">
                {selectedNation === 'england' ? 'Sede da União' : 'Bancada Regional'}
              </div>
              <div className="text-xs font-bold font-mono-num mt-0.5 flex items-center gap-1 text-white">
                <Landmark className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>
                  {selectedNation === 'england'
                    ? 'Londres'
                    : `${devolvedSeats.length} representante(s)`}
                </span>
              </div>
            </div>
          </div>

          {/* Seletor de Circunscrições & Capital */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5 text-white">
                <MapPin className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Circunscrições &amp; Capital de {nationObj.name}</span>
              </span>
              <span className="text-[11px] font-normal text-slate-400">Toque para filtrar</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {nationMeta.districts.map((dist) => {
                const isSel = dist.matchName === activeDistrictObj.matchName;
                return (
                  <button
                    key={dist.displayName}
                    type="button"
                    onClick={() => {
                      setSelectedDistrict(dist.matchName);
                      setMapScope('region');
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      isSel
                        ? 'bg-[#d4af37] text-[#0b1120] border-[#f5d77a]'
                        : 'bg-[#122354] text-slate-200 border-[#d4af37]/30 hover:bg-white/5'
                    }`}
                  >
                    {dist.isCapital && (
                      <Star className={`w-3 h-3 ${isSel ? 'text-[#0b1120]' : 'text-[#d4af37]'}`} />
                    )}
                    <span>{dist.displayName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Jogadores ativos na circunscrição */}
          <div className="p-3.5 rounded-2xl bg-[#122354] border border-white/10 space-y-2">
            <div className="text-xs font-bold text-white">
              Ativos em {activeDistrictObj.displayName} ({districtCitizens.length})
            </div>
            {districtCitizens.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                {nationCitizens.length > 0
                  ? `Nenhum cidadão vinculado a ${activeDistrictObj.matchName}. Em ${nationObj.name} há ${nationCitizens.length} cidadão(s) no total.`
                  : `Nenhum jogador residente em ${nationObj.name} ainda.`}
              </p>
            ) : (
              <div className="space-y-2 max-h-32 overflow-y-auto">
                {districtCitizens.slice(0, 6).map((c) => {
                  const p = getParty(c.party);
                  const unaffiliated = isUnaffiliatedParty(c.party);
                  return (
                    <div key={c.userId} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <CitizenAvatar
                          avatarUrl={c.avatarUrl}
                          avatar={c.avatar}
                          name={c.politicalName}
                          partyColor={p.color}
                          sizeClass="w-7 h-7"
                          textClass="text-sm"
                          roundedClass="rounded-lg"
                        />
                        <div className="min-w-0">
                          <div className="font-bold truncate text-white">{c.politicalName}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {c.royalTitle || c.roleBadge || 'Cidadão'}
                          </div>
                        </div>
                      </div>
                      {unaffiliated ? (
                        <span className="text-[10px] text-slate-400 shrink-0">Sem partido</span>
                      ) : (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                          style={{ backgroundColor: p.color }}
                        >
                          {getPartyCodeOrLabel(c.party)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
