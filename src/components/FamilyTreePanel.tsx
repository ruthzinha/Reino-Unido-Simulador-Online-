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
      <circle cx="27" cy="6.2" r="2.5" fill="url(#rcStEdGold)" stroke="#704B08" strokeWidth="0.6" />
      <path d="M27 0.9V4.5M25 2.6H29" stroke="#B8860B" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M11 23C11.8 14 18 10.2 27 10.2C36 10.2 42.2 14 43 23H11Z"
        fill="#7F1D1D"
        stroke="#591212"
        strokeWidth="0.6"
      />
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
      <path
        d="M8 23L5.2 12.5L13 16.5L18.5 10L27 15.2L35.5 10L41 16.5L48.8 12.5L46 23H8Z"
        fill="url(#rcStEdGold)"
        stroke="#704B08"
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
      <rect x="7.5" y="23" width="39" height="5.8" rx="2.2" fill="url(#rcStEdGold)" stroke="#704B08" strokeWidth="0.7" />
      <circle cx="14.5" cy="25.9" r="1.4" fill="#1D4ED8" />
      <circle cx="20.8" cy="25.9" r="1.15" fill="#F7F2E4" />
      <circle cx="27" cy="25.9" r="1.6" fill="#991B1B" />
      <circle cx="33.2" cy="25.9" r="1.15" fill="#F7F2E4" />
      <circle cx="39.5" cy="25.9" r="1.4" fill="#047857" />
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
      <path d="M11 20C12 12.2 17 9 24 9C31 9 36 12.2 37 20H11Z" fill="#7F1D1D" fillOpacity="0.95" />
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
  const angles = [115, 132, 150, 168, 186, 204, 222];

  return (
    <svg
      viewBox={`0 0 ${outer} ${outer}`}
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
      aria-hidden="true"
    >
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
      <circle cx={c} cy={c + r - 1} r="2.2" fill="#7F1D1D" stroke={colorMain} strokeWidth="0.7" />
    </svg>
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

// Dimensões matemáticas fixas (garantem alinhamento físico perfeito de TODAS as linhas e ZERO sobreposição!)
const NODE_W = 136;
const NODE_H = 196;
const PORTRAIT_SLOT_H = 98; // altura da zona circular (centrada em Y = 26 + 49 = 75px)
const CROWN_ZONE_H = 26;    // espaço reservado acima do retrato para coroas (sem colidir com linhas!)
const PORTRAIT_CENTER_Y = CROWN_ZONE_H + PORTRAIT_SLOT_H / 2; // 75px exatos do topo do node
const COUPLE_GAP = 42;
const SIBLING_GAP = 30;
const ROW_GAP = 44;         // vão vertical entre o fim do texto de uma geração e o topo da coroa da próxima

function getFrameTopOffset(frame: RoyalFrameKind): number {
  if (frame === 'monarch') return 2;   // topo da Coroa de Santo Eduardo
  if (frame === 'heir') return 6;      // topo da Coroa de Príncipe de Gales
  return CROWN_ZONE_H + 12;            // topo do aro circular (sem coroa)
}

function getFramePortraitSize(frame: RoyalFrameKind, isFocus: boolean): number {
  if (frame === 'monarch') return 64;
  if (frame === 'heir') return 60;
  return isFocus ? 60 : 58;
}

function getFrameOuterDiameter(frame: RoyalFrameKind, isFocus: boolean): number {
  const s = getFramePortraitSize(frame, isFocus);
  if (frame === 'monarch') return s + 32; // 96px
  if (frame === 'heir') return s + 28;    // 88px
  if (frame === 'civil') return s + 6;    // 64px
  return s + 14;                          // 72px
}

function getPortraitImgPositionClass(name: string): string {
  const n = (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (n.includes('paula') && n.includes('windsor')) {
    return 'object-[50%_22%]';
  }
  return 'object-center';
}

interface PlacedNode {
  node: FamilyTreeNode;
  cx: number;
  y: number;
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
  const strokeColor = isRoyalModel ? '#B8860B' : '#B69B5D';
  const strokeColorDark = isRoyalModel ? '#8C620E' : '#967F4A';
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

  // Calcula o layout em coordenadas absolutas exatas (SVG + HTML compartilham o MESMO plano!)
  const layout = React.useMemo(() => {
    const isChildViewWithUncles = tree.parents.length >= 1 && tree.unclesAunts.length >= 1;

    const topCouple = isChildViewWithUncles ? tree.grandparents : tree.parents;
    const lineageLeft = isChildViewWithUncles ? tree.unclesAunts : tree.siblings;
    const lineageCenter = isChildViewWithUncles ? tree.parents[0] : tree.focusNode;
    const externalPartners = isChildViewWithUncles ? tree.parents.slice(1) : tree.spousesAndCoParents;
    const bottomChildren = isChildViewWithUncles ? [tree.focusNode] : tree.children;

    const placed: PlacedNode[] = [];
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number; dashed?: boolean }> = [];

    const hasTop = topCouple.length > 0;
    const hasBottom = bottomChildren.length > 0;

    const yTop = 0;
    const yMid = hasTop ? NODE_H + ROW_GAP : 0;
    const yBot = yMid + NODE_H + ROW_GAP;

    // 1. Posiciona a linha principal da esquerda para a direita:
    //    [Irmãos da linhagem] — [Genitor/Foco principal] ——— [Co-genitor externo na extrema direita]
    let cursorX = NODE_W / 2;
    const lineageMidPlaced: PlacedNode[] = [];

    for (const leftNode of lineageLeft) {
      const p: PlacedNode = { node: leftNode, cx: cursorX, y: yMid };
      placed.push(p);
      lineageMidPlaced.push(p);
      cursorX += NODE_W + SIBLING_GAP;
    }

    const centerPlaced: PlacedNode = { node: lineageCenter, cx: cursorX, y: yMid };
    placed.push(centerPlaced);
    lineageMidPlaced.push(centerPlaced);

    const partnerPlaced: PlacedNode[] = [];
    let partnerCursor = centerPlaced.cx + NODE_W + COUPLE_GAP;
    for (const partnerNode of externalPartners) {
      const p: PlacedNode = { node: partnerNode, cx: partnerCursor, y: yMid };
      placed.push(p);
      partnerPlaced.push(p);
      partnerCursor += NODE_W + COUPLE_GAP;
    }

    // Centro exato do grupo da linhagem (exclui o co-genitor externo!)
    const lineageStartX = lineageMidPlaced[0].cx;
    const lineageEndX = centerPlaced.cx;
    const lineageMidX = (lineageStartX + lineageEndX) / 2;

    // 2. Posiciona o casal superior (Eduardo VIII + Paula Windsor) CENTRALIZADO exatamente acima de lineageMidX
    const topPlaced: PlacedNode[] = [];
    if (hasTop) {
      const totalTopSpan = (topCouple.length - 1) * (NODE_W + COUPLE_GAP);
      let topX = lineageMidX - totalTopSpan / 2;
      for (const tNode of topCouple) {
        const p: PlacedNode = { node: tNode, cx: topX, y: yTop };
        placed.push(p);
        topPlaced.push(p);
        topX += NODE_W + COUPLE_GAP;
      }
    }

    // 3. Posiciona os filhos (William Windsor Sarkozy) CENTRALIZADOS no ponto médio exato entre Camila e Nicolas
    const pairMidX =
      partnerPlaced.length > 0
        ? (centerPlaced.cx + partnerPlaced[0].cx) / 2
        : centerPlaced.cx;

    const botPlaced: PlacedNode[] = [];
    if (hasBottom) {
      const totalBotSpan = (bottomChildren.length - 1) * (NODE_W + SIBLING_GAP);
      let botX = pairMidX - totalBotSpan / 2;
      for (const bNode of bottomChildren) {
        const p: PlacedNode = { node: bNode, cx: botX, y: yBot };
        placed.push(p);
        botPlaced.push(p);
        botX += NODE_W + SIBLING_GAP;
      }
    }

    // 4. Se algum nó ficou com borda esquerda negativa, desloca tudo para começar com margem limpa
    const minLeft = Math.min(...placed.map((p) => p.cx - NODE_W / 2));
    const padX = 16;
    const shiftX = padX - minLeft;
    for (const p of placed) p.cx += shiftX;

    const maxRight = Math.max(...placed.map((p) => p.cx + NODE_W / 2));
    const totalW = Math.ceil(maxRight + padX);
    const totalH = Math.ceil((hasBottom ? yBot : yMid) + NODE_H + 8);

    // Recalcula X deslocados
    const shiftedLineageMidX = lineageMidX + shiftX;
    const shiftedLineageStartX = lineageStartX + shiftX;
    const shiftedLineageEndX = lineageEndX + shiftX;
    const shiftedPairMidX = pairMidX + shiftX;

    // --- LINHA A: Casal Superior (Eduardo VIII ——— Paula Windsor) + tronco vertical até a barra dos filhos ---
    if (hasTop) {
      const yTopCenter = yTop + PORTRAIT_CENTER_Y;
      if (topPlaced.length >= 2) {
        const firstTop = topPlaced[0];
        const lastTop = topPlaced[topPlaced.length - 1];
        const rFirst = getFrameOuterDiameter(firstTop.node.royalFrame, firstTop.node.isFocus) / 2;
        const rLast = getFrameOuterDiameter(lastTop.node.royalFrame, lastTop.node.isFocus) / 2;
        // Liga fisicamente os aros dos dois retratos (sem atravessar as fotos)
        lines.push({
          x1: firstTop.cx + rFirst - 2,
          y1: yTopCenter,
          x2: lastTop.cx - rLast + 2,
          y2: yTopCenter,
        });
      }

      // --- LINHA B: Descida vertical exata do centro do casal até a barra horizontal dos filhos (Rodrigo e Camila) ---
      const yBracket = yMid - 20;
      const startStemY = topPlaced.length >= 2 ? yTopCenter : yTop + PORTRAIT_CENTER_Y + getFrameOuterDiameter(topPlaced[0].node.royalFrame, topPlaced[0].node.isFocus) / 2;

      lines.push({
        x1: shiftedLineageMidX,
        y1: startStemY,
        x2: shiftedLineageMidX,
        y2: yBracket,
      });

      if (lineageMidPlaced.length >= 2) {
        lines.push({
          x1: shiftedLineageStartX,
          y1: yBracket,
          x2: shiftedLineageEndX,
          y2: yBracket,
        });
      }

      // Hastes verticais de cada filho (Rodrigo e Camila) saindo da barra até tocar o topo de seus retratos/coroas!
      for (const child of lineageMidPlaced) {
        const childTopY = child.y + getFrameTopOffset(child.node.royalFrame);
        lines.push({
          x1: child.cx,
          y1: yBracket,
          x2: child.cx,
          y2: childTopY + 3,
        });
      }
    }

    // --- LINHA C: Casal Camila ——— Nicolas + descida vertical EXATA do meio até o topo da coroa de William ---
    const yMidCenter = yMid + PORTRAIT_CENTER_Y;
    if (partnerPlaced.length > 0) {
      let prev = centerPlaced;
      for (const partner of partnerPlaced) {
        const rPrev = getFrameOuterDiameter(prev.node.royalFrame, prev.node.isFocus) / 2;
        const rNext = getFrameOuterDiameter(partner.node.royalFrame, partner.node.isFocus) / 2;
        lines.push({
          x1: prev.cx + rPrev - 2,
          y1: yMidCenter,
          x2: partner.cx - rNext + 2,
          y2: yMidCenter,
        });
        prev = partner;
      }
    }

    if (hasBottom) {
      const yChildBracket = yBot - 18;
      const stemStartY =
        partnerPlaced.length > 0
          ? yMidCenter
          : yMid + PORTRAIT_CENTER_Y + getFrameOuterDiameter(centerPlaced.node.royalFrame, centerPlaced.node.isFocus) / 2;

      if (botPlaced.length === 1) {
        const onlyChild = botPlaced[0];
        const childCrownTopY = onlyChild.y + getFrameTopOffset(onlyChild.node.royalFrame);
        lines.push({
          x1: shiftedPairMidX,
          y1: stemStartY,
          x2: shiftedPairMidX,
          y2: childCrownTopY + 4,
        });
      } else {
        lines.push({
          x1: shiftedPairMidX,
          y1: stemStartY,
          x2: shiftedPairMidX,
          y2: yChildBracket,
        });
        lines.push({
          x1: botPlaced[0].cx,
          y1: yChildBracket,
          x2: botPlaced[botPlaced.length - 1].cx,
          y2: yChildBracket,
        });
        for (const ch of botPlaced) {
          const chTopY = ch.y + getFrameTopOffset(ch.node.royalFrame);
          lines.push({
            x1: ch.cx,
            y1: yChildBracket,
            x2: ch.cx,
            y2: chTopY + 4,
          });
        }
      }
    }

    return { placed, lines, totalW, totalH };
  }, [tree]);

  const renderNodeCard = (p: PlacedNode) => {
    const { node, cx, y } = p;
    const clickable = Boolean(node.citizen && onSelectCitizen && !node.isFocus);
    const party = getParty(node.party);
    const frame: RoyalFrameKind = isRoyalModel
      ? node.royalFrame
      : node.royalFrame === 'external_noble'
      ? 'external_noble'
      : 'civil';

    const sizePx = getFramePortraitSize(frame, node.isFocus);
    const outer = getFrameOuterDiameter(frame, node.isFocus);
    const ribbonTitle = isRoyalModel ? getRibbonLabel(node) : undefined;
    const subtitle =
      node.royalTitle ||
      node.royalHouseRole ||
      (!isUnaffiliatedParty(node.party) && node.citizen ? party.shortName : '');
    const imgPosClass = getPortraitImgPositionClass(node.name);

    const isMonarchOrHeir = frame === 'monarch' || frame === 'heir';
    const isNobleFillet = frame === 'external_noble' || frame === 'royal_prince';

    const content = (
      <div
        className={`flex flex-col items-center text-center transition-transform ${
          clickable ? 'hover:-translate-y-0.5 cursor-pointer' : ''
        }`}
        style={{ width: NODE_W }}
      >
        {/* Zona superior reservada exclusivamente para a coroa (nunca sobrepõe linhas!) */}
        <div
          className="flex items-end justify-center w-full shrink-0"
          style={{ height: CROWN_ZONE_H }}
        >
          {frame === 'monarch' && <StEdwardCrownSvg className="w-11 h-7 -mb-1.5 relative z-20 drop-shadow-sm" />}
          {frame === 'heir' && <PrinceOfWalesCoronetSvg className="w-10 h-6 -mb-1 relative z-20 drop-shadow-sm" />}
        </div>

        {/* Zona circular centralizada exatamente em PORTRAIT_CENTER_Y = 75px */}
        <div
          className="relative flex items-center justify-center w-full shrink-0"
          style={{ height: PORTRAIT_SLOT_H }}
        >
          {frame === 'civil' && (
            <div
              className={`relative rounded-full flex items-center justify-center p-[2px] border border-stone-400 ${
                isRoyalModel ? 'bg-[#FBF8F1]' : 'bg-[#0c1a14]'
              } ${
                node.isFocus
                  ? isRoyalModel
                    ? 'ring-2 ring-[#7F1D1D]/70 shadow-md'
                    : 'ring-2 ring-emerald-400'
                  : ''
              }`}
              style={{ width: outer, height: outer }}
            >
              <div className="w-full h-full rounded-full overflow-hidden">
                <CitizenAvatar
                  avatarUrl={node.avatarUrl}
                  avatar={node.avatar}
                  name={node.name}
                  partyColor="#78716C"
                  sizeClass="w-full h-full"
                  textClass="text-lg"
                  roundedClass="rounded-full"
                  hideBorder
                  imgPositionClass={imgPosClass}
                />
              </div>
            </div>
          )}

          {isNobleFillet && (
            <div
              className={`relative flex items-center justify-center ${
                node.isFocus ? 'drop-shadow-[0_2px_10px_rgba(127,29,29,0.35)]' : 'drop-shadow-xs'
              }`}
              style={{ width: outer, height: outer }}
            >
              <svg viewBox={`0 0 ${outer} ${outer}`} className="absolute inset-0 w-full h-full pointer-events-none z-10" aria-hidden="true">
                <circle cx={outer / 2} cy={outer / 2} r={outer / 2 - 1.5} fill="none" stroke="#9C7A3C" strokeWidth="1.9" />
                <circle cx={outer / 2} cy={outer / 2} r={sizePx / 2 + 2.4} fill="none" stroke="#B8860B" strokeWidth="1" strokeOpacity="0.88" />
                <circle cx={outer / 2} cy={outer / 2} r={outer / 2 - 4} fill="none" stroke="#785B27" strokeWidth="0.6" strokeOpacity="0.6" />
              </svg>
              <div className="relative z-0 rounded-full overflow-hidden bg-[#EFE6D2]" style={{ width: sizePx, height: sizePx }}>
                <CitizenAvatar
                  avatarUrl={node.avatarUrl}
                  avatar={node.avatar}
                  name={node.name}
                  partyColor={party.color}
                  sizeClass="w-full h-full"
                  textClass="text-lg"
                  roundedClass="rounded-full"
                  hideBorder
                  imgPositionClass={imgPosClass}
                />
              </div>
            </div>
          )}

          {isMonarchOrHeir && (
            <div
              className={`relative flex items-center justify-center ${
                node.isFocus
                  ? 'drop-shadow-[0_3px_12px_rgba(184,134,11,0.48)]'
                  : 'drop-shadow-[0_2px_8px_rgba(120,86,18,0.28)]'
              }`}
              style={{ width: outer, height: outer }}
            >
              <HeraldicLaurelBranchesSvg outer={outer} variant={frame === 'monarch' ? 'monarch' : 'heir'} />
              <svg viewBox={`0 0 ${outer} ${outer}`} className="absolute inset-0 w-full h-full pointer-events-none z-10" aria-hidden="true">
                <circle
                  cx={outer / 2}
                  cy={outer / 2}
                  r={sizePx / 2 + 2.2}
                  fill="none"
                  stroke={frame === 'monarch' ? '#D4AF37' : '#C9A23F'}
                  strokeWidth={frame === 'monarch' ? 2.5 : 2}
                />
                <circle
                  cx={outer / 2}
                  cy={outer / 2}
                  r={sizePx / 2 + 4.6}
                  fill="none"
                  stroke="#704B08"
                  strokeWidth="0.7"
                  strokeOpacity="0.65"
                />
              </svg>
              <div className="relative z-0 rounded-full overflow-hidden bg-[#EFE6D2]" style={{ width: sizePx, height: sizePx }}>
                <CitizenAvatar
                  avatarUrl={node.avatarUrl}
                  avatar={node.avatar}
                  name={node.name}
                  partyColor={party.color}
                  sizeClass="w-full h-full"
                  textClass="text-lg"
                  roundedClass="rounded-full"
                  hideBorder
                  imgPositionClass={imgPosClass}
                />
              </div>
            </div>
          )}
        </div>

        {/* Slot em fluxo normal reservado para o selo dourado ("RAINHA" / "PRÍNCIPE HERDEIRO"): ZERO sobreposição com o nome! */}
        <div className="min-h-[20px] mt-1 mb-1 flex items-center justify-center w-full">
          {ribbonTitle && (
            <span
              className="inline-block px-2.5 py-[2px] rounded-sm border text-[7.5px] font-bold uppercase tracking-[0.09em] whitespace-nowrap shadow-xs leading-none"
              style={{
                background: 'linear-gradient(180deg, #F5E6B3 0%, #D4AF37 100%)',
                borderColor: '#704B08',
                color: '#2B1D05',
              }}
            >
              {ribbonTitle}
            </span>
          )}
        </div>

        {/* Nome completo com espaçamento limpo abaixo do selo */}
        <div className={`font-display text-[11px] sm:text-[11.5px] font-bold leading-snug line-clamp-2 px-1 ${textPrimary}`}>
          {node.name}
        </div>
        <div className={`text-[9.5px] font-semibold mt-0.5 leading-tight ${textRelation}`}>
          {node.relationLabel}
        </div>
        {subtitle && (
          <div className={`text-[8.5px] mt-0.5 line-clamp-1 px-1 ${textSub}`}>
            {subtitle}
          </div>
        )}
      </div>
    );

    const style: React.CSSProperties = {
      position: 'absolute',
      left: cx - NODE_W / 2,
      top: y,
      width: NODE_W,
      zIndex: 10,
    };

    if (clickable && node.citizen) {
      return (
        <button
          key={node.id}
          type="button"
          onClick={() => onSelectCitizen?.(node.citizen!)}
          style={style}
          className="bg-transparent border-0 p-0 focus:outline-none"
          title={`Abrir perfil de ${node.name}`}
        >
          {content}
        </button>
      );
    }
    return (
      <div key={node.id} style={style}>
        {content}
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

      {/* Seletor de Linhagem */}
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
        <div className="relative flex justify-center py-2">
          <div className="relative" style={{ width: NODE_W, height: NODE_H }}>
            {renderNodeCard({ node: tree.focusNode, cx: NODE_W / 2, y: 0 })}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto pb-2 -mx-1 px-1">
          <div
            className="relative mx-auto"
            style={{ width: layout.totalW, height: layout.totalH }}
          >
            {/* Camada única de linhas conectoras SVG em ouro envelhecido com coordenadas idênticas aos nós */}
            <svg
              width={layout.totalW}
              height={layout.totalH}
              viewBox={`0 0 ${layout.totalW} ${layout.totalH}`}
              className="absolute inset-0 pointer-events-none"
              style={{ zIndex: 1 }}
              aria-hidden="true"
            >
              {layout.lines.map((ln, idx) => (
                <React.Fragment key={idx}>
                  <line
                    x1={ln.x1}
                    y1={ln.y1}
                    x2={ln.x2}
                    y2={ln.y2}
                    stroke={strokeColorDark}
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeOpacity="0.28"
                  />
                  <line
                    x1={ln.x1}
                    y1={ln.y1}
                    x2={ln.x2}
                    y2={ln.y2}
                    stroke={strokeColor}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray={ln.dashed ? '4 3' : undefined}
                  />
                </React.Fragment>
              ))}
            </svg>

            {/* Nós posicionados exatamente nas mesmas coordenadas */}
            {layout.placed.map(renderNodeCard)}
          </div>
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
