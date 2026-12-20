import React, { useEffect, useMemo, useState } from 'react';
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
import { CitizenAvatar, CrownSvg, UnionJackSvg } from './UkSymbols';

interface UkMapProps {
  world: WorldState;
  citizens: Citizen[];
  election?: Election | null;
  initialNation?: NationId;
  onSelectNationPower?: (nationId: NationId) => void;
}

interface DistrictPin {
  name: string;
  x: number;
  y: number;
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

const REGION_GEO: Record<
  NationId,
  {
    nationalPath: string;
    capitalCoord: { x: number; y: number };
    labelCoord: { x: number; y: number };
    zoomViewBox: string;
    districts: DistrictPin[];
  }
> = {
  scotland: {
    nationalPath:
      'M162,28 L215,24 L232,48 L220,76 L246,98 L235,126 L208,142 L222,162 L190,174 L166,162 L145,172 L134,148 L122,118 L136,88 L128,60 L148,40 Z',
    capitalCoord: { x: 208, y: 146 },
    labelCoord: { x: 180, y: 98 },
    zoomViewBox: '110 15 155 170',
    districts: [
      { name: 'Edimburgo Central', x: 208, y: 146, isCapital: true },
      { name: 'Glasgow Norte', x: 170, y: 148 },
      { name: 'Aberdeen', x: 228, y: 96 },
      { name: 'Terras Altas', x: 162, y: 74 },
    ],
  },
  england: {
    nationalPath:
      'M166,162 L190,174 L222,162 L238,195 L268,225 L292,265 L312,292 L298,332 L308,358 L278,376 L235,382 L182,395 L136,412 L112,400 L144,376 L168,355 L178,330 L178,295 L176,245 L162,218 L164,185 Z',
    capitalCoord: { x: 266, y: 344 },
    labelCoord: { x: 235, y: 278 },
    zoomViewBox: '100 152 225 268',
    districts: [
      { name: 'Westminster & Londres', x: 266, y: 344, isCapital: true },
      { name: 'Manchester Central', x: 202, y: 246 },
      { name: 'Birmingham Sul', x: 214, y: 292 },
      { name: 'Oxford Leste', x: 235, y: 332 },
      { name: 'Liverpool', x: 182, y: 252 },
    ],
  },
  wales: {
    nationalPath:
      'M162,248 L178,255 L178,295 L178,330 L152,344 L126,334 L120,308 L138,284 L132,262 Z',
    capitalCoord: { x: 160, y: 332 },
    labelCoord: { x: 152, y: 298 },
    zoomViewBox: '108 238 85 118',
    districts: [
      { name: 'Cardiff Central', x: 160, y: 332, isCapital: true },
      { name: 'Swansea Oeste', x: 138, y: 328 },
      { name: 'Bangor', x: 148, y: 262 },
      { name: 'Newport', x: 170, y: 325 },
    ],
  },
  northern_ireland: {
    nationalPath:
      'M56,162 L92,156 L112,174 L106,204 L84,218 L52,208 L44,186 Z',
    capitalCoord: { x: 102, y: 202 },
    labelCoord: { x: 74, y: 170 },
    zoomViewBox: '32 142 96 90',
    districts: [
      { name: 'Belfast Sul', x: 100, y: 188, isCapital: true },
      { name: 'Derry / Londonderry', x: 64, y: 168 },
      { name: 'Vale do Lagan', x: 86, y: 202 },
      { name: 'Antrim Norte', x: 88, y: 166 },
    ],
  },
};

const NEUTRAL_NO_VOTES_COLOR = '#334155';
const UNAFFILIATED_LEADER_COLOR = '#64748B';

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

  const validCandidates = (election.candidates || []).filter(
    (c) => c.status !== 'rejected' && c.status !== 'revoked'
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

  // Fallback when per-voter nation map isn't populated (legacy ballots or regional candidate totals)
  if (breakdown.length === 0) {
    if (election.nationScope === nationId) {
      breakdown = validCandidates
        .filter((c) => (c.votesCount || 0) > 0)
        .map((c) => ({ candidate: c, votes: c.votesCount || 0 }))
        .sort((a, b) => b.votes - a.votes);
    } else if (election.nationScope === 'uk') {
      const sameNationCands = validCandidates
        .filter((c) => c.nation === nationId && (c.votesCount || 0) > 0)
        .map((c) => ({ candidate: c, votes: c.votesCount || 0 }))
        .sort((a, b) => b.votes - a.votes);

      if (sameNationCands.length > 0) {
        breakdown = sameNationCands;
      } else if (nationId === 'england') {
        const overall = validCandidates
          .filter((c) => (c.votesCount || 0) > 0)
          .map((c) => ({ candidate: c, votes: c.votesCount || 0 }))
          .sort((a, b) => b.votes - a.votes);
        breakdown = overall;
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

  const nationSummaries = useMemo(() => {
    const entries = UK_NATIONS.map((n) => [n.id, computeNationSummary(election, n.id)] as const);
    return Object.fromEntries(entries) as Record<NationId, NationElectoralSummary>;
  }, [election]);

  const activeTotalElectionVotes = useMemo(() => {
    if (!election) return 0;
    return (election.candidates || []).reduce((acc, c) => acc + (c.votesCount || 0), 0);
  }, [election]);

  const overallLeader = useMemo(() => {
    if (!election) return null;
    const sorted = [...(election.candidates || [])]
      .filter((c) => c.status !== 'rejected' && c.status !== 'revoked')
      .sort((a, b) => (b.votesCount || 0) - (a.votesCount || 0));
    return sorted[0] && (sorted[0].votesCount || 0) > 0 ? sorted[0] : null;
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
  const regionGeo = REGION_GEO[selectedNation];
  const selectedSummary = nationSummaries[selectedNation];
  const natState = world.nations?.[selectedNation];
  const nationCitizens = citizens.filter((c) => c.nation === selectedNation);
  const devolvedSeats = world.devolvedSeats?.[selectedNation] || [];

  const activeDistrictName =
    selectedDistrict && regionGeo.districts.some((d) => d.name === selectedDistrict)
      ? selectedDistrict
      : regionGeo.districts[0].name;

  const districtCitizens = nationCitizens.filter(
    (c) => (c.constituency || '').toLowerCase() === activeDistrictName.toLowerCase()
  );

  function handleNationClick(id: NationId) {
    setSelectedNation(id);
    setSelectedDistrict(REGION_GEO[id].districts[0].name);
  }

  const visibleMapNations =
    mapScope === 'region' ? UK_NATIONS.filter((n) => n.id === selectedNation) : UK_NATIONS;

  return (
    <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl overflow-hidden shadow-xs">
      {/* Map Header Bar */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-[#081733] via-[#0B2358] to-[#4B1022] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <UnionJackSvg className="w-7 h-4.5" />
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              {election ? `Apuração Visual · ${election.title}` : 'Apuração & Geografia Eleitoral'}
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold leading-tight truncate">
              {mapScope === 'uk'
                ? 'Mapa da União · Resultado por Nação'
                : `Mapa Regional · ${nationObj.name}`}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-black/25 p-1 rounded-xl border border-white/15 shrink-0">
          <button
            type="button"
            onClick={() => setMapScope('uk')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
              mapScope === 'uk' ? 'bg-amber-400 text-slate-950' : 'text-white/85 hover:bg-white/10'
            }`}
          >
            <ZoomOut className="w-3.5 h-3.5" />
            <span>Mapa da União</span>
          </button>
          <button
            type="button"
            onClick={() => setMapScope('region')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
              mapScope === 'region' ? 'bg-amber-400 text-slate-950' : 'text-white/85 hover:bg-white/10'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>Mapa Regional</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Interactive SVG Electoral Map */}
        <div className="lg:col-span-7 p-4 sm:p-5 bg-gradient-to-b from-[#0D2142] to-[#08152C] text-white relative flex flex-col justify-between min-h-[380px]">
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
                        ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                        : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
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
            <div className="flex items-center gap-1 text-[11px] text-amber-200/90">
              <Compass className="w-3.5 h-3.5" />
              <span>{mapScope === 'uk' ? 'Toque em uma nação' : 'Mapa exclusivo da região'}</span>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center">
            <svg
              viewBox={mapScope === 'uk' ? '15 10 325 415' : regionGeo.zoomViewBox}
              className="w-full max-h-[360px] drop-shadow-xl transition-all duration-300"
              role="img"
              aria-label={
                mapScope === 'uk'
                  ? 'Mapa Eleitoral da União'
                  : `Mapa Eleitoral Regional de ${nationObj.name}`
              }
            >
              <defs>
                <pattern id="seaGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.6" />
                </pattern>
              </defs>
              <rect x="0" y="0" width="400" height="440" fill="url(#seaGrid)" />

              {visibleMapNations.map((n) => {
                const geo = REGION_GEO[n.id];
                const isSel = selectedNation === n.id;
                const sum = nationSummaries[n.id];
                const badgeText = sum.leader
                  ? sum.partyCode || 'Sem partido'
                  : 'Sem votos';
                return (
                  <g
                    key={n.id}
                    onClick={() => handleNationClick(n.id)}
                    className="cursor-pointer transition-all"
                  >
                    <path
                      d={geo.nationalPath}
                      fill={sum.fillColor}
                      fillOpacity={isSel || mapScope === 'region' ? 0.92 : 0.78}
                      stroke={isSel ? '#FBBF24' : '#E2E8F0'}
                      strokeWidth={isSel ? 2.4 : 1.2}
                      strokeLinejoin="round"
                    />
                    {mapScope === 'uk' && (
                      <>
                        <circle
                          cx={geo.capitalCoord.x}
                          cy={geo.capitalCoord.y}
                          r={n.id === 'england' ? 4.8 : 4}
                          fill="#FBBF24"
                          stroke="#071327"
                          strokeWidth="1.4"
                        />
                        <text
                          x={geo.labelCoord.x}
                          y={geo.labelCoord.y - 4}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="10"
                          fontWeight="700"
                          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}
                        >
                          {n.name}
                        </text>
                        <text
                          x={geo.labelCoord.x}
                          y={geo.labelCoord.y + 8}
                          textAnchor="middle"
                          fill="#FDE68A"
                          fontSize="7.6"
                          fontWeight="800"
                          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
                        >
                          {badgeText} {sum.totalVotes > 0 ? `(${sum.totalVotes})` : ''}
                        </text>
                        <text
                          x={n.id === 'northern_ireland' ? geo.capitalCoord.x + 6 : geo.capitalCoord.x}
                          y={n.id === 'northern_ireland' ? geo.capitalCoord.y + 13 : geo.capitalCoord.y - 7}
                          textAnchor={n.id === 'northern_ireland' ? 'start' : 'middle'}
                          fill="#FDE68A"
                          fontSize="7.4"
                          fontWeight="700"
                          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
                        >
                          {n.capital} (Capital)
                        </text>
                      </>
                    )}
                  </g>
                );
              })}

              {mapScope === 'region' &&
                regionGeo.districts.map((dist) => {
                  const isActiveDist = dist.name === activeDistrictName;
                  const countInDist = nationCitizens.filter(
                    (c) => (c.constituency || '').toLowerCase() === dist.name.toLowerCase()
                  ).length;
                  return (
                    <g
                      key={dist.name}
                      onClick={() => setSelectedDistrict(dist.name)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={dist.x}
                        cy={dist.y}
                        r={isActiveDist ? 6 : 4.2}
                        fill={dist.isCapital ? '#FBBF24' : isActiveDist ? '#38BDF8' : '#FFFFFF'}
                        stroke="#071327"
                        strokeWidth="1.4"
                      />
                      <text
                        x={dist.x}
                        y={dist.y - 8}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize={isActiveDist ? '7.2' : '6.2'}
                        fontWeight="700"
                        style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
                      >
                        {dist.isCapital ? `${dist.name} (Capital)` : dist.name}
                        {countInDist > 0 ? ` (${countInDist})` : ''}
                      </text>
                    </g>
                  );
                })}
            </svg>
          </div>

          {/* Electoral Color Legend + Scope Toggle */}
          <div className="mt-2 pt-3 border-t border-white/15 space-y-2 text-[11px] text-blue-100/90">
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
                  className="w-2.5 h-2.5 rounded-xs border border-white/25"
                  style={{ backgroundColor: NEUTRAL_NO_VOTES_COLOR }}
                />
                <span className="text-blue-200/75">Sem votos apurados</span>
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
                          <strong className="text-amber-300">{overallLeader.politicalName}</strong>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <strong>União (Westminster):</strong> PM ({world.pmName || 'Vago'})
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMapScope(mapScope === 'uk' ? 'region' : 'uk')}
                className="text-amber-300 font-bold hover:underline"
              >
                {mapScope === 'uk' ? `Ver Mapa Regional (${nationObj.name}) →` : '← Ver Mapa da União'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Electoral Tally & Region Details Panel */}
        <div className="lg:col-span-5 p-5 space-y-4 bg-[var(--card)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                  style={{ backgroundColor: selectedSummary.fillColor }}
                >
                  {selectedSummary.leader
                    ? selectedSummary.partyCode || 'Sem partido'
                    : nationObj.symbol}
                </span>
                <span className="text-xs font-bold text-[var(--ink-soft)]">
                  Capital: {nationObj.capital}
                </span>
              </div>
              <h4 className="font-display text-xl font-bold mt-1">{nationObj.name}</h4>
              <div className="text-xs text-[var(--ink-soft)]">
                {nationObj.id === 'england'
                  ? 'Governo da União (Westminster)'
                  : nationObj.legislatureName}
              </div>
            </div>
            {onSelectNationPower && nationObj.id !== 'england' && (
              <button
                type="button"
                onClick={() => onSelectNationPower(selectedNation)}
                className="px-3 py-1.5 rounded-xl bg-[#012169] text-white text-xs font-bold shrink-0"
              >
                Abrir Parlamento
              </button>
            )}
          </div>

          {/* Regional Electoral Breakdown */}
          {election && (
            <div className="p-3.5 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-amber-300">
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Apuração em {nationObj.name}</span>
                </span>
                <span className="font-mono-num text-[11px] text-[var(--ink-soft)]">
                  {selectedSummary.totalVotes} voto(s)
                </span>
              </div>

              {selectedSummary.breakdown.length === 0 ? (
                <p className="text-[11px] text-[var(--ink-soft)]">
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
                              <span className="text-[10px] text-[var(--ink-soft)] shrink-0">
                                Sem partido ·
                              </span>
                            )}
                            <span className="font-semibold text-white truncate">
                              {item.candidate.politicalName}
                            </span>
                          </div>
                          <span className="font-mono-num text-[11px] font-bold shrink-0">
                            {pct}% ({item.votes})
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[var(--line)] overflow-hidden">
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

          {/* Union vs Region KPIs */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
              <div className="text-[11px] text-[var(--ink-soft)]">Liderança Executiva</div>
              <div className="text-xs font-bold mt-0.5 truncate">
                {selectedNation === 'england'
                  ? world.pmName || 'Governo da União'
                  : natState?.firstMinisterName || 'Vago (Eleição Regional)'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
              <div className="text-[11px] text-[var(--ink-soft)]">Tesouro & Alíquota</div>
              <div className="text-xs font-bold font-mono-num mt-0.5">
                {formatGBP(natState?.treasuryBalance || 0)} · {natState?.taxRate ?? 20}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
              <div className="text-[11px] text-[var(--ink-soft)]">Cidadãos na Região</div>
              <div className="text-xs font-bold font-mono-num mt-0.5 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-amber-300" />
                <span>{nationCitizens.length} jogador(es)</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
              <div className="text-[11px] text-[var(--ink-soft)]">
                {selectedNation === 'england' ? 'Sede da União' : 'Bancada Regional'}
              </div>
              <div className="text-xs font-bold font-mono-num mt-0.5 flex items-center gap-1">
                <Landmark className="w-3.5 h-3.5 text-[#C8102E]" />
                <span>
                  {selectedNation === 'england'
                    ? 'Westminster (Londres)'
                    : `${devolvedSeats.length} representante(s)`}
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Districts & Capital Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#C8102E]" />
                <span>Distritos & Capital de {nationObj.name}</span>
              </span>
              <span className="text-[11px] font-normal text-[var(--ink-soft)]">
                Toque para filtrar
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {regionGeo.districts.map((dist) => {
                const isSel = dist.name === activeDistrictName;
                return (
                  <button
                    key={dist.name}
                    type="button"
                    onClick={() => {
                      setSelectedDistrict(dist.name);
                      setMapScope('region');
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      isSel
                        ? 'bg-[#0F244D] text-[#E8C966] border-[#D4AF37]'
                        : 'bg-[var(--paper)] border-[var(--line)] hover:bg-[var(--paper-2)]'
                    }`}
                  >
                    {dist.isCapital && <Star className="w-3 h-3 text-[#D4AF37]" />}
                    <span>{dist.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Players in Selected District / Nation */}
          <div className="p-3.5 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
            <div className="text-xs font-bold">
              Ativos em {activeDistrictName} ({districtCitizens.length})
            </div>
            {districtCitizens.length === 0 ? (
              <p className="text-[11px] text-[var(--ink-soft)]">
                {nationCitizens.length > 0
                  ? `Nenhum cidadão vinculado a ${activeDistrictName}. Em ${nationObj.name} há ${nationCitizens.length} cidadão(s) no total.`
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
                          <div className="font-bold truncate">{c.politicalName}</div>
                          <div className="text-[10px] text-[var(--ink-soft)] truncate">
                            {c.royalTitle || c.roleBadge || 'Cidadão'}
                          </div>
                        </div>
                      </div>
                      {unaffiliated ? (
                        <span className="text-[10px] text-[var(--ink-soft)] shrink-0">
                          Sem partido
                        </span>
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
