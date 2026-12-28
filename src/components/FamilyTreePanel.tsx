import React, { useEffect, useState } from 'react';
import { getParty, isUnaffiliatedParty } from '../data/ukData';
import type { Citizen, NotaryDocument, WorldState } from '../types/game';
import { buildFamilyTreeData, type FamilyTreeNode, type RoyalFrameKind } from '../utils/familyTree';
import { CitizenAvatar, RoyalCoatOfArmsSvg } from './UkSymbols';

interface FamilyTreePanelProps {
  focusCitizen: Citizen;
  citizens: Citizen[];
  world: WorldState;
  notaryDocs?: NotaryDocument[];
  onSelectCitizen?: (citizen: Citizen) => void;
}

/** Coroa de Santo Eduardo detalhada (Monarca Reinante) */
function StEdwardCrownSvg({ className = 'w-9 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 30" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="stEdGold" x1="0" y1="0" x2="48" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0B8" />
          <stop offset="50%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#9A7214" />
        </linearGradient>
      </defs>
      {/* Cruz e orbe no topo */}
      <circle cx="24" cy="5.5" r="2.2" fill="url(#stEdGold)" stroke="#FFF4C9" strokeWidth="0.7" />
      <path d="M24 0.8V4.2M22.2 2.4H25.8" stroke="#FFF0B8" strokeWidth="1.5" strokeLinecap="round" />
      {/* Arcos imperiais */}
      <path
        d="M8 21C8 11 15 6.5 24 6.5C33 6.5 40 11 40 21"
        stroke="url(#stEdGold)"
        strokeWidth="2"
        fill="none"
      />
      {/* Veludo real interno */}
      <path
        d="M9.5 21C10 13 15.8 9.2 24 9.2C32.2 9.2 38 13 38.5 21H9.5Z"
        fill="#5C1322"
        fillOpacity="0.92"
      />
      {/* Coroa e florões */}
      <path
        d="M7 21L4.5 11.5L11.5 15.5L16.5 9.5L24 14L31.5 9.5L36.5 15.5L43.5 11.5L41 21H7Z"
        fill="url(#stEdGold)"
        stroke="#FFF0B8"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Base com pedrarias */}
      <rect x="6.5" y="21" width="35" height="5.2" rx="2" fill="url(#stEdGold)" stroke="#FFF0B8" strokeWidth="0.9" />
      <circle cx="13" cy="23.6" r="1.3" fill="#2563EB" />
      <circle cx="18.5" cy="23.6" r="1.1" fill="#FFF7D6" />
      <circle cx="24" cy="23.6" r="1.5" fill="#B91C1C" />
      <circle cx="29.5" cy="23.6" r="1.1" fill="#FFF7D6" />
      <circle cx="35" cy="23.6" r="1.3" fill="#059669" />
    </svg>
  );
}

/** Coroa de Herdeiro (Príncipe / Princesa Herdeiro) */
function HeirCoronetSvg({ className = 'w-8 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 42 26" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="heirGold" x1="0" y1="0" x2="42" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBEAB0" />
          <stop offset="55%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#A2791A" />
        </linearGradient>
      </defs>
      <circle cx="21" cy="4.2" r="1.8" fill="url(#heirGold)" />
      <path d="M21 1V3.5M19.5 2.2H22.5" stroke="#FBEAB0" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M8 18C9 10 14 6 21 6C28 6 33 10 34 18" stroke="url(#heirGold)" strokeWidth="1.8" fill="none" />
      <path d="M6.5 18L4.5 11L11 13.5L15.5 9L21 13L26.5 9L31 13.5L37.5 11L35.5 18H6.5Z" fill="url(#heirGold)" stroke="#FFF0B8" strokeWidth="0.8" strokeLinejoin="round" />
      <rect x="6" y="18" width="30" height="4.5" rx="1.6" fill="url(#heirGold)" stroke="#FFF0B8" strokeWidth="0.8" />
      <circle cx="14" cy="20.2" r="1" fill="#FFF7D6" />
      <circle cx="21" cy="20.2" r="1.2" fill="#B91C1C" />
      <circle cx="28" cy="20.2" r="1" fill="#FFF7D6" />
    </svg>
  );
}

/** Diadema / Coronet Real (Outros membros titulados da Casa Real) */
function RoyalDiademSvg({ className = 'w-7 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 38 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 15L8 7L13.5 11.5L19 4L24.5 11.5L30 7L34 15H4Z"
        fill="#D4AF37"
        stroke="#F5E6B3"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="6.2" r="1.2" fill="#F5E6B3" />
      <circle cx="19" cy="3.2" r="1.4" fill="#FFF4C9" />
      <circle cx="30" cy="6.2" r="1.2" fill="#F5E6B3" />
      <rect x="4" y="14.5" width="30" height="3.2" rx="1.2" fill="#B08922" stroke="#F5E6B3" strokeWidth="0.7" />
    </svg>
  );
}

/** Moldura heráldica SVG dinâmica ao redor do medalhão circular */
function HeraldicMedallionFrame({
  frame,
  isFocus,
  isRoyalModel,
  sizePx,
  children,
}: {
  frame: RoyalFrameKind;
  isFocus: boolean;
  isRoyalModel: boolean;
  sizePx: number;
  children: React.ReactNode;
}) {
  // Dimensões da moldura SVG externa em torno do avatar
  const outer = sizePx + (frame === 'monarch' ? 22 : frame === 'civil' ? 6 : 16);
  const center = outer / 2;
  const rInner = sizePx / 2 + 2;
  const rOuter = outer / 2 - 2;

  const crown =
    frame === 'monarch' ? (
      <div className="absolute -top-5 left-1/2 -translate-x-1/2 z-20 pointer-events-none drop-shadow-md">
        <StEdwardCrownSvg className="w-10 h-6" />
      </div>
    ) : frame === 'heir' ? (
      <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none drop-shadow-sm">
        <HeirCoronetSvg className="w-9 h-5" />
      </div>
    ) : frame === 'royal_prince' ? (
      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none drop-shadow-sm">
        <RoyalDiademSvg className="w-8 h-4" />
      </div>
    ) : null;

  // Sem título (Civil): círculo limpo e liso, sem ornamentos e sem coroa
  if (frame === 'civil') {
    const ringCls = isFocus
      ? isRoyalModel
        ? 'ring-2 ring-[#F3E5AB] shadow-[0_0_20px_rgba(243,229,171,0.5)]'
        : 'ring-2 ring-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.48)]'
      : isRoyalModel
      ? 'border border-slate-500/55'
      : 'border border-[#B69B5D]/60';
    return (
      <div
        className={`relative rounded-full flex items-center justify-center shrink-0 p-[2px] ${ringCls}`}
        style={{ width: sizePx + 6, height: sizePx + 6 }}
      >
        {children}
      </div>
    );
  }

  // Cor principal conforme hierarquia
  const strokePrimary =
    frame === 'monarch'
      ? '#F5D77A'
      : frame === 'heir'
      ? '#D4AF37'
      : frame === 'royal_prince'
      ? '#C9A23F'
      : '#C084FC'; // nobreza externa (púrpura nobre + prata)
  const strokeSecondary =
    frame === 'external_noble' ? '#CBD5E1' : '#F3E5AB';

  const focusHalo = isFocus
    ? frame === 'external_noble'
      ? 'drop-shadow-[0_0_12px_rgba(192,132,252,0.7)]'
      : 'drop-shadow-[0_0_14px_rgba(245,215,122,0.75)]'
    : '';

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${focusHalo}`}
      style={{ width: outer, height: outer }}
    >
      {crown}
      <svg
        viewBox={`0 0 ${outer} ${outer}`}
        className="absolute inset-0 w-full h-full pointer-events-none z-10"
        aria-hidden="true"
      >
        {/* Aro externo ornamental */}
        <circle
          cx={center}
          cy={center}
          r={rOuter}
          fill="none"
          stroke={strokePrimary}
          strokeWidth={frame === 'monarch' ? 2.4 : 1.7}
          strokeDasharray={frame === 'monarch' ? '6 2.2' : frame === 'external_noble' ? '4 2.5' : undefined}
        />
        {/* Aro interno liso */}
        <circle
          cx={center}
          cy={center}
          r={rInner}
          fill="none"
          stroke={strokeSecondary}
          strokeWidth={frame === 'monarch' ? 1.5 : 1.1}
          strokeOpacity={0.9}
        />
        {/* Filigranas laterais (Monarca e Herdeiro e Nobreza Externa) */}
        {(frame === 'monarch' || frame === 'heir' || frame === 'external_noble') && (
          <>
            <path
              d={`M ${center - rOuter - 0.5} ${center} C ${center - rOuter - 2} ${center - 10}, ${center - rOuter + 6} ${center - 14}, ${center - rOuter + 8} ${center - 18}`}
              stroke={strokePrimary}
              strokeWidth="1.2"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d={`M ${center + rOuter + 0.5} ${center} C ${center + rOuter + 2} ${center - 10}, ${center + rOuter - 6} ${center - 14}, ${center + rOuter - 8} ${center - 18}`}
              stroke={strokePrimary}
              strokeWidth="1.2"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx={center - rOuter} cy={center} r={frame === 'monarch' ? 2.4 : 1.8} fill={strokeSecondary} />
            <circle cx={center + rOuter} cy={center} r={frame === 'monarch' ? 2.4 : 1.8} fill={strokeSecondary} />
            <circle cx={center} cy={center + rOuter} r={frame === 'monarch' ? 2.5 : 1.8} fill={strokePrimary} />
          </>
        )}
        {/* Pontos de filigrana 24k extras para Monarca */}
        {frame === 'monarch' && (
          <>
            <circle cx={center - rOuter * 0.72} cy={center + rOuter * 0.7} r="1.6" fill="#FFF0B8" />
            <circle cx={center + rOuter * 0.72} cy={center + rOuter * 0.7} r="1.6" fill="#FFF0B8" />
            <circle cx={center - rOuter * 0.72} cy={center - rOuter * 0.7} r="1.5" fill="#FFF0B8" />
            <circle cx={center + rOuter * 0.72} cy={center - rOuter * 0.7} r="1.5" fill="#FFF0B8" />
          </>
        )}
      </svg>

      {/* Avatar circular */}
      <div className="relative z-0 rounded-full overflow-hidden" style={{ width: sizePx, height: sizePx }}>
        {children}
      </div>

      {/* Fita dourada discreta na base para o Monarca */}
      {frame === 'monarch' && (
        <svg
          viewBox="0 0 64 14"
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-14 h-3.5 z-20 pointer-events-none"
          aria-hidden="true"
        >
          <path
            d="M4 3L12 6.5L4 10L10 10L18 7H46L54 10L60 10L52 6.5L60 3H50L45 5.5H19L14 3H4Z"
            fill="#D4AF37"
            stroke="#FFF0B8"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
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
  notaryDocs = [],
  onSelectCitizen,
}: FamilyTreePanelProps) {
  const [selectedLineageId, setSelectedLineageId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedLineageId(null);
  }, [focusCitizen.userId]);

  const tree = React.useMemo(
    () => buildFamilyTreeData(focusCitizen, citizens, world, notaryDocs, selectedLineageId),
    [focusCitizen, citizens, world, notaryDocs, selectedLineageId]
  );

  const isRoyalModel = tree.model === 'royal';
  const lineBg = isRoyalModel ? 'bg-[#D4AF37]/55' : 'bg-[#B69B5D]/55';
  const labelCls = isRoyalModel
    ? 'text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#F3E5AB]/75'
    : 'text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#D6BF82]/80';

  const renderMedallion = (node: FamilyTreeNode, isActiveLineageParent = false) => {
    const clickable = Boolean(node.citizen && onSelectCitizen && !node.isFocus);
    const party = getParty(node.party);
    const frame: RoyalFrameKind = isRoyalModel
      ? node.royalFrame
      : node.royalFrame === 'external_noble'
      ? 'external_noble'
      : 'civil';

    const sizePx = node.isFocus || frame === 'monarch' ? 64 : 56;
    const shortSubtitle =
      node.royalTitle ||
      node.royalHouseRole ||
      (!isUnaffiliatedParty(node.party) && node.citizen ? party.shortName : '');

    const inner = (
      <div
        className={`flex flex-col items-center text-center w-[98px] sm:w-[112px] shrink-0 transition-transform ${
          clickable ? 'hover:-translate-y-0.5 cursor-pointer' : ''
        } ${isActiveLineageParent ? 'opacity-100' : ''}`}
      >
        <div className="pt-4 pb-1 flex items-center justify-center">
          <HeraldicMedallionFrame
            frame={frame}
            isFocus={node.isFocus}
            isRoyalModel={isRoyalModel}
            sizePx={sizePx}
          >
            <CitizenAvatar
              avatarUrl={node.avatarUrl}
              avatar={node.avatar}
              name={node.name}
              partyColor={frame === 'civil' ? '#64748B' : party.color}
              sizeClass="w-full h-full"
              textClass="text-lg"
              roundedClass="rounded-full"
              hideBorder
            />
          </HeraldicMedallionFrame>
        </div>
        <div className="mt-1 text-[10.5px] sm:text-[11px] font-bold text-white leading-tight line-clamp-2 px-0.5">
          {node.name}
        </div>
        <div
          className={`text-[9.5px] font-semibold mt-0.5 leading-tight ${
            node.isFocus
              ? isRoyalModel
                ? 'text-[#F5D77A]'
                : 'text-emerald-300'
              : isRoyalModel
              ? 'text-[#F3E5AB]/85'
              : 'text-[#D6BF82]'
          }`}
        >
          {node.relationLabel}
        </div>
        {shortSubtitle && (
          <div className="text-[9px] text-slate-300/80 mt-0.5 line-clamp-1 px-0.5">
            {shortSubtitle}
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
          className="bg-transparent border-0 p-0 focus:outline-none shrink-0"
          title={`Abrir perfil de ${node.name}`}
        >
          {inner}
        </button>
      );
    }
    return (
      <div key={node.id} className="shrink-0">
        {inner}
      </div>
    );
  };

  // Monta o par Foco ─── Cônjuge / Co-genitor com linha descendente exatamente do meio
  const hasPartner = tree.spousesAndCoParents.length > 0;
  const focusPartnerCluster = (
    <div className="flex flex-col items-center shrink-0">
      <div className="flex items-center justify-center flex-nowrap">
        {renderMedallion(tree.focusNode)}
        {tree.spousesAndCoParents.map((sp) => (
          <React.Fragment key={sp.id}>
            <div className="flex items-center shrink-0 -mx-1" aria-hidden="true">
              <span className={`w-6 sm:w-8 h-[2px] ${lineBg} rounded-full`} />
            </div>
            {renderMedallion(sp)}
          </React.Fragment>
        ))}
      </div>

      {/* Descendência saindo exatamente do ponto médio entre foco e co-genitor */}
      {tree.children.length > 0 && (
        <div className="flex flex-col items-center mt-0.5">
          <div className={`w-[2px] h-5 ${lineBg}`} aria-hidden="true" />
          {tree.children.length > 1 && (
            <div
              className={`h-[2px] ${lineBg} rounded-full`}
              style={{ width: `calc(${tree.children.length - 1} * 108px)` }}
              aria-hidden="true"
            />
          )}
          <div className="flex items-start justify-center flex-nowrap gap-2 pt-0.5">
            {tree.children.map((ch) => (
              <div key={ch.id} className="flex flex-col items-center">
                {tree.children.length > 1 && (
                  <div className={`w-[2px] h-2 ${lineBg}`} aria-hidden="true" />
                )}
                {renderMedallion(ch)}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  // Wrapper de estilo para Modelo A (Casa Real) vs Modelo B (Registro Civil)
  const panelStyleCls = isRoyalModel
    ? 'bg-[#081226] border-2 border-[#D4AF37]/70 shadow-[inset_0_0_40px_rgba(212,175,55,0.08)]'
    : 'bg-[#0c1a14] border border-[#B69B5D]/65 ring-1 ring-inset ring-[#B69B5D]/35 outline outline-1 outline-[#B69B5D]/20 -outline-offset-[5px]';

  return (
    <div className={`rounded-3xl p-4 sm:p-5 space-y-4 ${panelStyleCls}`}>
      {/* Cabeçalho (sem bandeira e sem rótulos G1/G2/G3) */}
      <div className="flex flex-col items-center text-center gap-1.5 pb-3 border-b border-white/10">
        {isRoyalModel ? (
          <>
            <RoyalCoatOfArmsSvg className="w-10 h-10" />
            <h4 className="font-display text-xs sm:text-sm font-bold tracking-[0.16em] text-[#F3E5AB]">
              CASA DE {tree.royalHouseName} • ÁRVORE GENEALÓGICA
            </h4>
          </>
        ) : (
          <>
            <GenealogyTreeIcon className="w-6 h-6" />
            <h4 className="font-display text-xs sm:text-sm font-bold tracking-[0.16em] text-[#D6BF82]">
              REGISTRO GENEALÓGICO • REINO UNIDO
            </h4>
          </>
        )}
      </div>

      {/* Seletor de Linhagem (quando o usuário possui 2+ genitores registrados) */}
      {tree.lineages.length >= 2 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {tree.lineages.map((lin) => {
            const active = tree.activeLineageParentId === lin.parentId;
            return (
              <button
                key={lin.parentId}
                type="button"
                onClick={() => setSelectedLineageId(lin.parentId)}
                className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-all ${
                  active
                    ? isRoyalModel
                      ? 'bg-[#D4AF37] border-[#F5D77A] text-[#071124] shadow-xs'
                      : 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-xs'
                    : 'bg-slate-900/65 border-white/15 text-slate-300 hover:border-white/35 hover:text-white'
                }`}
              >
                Linhagem {lin.label}
              </button>
            );
          })}
        </div>
      )}

      {tree.totalRelatives === 0 ? (
        <div className="flex flex-col items-center gap-2 py-2">
          {renderMedallion(tree.focusNode)}
          <p className="text-xs text-slate-300/80 text-center">
            Nenhum vínculo familiar registrado neste perfil até o momento.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto pb-2 -mx-1 px-1">
          <div className="flex flex-col items-center min-w-fit mx-auto">
            {/* AVÓS (lado a lado na mesma linha horizontal) */}
            {tree.grandparents.length > 0 && (
              <>
                <span className={`${labelCls} mb-1`}>Avós</span>
                <div className="flex items-start justify-center flex-nowrap gap-2">
                  {tree.grandparents.map((gp, idx) => (
                    <React.Fragment key={gp.id}>
                      {idx > 0 && (
                        <div className="flex items-center self-center pt-4 shrink-0 -mx-1" aria-hidden="true">
                          <span className={`w-5 h-[2px] ${lineBg}`} />
                        </div>
                      )}
                      {renderMedallion(gp)}
                    </React.Fragment>
                  ))}
                </div>
                <div className={`w-[2px] h-5 ${lineBg}`} aria-hidden="true" />
              </>
            )}

            {/* PAIS + TIOS/TIAS (mesma linha horizontal, irmãos do genitor conectados lateralmente) */}
            {(tree.parents.length > 0 || tree.unclesAunts.length > 0) && (
              <>
                <span className={`${labelCls} mb-1`}>Filiação</span>
                <div className="flex items-start justify-center flex-nowrap gap-3">
                  {tree.parents.map((p, idx) => (
                    <React.Fragment key={p.id}>
                      {idx > 0 && (
                        <div className="flex items-center self-center pt-4 shrink-0 -mx-1.5" aria-hidden="true">
                          <span className={`w-6 h-[2px] ${lineBg}`} />
                        </div>
                      )}
                      {renderMedallion(p, tree.activeLineageParentId === p.id)}
                    </React.Fragment>
                  ))}
                  {tree.unclesAunts.map((u) => (
                    <React.Fragment key={u.id}>
                      <div className="flex items-center self-center pt-4 shrink-0 -mx-1.5" aria-hidden="true">
                        <span className={`w-4 h-px border-t border-dashed ${isRoyalModel ? 'border-[#D4AF37]/45' : 'border-[#B69B5D]/45'}`} />
                      </div>
                      {renderMedallion(u)}
                    </React.Fragment>
                  ))}
                </div>
                <div className={`w-[2px] h-5 ${lineBg}`} aria-hidden="true" />
              </>
            )}

            {/* GERAÇÃO DO FOCO: Irmãos lado a lado na mesma linha horizontal + Foco ─── Co-genitor (com filhos saindo do meio) */}
            <div className="flex items-start justify-center flex-nowrap gap-3">
              {tree.siblings.map((sib) => (
                <div key={sib.id} className="flex flex-col items-center shrink-0">
                  {tree.parents.length > 0 && (
                    <div className={`w-[2px] h-2.5 ${lineBg} -mt-2.5 mb-0`} aria-hidden="true" />
                  )}
                  {renderMedallion(sib)}
                </div>
              ))}

              {tree.siblings.length > 0 && (
                <div className="flex items-center pt-10 shrink-0 -mx-1" aria-hidden="true">
                  <span
                    className={`w-4 h-px border-t border-dashed ${
                      isRoyalModel ? 'border-[#D4AF37]/50' : 'border-[#B69B5D]/50'
                    }`}
                  />
                </div>
              )}

              {/* Foco + Co-genitor/Cônjuge + Descendência centralizada no ponto médio */}
              <div className={`flex flex-col items-center shrink-0 ${hasPartner ? '' : ''}`}>
                {focusPartnerCluster}
              </div>
            </div>
          </div>
        </div>
      )}

      <p className="text-center text-[10.5px] text-slate-300/70 pt-2 border-t border-white/10">
        Toque em qualquer familiar registrado para abrir o perfil e recalcular os parentescos.
      </p>
    </div>
  );
}
