import React from 'react';
import { getParty } from '../data/ukData';
import type { Citizen } from '../types/game';
import { normalizeCitizenHandle } from '../utils/mentions';
import { CitizenAvatar } from './UkSymbols';

interface MentionAutocompleteProps {
  candidates: Citizen[];
  onSelect: (citizen: Citizen) => void;
  position?: 'above' | 'below';
}

export function MentionAutocomplete({
  candidates,
  onSelect,
  position = 'below',
}: MentionAutocompleteProps) {
  if (candidates.length === 0) return null;

  return (
    <div
      className={`absolute left-0 right-0 z-40 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/45 shadow-2xl overflow-hidden max-h-60 overflow-y-auto ${
        position === 'above' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      }`}
      role="listbox"
      aria-label="Sugestões de menção"
    >
      <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#F5D77A] bg-[#122354]/80 border-b border-white/10">
        Marcar cidadão (@)
      </div>
      {candidates.map((cit) => {
        const handle = normalizeCitizenHandle(cit);
        return (
          <button
            key={cit.userId}
            type="button"
            onMouseDown={(e) => {
              // Evita blur no textarea/input antes de selecionar o perfil
              e.preventDefault();
              onSelect(cit);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-[#1E3779] transition-colors border-b border-white/5 last:border-b-0"
          >
            <CitizenAvatar
              avatarUrl={cit.avatarUrl}
              avatar={cit.avatar}
              name={cit.politicalName}
              partyColor={getParty(cit.party).color}
              sizeClass="w-8 h-8"
              textClass="text-sm"
              roundedClass="rounded-full"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white truncate">
                {cit.politicalName}
              </div>
              <div className="text-[11px] font-semibold text-[#F5D77A] truncate">
                @{handle}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
