import React, { useMemo, useState } from 'react';
import { BarChart3, Crown, HelpCircle } from 'lucide-react';
import { formatGBP } from '../data/ukData';
import type {
  BankTransaction,
  Citizen,
  Company,
  OpenContract,
  PropertyRentalListing,
  WorldState,
} from '../types/game';
import { computeUkValueAddedGdp } from '../utils/gdpCalculator';
import { GdpMethodologyModal } from './GdpMethodologyModal';

interface GdpSummaryStripProps {
  world: WorldState;
  citizens: Citizen[];
  companies: Company[];
  propertyRentals?: PropertyRentalListing[];
  treasuryTransactions?: BankTransaction[];
  openContracts?: OpenContract[];
  onOpenFullGdp?: () => void;
}

export function GdpSummaryStrip({
  world,
  citizens,
  companies,
  propertyRentals = [],
  treasuryTransactions = [],
  openContracts = [],
  onOpenFullGdp,
}: GdpSummaryStripProps) {
  const [modalOpen, setModalOpen] = useState(false);

  const gdp = useMemo(
    () =>
      computeUkValueAddedGdp({
        world,
        citizens,
        companies,
        propertyRentals,
        transactions: treasuryTransactions,
        openContracts,
      }),
    [world, citizens, companies, propertyRentals, treasuryTransactions, openContracts]
  );

  return (
    <>
      <div className="rounded-2xl bg-[#0D1A3A] border border-[#D4AF37]/35 p-3.5 sm:p-4 space-y-3 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Crown className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <div className="text-xs font-bold text-[#F5D77A] truncate">
              PIB do Reino Unido (Valor Adicionado · S + L + B + I + E)
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/45 text-[#F5D77A] text-[11px] font-bold whitespace-nowrap transition-colors"
            >
              <HelpCircle className="w-3 h-3 shrink-0" />
              <span>Como o PIB é calculado?</span>
            </button>
            {onOpenFullGdp && (
              <button
                type="button"
                onClick={onOpenFullGdp}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#172554] hover:bg-[#1e3a8a] border border-sky-400/35 text-sky-200 text-[11px] font-bold whitespace-nowrap transition-colors"
              >
                <BarChart3 className="w-3 h-3 shrink-0" />
                <span>Painel Completo</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="rounded-xl bg-[#112046] border border-white/10 px-3 py-2">
            <div className="text-[10px] text-slate-400">PIB do Mandato</div>
            <div className="font-mono-num font-bold text-white tabular-nums mt-0.5">
              {formatGBP(gdp.mandateGdpGBP)}
            </div>
          </div>
          <div className="rounded-xl bg-[#112046] border border-white/10 px-3 py-2">
            <div className="text-[10px] text-slate-400">PIB Diário</div>
            <div className="font-mono-num font-bold text-sky-300 tabular-nums mt-0.5">
              {formatGBP(gdp.dailyGdpGBP)}
            </div>
          </div>
          <div className="rounded-xl bg-[#112046] border border-white/10 px-3 py-2">
            <div className="text-[10px] text-slate-400">Média Diária</div>
            <div className="font-mono-num font-bold text-emerald-300 tabular-nums mt-0.5">
              {formatGBP(gdp.dailyAverageGBP)}
            </div>
          </div>
          <div className="rounded-xl bg-[#112046] border border-white/10 px-3 py-2">
            <div className="text-[10px] text-slate-400">PIB per Capita</div>
            <div className="font-mono-num font-bold text-[#F5D77A] tabular-nums mt-0.5">
              {formatGBP(gdp.perCapitaGBP)}
            </div>
          </div>
        </div>

        {/* Mini composition bar S/L/B/I/E */}
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full overflow-hidden flex bg-[#08122b] border border-white/10">
            {gdp.mandateGdpGBP > 0 ? (
              gdp.componentsMeta.map((comp) =>
                comp.sharePct > 0 ? (
                  <div
                    key={comp.key}
                    style={{ width: `${comp.sharePct}%`, backgroundColor: comp.color }}
                    title={`${comp.key} (${comp.label}): ${comp.sharePct.toFixed(1)}%`}
                    className="h-full"
                  />
                ) : null
              )
            ) : (
              <div className="h-full w-full bg-slate-800/70" />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] font-mono-num text-slate-300">
            {gdp.componentsMeta.map((comp) => (
              <span key={comp.key} className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: comp.color }} />
                <span>
                  {comp.key}: <strong className="text-white">{comp.sharePct.toFixed(1).replace('.', ',')}%</strong>
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <GdpMethodologyModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        seriesStartedAt={gdp.seriesStartedAt}
        seriesCycle={world.cycle}
      />
    </>
  );
}
