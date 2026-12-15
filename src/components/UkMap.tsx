import React, { useState } from 'react';
import { Compass, Landmark, MapPin, Users, ZoomIn, ZoomOut } from 'lucide-react';
import {
  UK_NATIONS,
  formatGBP,
  getNation,
  getParty,
  type NationId,
} from '../data/ukData';
import type { Citizen, WorldState } from '../types/game';
import { CitizenAvatar, CrownSvg, UnionJackSvg } from './UkSymbols';

interface UkMapProps {
  world: WorldState;
  citizens: Citizen[];
  initialNation?: NationId;
  onSelectNationPower?: (nationId: NationId) => void;
}

interface DistrictPin {
  name: string;
  x: number;
  y: number;
  isCapital?: boolean;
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
    capitalCoord: { x: 100, y: 188 },
    labelCoord: { x: 78, y: 186 },
    zoomViewBox: '32 142 96 90',
    districts: [
      { name: 'Belfast Sul', x: 100, y: 188, isCapital: true },
      { name: 'Derry / Londonderry', x: 64, y: 168 },
      { name: 'Vale do Lagan', x: 86, y: 202 },
      { name: 'Antrim Norte', x: 88, y: 166 },
    ],
  },
};

export function UkMap({
  world,
  citizens,
  initialNation = 'england',
  onSelectNationPower,
}: UkMapProps) {
  const [selectedNation, setSelectedNation] = useState<NationId>(initialNation);
  const [mapScope, setMapScope] = useState<'uk' | 'region'>('uk');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');

  const nationObj = getNation(selectedNation);
  const regionGeo = REGION_GEO[selectedNation];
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

  return (
    <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl overflow-hidden shadow-xs">
      {/* Map Header Bar */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-[#081733] via-[#0B2358] to-[#4B1022] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <UnionJackSvg className="w-7 h-4.5" />
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Geografia Política · União & Regiões
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold leading-tight">
              {mapScope === 'uk'
                ? 'Mapa do Reino Unido & Capitais'
                : `Mapa Regional: ${nationObj.name} (${nationObj.capital})`}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-black/25 p-1 rounded-xl border border-white/15">
          <button
            type="button"
            onClick={() => setMapScope('uk')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              mapScope === 'uk' ? 'bg-amber-400 text-slate-950' : 'text-white/85 hover:bg-white/10'
            }`}
          >
            <ZoomOut className="w-3.5 h-3.5" />
            <span>Mapa do País (União)</span>
          </button>
          <button
            type="button"
            onClick={() => setMapScope('region')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              mapScope === 'region' ? 'bg-amber-400 text-slate-950' : 'text-white/85 hover:bg-white/10'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>Mapa da Região</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Interactive SVG Map Canvas */}
        <div className="lg:col-span-7 p-4 sm:p-5 bg-gradient-to-b from-[#0D2142] to-[#08152C] text-white relative flex flex-col justify-between min-h-[370px]">
          {/* Nation Quick Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 z-10 mb-2">
            <div className="flex flex-wrap gap-1.5">
              {UK_NATIONS.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleNationClick(n.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 ${
                    selectedNation === n.id
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                      : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: n.color }} />
                  <span>{n.name}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-amber-200/90">
              <Compass className="w-3.5 h-3.5" />
              <span>{mapScope === 'uk' ? 'Toque em uma nação' : 'Toque em um distrito'}</span>
            </div>
          </div>

          {/* Interactive SVG */}
          <div className="flex-1 flex items-center justify-center">
            <svg
              viewBox={mapScope === 'uk' ? '15 10 325 415' : regionGeo.zoomViewBox}
              className="w-full max-h-[360px] drop-shadow-xl transition-all duration-300"
              role="img"
              aria-label={mapScope === 'uk' ? 'Mapa Interativo do Reino Unido' : `Mapa da Região ${nationObj.name}`}
            >
              {/* Subtle Sea Grid Lines */}
              <defs>
                <pattern id="seaGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.6" />
                </pattern>
              </defs>
              <rect x="0" y="0" width="400" height="440" fill="url(#seaGrid)" />

              {/* 4 Nation Polygons */}
              {UK_NATIONS.map((n) => {
                const geo = REGION_GEO[n.id];
                const isSel = selectedNation === n.id;
                const dimmed = mapScope === 'region' && !isSel;
                return (
                  <g
                    key={n.id}
                    onClick={() => handleNationClick(n.id)}
                    className="cursor-pointer transition-opacity"
                    style={{ opacity: dimmed ? 0.18 : 1 }}
                  >
                    <path
                      d={geo.nationalPath}
                      fill={n.color}
                      fillOpacity={isSel ? 0.92 : 0.62}
                      stroke={isSel ? '#FBBF24' : '#E2E8F0'}
                      strokeWidth={isSel ? 2.4 : 1.1}
                      strokeLinejoin="round"
                    />
                    {mapScope === 'uk' && (
                      <>
                        {/* Capital Marker */}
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
                          y={geo.labelCoord.y}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="10"
                          fontWeight="700"
                          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
                        >
                          {n.name}
                        </text>
                        <text
                          x={geo.capitalCoord.x}
                          y={geo.capitalCoord.y - 7}
                          textAnchor="middle"
                          fill="#FDE68A"
                          fontSize="8"
                          fontWeight="700"
                          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}
                        >
                          ★ {n.capital}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}

              {/* District Pins inside Zoomed Region Mode */}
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
                        {dist.isCapital ? `★ ${dist.name}` : dist.name}
                        {countInDist > 0 ? ` (${countInDist})` : ''}
                      </text>
                    </g>
                  );
                })}
            </svg>
          </div>

          {/* Union vs Regional Distinction Strip */}
          <div className="mt-2 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-100/90">
            <div className="flex items-center gap-1.5">
              <CrownSvg className="w-4 h-4" />
              <span>
                <strong>União (Westminster · Londres):</strong> Coroa, Comuns, Lordes, PM ({world.pmName || 'Em Eleição'})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMapScope(mapScope === 'uk' ? 'region' : 'uk')}
              className="text-amber-300 font-bold hover:underline"
            >
              {mapScope === 'uk' ? `Ampliar ${nationObj.name} →` : '← Ver Todo Reino Unido'}
            </button>
          </div>
        </div>

        {/* Right Region & Capital Details Panel */}
        <div className="lg:col-span-5 p-5 space-y-4 bg-[var(--card)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                  style={{ backgroundColor: nationObj.color }}
                >
                  {nationObj.symbol}
                </span>
                <span className="text-xs font-bold text-[var(--ink-soft)]">
                  Capital: {nationObj.capital}
                </span>
              </div>
              <h4 className="font-display text-xl font-bold mt-1">{nationObj.name}</h4>
              <div className="text-xs text-[var(--ink-soft)]">{nationObj.assemblyName}</div>
            </div>
            {onSelectNationPower && (
              <button
                type="button"
                onClick={() => onSelectNationPower(selectedNation)}
                className="px-3 py-1.5 rounded-xl bg-[#012169] text-white text-xs font-bold shrink-0"
              >
                Abrir Região
              </button>
            )}
          </div>

          {/* Union vs Region KPIs */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
              <div className="text-[11px] text-[var(--ink-soft)]">Liderança Regional</div>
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
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      isSel
                        ? 'bg-gradient-to-r from-[#1D4ED8] to-[#012169] text-white border-amber-300/60'
                        : 'bg-[var(--paper)] border-[var(--line)] hover:bg-[var(--paper-2)]'
                    }`}
                  >
                    {dist.isCapital ? `★ ${dist.name}` : dist.name}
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
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: p.color }}
                      >
                        {c.party}
                      </span>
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
