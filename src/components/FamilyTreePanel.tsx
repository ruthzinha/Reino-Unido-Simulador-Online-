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
function StEdwardCrownSvg({ className = 'w-11 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 54 34" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="rcStEdGold" x1="0" y1="0" x2="54" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0B8" />
          <stop offset="48%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#8C620E" />
        </linearGradient>
      </defs>
      {/* Cruz e monde */}
      <circle cx="27" cy="6.2" r="2.5" fill="url(#rcStEdGold)" stroke="#704B08" strokeWidth="0.6" />
      <path d="M27 0.9V4.5M25 2.6H29" stroke="#B8860B" strokeWidth="1.6" strokeLinecap="round" />
      {/* Veludo carmesim real */}
      <path
        d="M11 23C11.8 14 18 10.2 27 10.2C36 10.2 42.2 14 43 23H11Z"
        fill="#7F1D1D"
        stroke="#591212"
        strokeWidth="0.6"
      />
      {/* Arcos imperiais */}
      <path
        d="M9 23C9 12.2 17 7.2 27 7.2C37 7.2 45 12.2 45 23"
        stroke="url(#rcStEdGold)"
        strokeWidth="2.4"
        fill="none"
      />
      <path
        d="M18 23C18.5 14 22 8.2 27 8.2C32 8.2 35.5 14 36 23"
        stroke="url(#rcStEdGold)"
        strokeWidth="1.6"
        fill="none"
        strokeOpacity="0.9"
      />
      {/* Florões e cruzes */}
      <path
        d="M8 23L5.2 12.5L13 16.5L18.5 10L27 15.2L35.5 10L41 16.5L48.8 12.5L46 23H8Z"
        fill="url(#rcStEdGold)"
        stroke="#704B08"
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
      {/* Aro com arminho e pedrarias */}
      <rect x="7.5" y="23" width="39" height="5.8" rx="2.2" fill="url(#rcStEdGold)" stroke="#704B08" strokeWidth="0.7" />
      <circle cx="14.5" cy="25.9" r="1.4" fill="#1D4ED8" />
      <circle cx="20.8" cy="25.9" r="1.15" fill="#F7F2E4" />
      <circle cx="27" cy="25.9" r="1.6" fill="#991B1B" />
      <circle cx="33.2" cy="25.9" r="1.15" fill="#F7F2E4" />
      <circle cx="39.5" cy="25.9" r="1.4" fill="#047857" />
      {/* Base branca de arminho */}
      <rect x="9" y="28.6" width="36" height="2.4" rx="1.2" fill="#FBF8F1" stroke="#B8860B" strokeWidth="0.5" />
    </svg>
  );
}

/** Coroa de Príncipe de Gales (Príncipe / Princesa Herdeiro) */
function PrinceOfWalesCoronetSvg({ className = 'w-10 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 30" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="rcPowGold" x1="0" y1="0" x2="48" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0B8" />
          <stop offset="52%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#8C620E" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="4.8" r="2" fill="url(#rcPowGold)" stroke="#704B08" strokeWidth="0.55" />
      <path d="M24 0.8V3.5M22.3 2.1H25.7" stroke="#B8860B" strokeWidth="1.35" strokeLinecap="round" />
      {/* Veludo carmesim */}
      <path d="M11 20C12 12.2 17 9 24 9C31 9 36 12.2 37 20H11Z" fill="#7F1D1D" fillOpacity="0.95" />
      {/* Arco único do Príncipe de Gales */}
      <path d="M9.5 20C10.5 10.2 16.5 6.8 24 6.8C31.5 6.8 37.5 10.2 38.5 20" stroke="url(#rcPowGold)" strokeWidth="2.1" fill="none" />
      <path
        d="M7.5 20L5.2 12L12 15L17.5 9.8L24 14L30.5 9.8L36 15L42.8 12L40.5 20H7.5Z"
        fill="url(#rcPowGold)"
        stroke="#704B08"
        strokeWidth="0.65"
        strokeLinejoin="round"
      />
      <rect x="7" y="20" width="34" height="5" rx="2" fill="url(#rcPowGold)" stroke="#704B08" strokeWidth="0.65" />
      <circle cx="15.5" cy="22.5" r="1.15" fill="#F7F2E4" />
      <circle cx="24" cy="22.5" r="1.35" fill="#991B1B" />
      <circle cx="32.5" cy="22.5" r="1.15" fill="#F7F2E4" />
      <rect x="8.5" y="24.8" width="31" height="2" rx="1" fill="#FBF8F1" stroke="#B8860B" strokeWidth="0.45" />
    </svg>
  );
}

/** Ramos de louro e carvalho heráldicos SVG (para Monarca e Príncipe Herdeiro) */
function HeraldicLaurelBranchesSvg({
  outer,
  variant = 'monarch',
}: {
  outer: number;
  variant?: 'monarch' | 'heir';
}) {
  const c = outer / 2;
  const r = outer / 2 - 4;
  const colorMain = variant === 'monarch' ? '#B8860B' : '#A67C1E';
  const colorHighlight = variant === 'monarch' ? '#D4AF37' : '#C9A23F';

  // Posições simétricas de folhas ao longo dos arcos esquerdo e direito
  const angles = [115, 132, 150, 168, 186, 204, 222];
  return (
    <svg
      viewBox={`0 0 ${outer} ${outer}`}
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
      aria-hidden="true"
    >
      {/* Ramo esquerdo e direito (louro / carvalho) */}
      <path
        d={`M ${c - 8} ${c + r - 1} A ${r} ${r} 0 0 1 ${c - r + 4} ${c - r * 0.58}`}
        stroke={colorMain}
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d={`M ${c + 8} ${c + r - 1} A ${r} ${r} 0 0 0 ${c + r - 4} ${c - r * 0.58}`}
        stroke={colorMain}
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
      {angles.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const lx = c + Math.cos(rad) * (r + 1);
        const ly = c + Math.sin(rad) * (r + 1);
        const rx = c - Math.cos(rad) * (r + 1);
        const ry = c + Math.sin(rad) * (r + 1);
        return (
          <React.Fragment key={deg}>
            <ellipse
              cx={lx}
              cy={ly}
              rx={variant === 'monarch' ? 4.4 : 3.7}
              ry={variant === 'monarch' ? 1.9 : 1.6}
              transform={`rotate(${deg + 42} ${lx} ${ly})`}
              fill={colorHighlight}
              stroke="#704B08"
              strokeWidth="0.45"
            />
            <ellipse
              cx={rx}
              cy={ry}
              rx={variant === 'monarch' ? 4.4 : 3.7}
              ry={variant === 'monarch' ? 1.9 : 1.6}
              transform={`rotate(${-(deg + 42)} ${rx} ${ry})`}
              fill={colorHighlight}
              stroke="#704B08"
              strokeWidth="0.45"
            />
          </React.Fragment>
        );
      })}
      {/* Nozinho de base */}
      <circle cx={c} cy={c + r - 1} r="2.2" fill="#7F1D1D" stroke={colorMain} strokeWidth="0.7" />
    </svg>
  );
}

/** Moldura de retrato Royal Collection SVG */
function RoyalCameoFrame({
  frame,
  isFocus,
  isRoyalModel,
  sizePx,
  ribbonTitle,
  children,
}: {
  frame: RoyalFrameKind;
  isFocus: boolean;
  isRoyalModel: boolean;
  sizePx: number;
  ribbonTitle?: string;
  children: React.ReactNode;
}) {
  // Co-genitor civil sem título (Nicolas Sarkozy): círculo fino liso border-stone-400, sem ornamentos, sem ramos e sem coroa
  if (frame === 'civil') {
    const focusCls = isFocus
      ? isRoyalModel
        ? 'ring-2 ring-[#7F1D1D]/70 shadow-md'
        : 'ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.4)]'
      : '';
    return (
      <div
        className={`relative rounded-full flex items-center justify-center shrink-0 p-[2px] border border-stone-400 ${
          isRoyalModel ? 'bg-[#FBF8F1]' : 'bg-[#0c1a14]'
        } ${focusCls}`}
        style={{ width: sizePx + 6, height: sizePx + 6 }}
      >
        <div className="w-full h-full rounded-full overflow-hidden">{children}</div>
      </div>
    );
  }

  // Nobreza titulada fora da Coroa (Eduardo VIII, Paula Windsor, Rodrigo Windsor):
  // camafeu circular clássico em bronze-dourado fosco com filete duplo vitoriano, sem coroa real no topo
  if (frame === 'external_noble' || frame === 'royal_prince') {
    const outer = sizePx + 14;
    const c = outer / 2;
    return (
      <div
        className={`relative flex items-center justify-center shrink-0 ${
          isFocus ? 'drop-shadow-[0_2px_10px_rgba(127,29,29,0.35)]' : 'drop-shadow-xs'
        }`}
        style={{ width: outer, height: outer }}
      >
        <svg viewBox={`0 0 ${outer} ${outer}`} className="absolute inset-0 w-full h-full pointer-events-none z-10" aria-hidden="true">
          {/* Aro externo bronze-dourado fosco */}
          <circle cx={c} cy={c} r={outer / 2 - 1.5} fill="none" stroke="#9C7A3C" strokeWidth="1.9" />
          {/* Filete duplo vitoriano interno */}
          <circle cx={c} cy={c} r={sizePx / 2 + 2.4} fill="none" stroke="#B8860B" strokeWidth="1" strokeOpacity="0.88" />
          <circle cx={c} cy={c} r={outer / 2 - 4} fill="none" stroke="#785B27" strokeWidth="0.6" strokeOpacity="0.6" />
        </svg>
        <div className="relative z-0 rounded-full overflow-hidden bg-[#EFE6D2]" style={{ width: sizePx, height: sizePx }}>
          {children}
        </div>
      </div>
    );
  }

  // Monarca Reinante (Camila Windsor) & Príncipe Herdeiro (William Windsor):
  // Camafeu dourado 24k + ramos de louro/carvalho heráldicos + coroa + fita de pergaminho dourado
  const isMonarch = frame === 'monarch';
  const outer = sizePx + (isMonarch ? 32 : 28);
  const c = outer / 2;
  const rInner = sizePx / 2 + 2.2;

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${
        isFocus
          ? 'drop-shadow-[0_3px_14px_rgba(184,134,11,0.5)]'
          : 'drop-shadow-[0_2px_8px_rgba(120,86,18,0.28)]'
      }`}
      style={{ width: outer, height: outer }}
    >
      {/* Coroa encimando o camafeu */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none drop-shadow-sm ${
          isMonarch ? '-top-5' : '-top-4'
        }`}
      >
        {isMonarch ? (
          <StEdwardCrownSvg className="w-11 h-7" />
        ) : (
          <PrinceOfWalesCoronetSvg className="w-10 h-6" />
        )}
      </div>

      {/* Ramos de louro e carvalho heráldicos */}
      <HeraldicLaurelBranchesSvg outer={outer} variant={isMonarch ? 'monarch' : 'heir'} />

      {/* Aro dourado 24k interno */}
      <svg viewBox={`0 0 ${outer} ${outer}`} className="absolute inset-0 w-full h-full pointer-events-none z-10" aria-hidden="true">
        <circle
          cx={c}
          cy={c}
          r={rInner}
          fill="none"
          stroke={isMonarch ? '#D4AF37' : '#C9A23F'}
          strokeWidth={isMonarch ? 2.5 : 2}
        />
        <circle
          cx={c}
          cy={c}
          r={rInner + 2.4}
          fill="none"
          stroke="#704B08"
          strokeWidth="0.7"
          strokeOpacity="0.65"
        />
      </svg>

      <div className="relative z-0 rounded-full overflow-hidden bg-[#EFE6D2]" style={{ width: sizePx, height: sizePx }}>
        {children}
      </div>

      {/* Fita de pergaminho dourado abaixo para o título */}
      <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
        <div
          className="px-2 py-0.5 rounded-sm border text-[7.5px] font-bold uppercase tracking-[0.08em] whitespace-nowrap shadow-xs"
          style={{
            background: 'linear-gradient(180deg, #F5E6B3 0%, #D4AF37 100%)',
            borderColor: '#704B08',
            color: '#2B1D05',
          }}
        >
          {ribbonTitle || (isMonarch ? 'Monarca' : 'Herdeiro')}
        </div>
      </div>
    </div>
  );
}

/** Ícone limpo de árvore genealógica para o Modelo Civil */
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

/** Canto vitoriano discreto em ouro envelhecido para a borda do pergaminho */
function VictorianCornerOrnament({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`w-5 h-5 pointer-events-none ${className}`} aria-hidden="true">
      <path d="M2 22V6C2 3.8 3.8 2 6 2H22" stroke="#B8860B" strokeWidth="1.4" />
      <path d="M6 22V9C6 7.3 7.3 6 9 6H22" stroke="#7F1D1D" strokeWidth="0.9" strokeOpacity="0.8" />
      <circle cx="5.5" cy="5.5" r="1.4" fill="#B8860B" />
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
  const strokeColor = isRoyalModel ? '#7F1D1D' : '#B69B5D';
  const lineBg = isRoyalModel ? 'bg-[#8C6B1F]' : 'bg-[#B69B5D]/65';
  const textPrimary = isRoyalModel ? 'text-[#1C1917]' : 'text-white';
  const textRelation = isRoyalModel ? 'text-[#7F1D1D]' : 'text-[#D6BF82]';
  const textSub = isRoyalModel ? 'text-[#57534E]' : 'text-slate-300/80';

  const getRibbonLabel = (node: FamilyTreeNode): string | undefined => {
    if (node.royalFrame === 'monarch') {
      return node.gender === 'feminino' ? 'Rainha' : 'Rei';
    }
    if (node.royalFrame === 'heir') {
      return node.gender === 'feminino' ? 'Princesa Herdeira' : 'Príncipe Herdeiro';
    }
    return undefined;
  };

  const renderMedallion = (node: FamilyTreeNode) => {
    const clickable = Boolean(node.citizen && onSelectCitizen && !node.isFocus);
    const party = getParty(node.party);
    const frame: RoyalFrameKind = isRoyalModel
      ? node.royalFrame
      : node.royalFrame === 'external_noble'
      ? 'external_noble'
      : 'civil';

    const sizePx = node.isFocus || frame === 'monarch' ? 62 : frame === 'heir' ? 58 : 54;
    const subtitle =
      node.royalTitle ||
      node.royalHouseRole ||
      (!isUnaffiliatedParty(node.party) && node.citizen ? party.shortName : '');

    const inner = (
      <div
        className={`flex flex-col items-center text-center w-[108px] sm:w-[124px] shrink-0 transition-transform ${
          clickable ? 'hover:-translate-y-0.5 cursor-pointer' : ''
        }`}
      >
        <div className="h-[104px] flex items-center justify-center pt-3">
          <RoyalCameoFrame
            frame={frame}
            isFocus={node.isFocus}
            isRoyalModel={isRoyalModel}
            sizePx={sizePx}
            ribbonTitle={getRibbonLabel(node)}
          >
            <CitizenAvatar
              avatarUrl={node.avatarUrl}
              avatar={node.avatar}
              name={node.name}
              partyColor={frame === 'civil' ? '#78716C' : party.color}
              sizeClass="w-full h-full"
              textClass="text-lg"
              roundedClass="rounded-full"
              hideBorder
            />
          </RoyalCameoFrame>
        </div>
        <div className={`mt-1 font-display text-[11px] sm:text-[11.5px] font-bold leading-tight line-clamp-2 px-0.5 ${textPrimary}`}>
          {node.name}
        </div>
        <div className={`text-[9.5px] font-semibold mt-0.5 leading-tight ${textRelation}`}>
          {node.relationLabel}
        </div>
        {subtitle && (
          <div className={`text-[8.5px] mt-0.5 line-clamp-1 px-0.5 ${textSub}`}>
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

  // Detecta se estamos olhando pelo ponto de vista do FILHO (ex: William -> avós Eduardo VIII & Paula, pais Camila & Nicolas, tio Rodrigo)
  const isChildViewWithUncles = tree.parents.length >= 1 && tree.unclesAunts.length >= 1;

  // Renderiza um casal horizontal conectado com uma barra de casamento + tronco vertical no meio exato
  const renderOrthogonalRow = () => {
    // CASO B: Visualizando William (avós em cima -> [Tio Rodrigo] [Mãe Camila] ——— [Pai Nicolas] -> [William])
    if (isChildViewWithUncles) {
      const primaryParent = tree.parents[0]; // Camila Windsor (linhagem ativa)
      const externalCoParents = tree.parents.slice(1); // Nicolas Sarkozy (extrema direita)
      return (
        <div className="flex flex-col items-center min-w-fit mx-auto">
          {/* Topo: Eduardo VIII ——— Paula Windsor */}
          {tree.grandparents.length > 0 && (
            <>
              <div className="flex items-start justify-center flex-nowrap">
                {tree.grandparents.map((gp, idx) => (
                  <React.Fragment key={gp.id}>
                    {idx > 0 && (
                      <div className="flex items-center h-[104px] pt-3 shrink-0 -mx-1" aria-hidden="true">
                        <span className={`w-10 h-[2px] ${lineBg}`} />
                      </div>
                    )}
                    {renderMedallion(gp)}
                  </React.Fragment>
                ))}
              </div>
              {/* Tronco vertical + bifurcação exclusiva para irmãos da linhagem (Rodrigo e Camila) */}
              <div className="flex flex-col items-center">
                <div className={`w-[2px] h-5 ${lineBg}`} aria-hidden="true" />
                <div
                  className={`h-[2px] ${lineBg}`}
                  style={{
                    width: `calc(${tree.unclesAunts.length} * 130px)`,
                    marginRight: externalCoParents.length > 0 ? `calc(${externalCoParents.length} * 144px)` : '0px',
                  }}
                  aria-hidden="true"
                />
              </div>
            </>
          )}

          {/* Linha fixa da geração dos pais: Esquerda [Rodrigo] · Centro [Camila] ——— Direita [Nicolas] */}
          <div className="flex items-start justify-center flex-nowrap">
            {/* Esquerda: Irmãos/Irmãs da linhagem (tios) */}
            {tree.unclesAunts.map((u) => (
              <React.Fragment key={u.id}>
                <div className="flex flex-col items-center shrink-0">
                  {tree.grandparents.length > 0 && (
                    <div className={`w-[2px] h-3 ${lineBg}`} aria-hidden="true" />
                  )}
                  {renderMedallion(u)}
                </div>
                <div className="w-4 shrink-0" aria-hidden="true" />
              </React.Fragment>
            ))}

            {/* Centro + Extremidade Direita: [Camila ——— Nicolas] com tronco vertical para [William] no meio exato */}
            <div className="flex flex-col items-center shrink-0">
              <div className="flex items-start justify-center flex-nowrap">
                <div className="flex flex-col items-center shrink-0">
                  {tree.grandparents.length > 0 && (
                    <div className={`w-[2px] h-3 ${lineBg}`} aria-hidden="true" />
                  )}
                  {renderMedallion(primaryParent)}
                </div>
                {externalCoParents.map((cp) => (
                  <React.Fragment key={cp.id}>
                    <div
                      className="flex items-center h-[104px] shrink-0 -mx-1"
                      style={{ paddingTop: tree.grandparents.length > 0 ? '24px' : '12px' }}
                      aria-hidden="true"
                    >
                      <span className={`w-10 h-[2px] ${lineBg}`} />
                    </div>
                    <div style={{ paddingTop: tree.grandparents.length > 0 ? '12px' : '0px' }}>
                      {renderMedallion(cp)}
                    </div>
                  </React.Fragment>
                ))}
              </div>
              {/* Descendência EXCLUSIVA de Camila ——— Nicolas descendo do ponto médio exato */}
              <div className={`w-[2px] h-6 ${lineBg}`} aria-hidden="true" />
              {renderMedallion(tree.focusNode)}
            </div>
          </div>
        </div>
      );
    }

    // CASO A: Visualizando Camila (ou outro foco): [Avós] -> [Eduardo VIII ——— Paula Windsor] -> Esquerda [Rodrigo] · Centro [Camila] ——— Direita [Nicolas] -> [William]
    return (
      <div className="flex flex-col items-center min-w-fit mx-auto">
        {tree.grandparents.length > 0 && (
          <>
            <div className="flex items-start justify-center flex-nowrap">
              {tree.grandparents.map((gp, idx) => (
                <React.Fragment key={gp.id}>
                  {idx > 0 && (
                    <div className="flex items-center h-[104px] pt-3 shrink-0 -mx-1" aria-hidden="true">
                      <span className={`w-10 h-[2px] ${lineBg}`} />
                    </div>
                  )}
                  {renderMedallion(gp)}
                </React.Fragment>
              ))}
            </div>
            <div className={`w-[2px] h-5 ${lineBg}`} aria-hidden="true" />
          </>
        )}

        {/* Pais horizontais conectados por linha de casamento */}
        {(tree.parents.length > 0 || tree.unclesAunts.length > 0) && (
          <>
            <div className="flex items-start justify-center flex-nowrap gap-3">
              {tree.parents.length > 0 && (
                <div className="flex items-start justify-center flex-nowrap">
                  {tree.parents.map((p, idx) => (
                    <React.Fragment key={p.id}>
                      {idx > 0 && (
                        <div className="flex items-center h-[104px] pt-3 shrink-0 -mx-1" aria-hidden="true">
                          <span className={`w-10 h-[2px] ${lineBg}`} />
                        </div>
                      )}
                      {renderMedallion(p)}
                    </React.Fragment>
                  ))}
                </div>
              )}
              {tree.unclesAunts.map((u) => (
                <React.Fragment key={u.id}>
                  <div className="flex items-center h-[104px] pt-3 shrink-0 -mx-1" aria-hidden="true">
                    <span className="w-5 border-t border-dashed" style={{ borderColor: strokeColor }} />
                  </div>
                  {renderMedallion(u)}
                </React.Fragment>
              ))}
            </div>

            {/* Tronco vertical + bifurcação ortogonal exclusiva para irmãos da linhagem (nunca o co-genitor!) */}
            <div className="flex flex-col items-center">
              <div className={`w-[2px] h-5 ${lineBg}`} aria-hidden="true" />
              {tree.siblings.length > 0 && (
                <div
                  className={`h-[2px] ${lineBg}`}
                  style={{
                    width: `calc(${tree.siblings.length} * 130px)`,
                    marginRight:
                      tree.spousesAndCoParents.length > 0
                        ? `calc(${tree.spousesAndCoParents.length} * 144px)`
                        : '0px',
                  }}
                  aria-hidden="true"
                />
              )}
            </div>
          </>
        )}

        {/* Linha fixa da geração principal: Esquerda [Rodrigo] · Centro [Camila] ——— Direita [Nicolas] */}
        <div className="flex items-start justify-center flex-nowrap">
          {tree.siblings.map((sib) => (
            <React.Fragment key={sib.id}>
              <div className="flex flex-col items-center shrink-0">
                {tree.parents.length > 0 && (
                  <div className={`w-[2px] h-3 ${lineBg}`} aria-hidden="true" />
                )}
                {renderMedallion(sib)}
              </div>
              <div className="w-4 shrink-0" aria-hidden="true" />
            </React.Fragment>
          ))}

          {/* Centro [Foco] ——— Direita [Co-genitor externo] -> Filho desce do meio exato */}
          <div className="flex flex-col items-center shrink-0">
            <div className="flex items-start justify-center flex-nowrap">
              <div className="flex flex-col items-center shrink-0">
                {tree.parents.length > 0 && tree.siblings.length > 0 && (
                  <div className={`w-[2px] h-3 ${lineBg}`} aria-hidden="true" />
                )}
                {renderMedallion(tree.focusNode)}
              </div>
              {tree.spousesAndCoParents.map((sp) => (
                <React.Fragment key={sp.id}>
                  <div
                    className="flex items-center h-[104px] shrink-0 -mx-1"
                    style={{ paddingTop: tree.parents.length > 0 && tree.siblings.length > 0 ? '24px' : '12px' }}
                    aria-hidden="true"
                  >
                    <span className={`w-10 h-[2px] ${lineBg}`} />
                  </div>
                  <div style={{ paddingTop: tree.parents.length > 0 && tree.siblings.length > 0 ? '12px' : '0px' }}>
                    {renderMedallion(sp)}
                  </div>
                </React.Fragment>
              ))}
            </div>

            {tree.children.length > 0 && (
              <div className="flex flex-col items-center">
                <div className={`w-[2px] h-6 ${lineBg}`} aria-hidden="true" />
                {tree.children.length > 1 && (
                  <div
                    className={`h-[2px] ${lineBg}`}
                    style={{ width: `calc(${tree.children.length - 1} * 124px)` }}
                    aria-hidden="true"
                  />
                )}
                <div className="flex items-start justify-center flex-nowrap gap-2">
                  {tree.children.map((ch) => (
                    <div key={ch.id} className="flex flex-col items-center">
                      {tree.children.length > 1 && (
                        <div className={`w-[2px] h-2.5 ${lineBg}`} aria-hidden="true" />
                      )}
                      {renderMedallion(ch)}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`relative rounded-3xl p-4 sm:p-7 space-y-5 overflow-hidden ${
        isRoyalModel
          ? 'border-[3px] border-[#B8860B] ring-2 ring-inset ring-[#7F1D1D] outline outline-1 outline-[#7F1D1D]/45 -outline-offset-[7px] shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
          : 'bg-[#0c1a14] border border-[#B69B5D]/65 ring-1 ring-inset ring-[#B69B5D]/35 outline outline-1 outline-[#B69B5D]/20 -outline-offset-[5px]'
      }`}
      style={
        isRoyalModel
          ? {
              background: 'linear-gradient(180deg, #F7F2E4 0%, #F2EAD4 55%, #EBE1C8 100%)',
            }
          : undefined
      }
    >
      {/* Ornamentos vitorianos nos 4 cantos (apenas Modelo Royal Collection) */}
      {isRoyalModel && (
        <>
          <VictorianCornerOrnament className="absolute top-2.5 left-2.5" />
          <VictorianCornerOrnament className="absolute top-2.5 right-2.5 rotate-90" />
          <VictorianCornerOrnament className="absolute bottom-2.5 left-2.5 -rotate-90" />
          <VictorianCornerOrnament className="absolute bottom-2.5 right-2.5 rotate-180" />
        </>
      )}

      {/* Cabeçalho Royal Collection */}
      <div
        className={`flex flex-col items-center text-center gap-1 pb-3.5 border-b ${
          isRoyalModel ? 'border-[#B8860B]/40' : 'border-white/10'
        }`}
      >
        {isRoyalModel ? (
          <>
            <RoyalCoatOfArmsSvg className="w-12 h-12 drop-shadow-xs" />
            <h4 className="font-display text-base sm:text-lg font-extrabold tracking-[0.2em] text-[#1C1917] uppercase pt-0.5">
              CASA DE {tree.royalHouseName}
            </h4>
            <div className="text-[10px] sm:text-[11px] font-bold tracking-[0.26em] text-[#7F1D1D] uppercase">
              ÁRVORE GENEALÓGICA REAL
            </div>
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
                      ? 'bg-[#7F1D1D] border-[#B8860B] text-[#F7F2E4] shadow-xs'
                      : 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-xs'
                    : isRoyalModel
                    ? 'bg-[#FBF8F1] border-[#B8860B]/50 text-[#44403C] hover:border-[#7F1D1D]'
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
          <p className={`text-xs text-center ${isRoyalModel ? 'text-[#57534E]' : 'text-slate-300/80'}`}>
            Nenhum vínculo familiar registrado neste perfil até o momento.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto pb-2 -mx-1 px-1">
          {renderOrthogonalRow()}
        </div>
      )}

      <p
        className={`text-center text-[10.5px] pt-2 border-t ${
          isRoyalModel ? 'text-[#57534E] border-[#B8860B]/30' : 'text-slate-300/70 border-white/10'
        }`}
      >
        Toque em qualquer familiar registrado para abrir o perfil e recalcular os parentescos.
      </p>
    </div>
  );
}
