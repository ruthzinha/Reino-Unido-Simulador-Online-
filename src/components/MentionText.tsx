import React, { useMemo } from 'react';
import type { Citizen } from '../types/game';
import { normalizeCitizenHandle } from '../utils/mentions';

interface MentionTextProps {
  text: string;
  citizens: Citizen[];
  onOpenProfile?: (citizen: Citizen) => void;
}

/**
 * Renderiza texto destacando qualquer @usuario válido em dourado e abrindo o perfil ao clicar.
 */
export function MentionText({ text, citizens, onOpenProfile }: MentionTextProps) {
  const citizensByHandle = useMemo(() => {
    const map: Record<string, Citizen> = {};
    for (const c of citizens) {
      const h = normalizeCitizenHandle(c);
      if (h) map[h] = c;
    }
    return map;
  }, [citizens]);

  if (!text) return null;

  const parts = text.split(/(@[a-zA-Z0-9._-]{2,32})/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('@')) {
          const handleKey = part.slice(1).toLowerCase();
          const target = citizensByHandle[handleKey];
          if (target) {
            return (
              <button
                key={`${idx}-${part}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenProfile?.(target);
                }}
                className="inline font-bold text-[#F5D77A] hover:text-amber-200 hover:underline transition-colors cursor-pointer"
              >
                {part}
              </button>
            );
          }
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}
