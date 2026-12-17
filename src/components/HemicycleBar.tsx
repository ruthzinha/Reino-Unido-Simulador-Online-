import React from 'react';
import { getParty, isUnaffiliatedParty } from '../data/ukData';
import type { Citizen, SeatHolder } from '../types/game';
import { CitizenAvatar } from './UkSymbols';

interface LeadershipHighlight {
  userId?: string | null;
  nome?: string | null;
  party?: string | null;
  titleLabel: string;
  emptyLabel?: string;
}

interface HemicycleBarProps {
  title: string;
  subtitle?: string;
  capacity: number;
  seats: SeatHolder[];
  citizens?: Citizen[];
  seatRoleLabel?: string;
  president?: LeadershipHighlight;
  vicePresident?: LeadershipHighlight;
  onClaimPresident?: () => void;
  onClaimVice?: () => void;
  canClaimLeadership?: boolean;
  accentColor?: string;
  onSeatClick?: (seat: SeatHolder) => void;
}

export function HemicycleBar({
  title,
  subtitle,
  capacity,
  seats,
  citizens = [],
  seatRoleLabel = 'Parlamentar',
  president,
  vicePresident,
  onClaimPresident,
  onClaimVice,
  canClaimLeadership = false,
  accentColor = '#012169',
  onSeatClick,
}: HemicycleBarProps) {
  const majority = Math.floor(capacity / 2) + 1;
  const filled = seats.length;

  const findCitizen = (userId?: string | null) =>
    userId ? citizens.find((c) => c.userId === userId) : undefined;

  const resolveParty = (userId?: string | null, explicitParty?: string | null) => {
    if (explicitParty) return explicitParty;
    const seatMatch = userId ? seats.find((s) => s.userId === userId) : undefined;
    if (seatMatch?.party) return seatMatch.party;
    return findCitizen(userId)?.party || 'IND';
  };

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

  const renderLeadershipCard = (
    info: LeadershipHighlight,
    variant: 'president' | 'vice',
    onClaim?: () => void
  ) => {
    const cit = findCitizen(info.userId);
    const rawParty = resolveParty(info.userId, info.party);
    const unaffiliated = isUnaffiliatedParty(rawParty);
    const partyObj = getParty(rawParty);
    const isOccupied = Boolean(info.userId && info.nome);

    return (
      <div
        className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
          variant === 'president'
            ? 'bg-amber-500/10 border-amber-400/45'
            : 'bg-sky-500/10 border-sky-400/35'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isOccupied ? (
            <CitizenAvatar
              avatarUrl={cit?.avatarUrl}
              avatar={cit?.avatar}
              name={info.nome || info.titleLabel}
              partyColor={unaffiliated ? '#64748B' : partyObj.color}
              sizeClass="w-10 h-10"
              textClass="text-base"
              roundedClass="rounded-xl"
            />
          ) : (
            <div className="w-10 h-10 rounded-xl border border-dashed border-white/25 bg-[var(--paper)] flex items-center justify-center text-xs font-bold text-[var(--ink-soft)] shrink-0">
              {variant === 'president' ? '1º' : '2º'}
            </div>
          )}
          <div className="min-w-0">
            <div
              className={`text-[10px] font-bold uppercase tracking-wider truncate ${
                variant === 'president' ? 'text-amber-300' : 'text-sky-300'
              }`}
            >
              {info.titleLabel}
            </div>
            <div className="text-xs font-bold text-[var(--ink)] truncate">
              {isOccupied ? info.nome : info.emptyLabel || 'Cargo Vago'}
            </div>
            {isOccupied && (
              <div className="mt-0.5 flex items-center gap-1.5">
                {!unaffiliated ? (
                  <span
                    className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white"
                    style={{ backgroundColor: partyObj.color }}
                  >
                    {partyObj.shortName}
                  </span>
                ) : (
                  <span className="text-[10px] text-[var(--ink-soft)] font-medium">Sem partido</span>
                )}
              </div>
            )}
          </div>
        </div>
        {!isOccupied && canClaimLeadership && onClaim && (
          <button
            type="button"
            onClick={onClaim}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 ${
              variant === 'president'
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
            }`}
          >
            Assumir
          </button>
        )}
      </div>
    );
  };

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

      {/* Presidência & Vice-Presidência em destaque */}
      {(president || vicePresident) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {president && renderLeadershipCard(president, 'president', onClaimPresident)}
          {vicePresident && renderLeadershipCard(vicePresident, 'vice', onClaimVice)}
        </div>
      )}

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
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {slots.map((seat, idx) => {
          if (!seat) {
            return (
              <div
                key={`empty-${idx}`}
                className="p-2.5 rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)]/70 flex flex-col justify-center items-center text-center min-h-[76px]"
              >
                <span className="text-[10px] font-mono-num font-bold text-[var(--ink-soft)]">
                  Cadeira #{idx + 1}
                </span>
                <span className="text-[11px] text-[var(--ink-soft)] mt-0.5">Vaga aberta</span>
              </div>
            );
          }
          const cit = findCitizen(seat.userId);
          const unaffiliated = isUnaffiliatedParty(seat.party);
          const p = getParty(seat.party);
          const roleLabel = seat.roleTitle || seatRoleLabel;
          return (
            <button
              key={seat.userId}
              type="button"
              onClick={() => onSeatClick?.(seat)}
              className="p-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] hover:bg-[var(--paper-2)] transition-colors text-left min-h-[76px] flex flex-col justify-between gap-1.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CitizenAvatar
                  avatarUrl={cit?.avatarUrl}
                  avatar={cit?.avatar}
                  name={seat.nome}
                  partyColor={unaffiliated ? '#64748B' : p.color}
                  sizeClass="w-8 h-8"
                  textClass="text-sm"
                  roundedClass="rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-amber-300 font-semibold truncate">{roleLabel}</div>
                  <div className="text-xs font-bold truncate text-[var(--ink)]">{seat.nome}</div>
                </div>
              </div>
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
