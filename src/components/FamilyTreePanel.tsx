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

/** Coroa de Santo Eduardo (Monarca Reinante) — Ouro Champagne Britânico */
function StEdwardCrownSvg({ className = 'w-10 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 30" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="stEdChampagne" x1="0" y1="0" x2="48" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F3E5AB" />
          <stop offset="52%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#9E791F" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="5.5" r="2.1" fill="url(#stEdChampagne)" stroke="#F3E5AB" strokeWidth="0.7" />
      <path d="M24 0.8V4.2M22.2 2.4H25.8" stroke="#F3E5AB" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M8 21C8 11 15 6.5 24 6.5C33 6.5 40 11 40 21"
        stroke="url(#stEdChampagne)"
        strokeWidth="1.9"
        fill="none"
      />
      <path
        d="M9.5 21C10 13 15.8 9.2 24 9.2C32.2 9.2 38 13 38.5 21H9.5Z"
        fill="#4B1120"
        fillOpacity="0.9"
      />
      <path
        d="M7 21L4.5 11.5L11.5 15.5L16.5 9.5L24 14L31.5 9.5L36.5 15.5L43.5 11.5L41 21H7Z"
        fill="url(#stEdChampagne)"
        stroke="#F3E5AB"
        strokeWidth="0.85"
        strokeLinejoin="round"
      />
      <rect x="6.5" y="21" width="35" height="5" rx="2" fill="url(#stEdChampagne)" stroke="#F3E5AB" strokeWidth="0.85" />
      <circle cx="13" cy="23.5" r="1.2" fill="#1D4ED8" />
      <circle cx="18.5" cy="23.5" r="1" fill="#F3E5AB" />
      <circle cx="24" cy="23.5" r="1.4" fill="#991B1B" />
      <circle cx="29.5" cy="23.5" r="1" fill="#F3E5AB" />
      <circle cx="35" cy="23.5" r="1.2" fill="#047857" />
    </svg>
  );
}

/** Coroa do Príncipe de Gales (Herdeiro) — Arco único britânico em ouro champagne */
function PrinceOfWalesCoronetSvg({ className = 'w-9 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 26" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="powChampagne" x1="0" y1="0" x2="44" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F3E5AB" />
          <stop offset="55%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#A27D21" />
        </linearGradient>
      </defs>
      <circle cx="22" cy="4.2" r="1.7" fill="url(#powChampagne)" />
      <path d="M22 1V3.5M20.5 2.2H23.5" stroke="#F3E5AB" strokeWidth="1.2" strokeLinecap="round" />
      {/* Arco único característico do Príncipe de Gales */}
      <path d="M9 18C10 9.5 15.2 6.2 22 6.2C28.8 6.2 34 9.5 35 18" stroke="url(#powChampagne)" strokeWidth="1.8" fill="none" />
      <path
        d="M7 18L5 11L11.5 13.8L16.5 9.2L22 13L27.5 9.2L32.5 13.8L39 11L37 18H7Z"
        fill="url(#powChampagne)"
        stroke="#F3E5AB"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <rect x="6.5" y="18" width="31" height="4.4" rx="1.6" fill="url(#powChampagne)" stroke="#F3E5AB" strokeWidth="0.75" />
      <circle cx="14.5" cy="20.2" r="0.95" fill="#F3E5AB" />
      <circle cx="22" cy="20.2" r="1.15" fill="#991B1B" />
      <circle cx="29.5" cy="20.2" r="0.95" fill="#F3E5AB" />
    </svg>
  );
}

/** Coronet Real (Outros membros titulados da Casa Real) */
function RoyalDiademSvg({ className = 'w-7 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 38 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 15L8 7L13.5 11.5L19 4L24.5 11.5L30 7L34 15H4Z"
        fill="#D4AF37"
        stroke="#F3E5AB"
        strokeWidth="0.85"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="6.2" r="1.1" fill="#F3E5AB" />
      <circle cx="19" cy="3.2" r="1.35" fill="#F3E5AB" />
      <circle cx="30" cy="6.2" r="1.1" fill="#F3E5AB" />
      <rect x="4" y="14.5" width="30" height="3.1" rx="1.2" fill="#A98424" stroke="#F3E5AB" strokeWidth="0.65" />
    </svg>
  );
}

/** Moldura SVG Britânica Refinada em Ouro Champagne / Aro Duplo / Círculo Civil */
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
  // Sem título (Civil / co-genitor civil): círculo discreto sem ornamentos e sem coroa
  if (frame === 'civil') {
    const ringCls = isFocus
      ? isRoyalModel
        ? 'ring-2 ring-[#F3E5AB] shadow-[0_0_16px_rgba(243,229,171,0.42)]'
        : 'ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.4)]'
      : 'border border-slate-500/50';
    return (
      <div
        className={`relative rounded-full flex items-center justify-center shrink-0 p-[2px] ${ringCls}`}
        style={{ width: sizePx + 6, height: sizePx + 6 }}
      >
        {children}
      </div>
    );
  }

  // Nobreza Externa: aro duplo fino nobre SEM coroa
  if (frame === 'external_noble') {
    const outer = sizePx + 12;
    const center = outer / 2;
    return (
      <div
        className={`relative flex items-center justify-center shrink-0 ${
          isFocus ? 'drop-shadow-[0_0_10px_rgba(192,132,252,0.55)]' : ''
        }`}
        style={{ width: outer, height: outer }}
      >
        <svg viewBox={`0 0 ${outer} ${outer}`} className="absolute inset-0 w-full h-full pointer-events-none z-10" aria-hidden="true">
          <circle cx={center} cy={center} r={outer / 2 - 1.5} fill="none" stroke="#C084FC" strokeOpacity="0.72" strokeWidth="1.2" />
          <circle cx={center} cy={center} r={sizePx / 2 + 2.2} fill="none" stroke="#CBD5E1" strokeOpacity="0.78" strokeWidth="1" />
        </svg>
        <div className="relative z-0 rounded-full overflow-hidden" style={{ width: sizePx, height: sizePx }}>
          {children}
        </div>
      </div>
    );
  }

  // Casa Real: Monarca (St. Edward), Herdeiro (Prince of Wales), ou Príncipe/Princesa (Diadema)
  const outer = sizePx + (frame === 'monarch' ? 20 : 14);
  const center = outer / 2;
  const rInner = sizePx / 2 + 2;
  const rOuter = outer / 2 - 1.8;

  const crown =
    frame === 'monarch' ? (
      <div className="absolute -top-5 left-1/2 -translate-x-1/2 z-20 pointer-events-none drop-shadow-md">
        <StEdwardCrownSvg className="w-10 h-6" />
      </div>
    ) : frame === 'heir' ? (
      <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none drop-shadow-sm">
        <PrinceOfWalesCoronetSvg className="w-9 h-5" />
      </div>
    ) : (
      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none drop-shadow-sm">
        <RoyalDiademSvg className="w-7 h-4" />
      </div>
    );

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${
        isFocus ? 'drop-shadow-[0_0_12px_rgba(243,229,171,0.62)]' : ''
      }`}
      style={{ width: outer, height: outer }}
    >
      {crown}
      <svg viewBox={`0 0 ${outer} ${outer}`} className="absolute inset-0 w-full h-full pointer-events-none z-10" aria-hidden="true">
        <circle
          cx={center}
          cy={center}
          r={rOuter}
          fill="none"
          stroke="#D4AF37"
          strokeWidth={frame === 'monarch' ? 2.1 : 1.5}
          strokeDasharray={frame === 'monarch' ? '5 2' : undefined}
        />
        <circle
          cx={center}
          cy={center}
          r={rInner}
          fill="none"
          stroke="#F3E5AB"
          strokeWidth={frame === 'monarch' ? 1.3 : 1}
          strokeOpacity={0.9}
        />
        {frame === 'monarch' && (
          <>
            <circle cx={center - rOuter} cy={center} r="2" fill="#F3E5AB" />
            <circle cx={center + rOuter} cy={center} r="2" fill="#F3E5AB" />
            <circle cx={center} cy={center + rOuter} r="2.2" fill="#D4AF37" />
          </>
        )}
      </svg>

      <div className="relative z-0 rounded-full overflow-hidden" style={{ width: sizePx, height: sizePx }}>
        {children}
      </div>

      {frame === 'monarch' && (
        <svg
          viewBox="0 0 64 14"
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-12 h-3 z-20 pointer-events-none"
          aria-hidden="true"
        >
          <path
            d="M4 3L12 6.5L4 10L10 10L18 7H46L54 10L60 10L52 6.5L60 3H50L45 5.5H19L14 3H4Z"
            fill="#D4AF37"
            stroke="#F3E5AB"
            strokeWidth="0.65"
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
  const lineBg = isRoyalModel ? 'bg-[#D4AF37]/60' : 'bg-[#B69B5D]/60';
  const lineBorder = isRoyalModel ? 'border-[#D4AF37]/60' : 'border-[#B69B5D]/60';

  const renderMedallion = (node: FamilyTreeNode) => {
    const clickable = Boolean(node.citizen && onSelectCitizen && !node.isFocus);
    const party = getParty(node.party);
    const frame: RoyalFrameKind = isRoyalModel
      ? node.royalFrame
      : node.royalFrame === 'external_noble'
      ? 'external_noble'
      : 'civil';

    const sizePx = node.isFocus || frame === 'monarch' ? 62 : 54;
    const shortSubtitle =
      node.royalTitle ||
      node.royalHouseRole ||
      (!isUnaffiliatedParty(node.party) && node.citizen ? party.shortName : '');

    const inner = (
      <div
        className={`flex flex-col items-center text-center w-[98px] sm:w-[112px] shrink-0 transition-transform ${
          clickable ? 'hover:-translate-y-0.5 cursor-pointer' : ''
        }`}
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
                ? 'text-[#F3E5AB]'
                : 'text-emerald-300'
              : isRoyalModel
              ? 'text-[#D4AF37]/90'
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

  // Grupo Foco ——— Co-genitor (extremidade direita) com filho descendo exatamente do ponto médio
  const focusAndPartnerBlock = (
    <div className="flex flex-col items-center shrink-0">
      <div className="flex items-start justify-center flex-nowrap">
        {renderMedallion(tree.focusNode)}
        {tree.spousesAndCoParents.map((sp) => (
          <React.Fragment key={sp.id}>
            <div className="flex items-center h-[88px] pt-4 shrink-0 -mx-1" aria-hidden="true">
              <span className={`w-8 sm:w-10 h-[2px] ${lineBg} rounded-full`} />
            </div>
            {renderMedallion(sp)}
          </React.Fragment>
        ))}
      </div>

      {/* Descendência descendo exatamente do ponto médio entre Foco e Co-genitor */}
      {tree.children.length > 0 && (
        <div className="flex flex-col items-center -mt-1">
          <div className={`w-[2px] h-6 ${lineBg}`} aria-hidden="true" />
          {tree.children.length > 1 && (
            <div
              className={`h-[2px] ${lineBg} rounded-full`}
              style={{ width: `calc(${tree.children.length - 1} * 108px)` }}
              aria-hidden="true"
            />
          )}
          <div className="flex items-start justify-center flex-nowrap gap-2">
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

  // Irmãos da linhagem juntos à esquerda do Foco, NUNCA com o co-genitor entre eles
  const lineageRow = (
    <div className="flex items-start justify-center flex-nowrap">
      {tree.siblings.length > 0 && (
        <div className="flex items-start flex-nowrap shrink-0">
          {tree.siblings.map((sib, idx) => (
            <React.Fragment key={sib.id}>
              <div className="flex flex-col items-center shrink-0">
                {tree.parents.length > 0 && (
                  <div className={`w-[2px] h-3 ${lineBg}`} aria-hidden="true" />
                )}
                {renderMedallion(sib)}
              </div>
              <div className="flex items-center h-[88px] pt-4 shrink-0 -mx-0.5" aria-hidden="true">
                {idx === tree.siblings.length - 1 ? (
                  <span className="w-5 sm:w-6 h-px" />
                ) : (
                  <span className="w-3 h-px" />
                )}
              </div>
            </React.Fragment>
          ))}
        </div>
      )}
      {focusAndPartnerBlock}
    </div>
  );

  const panelStyleCls = isRoyalModel
    ? 'bg-[#081226] border-2 border-[#D4AF37]/65 shadow-[inset_0_0_40px_rgba(212,175,55,0.08)]'
    : 'bg-[#0c1a14] border border-[#B69B5D]/65 ring-1 ring-inset ring-[#B69B5D]/35 outline outline-1 outline-[#B69B5D]/20 -outline-offset-[5px]';

  return (
    <div className={`rounded-3xl p-4 sm:p-5 space-y-4 ${panelStyleCls}`}>
      {/* Cabeçalho (sem bandeira e sem rótulos uppercase de geração) */}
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
                      ? 'bg-[#D4AF37] border-[#F3E5AB] text-[#071124] shadow-xs'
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
            {/* Avós (sem rótulo uppercase) */}
            {tree.grandparents.length > 0 && (
              <>
                <div className="flex items-start justify-center flex-nowrap">
                  {tree.grandparents.map((gp, idx) => (
                    <React.Fragment key={gp.id}>
                      {idx > 0 && (
                        <div className="flex items-center h-[88px] pt-4 shrink-0 -mx-1" aria-hidden="true">
                          <span className={`w-6 h-[2px] ${lineBg}`} />
                        </div>
                      )}
                      {renderMedallion(gp)}
                    </React.Fragment>
                  ))}
                </div>
                <div className={`w-[2px] h-5 ${lineBg}`} aria-hidden="true" />
              </>
            )}

            {/* Pais conectados por união horizontal + Tios/Tias (sem rótulo uppercase) */}
            {(tree.parents.length > 0 || tree.unclesAunts.length > 0) && (
              <>
                <div className="flex items-start justify-center flex-nowrap gap-3">
                  {tree.parents.length > 0 && (
                    <div className="flex items-start justify-center flex-nowrap">
                      {tree.parents.map((p, idx) => (
                        <React.Fragment key={p.id}>
                          {idx > 0 && (
                            <div className="flex items-center h-[88px] pt-4 shrink-0 -mx-1" aria-hidden="true">
                              <span className={`w-8 h-[2px] ${lineBg}`} />
                            </div>
                          )}
                          {renderMedallion(p)}
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                  {tree.unclesAunts.map((u) => (
                    <React.Fragment key={u.id}>
                      <div className="flex items-center h-[88px] pt-4 shrink-0 -mx-1" aria-hidden="true">
                        <span className={`w-4 border-t border-dashed ${lineBorder}`} />
                      </div>
                      {renderMedallion(u)}
                    </React.Fragment>
                  ))}
                </div>

                {/* Conector vertical + barra horizontal ligando os pais aos irmãos da linhagem (sem incluir o co-genitor externo!) */}
                <div className="flex flex-col items-center">
                  <div className={`w-[2px] h-4 ${lineBg}`} aria-hidden="true" />
                  {tree.siblings.length > 0 && (
                    <div
                      className={`h-[2px] ${lineBg} rounded-full`}
                      style={{
                        width: `calc(${tree.siblings.length} * 116px)`,
                        marginRight: tree.spousesAndCoParents.length > 0
                          ? `calc(${tree.spousesAndCoParents.length} * 136px)`
                          : '0px',
                      }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              </>
            )}

            {/* Linha da geração em foco: [Irmãos da linhagem juntos] [Foco] ——— [Co-genitor externo na extrema direita] */}
            {lineageRow}
          </div>
        </div>
      )}

      <p className="text-center text-[10.5px] text-slate-300/70 pt-2 border-t border-white/10">
        Toque em qualquer familiar registrado para abrir o perfil e recalcular os parentescos.
      </p>
    </div>
  );
}
