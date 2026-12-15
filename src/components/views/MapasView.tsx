import React from 'react';
import { Compass, Crown, Landmark, MapPin, Shield, Users } from 'lucide-react';
import { UK_NATIONS, formatGBP, getNation, type NationId } from '../../data/ukData';
import type { Citizen, WorldState } from '../../types/game';
import { UkMap } from '../UkMap';

interface MapasViewProps {
  world: WorldState;
  citizens: Citizen[];
  me: Citizen;
  onNavigate: (tab: any, sub?: string) => void;
}

export const MapasView: React.FC<MapasViewProps> = ({
  world,
  citizens,
  me,
  onNavigate,
}) => {
  const unionCitizens = citizens.filter((c) => !c.suspended);
  const ukTreasury = world.treasuryBalance || 0;

  return (
    <div className="space-y-6 pb-8">
      <div className="rounded-3xl bg-gradient-to-br from-[#0F2440] via-[#132F54] to-[#1A3B66] text-white p-6 md:p-7 shadow-xl border border-white/10">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-300 mb-2">
              <Compass className="w-4 h-4" />
              Geografia Política · União & Regiões
            </div>
            <h1 className="font-serif text-2xl md:text-3xl font-bold tracking-tight">
              Mapas do Reino Unido
            </h1>
            <p className="text-sm text-white/80 mt-1 max-w-2xl">
              Explore o mapa interativo das quatro Nações do Reino (Inglaterra, Escócia, País de Gales e Irlanda do Norte),
              seus distritos eleitorais, assembleias regionais e a sede da União em Westminster.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onNavigate('powers', 'commons')}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white border border-white/20 transition cursor-pointer"
            >
              Parlamento da União
            </button>
            <button
              onClick={() => onNavigate('powers', 'devolved')}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-xs font-bold text-slate-950 transition cursor-pointer"
            >
              Casas Legislativas Regionais
            </button>
          </div>
        </div>
      </div>

      {/* Mapa Interativo Principal */}
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-4 md:p-6">
        <UkMap
          world={world}
          citizens={citizens}
          initialNation={me.nation}
          onSelectNationPower={() => onNavigate('powers', 'devolved')}
        />
      </div>

      {/* Painel Comparativo: União vs Regiões */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-1 rounded-2xl bg-[#0F2440] text-white p-5 border border-[#1E3A5F] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider mb-2">
              <Crown className="w-4 h-4" />
              União (Reino Unido)
            </div>
            <h3 className="font-serif text-lg font-bold">Westminster & Coroa</h3>
            <p className="text-xs text-white/75 mt-1">
              Parlamento do Reino Unido, 10 Downing Street e Suprema Corte em Londres.
            </p>
          </div>
          <div className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-white/10">
              <span className="text-white/70">Primeiro-Ministro</span>
              <span className="font-bold text-amber-200">{world.pmName || 'Vago'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/10">
              <span className="text-white/70">Comuns / Lordes</span>
              <span className="font-bold">{(world.commonsSeats || []).length} / {(world.lordsSeats || []).length}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/10">
              <span className="text-white/70">Cidadãos Ativos</span>
              <span className="font-bold">{unionCitizens.length}</span>
            </div>
            <div className="flex justify-between pt-1.5">
              <span className="text-white/70">Tesouro Real</span>
              <span className="font-bold text-emerald-300">{formatGBP(ukTreasury)}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {UK_NATIONS.map((nat) => {
            const natState = world.nations?.[nat.id as NationId];
            const natCitizens = unionCitizens.filter((c) => c.nation === nat.id);
            const natSeats = world.devolvedSeats?.[nat.id as NationId] || [];
            const isMine = me.nation === nat.id;
            return (
              <div
                key={nat.id}
                className={`rounded-2xl bg-white p-5 border shadow-sm transition ${
                  isMine ? 'border-[#1D4ED8] ring-2 ring-blue-100' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full inline-block"
                        style={{ backgroundColor: nat.color }}
                      />
                      <h3 className="font-serif text-lg font-bold text-slate-900">{nat.name}</h3>
                      {isMine && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                          Sua Região
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      Capital: {nat.capital} · {nat.symbol}
                    </p>
                  </div>
                  <button
                    onClick={() => onNavigate('powers', 'devolved')}
                    className="text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 transition cursor-pointer"
                  >
                    Assembleia
                  </button>
                </div>

                <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Landmark className="w-3.5 h-3.5" /> Casa Legislativa
                    </span>
                    <span className="font-semibold text-slate-800 text-right">{nat.assemblyName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5" /> Primeiro-Ministro Regional
                    </span>
                    <span className="font-semibold text-slate-900">
                      {natState?.firstMinisterName || 'Vago'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> Cidadãos / Deputados Regionais
                    </span>
                    <span className="font-semibold text-slate-900">
                      {natCitizens.length} cidadãos · {natSeats.length} assentos
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tesouro Regional</span>
                    <span className="font-bold text-emerald-700">
                      {formatGBP(natState?.treasuryBalance || 0)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {getNation(nat.id).defaultConstituencies.map((c) => (
                    <span
                      key={c}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
