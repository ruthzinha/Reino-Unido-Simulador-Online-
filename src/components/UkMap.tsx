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
  /** Key matching citizen.constituency (without "(Capital)" suffix) */
  matchName: string;
  /** Exact official label displayed on the regional map */
  displayName: string;
  x: number;
  y: number;
  /** Top-left coordinate of the compact #0b1120 label badge */
  labelX: number;
  labelY: number;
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

/**
 * Contornos vetoriais orgânicos e detalhados (>35 vértices por nação)
 * representando fielmente o litoral recortado do Reino Unido:
 * - Escócia (Terras Altas, fiordes, Aberdeenshire, Hébridas, Órcades e Shetland)
 * - Inglaterra (Northumberland, Humber, The Wash, Ânglia Oriental, Tâmisa, Kent, Cornualha)
 * - País de Gales (Anglesey, Península de Llŷn, Baía de Cardigan, Pembrokeshire, Gower)
 * - Irlanda do Norte (Lough Foyle, costa de Antrim, Strangford, Carlingford e fronteira interior)
 */
const REGION_GEO: Record<
  NationId,
  {
    nationalPath: string;
    islandPaths?: string[];
    capitalCoord: { x: number; y: number };
    labelCoord: { x: number; y: number };
    zoomViewBox: string;
    districts: DistrictPin[];
  }
> = {
  scotland: {
    // 48+ vértices acompanhando o litoral escocês real e a fronteira diagonal com a Inglaterra
    nationalPath:
      'M194,28 L206,24 L218,29 L229,25 L238,29 L236,38 L229,46 L221,54 L214,62 L219,69 ' +
      'L229,74 L240,78 L252,82 L263,84 L274,89 L282,98 L287,108 L284,119 L279,130 L273,140 ' +
      'L264,148 L252,152 L245,158 L256,162 L264,167 L268,175 L260,180 L250,183 L242,188 ' +
      'L231,191 L219,195 L208,199 L197,201 L188,204 L182,199 L174,203 L165,200 L158,193 ' +
      'L162,185 L168,177 L166,168 L159,161 L153,168 L149,177 L144,173 L145,161 L149,150 ' +
      'L156,143 L149,136 L154,127 L161,122 L152,116 L147,106 L154,99 L147,91 L151,81 ' +
      'L158,76 L153,66 L160,58 L158,47 L167,40 L176,34 L184,29 Z',
    islandPaths: [
      // Shetland
      'M270,12 L276,8 L280,14 L278,22 L273,26 L268,20 Z',
      // Órcades (Orkney)
      'M236,12 L245,10 L250,16 L246,23 L238,22 L233,17 Z',
      // Hébridas Exteriores (Lewis/Harris/Uists)
      'M138,44 L146,41 L149,49 L145,58 L140,65 L136,59 L134,50 Z',
      'M130,70 L136,68 L137,77 L133,86 L128,82 L127,74 Z',
      // Ilha de Skye
      'M138,88 L147,85 L150,94 L146,102 L139,105 L134,97 Z',
      // Ilha de Mull
      'M136,122 L146,120 L149,129 L143,136 L135,132 Z',
      // Islay & Jura
      'M132,146 L140,144 L143,152 L136,158 L130,153 Z',
    ],
    capitalCoord: { x: 244, y: 164 },
    labelCoord: { x: 222, y: 112 },
    zoomViewBox: '112 4 252 214',
    districts: [
      {
        matchName: 'Terras Altas',
        displayName: 'Terras Altas',
        x: 192,
        y: 88,
        labelX: 118,
        labelY: 60,
        labelWidth: 74,
      },
      {
        matchName: 'Aberdeen',
        displayName: 'Aberdeen',
        x: 278,
        y: 114,
        labelX: 288,
        labelY: 96,
        labelWidth: 62,
      },
      {
        matchName: 'Glasgow Norte',
        displayName: 'Glasgow Norte',
        x: 204,
        y: 168,
        labelX: 116,
        labelY: 162,
        labelWidth: 84,
      },
      {
        matchName: 'Edimburgo Central',
        displayName: 'Edimburgo Central (Capital)',
        x: 244,
        y: 164,
        labelX: 210,
        labelY: 188,
        labelWidth: 146,
        isCapital: true,
      },
    ],
  },
  england: {
    // 62+ vértices com fronteira escocesa, estuário do Humber, The Wash, Ânglia Oriental,
    // estuário do Tâmisa, Kent, costa sul, Cornualha, canal de Bristol e fronteira galesa
    nationalPath:
      'M188,204 L197,201 L208,199 L219,195 L231,191 L242,188 L250,183 L258,191 L264,202 ' +
      'L268,214 L274,226 L283,236 L292,244 L298,255 L293,265 L302,271 L312,279 L318,289 ' +
      'L312,299 L302,304 L305,314 L318,313 L331,316 L342,324 L348,336 L346,349 L338,360 ' +
      'L328,367 L315,371 L306,377 L320,381 L334,386 L344,394 L338,405 L324,412 L308,415 ' +
      'L292,418 L277,417 L262,422 L246,421 L230,425 L215,422 L201,428 L188,427 L176,434 ' +
      'L162,441 L147,448 L131,452 L119,447 L125,436 L139,426 L151,416 L163,407 L176,399 ' +
      'L187,390 L199,383 L206,376 L201,366 L205,355 L203,344 L208,334 L204,323 L206,311 ' +
      'L201,301 L195,293 L188,285 L197,279 L196,269 L199,258 L194,248 L198,237 L193,227 ' +
      'L184,221 L182,211 Z',
    islandPaths: [
      // Ilha de Wight
      'M246,426 L256,424 L263,429 L255,434 L247,432 Z',
      // Ilhas Scilly
      'M108,452 L113,450 L114,455 L109,457 Z',
    ],
    capitalCoord: { x: 296, y: 384 },
    labelCoord: { x: 266, y: 312 },
    zoomViewBox: '98 184 278 278',
    districts: [
      {
        matchName: 'Liverpool',
        displayName: 'Liverpool',
        x: 204,
        y: 286,
        labelX: 112,
        labelY: 274,
        labelWidth: 62,
      },
      {
        matchName: 'Manchester Central',
        displayName: 'Manchester Central',
        x: 226,
        y: 284,
        labelX: 252,
        labelY: 254,
        labelWidth: 110,
      },
      {
        matchName: 'Birmingham Sul',
        displayName: 'Birmingham Sul',
        x: 234,
        y: 332,
        labelX: 256,
        labelY: 314,
        labelWidth: 92,
      },
      {
        matchName: 'Oxford Leste',
        displayName: 'Oxford Leste',
        x: 258,
        y: 368,
        labelX: 132,
        labelY: 356,
        labelWidth: 78,
      },
      {
        matchName: 'Westminster & Londres',
        displayName: 'Westminster & Londres (Capital)',
        x: 296,
        y: 384,
        labelX: 196,
        labelY: 422,
        labelWidth: 170,
        isCapital: true,
      },
    ],
  },
  wales: {
    // 38+ vértices acompanhando a fronteira leste, Anglesey, Península de Llŷn,
    // Baía de Cardigan, Pembrokeshire, Carmarthen, Gower e costa de Cardiff/Newport
    nationalPath:
      'M195,293 L201,301 L206,311 L204,323 L208,334 L203,344 L205,355 L201,366 L206,376 ' +
      'L198,382 L188,384 L179,388 L170,386 L163,379 L155,383 L147,377 L140,382 L132,379 ' +
      'L124,373 L118,365 L123,356 L133,352 L141,347 L147,339 L153,332 L159,324 L156,315 ' +
      'L146,311 L136,314 L128,311 L132,302 L142,296 L151,291 L160,287 L170,288 L179,286 ' +
      'L187,289 Z',
    islandPaths: [
      // Anglesey (Ynys Môn)
      'M138,274 L149,270 L156,277 L151,285 L141,286 L135,280 Z',
    ],
    capitalCoord: { x: 182, y: 376 },
    labelCoord: { x: 172, y: 332 },
    zoomViewBox: '54 246 226 178',
    districts: [
      {
        matchName: 'Bangor',
        displayName: 'Bangor',
        x: 158,
        y: 288,
        labelX: 82,
        labelY: 256,
        labelWidth: 52,
      },
      {
        matchName: 'Newport',
        displayName: 'Newport',
        x: 200,
        y: 366,
        labelX: 212,
        labelY: 340,
        labelWidth: 58,
      },
      {
        matchName: 'Swansea Oeste',
        displayName: 'Swansea Oeste',
        x: 150,
        y: 368,
        labelX: 60,
        labelY: 354,
        labelWidth: 86,
      },
      {
        matchName: 'Cardiff Central',
        displayName: 'Cardiff Central (Capital)',
        x: 182,
        y: 376,
        labelX: 112,
        labelY: 398,
        labelWidth: 136,
        isCapital: true,
      },
    ],
  },
  northern_ireland: {
    // 36+ vértices detalhando Lough Foyle, costa de Antrim, Belfast Lough,
    // Península de Ards, Strangford, Dundrum, Carlingford e fronteira interior
    nationalPath:
      'M52,193 L60,188 L68,191 L76,186 L85,184 L95,186 L103,190 L110,197 L115,206 ' +
      'L111,213 L118,216 L124,224 L122,233 L116,240 L111,246 L105,252 L96,254 L88,258 ' +
      'L80,256 L73,260 L65,256 L58,258 L50,254 L42,251 L35,246 L30,239 L34,232 L42,229 ' +
      'L38,221 L44,214 L41,206 L48,200 Z',
    islandPaths: [
      // Ilha de Rathlin
      'M92,176 L100,175 L101,179 L93,180 Z',
    ],
    capitalCoord: { x: 104, y: 224 },
    labelCoord: { x: 76, y: 214 },
    zoomViewBox: '-18 162 214 134',
    districts: [
      {
        matchName: 'Derry / Londonderry',
        displayName: 'Derry / Londonderry',
        x: 56,
        y: 198,
        labelX: -12,
        labelY: 168,
        labelWidth: 112,
      },
      {
        matchName: 'Antrim Norte',
        displayName: 'Antrim Norte',
        x: 88,
        y: 194,
        labelX: 108,
        labelY: 174,
        labelWidth: 78,
      },
      {
        matchName: 'Belfast Sul',
        displayName: 'Belfast Sul (Capital)',
        x: 104,
        y: 224,
        labelX: 70,
        labelY: 248,
        labelWidth: 120,
        isCapital: true,
      },
      {
        matchName: 'Vale do Lagan',
        displayName: 'Vale do Lagan',
        x: 88,
        y: 232,
        labelX: -10,
        labelY: 270,
        labelWidth: 82,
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
        breakdown = validCandidates
          .filter((c) => (c.votesCount || 0) > 0)
          .map((c) => ({ candidate: c, votes: c.votesCount || 0 }))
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

  const activeDistrictObj =
    regionGeo.districts.find((d) => d.matchName === selectedDistrict) || regionGeo.districts[0];

  const districtCitizens = nationCitizens.filter(
    (c) => (c.constituency || '').toLowerCase() === activeDistrictObj.matchName.toLowerCase()
  );

  function handleNationClick(id: NationId) {
    setSelectedNation(id);
    setSelectedDistrict(REGION_GEO[id].districts[0].matchName);
  }

  const visibleMapNations =
    mapScope === 'region' ? UK_NATIONS.filter((n) => n.id === selectedNation) : UK_NATIONS;

  return (
    <div className="bg-[#0b1120] border border-[#d4af37]/35 rounded-3xl overflow-hidden shadow-xl text-white">
      {/* Cabeçalho do Mapa */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-[#0b1120] via-[#111c36] to-[#0b1120] border-b border-[#d4af37]/30 flex flex-wrap items-center justify-between gap-3">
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

        <div className="flex flex-wrap items-center gap-1.5 bg-black/35 p-1 rounded-xl border border-[#d4af37]/25 shrink-0">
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
        {/* Esquerda: Mapa Vetorial Realista do Reino Unido */}
        <div className="lg:col-span-7 p-4 sm:p-5 bg-[#0b1120] relative flex flex-col justify-between min-h-[420px]">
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
              <span>{mapScope === 'uk' ? 'Toque em uma nação' : 'Mapa detalhado da região'}</span>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center rounded-2xl bg-[#070d19] border border-[#d4af37]/20 p-2">
            <svg
              viewBox={mapScope === 'uk' ? '10 0 365 468' : regionGeo.zoomViewBox}
              className="w-full max-h-[420px] drop-shadow-xl transition-all duration-300"
              role="img"
              aria-label={
                mapScope === 'uk'
                  ? 'Mapa Eleitoral Realista da União'
                  : `Mapa Regional de ${getOfficialLegislatureLabelPt(selectedNation)}`
              }
            >
              <defs>
                <pattern id="seaGridUk" width="22" height="22" patternUnits="userSpaceOnUse">
                  <path
                    d="M 22 0 L 0 0 0 22"
                    fill="none"
                    stroke="rgba(212,175,55,0.06)"
                    strokeWidth="0.6"
                  />
                </pattern>
              </defs>
              <rect x="-40" y="-20" width="460" height="510" fill="url(#seaGridUk)" />

              {visibleMapNations.map((n) => {
                const geo = REGION_GEO[n.id];
                const isSel = selectedNation === n.id;
                const sum = nationSummaries[n.id];
                const badgeText = sum.leader
                  ? `${sum.partyCode || 'Sem partido'} (${sum.totalVotes})`
                  : '0 voto(s)';
                return (
                  <g
                    key={n.id}
                    onClick={() => handleNationClick(n.id)}
                    className="cursor-pointer transition-all"
                  >
                    {/* Ilhas associadas */}
                    {(geo.islandPaths || []).map((islPath, idx) => (
                      <path
                        key={idx}
                        d={islPath}
                        fill={sum.fillColor}
                        fillOpacity={isSel || mapScope === 'region' ? 0.94 : 0.85}
                        stroke={isSel ? '#d4af37' : '#94a3b8'}
                        strokeWidth={isSel ? 1.4 : 0.8}
                        strokeLinejoin="round"
                      />
                    ))}

                    {/* Território principal com contorno geográfico detalhado */}
                    <path
                      d={geo.nationalPath}
                      fill={sum.fillColor}
                      fillOpacity={isSel || mapScope === 'region' ? 0.95 : 0.86}
                      stroke={isSel ? '#d4af37' : '#cbd5e1'}
                      strokeWidth={isSel ? 2.2 : 1.05}
                      strokeLinejoin="round"
                      className="transition-colors duration-300"
                    />

                    {mapScope === 'uk' && (
                      <>
                        <circle
                          cx={geo.capitalCoord.x}
                          cy={geo.capitalCoord.y}
                          r={n.id === 'england' ? 4.5 : 3.8}
                          fill="#d4af37"
                          stroke="#0b1120"
                          strokeWidth="1.3"
                        />
                        <rect
                          x={geo.labelCoord.x - 42}
                          y={geo.labelCoord.y - 12}
                          width="84"
                          height="24"
                          rx="4"
                          fill="#0b1120"
                          fillOpacity="0.92"
                          stroke="#d4af37"
                          strokeWidth="0.7"
                        />
                        <text
                          x={geo.labelCoord.x}
                          y={geo.labelCoord.y - 2}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="8.5"
                          fontWeight="700"
                        >
                          {n.name}
                        </text>
                        <text
                          x={geo.labelCoord.x}
                          y={geo.labelCoord.y + 8}
                          textAnchor="middle"
                          fill="#f5d77a"
                          fontSize="7.4"
                          fontWeight="700"
                        >
                          {badgeText}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}

              {/* Cidades e circunscrições organizadas no Mapa Regional (fonte 10px, #0b1120, borda dourada fina) */}
              {mapScope === 'region' &&
                regionGeo.districts.map((dist) => {
                  const isActiveDist = dist.matchName === activeDistrictObj.matchName;
                  const boxCenterX = dist.labelX + dist.labelWidth / 2;
                  const boxCenterY = dist.labelY + 8;
                  return (
                    <g
                      key={dist.displayName}
                      onClick={() => setSelectedDistrict(dist.matchName)}
                      className="cursor-pointer"
                    >
                      {/* Linha guia discreta ligando o pino ao rótulo */}
                      <line
                        x1={dist.x}
                        y1={dist.y}
                        x2={boxCenterX}
                        y2={boxCenterY}
                        stroke="#d4af37"
                        strokeWidth="0.85"
                        strokeOpacity="0.85"
                        strokeDasharray="2 1.5"
                      />
                      {/* Pino geográfico */}
                      <circle
                        cx={dist.x}
                        cy={dist.y}
                        r={isActiveDist ? 4.8 : 3.6}
                        fill={dist.isCapital ? '#d4af37' : isActiveDist ? '#38bdf8' : '#ffffff'}
                        stroke="#0b1120"
                        strokeWidth="1.2"
                      />
                      {/* Caixa compacta #0b1120 com borda dourada fina */}
                      <rect
                        x={dist.labelX}
                        y={dist.labelY}
                        width={dist.labelWidth}
                        height={16}
                        rx="3.5"
                        fill="#0b1120"
                        fillOpacity="0.96"
                        stroke={isActiveDist ? '#f5d77a' : '#d4af37'}
                        strokeWidth={isActiveDist ? 1.1 : 0.75}
                      />
                      <text
                        x={boxCenterX}
                        y={dist.labelY + 11.2}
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
        <div className="lg:col-span-5 p-5 space-y-4 bg-[#0f172a] border-t lg:border-t-0 lg:border-l border-[#d4af37]/20">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-bold text-white border border-white/15"
                  style={{ backgroundColor: selectedSummary.fillColor }}
                >
                  {selectedSummary.leader
                    ? selectedSummary.partyCode || 'Sem partido'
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
            <div className="p-3.5 rounded-2xl bg-[#0b1120] border border-[#d4af37]/25 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-[#f5d77a]">
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Apuração em {nationObj.name}</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-300">
                  {selectedSummary.totalVotes} voto(s)
                </span>
              </div>

              {selectedSummary.breakdown.length === 0 ? (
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
            <div className="p-3 rounded-xl bg-[#0b1120] border border-white/10">
              <div className="text-[11px] text-slate-400">Liderança Executiva</div>
              <div className="text-xs font-bold mt-0.5 truncate text-white">
                {selectedNation === 'england'
                  ? world.pmName || 'Governo da União'
                  : natState?.firstMinisterName || 'Vago (Eleição Regional)'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0b1120] border border-white/10">
              <div className="text-[11px] text-slate-400">Tesouro &amp; Alíquota</div>
              <div className="text-xs font-bold font-mono-num mt-0.5 text-white">
                {formatGBP(natState?.treasuryBalance || 0)} · {natState?.taxRate ?? 20}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0b1120] border border-white/10">
              <div className="text-[11px] text-slate-400">Cidadãos na Região</div>
              <div className="text-xs font-bold font-mono-num mt-0.5 flex items-center gap-1 text-white">
                <Users className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>{nationCitizens.length} jogador(es)</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0b1120] border border-white/10">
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
              {regionGeo.districts.map((dist) => {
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
                        : 'bg-[#0b1120] text-slate-200 border-[#d4af37]/30 hover:bg-white/5'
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
          <div className="p-3.5 rounded-2xl bg-[#0b1120] border border-white/10 space-y-2">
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
