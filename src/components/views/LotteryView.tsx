import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Crown,
  Gavel,
  KeyRound,
  Lock,
  Scan,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import type {
  Citizen,
  GameSnapshot,
  LotteryState,
  LotteryTicket,
  WorldState,
} from '../../types/game';
import { defaultLotteryState } from '../../services/firestoreSync';
import {
  drawOfficialLottery,
  ensureLotteryDistribution,
  manageLotteryBoard,
  placeLotteryBet,
} from '../../services/worldService';

interface LotteryViewProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  lotteryTickets: LotteryTicket[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onSubScreenActive?: (active: boolean) => void;
  onBack?: () => void;
  onNotify: (msg: string) => void;
}

function formatLotteryGBP(value: number): string {
  const n = Math.max(0, Math.round(value || 0));
  return `£ ${n.toLocaleString('pt-BR')}`;
}

function getCitizenHandle(citizen: Pick<Citizen, 'handle' | 'politicalName'>): string {
  const clean = (citizen.handle || '').trim().replace(/^@+/, '');
  if (clean) return clean;
  return (
    (citizen.politicalName || 'cidadao')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 20) || 'cidadao'
  );
}

function generateDeterministicBarcode(seedStr: string): { x: number; w: number }[] {
  const bars: { x: number; w: number }[] = [];
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let cursor = 2;
  const totalWidth = 116;
  let idx = 0;
  while (cursor < totalWidth - 3) {
    hash ^= idx * 2654435761;
    hash = Math.imul(hash, 1597334677);
    const barW = ((hash >>> 0) % 3) + 1;
    const gapW = ((hash >>> 4) % 3) + 1;
    bars.push({ x: cursor, w: barW });
    cursor += barW + gapW;
    idx += 1;
  }
  return bars;
}

function BanknoteCornerRosette({
  className,
  stroke = '#8c2d35',
  accent = '#3d5a80',
}: {
  className: string;
  stroke?: string;
  accent?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="26" fill="none" stroke={stroke} strokeWidth="1" opacity="0.55" />
      <circle cx="32" cy="32" r="21" fill="none" stroke={accent} strokeWidth="0.9" strokeDasharray="3 2" opacity="0.65" />
      <circle cx="32" cy="32" r="15" fill="none" stroke={stroke} strokeWidth="1" opacity="0.7" />
      <path
        d="M32 6 C36 18, 46 28, 58 32 C46 36, 36 46, 32 58 C28 46, 18 36, 6 32 C18 28, 28 18, 32 6 Z"
        fill="none"
        stroke={stroke}
        strokeWidth="0.9"
        opacity="0.65"
      />
      <path
        d="M14 14 C24 22, 40 22, 50 14 C42 24, 42 40, 50 50 C40 42, 24 42, 14 50 C22 40, 22 24, 14 14 Z"
        fill="none"
        stroke={accent}
        strokeWidth="0.85"
        opacity="0.55"
      />
      <circle cx="32" cy="32" r="5" fill="#f8f5ec" stroke={stroke} strokeWidth="1.2" opacity="0.85" />
      <circle cx="32" cy="32" r="2" fill={accent} opacity="0.7" />
    </svg>
  );
}

function RoyalBanknoteTicket({
  ticket,
  lotState,
  winningNumbers,
  expanded = false,
  uidPrefix = 'main',
}: {
  ticket: LotteryTicket;
  lotState: LotteryState;
  winningNumbers?: number[];
  expanded?: boolean;
  uidPrefix?: string;
}) {
  const winSet = useMemo(() => new Set(winningNumbers || []), [winningNumbers]);
  const isDrawn = lotState.status === 'drawn' && (winningNumbers || []).length === 6;
  const barcodeBars = useMemo(
    () => generateDeterministicBarcode(`${ticket.ticketNumber}-${ticket.sealHash}-${ticket.userId}`),
    [ticket.ticketNumber, ticket.sealHash, ticket.userId]
  );

  const sealTextPathId = `${uidPrefix}_seal_arc_${ticket.id}`;
  const bigBenGradId = `${uidPrefix}_bigben_${ticket.id}`;
  const goldSealGradId = `${uidPrefix}_goldseal_${ticket.id}`;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl shadow-[0_14px_38px_rgba(3,7,18,0.65)] border border-[#e5d5a7]/45 flex select-text ${
        expanded ? 'max-w-3xl mx-auto' : ''
      }`}
    >
      {/* Lado Esquerdo — Pergaminho / Papel-Moeda Marfim #f8f5ec */}
      <div
        className={`relative flex-1 min-w-0 bg-[#f8f5ec] overflow-hidden ${
          expanded ? 'px-5 py-6 sm:px-9 sm:py-8' : 'px-3.5 py-4 sm:px-6 sm:py-5'
        }`}
        style={{
          backgroundImage:
            'radial-gradient(circle at 28% 24%, rgba(255,255,255,0.68), rgba(239,230,206,0.38) 70%), repeating-linear-gradient(0deg, rgba(166,138,76,0.03) 0px, rgba(166,138,76,0.03) 1px, transparent 1px, transparent 5px)',
        }}
      >
        {/* Moldura Ornamental Simétrica de Papel-Moeda Britânico (SEM bandeiras) */}
        <svg
          viewBox="0 0 600 320"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {/* Faixa guilhochê superior e esquerda em bordô-carmesim britânico */}
          <rect
            x="6"
            y="6"
            width="588"
            height="308"
            rx="6"
            fill="none"
            stroke="#8f3840"
            strokeWidth="1.25"
            opacity="0.55"
          />
          <rect
            x="11"
            y="11"
            width="578"
            height="298"
            rx="4"
            fill="none"
            stroke="#3d5a80"
            strokeWidth="1.15"
            strokeDasharray="6 3"
            opacity="0.5"
          />
          <rect
            x="16"
            y="16"
            width="568"
            height="288"
            rx="3"
            fill="none"
            stroke="#b59449"
            strokeWidth="0.9"
            opacity="0.55"
          />
          {/* Ondas guilhochê laterais e horizontais */}
          <path
            d="M24 14 Q 60 6, 96 14 T 168 14 T 240 14 T 312 14 T 384 14 T 456 14 T 528 14 T 576 14"
            fill="none"
            stroke="#8f3840"
            strokeWidth="1"
            opacity="0.45"
          />
          <path
            d="M24 306 Q 60 314, 96 306 T 168 306 T 240 306 T 312 306 T 384 306 T 456 306 T 528 306 T 576 306"
            fill="none"
            stroke="#3d5a80"
            strokeWidth="1"
            opacity="0.5"
          />
          <path
            d="M14 24 Q 6 60, 14 96 T 14 168 T 14 240 T 14 296"
            fill="none"
            stroke="#8f3840"
            strokeWidth="1"
            opacity="0.45"
          />
          <path
            d="M586 24 Q 594 60, 586 96 T 586 168 T 586 240 T 586 296"
            fill="none"
            stroke="#3d5a80"
            strokeWidth="1"
            opacity="0.5"
          />
        </svg>

        {/* Quatro rosetas simétricas nos cantos (sem bandeiras) */}
        <BanknoteCornerRosette
          className={`absolute top-1 left-1 pointer-events-none ${
            expanded ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-8 h-8 sm:w-11 sm:h-11'
          }`}
          stroke="#8f3840"
          accent="#3d5a80"
        />
        <BanknoteCornerRosette
          className={`absolute top-1 right-1 pointer-events-none ${
            expanded ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-8 h-8 sm:w-11 sm:h-11'
          }`}
          stroke="#3d5a80"
          accent="#8f3840"
        />
        <BanknoteCornerRosette
          className={`absolute bottom-1 left-1 pointer-events-none ${
            expanded ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-8 h-8 sm:w-11 sm:h-11'
          }`}
          stroke="#8f3840"
          accent="#3d5a80"
        />
        <BanknoteCornerRosette
          className={`absolute bottom-1 right-1 pointer-events-none ${
            expanded ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-8 h-8 sm:w-11 sm:h-11'
          }`}
          stroke="#3d5a80"
          accent="#8f3840"
        />

        {/* Marca d'água sutil do Big Ben */}
        <svg
          viewBox="0 0 120 220"
          aria-hidden="true"
          className={`absolute right-4 sm:right-8 bottom-2 pointer-events-none opacity-[0.22] ${
            expanded ? 'w-24 sm:w-32 h-[82%]' : 'w-16 sm:w-24 h-[78%]'
          }`}
        >
          <defs>
            <linearGradient id={bigBenGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9c8b63" />
              <stop offset="100%" stopColor="#c4b591" />
            </linearGradient>
          </defs>
          <g fill={`url(#${bigBenGradId})`} stroke="#8d7c54" strokeWidth="0.9">
            {/* Pináculo */}
            <polygon points="60,8 55,34 65,34" />
            <polygon points="52,34 68,34 73,54 47,54" />
            <rect x="46" y="54" width="28" height="10" />
            {/* Mostrador do Relógio */}
            <rect x="43" y="64" width="34" height="34" />
            <circle cx="60" cy="81" r="12" fill="#f8f5ec" stroke="#8d7c54" strokeWidth="1.2" />
            <line x1="60" y1="81" x2="60" y2="73" stroke="#8d7c54" strokeWidth="1.2" />
            <line x1="60" y1="81" x2="66" y2="83" stroke="#8d7c54" strokeWidth="1.1" />
            {/* Corpo da Torre */}
            <rect x="45" y="98" width="30" height="114" />
            <line x1="53" y1="102" x2="53" y2="206" stroke="#f8f5ec" strokeWidth="0.8" />
            <line x1="60" y1="102" x2="60" y2="206" stroke="#f8f5ec" strokeWidth="0.8" />
            <line x1="67" y1="102" x2="67" y2="206" stroke="#f8f5ec" strokeWidth="0.8" />
            {/* Ala Westminster */}
            <rect x="10" y="156" width="35" height="56" />
            <rect x="75" y="164" width="34" height="48" />
          </g>
        </svg>

        {/* Conteúdo Central do Bilhete */}
        <div className="relative z-10 flex flex-col items-center text-center">
          {/* Coroa Dourada Minimalista no Topo */}
          <div className="flex items-center justify-center gap-2 w-3/5 max-w-[240px] mb-1">
            <span className="flex-1 h-[1px] bg-gradient-to-r from-transparent to-[#c59b38]" />
            <Crown
              className={`${expanded ? 'w-5 h-5' : 'w-4 h-4 sm:w-4.5 sm:h-4.5'} text-[#b98c2b] shrink-0`}
              strokeWidth={1.9}
            />
            <span className="flex-1 h-[1px] bg-gradient-to-l from-transparent to-[#c59b38]" />
          </div>

          <h3
            className={`font-display font-bold text-[#0f2347] uppercase tracking-wider leading-tight ${
              expanded ? 'text-lg sm:text-2xl' : 'text-[13px] sm:text-xl'
            }`}
          >
            LOTERIA REAL DO REINO UNIDO
          </h3>
          <p
            className={`font-bold text-[#a97d22] uppercase tracking-[0.14em] mt-0.5 ${
              expanded ? 'text-[11px] sm:text-xs' : 'text-[8px] sm:text-[11px]'
            }`}
          >
            {lotState.editionTitle}
          </p>

          {/* 6 Dezenas: 6 círculos brancos planos 2D com borda dourada fina */}
          <div
            className={`flex items-center justify-center ${
              expanded ? 'gap-2 sm:gap-3.5 my-4 sm:my-5' : 'gap-1.5 sm:gap-2.5 my-3 sm:my-4'
            }`}
          >
            {(ticket.numbers || []).slice(0, 6).map((num, idx) => {
              const matched = isDrawn && winSet.has(num);
              return (
                <span
                  key={`${num}-${idx}`}
                  className={`rounded-full bg-white flex items-center justify-center font-display font-bold tabular-nums select-none ${
                    matched
                      ? 'border-2 border-[#15803d] text-[#14532d] ring-2 ring-[#eab308]/55'
                      : 'border-[1.5px] border-[#c8a24b] text-[#0f2347]'
                  } ${
                    expanded
                      ? 'w-10 h-10 sm:w-14 sm:h-14 text-base sm:text-2xl'
                      : 'w-8 h-8 sm:w-11 sm:h-11 text-[13px] sm:text-lg'
                  }`}
                >
                  {String(num).padStart(2, '0')}
                </span>
              );
            })}
          </div>

          {/* Dados do Sorteio */}
          <div
            className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 font-bold text-[#0f2347] ${
              expanded ? 'text-xs sm:text-base' : 'text-[10px] sm:text-xs'
            }`}
          >
            <span>1º Prêmio: {formatLotteryGBP(lotState.firstPrizeGBP)}</span>
            <span>2º Prêmio: {formatLotteryGBP(lotState.secondPrizeGBP)}</span>
          </div>
          <p
            className={`text-[#374151] font-medium mt-0.5 ${
              expanded ? 'text-[11px] sm:text-sm' : 'text-[8.5px] sm:text-[11px]'
            }`}
          >
            Sorteio Oficial: {lotState.drawDateLabel}
          </p>

          {/* Rodapé do Bilhete */}
          <p
            className={`text-[#6b6558] font-mono tracking-tight mt-1.5 ${
              expanded ? 'text-[10px] sm:text-xs' : 'text-[7px] sm:text-[9.5px]'
            }`}
          >
            Nº {ticket.ticketNumber} • LACRE {ticket.sealHash} • @
            {ticket.username || 'cidadao'}
          </p>
        </div>
      </div>

      {/* Canhoto Direito (Carmesim Real #6b141a) com recorte serrilhado vertical */}
      <div
        className={`relative bg-[#6b141a] shrink-0 flex flex-col items-center justify-between border-l-2 border-dashed border-[#f8f5ec]/75 ${
          expanded ? 'w-[116px] sm:w-[168px] p-3 sm:p-4' : 'w-[88px] sm:w-[138px] p-2 sm:p-3'
        }`}
      >
        {/* Recortes semicirculares superior e inferior da picotagem */}
        <span
          aria-hidden="true"
          className="absolute -top-2 -left-2 w-3.5 h-3.5 rounded-full bg-[#0f172a]"
        />
        <span
          aria-hidden="true"
          className="absolute -bottom-2 -left-2 w-3.5 h-3.5 rounded-full bg-[#0f172a]"
        />

        {/* Moldura dourada interna dupla do canhoto */}
        <span
          aria-hidden="true"
          className="absolute inset-1.5 rounded border border-[#d4af37]/50 pointer-events-none"
        />

        {/* Selo Circular Dourado em Relevo */}
        <div className="relative z-10 flex items-center justify-center pt-0.5">
          <svg
            viewBox="0 0 110 110"
            className={expanded ? 'w-20 h-20 sm:w-24 sm:h-24' : 'w-14 h-14 sm:w-20 sm:h-20'}
            aria-label="Bilhete Oficial - Sorteio Verificado"
          >
            <defs>
              <radialGradient id={goldSealGradId} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="48%" stopColor="#d4af37" />
                <stop offset="100%" stopColor="#926c15" />
              </radialGradient>
              <path
                id={sealTextPathId}
                d="M 55, 55 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
              />
            </defs>
            {/* Borda serrilhada externa */}
            <circle
              cx="55"
              cy="55"
              r="50"
              fill={`url(#${goldSealGradId})`}
              stroke="#fef3c7"
              strokeWidth="1.2"
              strokeDasharray="4 2.2"
            />
            <circle
              cx="55"
              cy="55"
              r="45"
              fill={`url(#${goldSealGradId})`}
              stroke="#78350f"
              strokeWidth="1"
              opacity="0.95"
            />
            <circle
              cx="55"
              cy="55"
              r="27"
              fill="none"
              stroke="#78350f"
              strokeWidth="0.9"
              opacity="0.65"
            />
            <text
              fill="#451a03"
              fontSize="7.4"
              fontWeight="800"
              letterSpacing="1.15"
            >
              <textPath href={`#${sealTextPathId}`} startOffset="2%">
                BILHETE OFICIAL • SORTEIO VERIFICADO •
              </textPath>
            </text>
            {/* Coroa Central em Relevo */}
            <path
              d="M39 63 L42 46 L50 53 L55 42 L60 53 L68 46 L71 63 Z M39 65 H71 V68 H39 Z"
              fill="#5c2d08"
              opacity="0.88"
            />
          </svg>
        </div>

        {/* Faixa Holográfica Horizontal */}
        <div
          aria-hidden="true"
          className={`relative z-10 w-full rounded-[2px] border border-white/40 overflow-hidden shadow-inner ${
            expanded ? 'h-4 sm:h-5' : 'h-3 sm:h-4'
          }`}
          style={{
            background:
              'linear-gradient(110deg, #99f6e4 0%, #fbcfe8 24%, #fef08a 48%, #bae6fd 74%, #e9d5ff 100%)',
          }}
        >
          <div
            className="w-full h-full opacity-45"
            style={{
              backgroundImage:
                'repeating-linear-gradient(135deg, rgba(255,255,255,0.6) 0px, rgba(255,255,255,0.6) 2px, transparent 2px, transparent 7px)',
            }}
          />
        </div>

        {/* Código de Barras Preto/Branco + Número Vertical Dourado */}
        <div className="relative z-10 w-full flex items-center justify-center gap-1 sm:gap-1.5 pb-0.5">
          <div className="flex-1 min-w-0 bg-white rounded-[3px] px-1 py-1 border border-white/80">
            <svg
              viewBox="0 0 120 34"
              preserveAspectRatio="none"
              className={`w-full ${expanded ? 'h-7 sm:h-9' : 'h-5 sm:h-7'}`}
              aria-hidden="true"
            >
              {barcodeBars.map((b, i) => (
                <rect key={i} x={b.x} y="2" width={b.w} height="30" fill="#111827" />
              ))}
            </svg>
          </div>
          <span
            className={`font-mono font-bold text-[#f5d77a] tracking-widest shrink-0 select-none ${
              expanded ? 'text-xs sm:text-sm' : 'text-[9px] sm:text-xs'
            }`}
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            {ticket.ticketNumber}
          </span>
        </div>
      </div>
    </div>
  );
}

export function LotteryView({
  world,
  me,
  citizens,
  lotteryTickets,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onSubScreenActive,
  onBack,
  onNotify,
}: LotteryViewProps) {
  useEffect(() => {
    onSubScreenActive?.(true);
    return () => {
      onSubScreenActive?.(false);
    };
  }, [onSubScreenActive]);

  const lotState = useMemo(
    () => world.lotteryState || defaultLotteryState(),
    [world.lotteryState]
  );
  const isPM = world.pmUserId === me.userId;
  const isLotteryDirector = world.lotteryDirectorId === me.userId;
  const canShowDirectorCrownPill = isRoyalAdmin || isLotteryDirector;
  const canShowManagementPanel = isRoyalAdmin || isPM || isLotteryDirector;
  const canManageDirectorRole = isRoyalAdmin || isPM;

  const myHandle = getCitizenHandle(me);

  // Privacy: strictly displays ONLY the logged-in user's own ticket for the active edition
  const myEditionTicket = useMemo(
    () =>
      lotteryTickets.find(
        (t) => t.userId === me.userId && t.editionId === lotState.editionId
      ) || null,
    [lotteryTickets, me.userId, lotState.editionId]
  );

  const [busy, setBusy] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [drawModalOpen, setDrawModalOpen] = useState(false);
  const [manageModalOpen, setManageModalOpen] = useState(false);
  const [guaranteedSpecialPayout, setGuaranteedSpecialPayout] = useState(
    lotState.mode === 'new_year_2027'
  );

  // Regular Mode custom number picker state (when player picks 6 numbers 01..59)
  const [customNumbers, setCustomNumbers] = useState<number[]>([6, 14, 23, 35, 42, 56]);

  // Management modal drafts
  const [directorTargetUid, setDirectorTargetUid] = useState<string>(
    world.lotteryDirectorId || ''
  );
  const [directorSalary, setDirectorSalary] = useState<string>(
    String(world.lotteryDirectorSalaryGBP ?? 3500)
  );
  const [regTitle, setRegTitle] = useState<string>(
    `SORTEIO REGULAR • MANDATO #${world.cycle}`
  );
  const [regFirstPrize, setRegFirstPrize] = useState<string>('250000');
  const [regSecondPrize, setRegSecondPrize] = useState<string>('100000');
  const [regTicketPrice, setRegTicketPrice] = useState<string>('25');
  const [regDrawDate, setRegDrawDate] = useState<string>('Domingo às 21:00 Londres');
  const [regAllowCustom, setRegAllowCustom] = useState<boolean>(true);

  useEffect(() => {
    setGuaranteedSpecialPayout(lotState.mode === 'new_year_2027');
  }, [lotState.editionId, lotState.mode]);

  // Auto-ensure current player's free ticket if they opened the screen directly without waiting
  useEffect(() => {
    if (myEditionTicket || lotState.status !== 'open' || !lotState.isFree) return;
    let cancelled = false;
    void ensureLotteryDistribution(
      { onlySelf: !canShowManagementPanel },
      sessionToken
    )
      .then((res) => {
        if (!cancelled && res?.snap) {
          onSnapshot(res.snap);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [myEditionTicket, lotState.status, lotState.isFree, canShowManagementPanel, sessionToken]);

  const eligibleDirectorCandidates = useMemo(
    () =>
      citizens
        .filter((c) => c.approvalStatus !== 'rejected' && !c.suspended)
        .sort((a, b) => a.politicalName.localeCompare(b.politicalName, 'pt-BR')),
    [citizens]
  );

  async function handleClaimRegularTicket(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const next = await placeLotteryBet(customNumbers, sessionToken);
      onSnapshot(next);
      onNotify('Bilhete oficial da Loteria Real registrado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao emitir bilhete.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmOfficialDraw() {
    if (busy) return;
    setBusy(true);
    try {
      const next = await drawOfficialLottery({ guaranteedSpecialPayout }, sessionToken);
      onSnapshot(next);
      setDrawModalOpen(false);
      onNotify('Sorteio Oficial realizado, prêmios creditados e resultado publicado na Gazeta!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao realizar sorteio oficial.');
    } finally {
      setBusy(false);
    }
  }

  async function handleIssueAllFreeTickets() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await manageLotteryBoard({ action: 'issue_all' }, sessionToken);
      onSnapshot(res.snap);
      onNotify(
        res.issuedCount && res.issuedCount > 0
          ? `${res.issuedCount} bilhete(s) gratuito(s) emitido(s) com notificação individual!`
          : 'Todos os cidadãos cadastrados já possuem bilhete lacrado nesta edição.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na distribuição dos bilhetes.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppointDirector(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !directorTargetUid) return;
    setBusy(true);
    try {
      const res = await manageLotteryBoard(
        {
          action: 'appoint_director',
          targetUserId: directorTargetUid,
          salaryGBP: Number(directorSalary) || 3500,
        },
        sessionToken
      );
      onSnapshot(res.snap);
      onNotify('Diretor(a) da Loteria Real nomeado(a) e publicado(a) na Gazeta Oficial!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao nomear Diretor da Loteria.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDismissDirector() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await manageLotteryBoard({ action: 'dismiss_director' }, sessionToken);
      onSnapshot(res.snap);
      setDirectorTargetUid('');
      onNotify('Diretor da Loteria exonerado com registro na Gazeta Oficial.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao exonerar Diretor.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfigureRegularDraw(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await manageLotteryBoard(
        {
          action: 'configure_regular',
          editionTitle: regTitle,
          firstPrizeGBP: Number(regFirstPrize) || 250000,
          secondPrizeGBP: Number(regSecondPrize) || 100000,
          ticketPriceGBP: Math.max(0, Number(regTicketPrice) || 0),
          drawDateLabel: regDrawDate,
          allowCustomNumbers: regAllowCustom,
        },
        sessionToken
      );
      onSnapshot(res.snap);
      setManageModalOpen(false);
      onNotify('Nova edição regular (1 bilhete por mandato) aberta na Loteria Real!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao configurar sorteio regular.');
    } finally {
      setBusy(false);
    }
  }

  const subtitleText =
    lotState.mode === 'new_year_2027'
      ? `Prêmio acumulado especial: ${formatLotteryGBP(lotState.firstPrizeGBP)} • Bilhete: Gratuito (Ano Novo)`
      : `Prêmio acumulado: ${formatLotteryGBP(lotState.firstPrizeGBP)} • Bilhete: ${
          lotState.isFree
            ? 'Gratuito (1 por mandato)'
            : `${formatLotteryGBP(lotState.ticketPriceGBP)} (1 por mandato)`
        }`;

  const lastDraw = lotState.lastDraw;
  const totalAuditedTickets =
    lotState.totalTicketsIssued ||
    lastDraw?.totalTickets ||
    Math.max(myEditionTicket ? 1 : 0, lotteryTickets.filter((t) => t.editionId === lotState.editionId).length);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Cabeçalho da Tela: ← Voltar à esquerda e Selo "Diretor da Loteria" à direita */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onBack?.()}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#182C61]/85 hover:bg-[#1E3779] border border-[#d4af37]/60 text-[#d4af37] hover:text-[#f5d77a] text-xs font-bold shadow-sm transition-all"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar</span>
        </button>

        {canShowDirectorCrownPill && (
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#7f1d1d]/95 border border-[#d4af37] text-[#f5d77a] text-xs font-bold shadow-sm">
            <Crown className="w-3.5 h-3.5 text-[#f5d77a]" />
            <span>Diretor da Loteria</span>
          </div>
        )}
      </div>

      {/* Cartão Principal */}
      <div className="rounded-2xl bg-[#182C61]/85 border border-[#D4AF37]/40 p-4 sm:p-5 shadow-lg space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="font-display text-lg sm:text-2xl font-bold text-white tracking-tight">
            Loteria Real do Reino Unido
          </h2>
          <span className="px-3 py-1 rounded-full bg-[#eab308] text-[#111827] text-[11px] font-bold shadow-xs">
            {lotState.badgeLabel}
          </span>
        </div>
        <p className="text-xs sm:text-sm text-slate-300">{subtitleText}</p>
      </div>

      {/* Bilhete do Cidadão Logado (ou Emissão Regular 1x por Mandato) */}
      {myEditionTicket ? (
        <div className="space-y-3">
          <RoyalBanknoteTicket
            ticket={myEditionTicket}
            lotState={lotState}
            winningNumbers={lotState.winningNumbers}
            uidPrefix="card"
          />

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#182C61]/85 hover:bg-[#1E3779] border border-[#D4AF37]/40 text-[#f5d77a] text-xs font-semibold shadow-sm transition-colors"
            >
              <Scan className="w-3.5 h-3.5" />
              <span>Ampliar bilhete</span>
            </button>
          </div>
        </div>
      ) : lotState.status === 'open' ? (
        <form
          onSubmit={handleClaimRegularTicket}
          className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-5 space-y-4 shadow-lg"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-white">
                {lotState.editionTitle}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                {lotState.isFree
                  ? 'Seu bilhete gratuito está sendo preparado ou pode ser emitido agora (1 por cidadão).'
                  : `Emita seu bilhete único deste mandato por ${formatLotteryGBP(lotState.ticketPriceGBP)}.`}
              </p>
            </div>
            <Ticket className="w-5 h-5 text-[#eab308] shrink-0" />
          </div>

          {lotState.allowCustomNumbers && !lotState.isFree && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-[#f5d77a]">
                Escolha 6 dezenas distintas (01 a 59):
              </div>
              <div className="grid grid-cols-6 gap-2">
                {customNumbers.map((num, idx) => (
                  <input
                    key={idx}
                    type="number"
                    min={1}
                    max={59}
                    value={num}
                    onChange={(e) => {
                      const next = [...customNumbers];
                      next[idx] = Math.min(59, Math.max(1, Number(e.target.value) || 1));
                      setCustomNumbers(next);
                    }}
                    className="w-full py-2 rounded-lg bg-[#122354]/85 border border-[#d4af37]/40 text-center text-white font-display font-bold text-sm"
                  />
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-lg bg-[#8b1e24] hover:bg-[#a1232b] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border border-rose-400/25 shadow-sm"
          >
            <Sparkles className="w-4 h-4 text-[#f5d77a]" />
            <span>
              {lotState.isFree
                ? 'Gerar Meu Bilhete Gratuito'
                : `Emitir Bilhete (${formatLotteryGBP(lotState.ticketPriceGBP)})`}
            </span>
          </button>
        </form>
      ) : null}

      {/* Resultado Oficial Auditável (Exibido somente após o sorteio realizado) */}
      {lotState.status === 'drawn' && lastDraw && (
        <div className="rounded-2xl bg-[#182C61]/85 border border-emerald-400/35 p-4 sm:p-5 space-y-4 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <h3 className="font-display text-base font-bold text-white">
                Resultado Oficial Auditado
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-emerald-300">
              {lastDraw.totalTickets} bilhete(s) auditado(s)
            </span>
          </div>

          <div>
            <div className="text-[11px] text-slate-300 mb-2">
              Dezenas Vencedoras Sorteadas ({lastDraw.editionTitle}):
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {lastDraw.winningNumbers.map((num) => (
                <span
                  key={num}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white border-2 border-[#d4af37] text-[#0f2347] font-display font-bold text-sm sm:text-base flex items-center justify-center tabular-nums"
                >
                  {String(num).padStart(2, '0')}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#122354]/85 border border-[#d4af37]/30 p-3 space-y-1.5">
              <div className="font-bold text-[#f5d77a] flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                <span>1º Prêmio ({formatLotteryGBP(lastDraw.firstPrizeGBP)})</span>
              </div>
              {lastDraw.firstWinners.length === 0 ? (
                <p className="text-slate-400">Sem acertadores — prêmio acumulado.</p>
              ) : (
                lastDraw.firstWinners.map((w) => (
                  <div key={w.ticketId} className="text-slate-200 space-y-0.5">
                    <div className="font-bold text-white">
                      {w.playerName} • Bilhete nº {w.ticketNumber}
                    </div>
                    <div className="text-[11px] text-emerald-300">
                      {w.matchedCount} acertos • Depositado: {formatLotteryGBP(w.prizeGBP)}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 p-3 space-y-1.5">
              <div className="font-bold text-sky-300 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                <span>2º Prêmio ({formatLotteryGBP(lastDraw.secondPrizeGBP)})</span>
              </div>
              {lastDraw.secondWinners.length === 0 ? (
                <p className="text-slate-400">Sem ganhadores na 2ª faixa.</p>
              ) : (
                lastDraw.secondWinners.map((w) => (
                  <div key={w.ticketId} className="text-slate-200 space-y-0.5">
                    <div className="font-bold text-white">
                      {w.playerName} • Bilhete nº {w.ticketNumber}
                    </div>
                    <div className="text-[11px] text-emerald-300">
                      {w.matchedCount} acertos • Depositado: {formatLotteryGBP(w.prizeGBP)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="text-[11px] text-slate-400">
            Sorteio conduzido por <strong className="text-slate-200">{lastDraw.drawnByName}</strong> e publicado na Gazeta Oficial do Reino Unido.
          </div>
        </div>
      )}

      {/* Painel de Gestão (Restrito a Diretor da Loteria / Chefe de Governo / Admin) */}
      {canShowManagementPanel && (
        <div className="rounded-2xl bg-[#182C61]/85 border border-[#D4AF37]/40 p-4 sm:p-5 space-y-3 shadow-lg">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#eab308] shrink-0" />
            <h3 className="font-display text-sm sm:text-base font-bold text-white">
              Painel de Gestão (Diretor / Admin)
            </h3>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy || lotState.status !== 'open'}
              onClick={() => setDrawModalOpen(true)}
              className="w-full py-2.5 px-4 rounded-lg bg-[#991b1b] hover:bg-[#b91c1c] disabled:opacity-55 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border border-rose-400/25 shadow-sm transition-colors"
            >
              <Gavel className="w-4 h-4 shrink-0" />
              <span>
                {lotState.status === 'open'
                  ? 'Realizar Sorteio Oficial'
                  : 'Sorteio desta Edição já Realizado'}
              </span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => setManageModalOpen(true)}
              className="w-full py-2.5 px-4 rounded-lg bg-[#122354]/85 hover:bg-[#152242] disabled:opacity-55 text-[#f5d77a] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border border-[#d4af37]/50 transition-colors"
            >
              <span>Gerenciar Diretoria &amp; Lacre</span>
            </button>
          </div>

          <p className="text-[11px] sm:text-xs text-slate-400 pt-0.5">
            Cada cidadão vê apenas o próprio bilhete (lista lacrada até o sorteio).
          </p>
        </div>
      )}

      {/* Auditoria para cidadãos comuns quando Painel de Gestão não está visível */}
      {!canShowManagementPanel && (
        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400 px-1">
          <Lock className="w-3.5 h-3.5 text-[#d4af37]/80 shrink-0" />
          <span>Cada cidadão vê apenas o próprio bilhete (lista lacrada até o sorteio).</span>
        </div>
      )}

      {/* Linha de Status do Jogador Logado */}
      <div className="rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 px-4 py-3 text-xs sm:text-sm font-bold text-white shadow-md">
        Bilhete de {me.politicalName} (@{myHandle}) •{' '}
        {myEditionTicket ? '1 Bilhete Registrado' : '0 Bilhetes Registrados'}
      </div>

      {/* Modal: Ampliar Bilhete em Tela Cheia */}
      {zoomOpen && myEditionTicket && (
        <div
          className="fixed inset-0 z-50 bg-[#070d1d]/90 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="w-full max-w-4xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#f5d77a]" />
                <span className="font-display font-bold text-sm sm:text-base">
                  Bilhete Oficial Ampliado • Nº {myEditionTicket.ticketNumber}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
              >
                <X className="w-4 h-4" />
                <span>Fechar</span>
              </button>
            </div>

            <RoyalBanknoteTicket
              ticket={myEditionTicket}
              lotState={lotState}
              winningNumbers={lotState.winningNumbers}
              expanded
              uidPrefix="zoom"
            />

            <p className="text-center text-[11px] text-slate-300">
              Lacre criptográfico individual: <span className="font-mono text-[#f5d77a]">{myEditionTicket.sealHash}</span> • Titular: @{myEditionTicket.username || myHandle}
            </p>
          </div>
        </div>
      )}

      {/* Modal: Confirmar Sorteio Oficial */}
      {drawModalOpen && canShowManagementPanel && (
        <div
          className="fixed inset-0 z-50 bg-[#070d1d]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !busy && setDrawModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/40 p-5 space-y-4 shadow-2xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gavel className="w-5 h-5 text-rose-400" />
                <h3 className="font-display text-lg font-bold">Realizar Sorteio Oficial</h3>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setDrawModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 p-3.5 text-xs space-y-1.5 text-slate-300">
              <div>
                <strong className="text-white">Edição:</strong> {lotState.editionTitle}
              </div>
              <div>
                <strong className="text-white">Bilhetes Lacrados:</strong> {totalAuditedTickets} registrado(s)
              </div>
              <div>
                <strong className="text-[#f5d77a]">1º Prêmio:</strong> {formatLotteryGBP(lotState.firstPrizeGBP)} •{' '}
                <strong className="text-sky-300">2º Prêmio:</strong> {formatLotteryGBP(lotState.secondPrizeGBP)}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 cursor-pointer">
                <input
                  type="radio"
                  name="drawRule"
                  checked={guaranteedSpecialPayout}
                  onChange={() => setGuaranteedSpecialPayout(true)}
                  className="mt-0.5 accent-[#eab308]"
                />
                <span>
                  <strong className="text-white block">Edição Especial Garantida</strong>
                  <span className="text-slate-400">
                    Verifica 6 e 5 acertos; caso nenhum bilhete acerte 6/5, premia as maiores pontuações do sorteio e deposita na conta dos ganhadores.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 cursor-pointer">
                <input
                  type="radio"
                  name="drawRule"
                  checked={!guaranteedSpecialPayout}
                  onChange={() => setGuaranteedSpecialPayout(false)}
                  className="mt-0.5 accent-[#eab308]"
                />
                <span>
                  <strong className="text-white block">Regra Padrão (Acumulativa)</strong>
                  <span className="text-slate-400">
                    Paga apenas acertos exatos de 6 dezenas (1º prêmio) e 5 dezenas (2º prêmio); sem acertadores o prêmio acumula.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDrawModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmOfficialDraw}
                className="flex-1 py-2.5 rounded-xl bg-[#991b1b] hover:bg-[#b91c1c] disabled:opacity-60 text-xs font-bold text-white flex items-center justify-center gap-1.5"
              >
                <Gavel className="w-3.5 h-3.5" />
                <span>{busy ? 'Sorteando...' : 'Confirmar Sorteio'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Gerenciar Diretoria & Lacre (Diretor, Bilhetes Gratuitos e Modo Regular) */}
      {manageModalOpen && canShowManagementPanel && (
        <div
          className="fixed inset-0 z-50 bg-[#070d1d]/85 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => !busy && setManageModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/45 p-5 space-y-5 shadow-2xl text-white my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#eab308]" />
                <h3 className="font-display text-lg font-bold">
                  Gerenciar Diretoria &amp; Lacre
                </h3>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setManageModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. Diretoria da Loteria Real */}
            <div className="rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#f5d77a] flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5" />
                  <span>Diretor(a) da Loteria Real</span>
                </div>
                <span className="text-[11px] font-mono text-emerald-300">
                  Salário: {formatLotteryGBP(world.lotteryDirectorSalaryGBP ?? 3500)}/ciclo
                </span>
              </div>

              {world.lotteryDirectorId ? (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-xs">
                  <div>
                    <span className="text-slate-400">Titular atual: </span>
                    <strong className="text-white">{world.lotteryDirectorName}</strong>
                  </div>
                  {canManageDirectorRole && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDismissDirector}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-900/70 hover:bg-rose-800 border border-rose-400/30 text-[11px] font-bold text-rose-100"
                    >
                      <UserMinus className="w-3 h-3" />
                      <span>Demitir</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-400">Cargo atualmente vago.</div>
              )}

              {canManageDirectorRole && (
                <form onSubmit={handleAppointDirector} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                  <select
                    value={directorTargetUid}
                    onChange={(e) => setDirectorTargetUid(e.target.value)}
                    className="sm:col-span-7 px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-xs text-white"
                  >
                    <option value="">Selecionar cidadão para nomear...</option>
                    {eligibleDirectorCandidates.map((c) => (
                      <option key={c.userId} value={c.userId}>
                        {c.politicalName} ({c.party})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    step={250}
                    value={directorSalary}
                    onChange={(e) => setDirectorSalary(e.target.value)}
                    placeholder="Salário (£)"
                    className="sm:col-span-3 px-2.5 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-xs text-white font-mono"
                  />
                  <button
                    type="submit"
                    disabled={busy || !directorTargetUid}
                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#eab308] hover:bg-[#facc15] disabled:opacity-50 text-[#111827] text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Nomear</span>
                  </button>
                </form>
              )}
            </div>

            {/* 2. Lacre & Emissão Automática para Todos os Jogadores */}
            <div className="rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lacre &amp; Distribuição em Massa</span>
                </span>
                <span className="text-slate-300 font-mono">
                  {totalAuditedTickets} bilhete(s) lacrado(s)
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Garante que todos os jogadores cadastrados recebam 1 bilhete exclusivo gratuito e a respectiva notificação individual na caixa de avisos.
              </p>
              <button
                type="button"
                disabled={busy || lotState.status !== 'open'}
                onClick={handleIssueAllFreeTickets}
                className="w-full py-2 px-3 rounded-lg bg-[#182C61]/85 hover:bg-[#1e3a8a] disabled:opacity-50 border border-sky-400/35 text-xs font-bold text-sky-100 flex items-center justify-center gap-2"
              >
                <Ticket className="w-3.5 h-3.5" />
                <span>Emitir / Verificar Bilhetes Gratuitos para Todos</span>
              </button>
            </div>

            {/* 3. Configurar Futuros Sorteios Regulares (1x por Mandato) */}
            <form
              onSubmit={handleConfigureRegularDraw}
              className="rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 p-4 space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Configurar Sorteio Regular (1x por Mandato)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Título da Edição</label>
                  <input
                    type="text"
                    value={regTitle}
                    onChange={(e) => setRegTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">1º Prêmio (£)</label>
                  <input
                    type="number"
                    min={1000}
                    step={5000}
                    value={regFirstPrize}
                    onChange={(e) => setRegFirstPrize(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">2º Prêmio (£)</label>
                  <input
                    type="number"
                    min={500}
                    step={5000}
                    value={regSecondPrize}
                    onChange={(e) => setRegSecondPrize(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Valor do Bilhete (£0 = Gratuito)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={regTicketPrice}
                    onChange={(e) => setRegTicketPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Horário Oficial</label>
                  <input
                    type="text"
                    value={regDrawDate}
                    onChange={(e) => setRegDrawDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regAllowCustom}
                  onChange={(e) => setRegAllowCustom(e.target.checked)}
                  className="accent-[#eab308]"
                />
                <span>Permitir ao cidadão escolher as 6 dezenas no modo regular pago</span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-xs font-bold text-white"
              >
                Abrir Nova Edição Regular (1 Bilhete por Mandato)
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
