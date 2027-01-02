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
  onRemovePresident?: () => void;
  onRemoveVice?: () => void;
  canRemoveLeadership?: boolean;
  removeLabel?: string;
  accentColor?: string;
  mandateBadge?: string;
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
  onRemovePresident,
  onRemoveVice,
  canRemoveLeadership = false,
  removeLabel = 'Voltar à Bancada',
  accentColor = '#012169',
  mandateBadge,
  onSeatClick,
}: HemicycleBarProps) {
  const majority = Math.floor(capacity / 2) + 1;

  const findCitizen = (userId?: string | null) =>
    userId ? citizens.find((c) => c.userId === userId) : undefined;

  const resolveParty = (userId?: string | null, explicitParty?: string | null) => {
    const liveParty = findCitizen(userId)?.party;
    if (liveParty) return liveParty;
    if (explicitParty) return explicitParty;
    const seatMatch = userId ? seats.find((s) => s.userId === userId) : undefined;
    if (seatMatch?.party) return seatMatch.party;
    return 'IND';
  };

  const isPresOccupied = Boolean(president?.userId && president?.nome);
  const isViceOccupied = Boolean(vicePresident?.userId && vicePresident?.nome);

  // Filter out leadership holders from regular seats to prevent duplicate entries
  const regularSeats = seats.filter(
    (s) => s.userId !== president?.userId && s.userId !== vicePresident?.userId
  );

  const filled = (isPresOccupied ? 1 : 0) + (isViceOccupied ? 1 : 0) + regularSeats.length;

  // Regular seats capacity is capacity - 2 (1º Presidente and 2º Vice)
  const regularCapacity = Math.max(0, capacity - 2);
  const regularSlots = Array.from({ length: regularCapacity }, (_, i) => regularSeats[i] || null);

  // Group all occupied seats by party (including President, Vice-President and regular members)
  const partyCounts: Record<string, { code: string; name: string; color: string; count: number; unaffiliated?: boolean }> = {};

  const recordParty = (partyRaw: string) => {
    const unaffiliated = isUnaffiliatedParty(partyRaw);
    const p = getParty(partyRaw);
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
  };

  if (isPresOccupied) {
    recordParty(resolveParty(president?.userId, president?.party));
  }
  if (isViceOccupied) {
    recordParty(resolveParty(vicePresident?.userId, vicePresident?.party));
  }
  for (const s of regularSeats) {
    recordParty(resolveParty(s.userId, s.party));
  }

  const sortedParties = Object.values(partyCounts).sort((a, b) => b.count - a.count);

  const renderLeadershipCard = (
    info: LeadershipHighlight,
    variant: 'president' | 'vice',
    onClaim?: () => void,
    onRemove?: () => void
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
            ? 'bg-amber-500/10 border-amber-400/45 shadow-[0_0_12px_rgba(245,158,11,0.12)]'
            : 'bg-sky-500/10 border-sky-400/35 shadow-[0_0_12px_rgba(2,132,199,0.12)]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center text-xs font-bold font-mono-num shrink-0 ${
              variant === 'president'
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                : 'border-sky-400/50 bg-sky-500/20 text-sky-300'
            }`}
          >
            {variant === 'president' ? '1º' : '2º'}
          </div>
          {isOccupied && (
            <CitizenAvatar
              avatarUrl={cit?.avatarUrl}
              avatar={cit?.avatar}
              name={info.nome || info.titleLabel}
              partyColor={unaffiliated ? '#64748B' : partyObj.color}
              sizeClass="w-9 h-9"
              textClass="text-sm"
              roundedClass="rounded-lg"
            />
          )}
          <div className="min-w-0">
            <div
              className={`text-[10px] font-bold uppercase tracking-wider truncate ${
                variant === 'president' ? 'text-amber-300' : 'text-sky-300'
              }`}
            >
              {info.titleLabel}
            </div>
            <div className="text-xs font-bold text-white truncate">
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
                  <span className="text-[10px] text-slate-400 font-medium">Sem partido</span>
                )}
              </div>
            )}
          </div>
        </div>
        {!isOccupied && canClaimLeadership && onClaim && (
          <button
            type="button"
            onClick={onClaim}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
              variant === 'president'
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
            }`}
          >
            Assumir
          </button>
        )}
        {isOccupied && canRemoveLeadership && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="px-2.5 py-1.5 rounded-lg bg-rose-600/25 hover:bg-rose-600/45 border border-rose-400/45 text-rose-200 text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors"
          >
            {removeLabel}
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
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="px-2.5 py-1 rounded-lg text-xs font-bold font-mono-num text-white shadow-xs"
            style={{ backgroundColor: accentColor }}
          >
            {filled}/{capacity} assentos ocupados
          </span>
          <span className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--paper-2)] text-[var(--ink-soft)] font-mono-num border border-[var(--line)]">
            Maioria: {majority}
          </span>
          {mandateBadge && (
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#D4AF37]/15 text-[#F5D77A] font-mono-num border border-[#D4AF37]/40">
              {mandateBadge}
            </span>
          )}
        </div>
      </div>

      {/* Presidência & Vice-Presidência em destaque (1º e 2º assentos) */}
      {(president || vicePresident) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {president && renderLeadershipCard(president, 'president', onClaimPresident, onRemovePresident)}
          {vicePresident && renderLeadershipCard(vicePresident, 'vice', onClaimVice, onRemoveVice)}
        </div>
      )}

      {/* Proportional party hemicycle progress bar with majority marker */}
      <div className="relative">
        <div className="w-full h-4 rounded-full bg-[#182C61]/85 border border-slate-700/80 overflow-hidden flex shadow-inner">
          {sortedParties.map((p) => (
            <div
              key={p.code}
              style={{
                width: `${(p.count / capacity) * 100}%`,
                backgroundColor: p.color,
              }}
              title={`${p.name}: ${p.count} assento(s)`}
              className="h-full transition-all duration-300 border-r border-white/20 last:border-r-0"
            />
          ))}
        </div>
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.8)] pointer-events-none"
          style={{ left: `${(majority / capacity) * 100}%` }}
          title={`Linha da Maioria Absoluta (${majority} assentos)`}
        />
      </div>

      {/* Demais Cadeiras Refinadas (numeradas de 3º até capacity) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
          <span>Bancada de Membros ({regularSeats.length}/{regularCapacity})</span>
          <span className="font-mono-num text-[10px] text-slate-500">Cadeiras 3º a {capacity}º</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-2.5">
          {regularSlots.map((seat, idx) => {
            const seatNumber = idx + 3;
            if (!seat) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="p-3 rounded-xl border border-slate-800 bg-[#182C61]/85/40 flex items-center justify-between gap-2.5 min-h-[72px]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-center text-xs font-bold font-mono-num text-slate-400 shrink-0">
                      {seatNumber}º
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
                        {seatRoleLabel}
                      </div>
                      <div className="text-xs font-semibold text-slate-400 truncate">
                        Cadeira Vaga
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium">
                        Vaga Aberta
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const cit = findCitizen(seat.userId);
            const liveSeatParty = resolveParty(seat.userId, seat.party);
            const unaffiliated = isUnaffiliatedParty(liveSeatParty);
            const p = getParty(liveSeatParty);
            const roleLabel = seat.roleTitle || seatRoleLabel;

            return (
              <button
                key={seat.userId}
                type="button"
                onClick={() => onSeatClick?.(seat)}
                className="p-3 rounded-xl border border-slate-700/70 bg-[#182C61]/85/80 hover:bg-slate-800/90 hover:border-slate-600 transition-all text-left min-h-[72px] flex items-center justify-between gap-2.5 shadow-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold font-mono-num text-slate-200 shrink-0">
                    {seatNumber}º
                  </div>
                  <CitizenAvatar
                    avatarUrl={cit?.avatarUrl}
                    avatar={cit?.avatar}
                    name={seat.nome}
                    partyColor={unaffiliated ? '#64748B' : p.color}
                    sizeClass="w-8 h-8"
                    textClass="text-sm"
                    roundedClass="rounded-lg"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] text-amber-300 font-bold uppercase tracking-wider truncate">
                      {roleLabel}
                    </div>
                    <div className="text-xs font-bold text-white truncate">{seat.nome}</div>
                    <div className="mt-0.5">
                      {!unaffiliated ? (
                        <span
                          className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white"
                          style={{ backgroundColor: p.color }}
                        >
                          {p.shortName}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-medium">Sem partido</span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Party Legend */}
      {sortedParties.length > 0 && (
        <div className="flex flex-wrap gap-3 pt-2 border-t border-[var(--line)] text-[11px] text-[var(--ink-soft)]">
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
