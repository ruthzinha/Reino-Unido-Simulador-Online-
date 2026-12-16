import React from 'react';
import { getParty, isUnaffiliatedParty } from '../data/ukData';
import type { SeatHolder } from '../types/game';

interface HemicycleBarProps {
  title: string;
  subtitle?: string;
  capacity: number;
  seats: SeatHolder[];
  accentColor?: string;
  onSeatClick?: (seat: SeatHolder) => void;
}

export function HemicycleBar({
  title,
  subtitle,
  capacity,
  seats,
  accentColor = '#012169',
  onSeatClick,
}: HemicycleBarProps) {
  const majority = Math.floor(capacity / 2) + 1;
  const filled = seats.length;

  // Group seats by party
  const partyCounts: Record<string, { code: string; name: string; color: string; count: number; unaffiliated?: boolean }> = {};
  for (const s of seats) {
    const unaffiliated = isUnaffiliatedParty(s.party);
    const p = getParty(s.party);
    const key = unaffiliated ? 'UNAFFILIATED' : p.code;
    if (!partyCounts[key]) {
      partyCounts[key] = {
        code: key,
        name: unaffiliated ? 'Sem partido' : p.shortName,
        color: unaffiliated ? '#64748B' : p.color,
        count: 0,
        unaffiliated,
      };
    }
    partyCounts[key].count += 1;
  }
  const sortedParties = Object.values(partyCounts).sort((a, b) => b.count - a.count);

  const slots = Array.from({ length: capacity }, (_, i) => seats[i] || null);

  return (
    <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-base sm:text-lg font-bold text-[var(--ink)]">{title}</h4>
          {subtitle && <p className="text-xs text-[var(--ink-soft)]">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          <span
            className="px-2.5 py-1 rounded-lg text-xs font-bold font-mono-num text-white"
            style={{ backgroundColor: accentColor }}
          >
            {filled}/{capacity} assentos ocupados
          </span>
          <span className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--paper-2)] text-[var(--ink-soft)] font-mono-num">
            Maioria: {majority}
          </span>
        </div>
      </div>

      {/* Proportional party hemicycle progress bar with majority marker */}
      <div className="relative">
        <div className="w-full h-4 rounded-full bg-[var(--paper-2)] border border-[var(--line)] overflow-hidden flex">
          {sortedParties.map((p) => (
            <div
              key={p.code}
              style={{
                width: `${(p.count / capacity) * 100}%`,
                backgroundColor: p.color,
              }}
              title={`${p.name}: ${p.count} assento(s)`}
              className="h-full transition-all duration-300 border-r border-white/25 last:border-r-0"
            />
          ))}
        </div>
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-amber-400 shadow-xs pointer-events-none"
          style={{ left: `${(majority / capacity) * 100}%` }}
          title={`Linha da Maioria Absoluta (${majority} assentos)`}
        />
      </div>

      {/* Individual Seat Map Grid (11 seats for Commons, 9 for Lords, 7 for Devolved) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
        {slots.map((seat, idx) => {
          if (!seat) {
            return (
              <div
                key={`empty-${idx}`}
                className="p-2.5 rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)]/70 flex flex-col justify-center items-center text-center min-h-[58px]"
              >
                <span className="text-[10px] font-mono-num font-bold text-[var(--ink-soft)]">
                  Cadeira #{idx + 1}
                </span>
                <span className="text-[11px] text-[var(--ink-soft)] mt-0.5">Vaga aberta</span>
              </div>
            );
          }
          const unaffiliated = isUnaffiliatedParty(seat.party);
          const p = getParty(seat.party);
          return (
            <button
              key={seat.userId}
              type="button"
              onClick={() => onSeatClick?.(seat)}
              className="p-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--paper-2)] transition-colors text-left min-h-[58px] flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-mono-num text-[var(--ink-soft)]">#{idx + 1}</span>
                {!unaffiliated ? (
                  <span
                    className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.code}
                  </span>
                ) : (
                  <span className="text-[9px] font-medium text-[var(--ink-soft)]">
                    Sem partido
                  </span>
                )}
              </div>
              <div className="text-xs font-semibold truncate text-[var(--ink)] mt-1">{seat.nome}</div>
            </button>
          );
        })}
      </div>

      {/* Party Legend */}
      {sortedParties.length > 0 && (
        <div className="flex flex-wrap gap-3 pt-1 border-t border-[var(--line)] text-[11px] text-[var(--ink-soft)]">
          {sortedParties.map((p) => (
            <div key={p.code} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ backgroundColor: p.color }} />
              <span className="font-semibold text-[var(--ink)]">{p.name}</span>
              <span className="font-mono-num">({p.count})</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
