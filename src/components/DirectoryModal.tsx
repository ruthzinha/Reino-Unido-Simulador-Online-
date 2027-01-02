import React, { useEffect, useMemo, useState } from 'react';
import { Award, BadgeCheck, BookOpen, FileText, Newspaper, Search, Settings, UserCheck, UserPlus, X } from 'lucide-react';
import { getNation, getParty, getPartyCodeOrLabel, isUnaffiliatedParty } from '../data/ukData';
import type { Citizen, Company, WorldState } from '../types/game';
import { getCitizenActivityDetails, getCitizenOffices } from '../utils/citizenOffices';
import { CitizenAvatar, CrownSvg } from './UkSymbols';

interface DirectoryModalProps {
  open: boolean;
  me: Citizen;
  citizens: Citizen[];
  companies: Company[];
  world: WorldState;
  onClose: () => void;
  onOpenProfile: (citizen: Citizen) => void;
  onToggleFollow: (targetId: string) => void;
  onOpenJornais?: () => void;
  onNavigateService?: (sub: string) => void;
  onOpenTutorial?: () => void;
}

export function DirectoryModal({
  open,
  me,
  citizens,
  companies,
  world,
  onClose,
  onOpenProfile,
  onToggleFollow,
  onOpenJornais,
  onNavigateService,
  onOpenTutorial,
}: DirectoryModalProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'citizens' | 'media'>('citizens');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [open]);

  const followingSet = useMemo(() => new Set(me.followingIds || []), [me.followingIds]);

  const filteredCitizens = useMemo(() => {
    const strip = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const q = strip(query.trim());
    const list = citizens.filter((c) => {
      if (!q) return true;
      const party = isUnaffiliatedParty(c.party) ? 'sem partido' : getParty(c.party).shortName;
      const nation = getNation(c.nation).name;
      const haystack = strip(
        [
          c.politicalName || '',
          c.familySurname || '',
          c.handle || '',
          party,
          c.party || '',
          nation,
          c.constituency || '',
          c.royalTitle || '',
          c.royalHouseRole || '',
          c.roleBadge || '',
          c.ukIdNumber || '',
        ].join(' ')
      );
      return haystack.includes(q);
    });
    return [...list].sort((a, b) => {
      const aAct = getCitizenActivityDetails(a, nowMs, a.userId === me.userId);
      const bAct = getCitizenActivityDetails(b, nowMs, b.userId === me.userId);
      const rankDiff = aAct.rank - bAct.rank;
      if (rankDiff !== 0) return rankDiff;
      if (bAct.effectiveLastSeen !== aAct.effectiveLastSeen) return bAct.effectiveLastSeen - aAct.effectiveLastSeen;
      return a.politicalName.localeCompare(b.politicalName, 'pt-BR');
    });
  }, [citizens, query, me.userId, nowMs]);

  const mediaCompanies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companies.filter((comp) => {
      if (comp.sector !== 'media' || !comp.authorized) return false;
      if (!q) return true;
      return (
        comp.name.toLowerCase().includes(q) ||
        comp.ownerName.toLowerCase().includes(q)
      );
    });
  }, [companies, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--card)] border border-[var(--line)] rounded-3xl max-w-lg w-full max-h-[82vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--line)] bg-[#182C61]/85 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-white">
              Buscar & Diretório
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
              aria-label="Fechar diretório"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-amber-300/80 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar nome, @usuario, partido ou jornal..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0D214A] border border-[var(--line)] text-xs text-white placeholder:text-blue-200/50 focus:outline-none focus:border-amber-300"
            />
          </div>

          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => setFilter('citizens')}
              className={`px-3 py-1.5 rounded-full font-semibold transition-colors ${
                filter === 'citizens'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 text-blue-100 hover:bg-white/20'
              }`}
            >
              Cidadãos ({filteredCitizens.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('media')}
              className={`px-3 py-1.5 rounded-full font-semibold transition-colors ${
                filter === 'media'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 text-blue-100 hover:bg-white/20'
              }`}
            >
              Jornais ({mediaCompanies.length})
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto divide-y divide-[var(--line)] flex-1">
          {filter === 'citizens' ? (
            filteredCitizens.length === 0 ? (
              <p className="text-center text-xs text-[var(--ink-soft)] py-8">
                Nenhum cidadão encontrado para “{query}”.
              </p>
            ) : (
              filteredCitizens.map((c) => {
                const offices = getCitizenOffices(c, world);
                const primaryOffice = offices[0] || 'Cidadão Eleitor';
                const isMe = c.userId === me.userId;
                const isFollowing = followingSet.has(c.userId);
                const activity = getCitizenActivityDetails(c, nowMs, isMe);
                return (
                  <div
                    key={c.userId}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfile(c);
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1 hover:opacity-85"
                    >
                      <CitizenAvatar
                        avatarUrl={c.avatarUrl}
                        avatar={c.avatar}
                        name={c.politicalName}
                        partyColor={getParty(c.party).color}
                        sizeClass="w-10 h-10"
                        textClass="text-base"
                        roundedClass="rounded-full"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-bold text-xs text-white truncate">
                            {c.politicalName}
                          </span>
                          {c.verified && (
                            <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          )}
                          {(c.isRoyalty || c.isRoyalMember) && (
                            <CrownSvg className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-amber-200/80 min-w-0 mt-0.5">
                          <span className="truncate">
                            @{c.handle || c.userId.slice(0, 8)} · {getPartyCodeOrLabel(c.party)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full border text-[9px] font-semibold leading-tight shrink-0 ${activity.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activity.dotClass}`} />
                            {activity.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)] truncate">
                          {primaryOffice} · {getNation(c.nation).name}
                        </div>
                      </div>
                    </button>

                    {!isMe && (
                      <button
                        type="button"
                        onClick={() => onToggleFollow(c.userId)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors ${
                          isFollowing
                            ? 'bg-white/15 text-amber-200 border border-amber-300/30 hover:bg-rose-500/25 hover:text-rose-200'
                            : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            Seguindo
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            Seguir
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })
            )
          ) : mediaCompanies.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <Newspaper className="w-8 h-8 mx-auto text-amber-300/60" />
              <p className="text-xs text-[var(--ink-soft)]">
                Nenhum jornal autorizado encontrado ainda. Abra uma empresa de Imprensa para publicar.
              </p>
            </div>
          ) : (
            mediaCompanies.map((comp) => (
              <div
                key={comp.id}
                className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#C8102E] to-[#7D0A1D] flex items-center justify-center shrink-0">
                    <Newspaper className="w-5 h-5 text-amber-200" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-white truncate">{comp.name}</div>
                    <div className="text-[11px] text-[var(--ink-soft)] truncate">
                      Direção: {comp.ownerName} · {getNation(comp.nation).name}
                    </div>
                  </div>
                </div>
                {onOpenJornais && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenJornais();
                    }}
                    className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold shrink-0"
                  >
                    Ler
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {(onNavigateService || onOpenTutorial) && (
          <div className="px-4 py-3 border-t border-[#d4af37]/25 bg-[#182C61]/85 shrink-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37] mb-2">
              Serviços & Central
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {onNavigateService && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateService('notary');
                  }}
                  className="p-2 rounded-xl bg-[#182C61]/85 hover:bg-[#1e3a8a] border border-blue-400/20 flex flex-col items-center gap-1 text-[10px] font-semibold text-slate-100 transition-colors"
                >
                  <FileText className="w-4 h-4 text-teal-400" />
                  <span className="text-center leading-tight">Cartório</span>
                </button>
              )}
              {onNavigateService && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateService('rankings');
                  }}
                  className="p-2 rounded-xl bg-[#182C61]/85 hover:bg-[#1e3a8a] border border-blue-400/20 flex flex-col items-center gap-1 text-[10px] font-semibold text-slate-100 transition-colors"
                >
                  <Award className="w-4 h-4 text-amber-400" />
                  <span className="text-center leading-tight">Rankings</span>
                </button>
              )}
              {onOpenTutorial && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenTutorial();
                  }}
                  className="p-2 rounded-xl bg-[#182C61]/85 hover:bg-[#1e3a8a] border border-blue-400/20 flex flex-col items-center gap-1 text-[10px] font-semibold text-slate-100 transition-colors"
                >
                  <BookOpen className="w-4 h-4 text-sky-400" />
                  <span className="text-center leading-tight">Como Jogar</span>
                </button>
              )}
              {onNavigateService && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateService('hub');
                  }}
                  className="p-2 rounded-xl bg-[#182C61]/85 hover:bg-[#1e3a8a] border border-blue-400/20 flex flex-col items-center gap-1 text-[10px] font-semibold text-slate-100 transition-colors"
                >
                  <Settings className="w-4 h-4 text-slate-300" />
                  <span className="text-center leading-tight">Config.</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
