import React from 'react';
import { getParty, isUnaffiliatedParty } from '../data/ukData';
import type { Citizen, WorldState } from '../types/game';
import { buildFamilyTreeData, type FamilyTreeNode } from '../utils/familyTree';
import { CitizenAvatar, RoyalCoatOfArmsSvg } from './UkSymbols';

interface FamilyTreePanelProps {
  focusCitizen: Citizen;
  citizens: Citizen[];
  world: WorldState;
  onSelectCitizen?: (citizen: Citizen) => void;
}

/** Coroa de Santo Eduardo (Monarca Reinante) */
function StEdwardCrownIcon({ className = 'w-6 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 24" fill="none" className={className} aria-hidden="true">
      <path d="M18 1v4M16 3h4" stroke="#F5D77A" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M5 17L3 9l6 3 4-5 5 4 5-4 4 5 6-3-2 8H5z"
        fill="#D4AF37"
        stroke="#F5E6B3"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M6 17c0-6 5-12 12-12s12 6 12 12" stroke="#F5D77A" strokeWidth="1.2" fill="none" />
      <rect x="5" y="17" width="26" height="4" rx="1.5" fill="#B88E26" stroke="#F5D77A" strokeWidth="1" />
      <circle cx="11" cy="19" r="1" fill="#F5E6B3" />
      <circle cx="18" cy="19" r="1.1" fill="#B91C1C" />
      <circle cx="25" cy="19" r="1" fill="#F5E6B3" />
    </svg>
  );
}

/** Coroa de Herdeiro (Príncipe / Princesa Herdeiro) */
function HeirCoronetIcon({ className = 'w-5 h-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 14L3 8l6 2 3-5 4 3 4-3 3 5 6-2-1 6H4z"
        fill="#D4AF37"
        stroke="#F3E5AB"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path d="M8 14c1-5 4-8 8-8s7 3 8 8" stroke="#F3E5AB" strokeWidth="1.1" fill="none" />
      <rect x="4" y="14" width="24" height="3.5" rx="1.2" fill="#A67C1E" stroke="#F3E5AB" strokeWidth="0.9" />
    </svg>
  );
}

/** Diadema Real (Outros Príncipes / Princesas) */
function DiademIcon({ className = 'w-5 h-3' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M3 12L6 6l4 4 4-6 4 6 4-4 3 6H3z"
        fill="#C9A23F"
        stroke="#F3E5AB"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <rect x="3" y="12" width="22" height="2.5" rx="1" fill="#F3E5AB" fillOpacity="0.85" />
    </svg>
  );
}

/** Ícone limpo de árvore genealógica para o Modelo Civil (sem bandeira) */
function GenealogyTreeIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="5" r="2.5" stroke="#C9B072" strokeWidth="1.6" />
      <circle cx="6" cy="18" r="2.3" stroke="#C9B072" strokeWidth="1.6" />
      <circle cx="18" cy="18" r="2.3" stroke="#C9B072" strokeWidth="1.6" />
      <path
        d="M12 7.5V12M12 12H6v3.7M12 12h6v3.7"
        stroke="#C9B072"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FamilyTreePanel({
  focusCitizen,
  citizens,
  world,
  onSelectCitizen,
}: FamilyTreePanelProps) {
  const tree = React.useMemo(
    () => buildFamilyTreeData(focusCitizen, citizens, world),
    [focusCitizen, citizens, world]
  );

  const isRoyalModel = tree.model === 'royal';

  const renderRoyalNode = (node: FamilyTreeNode) => {
    const clickable = Boolean(node.citizen && onSelectCitizen && !node.isFocus);
    const party = getParty(node.party);
    const subtitle =
      node.royalTitle ||
      node.royalHouseRole ||
      (!isUnaffiliatedParty(node.party) ? party.shortName : '');

    let avatarFrameClass = 'border border-slate-400/50 bg-[#101c33]'; // civil smooth plain circle
    let cardClass = 'bg-[#0d1930]/90 border border-slate-500/35';
    let crownEl: React.ReactNode = null;

    if (node.royalFrame === 'monarch') {
      avatarFrameClass = 'border-2 border-[#F5D77A] ring-2 ring-[#D4AF37]/75 shadow-[0_0_16px_rgba(212,175,55,0.45)]';
      cardClass = 'bg-[#171307]/90 border border-[#D4AF37]/80';
      crownEl = <StEdwardCrownIcon className="w-7 h-5 mb-0.5 drop-shadow-xs" />;
    } else if (node.royalFrame === 'heir') {
      avatarFrameClass = 'border-2 border-[#D4AF37] ring-1 ring-[#F3E5AB]/60';
      cardClass = 'bg-[#14150c]/90 border border-[#D4AF37]/55';
      crownEl = <HeirCoronetIcon className="w-6 h-4 mb-0.5" />;
    } else if (node.royalFrame === 'royal_prince') {
      avatarFrameClass = 'border-2 border-[#C9A23F]/85';
      cardClass = 'bg-[#11192e]/95 border border-[#D4AF37]/40';
      crownEl = <DiademIcon className="w-5 h-3.5 mb-0.5" />;
    } else if (node.royalFrame === 'external_noble') {
      avatarFrameClass = 'border-2 border-purple-400/70 ring-1 ring-slate-300/40';
      cardClass = 'bg-[#1c0f24]/90 border border-purple-400/45';
      crownEl = null; // Nobres externos sem coroa
    } else {
      // Co-genitor civil sem título: círculo liso sem ornamentos e sem coroa
      avatarFrameClass = 'border border-slate-400/55 bg-[#101c33]';
      cardClass = 'bg-[#0e1b33]/85 border border-slate-500/35';
      crownEl = null;
    }

    const focusGlow = node.isFocus
      ? 'ring-2 ring-[#F3E5AB] border-[#F3E5AB] shadow-[0_0_24px_rgba(243,229,171,0.5)] scale-[1.03]'
      : clickable
      ? 'hover:border-[#D4AF37]/75 hover:bg-[#152445]/95 cursor-pointer'
      : '';

    const content = (
      <div
        className={`flex flex-col items-center text-center p-2.5 sm:p-3 rounded-2xl transition-all min-w-[118px] max-w-[152px] ${cardClass} ${focusGlow}`}
      >
        <div className="min-h-[18px] flex items-end justify-center">{crownEl}</div>
        <div className={`rounded-full p-0.5 ${avatarFrameClass}`}>
          <CitizenAvatar
            avatarUrl={node.avatarUrl}
            avatar={node.avatar}
            name={node.name}
            partyColor={node.royalFrame === 'civil' ? '#64748B' : party.color}
            sizeClass="w-12 h-12"
            textClass="text-lg"
            roundedClass="rounded-full"
          />
        </div>
        <div className="mt-1.5 text-[11px] font-bold text-white leading-tight line-clamp-2">
          {node.name}
        </div>
        <div className="text-[10px] font-semibold text-[#F3E5AB] mt-0.5">
          {node.relationLabel}
        </div>
        {subtitle && (
          <div className="text-[9.5px] text-slate-300/90 mt-0.5 line-clamp-1">
            {subtitle}
          </div>
        )}
      </div>
    );

    if (clickable && node.citizen) {
      return (
        <button
          key={node.id}
          type="button"
          onClick={() => onSelectCitizen?.(node.citizen!)}
          className="bg-transparent border-0 p-0 focus:outline-none"
        >
          {content}
        </button>
      );
    }
    return <div key={node.id}>{content}</div>;
  };

  const renderCivilNode = (node: FamilyTreeNode) => {
    const clickable = Boolean(node.citizen && onSelectCitizen && !node.isFocus);
    const party = getParty(node.party);
    const partyLabel = !isUnaffiliatedParty(node.party) ? party.shortName : 'Sem Partido';
    const subLabel = node.royalTitle || (node.citizen ? partyLabel : '');

    const cardClass = node.isFocus
      ? 'bg-[#122b21] border-2 border-emerald-400 ring-2 ring-emerald-400/60 shadow-[0_0_22px_rgba(52,211,153,0.42)] scale-[1.03]'
      : `bg-[#10241c] border border-[#B69B5D]/55 ring-1 ring-inset ring-[#B69B5D]/25 ${
          clickable ? 'hover:border-emerald-300/75 hover:bg-[#153025] cursor-pointer' : ''
        }`;

    const content = (
      <div
        className={`flex flex-col items-center text-center p-2.5 sm:p-3 rounded-2xl transition-all min-w-[118px] max-w-[156px] ${cardClass}`}
      >
        <div className="rounded-full p-0.5 border border-[#C9B072]/65 bg-[#0c1a14]">
          <CitizenAvatar
            avatarUrl={node.avatarUrl}
            avatar={node.avatar}
            name={node.name}
            partyColor={party.color}
            sizeClass="w-12 h-12"
            textClass="text-lg"
            roundedClass="rounded-full"
          />
        </div>
        <div className="mt-1.5 text-[11px] font-bold text-[#F1F5F2] leading-tight line-clamp-2">
          {node.name}
        </div>
        <div
          className={`text-[10px] font-semibold mt-0.5 ${
            node.isFocus ? 'text-emerald-300' : 'text-[#D6BF82]'
          }`}
        >
          {node.relationLabel}
        </div>
        {subLabel && (
          <div className="text-[9.5px] text-emerald-100/75 mt-0.5 line-clamp-1">
            {subLabel}
          </div>
        )}
      </div>
    );

    if (clickable && node.citizen) {
      return (
        <button
          key={node.id}
          type="button"
          onClick={() => onSelectCitizen?.(node.citizen!)}
          className="bg-transparent border-0 p-0 focus:outline-none"
        >
          {content}
        </button>
      );
    }
    return <div key={node.id}>{content}</div>;
  };

  const renderNode = isRoyalModel ? renderRoyalNode : renderCivilNode;
  const lineColor = isRoyalModel ? 'bg-[#D4AF37]/45' : 'bg-[#B69B5D]/45';
  const sectionLabelCls = isRoyalModel
    ? 'text-[10px] font-bold uppercase tracking-[0.14em] text-[#F3E5AB]/75'
    : 'text-[10px] font-bold uppercase tracking-[0.14em] text-[#D6BF82]/80';

  if (tree.totalRelatives === 0) {
    return (
      <div
        className={`rounded-3xl p-6 text-center space-y-3 ${
          isRoyalModel
            ? 'bg-[#081226] border border-[#D4AF37]/60 text-white'
            : 'bg-[#0c1a14] border border-[#B69B5D]/60 ring-1 ring-inset ring-[#B69B5D]/30 text-[#F1F5F2]'
        }`}
      >
        <div className="flex flex-col items-center gap-2">
          {isRoyalModel ? (
            <>
              <RoyalCoatOfArmsSvg className="w-10 h-10" />
              <div className="font-display text-xs sm:text-sm font-bold tracking-[0.16em] text-[#F3E5AB]">
                CASA DE {tree.royalHouseName} • ÁRVORE GENEALÓGICA
              </div>
            </>
          ) : (
            <>
              <GenealogyTreeIcon className="w-6 h-6" />
              <div className="font-display text-xs sm:text-sm font-bold tracking-[0.16em] text-[#D6BF82]">
                REGISTRO GENEALÓGICO • REINO UNIDO
              </div>
            </>
          )}
        </div>
        <div className="flex justify-center pt-1">{renderNode(tree.focusNode)}</div>
        <p className="text-xs text-slate-300/80">
          Nenhum vínculo familiar registrado neste perfil até o momento.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl p-4 sm:p-6 space-y-5 overflow-x-auto ${
        isRoyalModel
          ? 'bg-[#081226] border-2 border-[#D4AF37]/70 shadow-[inset_0_0_40px_rgba(212,175,55,0.08)]'
          : 'bg-[#0c1a14] border border-[#B69B5D]/65 ring-1 ring-inset ring-[#B69B5D]/35 outline outline-1 outline-[#B69B5D]/20 -outline-offset-[5px]'
      }`}
    >
      {/* Cabeçalho da Árvore (SEM bandeira e SEM rótulos G1/G2/G3) */}
      <div className="flex flex-col items-center text-center gap-1.5 pb-3 border-b border-white/10">
        {isRoyalModel ? (
          <>
            <RoyalCoatOfArmsSvg className="w-11 h-11" />
            <h4 className="font-display text-xs sm:text-sm font-bold tracking-[0.18em] text-[#F3E5AB]">
              CASA DE {tree.royalHouseName} • ÁRVORE GENEALÓGICA
            </h4>
          </>
        ) : (
          <>
            <GenealogyTreeIcon className="w-6 h-6" />
            <h4 className="font-display text-xs sm:text-sm font-bold tracking-[0.18em] text-[#D6BF82]">
              REGISTRO GENEALÓGICO • REINO UNIDO
            </h4>
          </>
        )}
      </div>

      <div className="flex flex-col items-center gap-0 min-w-fit mx-auto">
        {/* Avós */}
        {tree.grandparents.length > 0 && (
          <>
            <div className="flex flex-col items-center gap-2">
              <span className={sectionLabelCls}>Avós</span>
              <div className="flex flex-wrap justify-center gap-3">
                {tree.grandparents.map(renderNode)}
              </div>
            </div>
            <div className={`w-px h-5 ${lineColor}`} aria-hidden="true" />
          </>
        )}

        {/* Pais e Tios */}
        {(tree.parents.length > 0 || tree.unclesAunts.length > 0) && (
          <>
            <div className="flex flex-wrap items-start justify-center gap-5">
              {tree.parents.length > 0 && (
                <div className="flex flex-col items-center gap-2">
                  <span className={sectionLabelCls}>Filiação</span>
                  <div className="flex items-center justify-center gap-0">
                    {tree.parents.map((p, idx) => (
                      <React.Fragment key={p.id}>
                        {idx > 0 && (
                          <div className={`w-6 h-px shrink-0 ${lineColor}`} aria-hidden="true" />
                        )}
                        {renderNode(p)}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}
              {tree.unclesAunts.length > 0 && (
                <div className="flex flex-col items-center gap-2">
                  <span className={sectionLabelCls}>Tios e Tias</span>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    {tree.unclesAunts.map(renderNode)}
                  </div>
                </div>
              )}
            </div>
            <div className={`w-px h-5 ${lineColor}`} aria-hidden="true" />
          </>
        )}

        {/* Linha principal: Perfil em foco + Linha horizontal de união com Cônjuge / Co-genitor + Irmãos */}
        <div className="flex flex-wrap items-center justify-center gap-4">
          <div className="flex items-center justify-center gap-0">
            {renderNode(tree.focusNode)}
            {tree.spousesAndCoParents.map((sp) => (
              <React.Fragment key={sp.id}>
                <div className={`w-6 sm:w-8 h-px shrink-0 ${lineColor}`} aria-hidden="true" />
                {renderNode(sp)}
              </React.Fragment>
            ))}
          </div>

          {tree.siblings.length > 0 && (
            <div className="flex flex-col items-center gap-2 pl-2 border-l border-white/10">
              <span className={sectionLabelCls}>Irmãos / Irmãs</span>
              <div className="flex flex-wrap justify-center gap-2.5">
                {tree.siblings.map(renderNode)}
              </div>
            </div>
          )}
        </div>

        {/* Filhos */}
        {tree.children.length > 0 && (
          <>
            <div className={`w-px h-5 ${lineColor}`} aria-hidden="true" />
            <div className="flex flex-col items-center gap-2">
              <span className={sectionLabelCls}>Descendência</span>
              <div className="flex flex-wrap justify-center gap-3">
                {tree.children.map(renderNode)}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Dica discreta */}
      <p className="text-center text-[10.5px] text-slate-300/70 pt-2 border-t border-white/10">
        Toque em qualquer familiar registrado para abrir o perfil e recalcular os parentescos.
      </p>
    </div>
  );
}
