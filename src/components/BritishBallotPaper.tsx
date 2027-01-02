import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  CheckCircle2,
  Hand,
  Info,
  Lock,
  RotateCcw,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  getNation,
  getParty,
  isUnaffiliatedParty,
} from '../data/ukData';
import type {
  Citizen,
  Election,
  ElectionContestedHouseId,
  GameSnapshot,
  WorldState,
} from '../types/game';
import {
  BLANK_VOTE_CANDIDATE_ID,
  getBallotHouseSubtitle,
  getBallotHouseTitle,
  getEligibleBallotHousesForVoter,
  getPartyEndorsementForHouse,
  getVisibleCandidatesForVoterHouse,
} from '../utils/ballotPaper';
import {
  getBrasiliaClockFormatted,
  sanitizeElectionTitlePt,
} from '../utils/electionCalendar';
import {
  castUnifiedBallotPaper,
  type UnifiedBallotReceipt,
} from '../services/worldService';
import { PartyLogoBadge } from './PartyLogoBadge';
import { CitizenAvatar, CrownSvg, UnionJackSvg } from './UkSymbols';

interface BritishBallotPaperProps {
  election: Election;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
  readOnlyPreview?: boolean;
  previewBanner?: string;
}

type BallotStage = 'fill' | 'folding' | 'drag' | 'depositing' | 'receipt';

function InkXMark({ checked }: { checked: boolean }) {
  return (
    <div
      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-[4px] border-2 flex items-center justify-center shrink-0 transition-all ${
        checked
          ? 'border-[#112240] bg-white shadow-inner'
          : 'border-[#5C5340] bg-[#FFFDFA] hover:border-[#112240]'
      }`}
      aria-hidden="true"
    >
      {checked && (
        <svg viewBox="0 0 36 36" className="w-7 h-7 sm:w-8 sm:h-8 text-[#111827]">
          <path
            d="M7 7 L29 29 M29 7 L7 29"
            stroke="#111827"
            strokeWidth="4.2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      )}
    </div>
  );
}

function ElectoralCommissionSeal({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <div
      className={`${className} rounded-full border-2 border-[#9A7428] bg-gradient-to-br from-[#F5D77A] via-[#D4AF37] to-[#9A7428] shadow-md flex flex-col items-center justify-center text-[#0B1120] select-none`}
    >
      <CrownSvg className="w-5 h-5" />
      <span className="text-[7px] font-black uppercase tracking-widest leading-none mt-0.5">
        CE · UK
      </span>
    </div>
  );
}

export function BritishBallotPaper({
  election,
  world,
  me,
  citizens,
  sessionToken,
  onSnapshot,
  onNotify,
  readOnlyPreview = false,
  previewBanner,
}: BritishBallotPaperProps) {
  const [stage, setStage] = useState<BallotStage>('fill');
  const [foldStep, setFoldStep] = useState<0 | 1 | 2>(0);
  const [selections, setSelections] = useState<Partial<Record<ElectionContestedHouseId, string>>>({});
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<UnifiedBallotReceipt | null>(null);

  // Drag-and-drop state (Pointer Events for touch mobile + desktop mouse)
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isOverSlot, setIsOverSlot] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const envelopeRef = useRef<HTMLDivElement | null>(null);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const depositingRef = useRef(false);

  const citizensById = useMemo(
    () => new Map(citizens.map((c) => [c.userId, c])),
    [citizens]
  );

  const eligibleHouses = useMemo(
    () => getEligibleBallotHousesForVoter(election, me.nation),
    [election, me.nation]
  );

  const alreadyVotedSet = useMemo(
    () => new Set(election.votedHouses || []),
    [election.votedHouses]
  );

  const pendingHouses = useMemo(
    () => eligibleHouses.filter((h) => !alreadyVotedSet.has(h)),
    [eligibleHouses, alreadyVotedSet]
  );

  useEffect(() => {
    // Reset local ballot selections when switching election or round
    setStage('fill');
    setFoldStep(0);
    setSelections({});
    setReceipt(null);
    setErrorMsg(null);
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
    setIsOverSlot(false);
    depositingRef.current = false;
  }, [election.id, election.round]);

  const allPendingSelected =
    pendingHouses.length > 0 && pendingHouses.every((h) => Boolean(selections[h]));

  function selectChoice(houseId: ElectionContestedHouseId, choiceId: string) {
    if (readOnlyPreview || stage !== 'fill' || busy) return;
    setErrorMsg(null);
    setSelections((prev) => ({
      ...prev,
      [houseId]: choiceId,
    }));
  }

  function handleConfirmAndFold() {
    if (readOnlyPreview || !allPendingSelected || busy) return;
    setErrorMsg(null);
    setStage('folding');
    setFoldStep(1);
    window.setTimeout(() => setFoldStep(2), 420);
    window.setTimeout(() => {
      setStage('drag');
      setDragOffset({ x: 0, y: 0 });
    }, 980);
  }

  function checkOverSlot(): boolean {
    if (!envelopeRef.current || !slotRef.current) return false;
    const envRect = envelopeRef.current.getBoundingClientRect();
    const slotRect = slotRef.current.getBoundingClientRect();
    const envCenterX = envRect.left + envRect.width / 2;
    const envCenterY = envRect.top + envRect.height / 2;
    const padX = 56;
    const padY = 64;
    return (
      envCenterX >= slotRect.left - padX &&
      envCenterX <= slotRect.right + padX &&
      envCenterY >= slotRect.top - padY &&
      envCenterY <= slotRect.bottom + padY
    );
  }

  async function commitBallotIntoUrn() {
    if (readOnlyPreview || depositingRef.current || busy) return;
    depositingRef.current = true;
    setStage('depositing');
    setIsDragging(false);
    setIsOverSlot(true);
    setBusy(true);
    setErrorMsg(null);

    const payload: Partial<Record<ElectionContestedHouseId, string>> = {};
    for (const h of pendingHouses) {
      if (selections[h]) payload[h] = selections[h];
    }

    try {
      const [{ snapshot, receipt: savedReceipt }] = await Promise.all([
        castUnifiedBallotPaper(election.id, payload, sessionToken),
        new Promise<void>((resolve) => window.setTimeout(resolve, 680)),
      ]);
      onSnapshot(snapshot);
      setReceipt(savedReceipt);
      setStage('receipt');
      onNotify('Voto secreto depositado na Urna Lacrada com sucesso!');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Erro ao registrar seu voto na urna.';
      setErrorMsg(message);
      onNotify(message);
      setStage('drag');
      setDragOffset({ x: 0, y: 0 });
      setIsOverSlot(false);
      depositingRef.current = false;
    } finally {
      setBusy(false);
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (stage !== 'drag' || busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX - dragOffset.x, y: e.clientY - dragOffset.y };
    setIsDragging(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging || !dragStartRef.current || stage !== 'drag') return;
    const nextX = Math.max(-140, Math.min(140, e.clientX - dragStartRef.current.x));
    const nextY = Math.max(-40, Math.min(260, e.clientY - dragStartRef.current.y));
    setDragOffset({ x: nextX, y: nextY });
    setIsOverSlot(checkOverSlot());
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging || stage !== 'drag') return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore release errors
    }
    const dropped = checkOverSlot() || dragOffset.y >= 110;
    setIsDragging(false);
    dragStartRef.current = null;
    if (dropped) {
      void commitBallotIntoUrn();
    } else {
      setDragOffset({ x: 0, y: 0 });
      setIsOverSlot(false);
    }
  }

  // Case: voter already completed all eligible houses and no fresh receipt is open
  if (stage === 'receipt' && receipt) {
    const brasiliaStamp = getBrasiliaClockFormatted(new Date(receipt.castAtMs));
    return (
      <div className="rounded-3xl bg-[#122354] border border-[#d4af37]/40 p-4 sm:p-6 shadow-xl">
        <div
          className="relative p-[6px] sm:p-[8px] rounded-xl"
          style={{
            background:
              'repeating-linear-gradient(45deg, #112240 0px, #112240 6px, #1E3A6D 6px, #1E3A6D 9px, #C5A059 9px, #C5A059 10.5px)',
          }}
        >
          <div className="relative bg-[#FBF7EC] text-[#111827] border-2 border-[#C5A059] rounded-lg px-5 py-6 sm:px-8 sm:py-8 overflow-hidden shadow-inner space-y-5">
            <div className="pointer-events-none absolute inset-2 border border-[#C5A059]/60" />

            <div className="relative z-10 text-center space-y-2 border-b border-[#C5A059]/50 pb-4">
              <div className="flex items-center justify-center gap-2">
                <UnionJackSvg className="w-5 h-3.5 shadow-xs" />
                <CrownSvg className="w-6 h-6 text-[#9A7428]" />
                <UnionJackSvg className="w-5 h-3.5 shadow-xs" />
              </div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8B1E24]">
                Comissão Eleitoral do Reino Unido · Chancelaria Eleitoral
              </div>
              <h3
                className="text-xl sm:text-2xl font-extrabold text-[#112240] uppercase tracking-wide"
                style={{ fontFamily: "'Fraunces', Georgia, serif" }}
              >
                Canhoto Oficial de Comparecimento
              </h3>
              <p className="text-xs text-[#475569]">
                Comprovante público de depósito de voto secreto — suas escolhas permanecem invioláveis.
              </p>
            </div>

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F4EEDB] border border-[#C5A059]/50">
                <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold">
                  Protocolo Único
                </div>
                <div className="font-mono-num text-sm font-extrabold text-[#112240] mt-0.5">
                  {receipt.protocol}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F4EEDB] border border-[#C5A059]/50">
                <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold">
                  Data &amp; Horário de Brasília
                </div>
                <div className="font-mono-num text-sm font-bold text-[#112240] mt-0.5">
                  {brasiliaStamp}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F4EEDB] border border-[#C5A059]/50">
                <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold">
                  Eleitor(a)
                </div>
                <div className="font-bold text-[#112240] mt-0.5">{me.politicalName}</div>
                <div className="text-[11px] text-[#475569]">
                  Registro Civil: {me.ukIdNumber || 'Ativo'} · {getNation(receipt.nation).name}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F4EEDB] border border-[#C5A059]/50">
                <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold">
                  Pleito &amp; Rodada
                </div>
                <div className="font-bold text-[#112240] mt-0.5">
                  {sanitizeElectionTitlePt(receipt.electionTitle)}
                </div>
                <div className="text-[11px] text-[#475569]">Rodada {receipt.round}</div>
              </div>
            </div>

            <div className="relative z-10 p-3 rounded-lg bg-[#F4EEDB] border border-[#C5A059]/50 text-xs space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold">
                Seções Registradas na Urna Lacrada
              </div>
              <div className="flex flex-wrap gap-2">
                {receipt.houses.map((h) => (
                  <span
                    key={h}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#112240] text-[#FBF7EC] text-[11px] font-bold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>{getBallotHouseTitle(h)}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Carimbo Oficial */}
            <div className="relative z-10 pt-2 flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2.5">
                <ElectoralCommissionSeal className="w-12 h-12" />
                <div className="text-left text-[11px] text-[#334155]">
                  <div className="font-bold text-[#112240]">Selo Oficial da Comissão Eleitoral</div>
                  <div>Voto sigiloso lacrado até a apuração oficial</div>
                </div>
              </div>

              <div
                className="px-4 py-2 rounded-md border-[3px] border-[#8B1E24] text-[#8B1E24] font-black text-xs sm:text-sm uppercase tracking-[0.14em] -rotate-3 bg-[#FBF7EC]/90 shadow-xs"
                style={{ fontFamily: "'Fraunces', Georgia, serif" }}
              >
                Voto Depositado na Urna
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (eligibleHouses.length === 0) {
    return (
      <div className="rounded-3xl bg-[#122354] border border-[#d4af37]/30 p-6 text-center space-y-2 text-white">
        <Info className="w-7 h-7 text-[#d4af37] mx-auto" />
        <p className="font-display text-base font-bold">
          Nenhuma seção desta eleição corresponde à sua jurisdição
        </p>
        <p className="text-xs text-slate-300">
          Seu Registro Civil está vinculado a <strong>{getNation(me.nation).name}</strong>.
        </p>
      </div>
    );
  }

  if (pendingHouses.length === 0) {
    return (
      <div className="rounded-3xl bg-[#122354] border border-emerald-400/40 p-6 text-center space-y-3 text-white">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-6 h-6 text-emerald-300" />
        </div>
        <h3 className="font-display text-lg font-bold">
          Cédula já depositada na Urna Lacrada
        </h3>
        <p className="text-xs text-slate-300 max-w-md mx-auto">
          Você já registrou seu voto secreto em todas as seções disponíveis para{' '}
          <strong>{getNation(me.nation).name}</strong> nesta rodada. Os resultados parciais permanecem ocultos até o encerramento oficial do pleito.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {eligibleHouses.map((h) => (
            <span
              key={h}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold"
            >
              {getBallotHouseTitle(h)} ✓
            </span>
          ))}
        </div>
      </div>
    );
  }

  // Stage 2, 3, 4: Folding Animation -> Drag to Sealed Ballot Box -> Depositing
  if (stage === 'folding' || stage === 'drag' || stage === 'depositing') {
    const foldClasses =
      stage === 'folding'
        ? foldStep === 1
          ? 'scale-y-75 scale-x-95 opacity-95'
          : 'scale-y-50 scale-x-75 opacity-95'
        : 'scale-100';

    return (
      <div className="rounded-3xl bg-[#122354] border border-[#d4af37]/40 p-5 sm:p-7 space-y-5 shadow-2xl overflow-hidden select-none">
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/45 text-[10px] font-bold uppercase tracking-wider text-[#f5d77a]">
            <Lock className="w-3 h-3" />
            <span>
              {stage === 'folding'
                ? 'Lacramento da Cédula Oficial'
                : stage === 'depositing'
                ? 'Depositando na Urna Lacrada...'
                : 'Arraste a Cédula até a Fenda da Urna'}
            </span>
          </div>
          <h3 className="font-display text-lg sm:text-xl font-bold text-white">
            {stage === 'folding'
              ? 'Dobrando sua Cédula com o Selo da Comissão...'
              : 'Deposite seu Voto Secreto'}
          </h3>
          <p className="text-xs text-slate-300">
            {stage === 'drag'
              ? 'Arraste com o dedo (ou mouse) o envelope timbrado até a fenda dourada da urna abaixo.'
              : 'Seu voto será gravado de forma sigilosa e atômica.'}
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-400/45 text-rose-100 text-xs text-center">
            {errorMsg}
          </div>
        )}

        {/* Área interativa: Envelope dobrado + Urna Lacrada */}
        <div className="relative flex flex-col items-center gap-10 sm:gap-12 pt-3 pb-4 min-h-[370px] justify-between">
          {/* Cédula dobrada / Envelope Timbrado */}
          <div className="relative z-20 flex flex-col items-center">
            <div
              ref={envelopeRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                transform:
                  stage === 'depositing'
                    ? 'translate3d(0px, 145px, 0px) scale(0.55)'
                    : `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0px)`,
                opacity: stage === 'depositing' ? 0 : 1,
                transition: isDragging
                  ? 'none'
                  : 'transform 550ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease',
              }}
              className={`relative w-[270px] sm:w-[320px] h-[126px] rounded-xl bg-[#FBF7EC] border-2 border-[#C5A059] shadow-2xl overflow-hidden touch-none ${
                stage === 'drag'
                  ? isDragging
                    ? 'cursor-grabbing ring-4 ring-[#d4af37]/50'
                    : 'cursor-grab hover:shadow-[#d4af37]/25'
                  : ''
              } ${foldClasses}`}
            >
              {/* Dobras do envelope timbrado */}
              <div className="pointer-events-none absolute inset-0 border-4 border-[#F4EEDB]" />
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-[58px] bg-gradient-to-b from-[#EFE6CC] to-[#FBF7EC] border-b border-[#C5A059]/70"
                style={{ clipPath: 'polygon(0 0, 100% 0, 50% 100%)' }}
              />
              <div className="pointer-events-none absolute inset-x-3 bottom-2 flex items-center justify-between text-[9px] font-bold uppercase tracking-widest text-[#8B1E24]/80">
                <span>Voto Secreto</span>
                <span>Rodada {election.round || 1}</span>
              </div>

              {/* Selo dourado central no verso */}
              <div className="relative z-10 h-full flex flex-col items-center justify-center gap-1.5">
                <ElectoralCommissionSeal className="w-14 h-14" />
                <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#112240]">
                  Cédula Oficial Lacrada
                </span>
              </div>
            </div>

            {stage === 'drag' && !isDragging && (
              <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-bold text-[#f5d77a] animate-pulse">
                <Hand className="w-3.5 h-3.5" />
                <span>Segure e arraste para baixo</span>
                <ArrowDown className="w-3.5 h-3.5" />
              </div>
            )}
          </div>

          {/* Urna Lacrada Oficial (Ballot Box) */}
          <div className="relative z-10 flex flex-col items-center w-full max-w-[340px]">
            {/* Fenda Dourada Superior (Drop Target + Accessibility Tap) */}
            <div
              ref={slotRef}
              onClick={() => stage === 'drag' && void commitBallotIntoUrn()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && stage === 'drag') {
                  e.preventDefault();
                  void commitBallotIntoUrn();
                }
              }}
              aria-label="Fenda da urna lacrada para depositar o voto"
              className={`relative w-[220px] sm:w-[250px] h-7 rounded-t-lg flex items-center justify-center border-2 border-b-0 transition-all cursor-pointer ${
                isOverSlot
                  ? 'bg-[#d4af37]/30 border-[#f5d77a] shadow-[0_0_24px_rgba(212,175,55,0.65)] scale-105'
                  : 'bg-[#112240] border-[#d4af37]/80 shadow-[0_0_14px_rgba(212,175,55,0.28)] hover:border-[#f5d77a]'
              }`}
            >
              <div
                className={`w-[170px] sm:w-[196px] h-2.5 rounded-full transition-all ${
                  isOverSlot
                    ? 'bg-[#f5d77a] shadow-[0_0_14px_#f5d77a]'
                    : 'bg-[#030712] border border-[#d4af37]/70'
                }`}
              />
            </div>

            {/* Corpo da Urna Azul-Marinho & Dourado Metálico */}
            <div className="relative w-[260px] sm:w-[300px] h-[160px] rounded-b-2xl rounded-t-md bg-gradient-to-b from-[#162749] via-[#122354] to-[#122354] border-2 border-[#d4af37] shadow-[0_18px_40px_rgba(0,0,0,0.65)] flex flex-col items-center justify-center p-4 gap-2">
              {/* Frisos metálicos */}
              <div className="pointer-events-none absolute inset-2.5 rounded-lg border border-[#d4af37]/40" />
              <div className="pointer-events-none absolute inset-y-2.5 left-4 w-px bg-[#d4af37]/25" />
              <div className="pointer-events-none absolute inset-y-2.5 right-4 w-px bg-[#d4af37]/25" />

              {/* Brasão Central */}
              <div className="relative z-10 w-12 h-12 rounded-full border border-[#d4af37]/75 bg-[#d4af37]/10 flex items-center justify-center text-[#f5d77a]">
                <CrownSvg className="w-7 h-7" />
              </div>
              <div className="relative z-10 text-center">
                <div
                  className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#f5d77a]"
                  style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                >
                  Urna Lacrada
                </div>
                <div className="text-[10px] text-slate-300 mt-0.5">
                  Comissão Eleitoral do Reino Unido
                </div>
              </div>
            </div>

            {stage === 'drag' && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void commitBallotIntoUrn()}
                  className="px-4 py-2 rounded-xl bg-[#d4af37]/20 hover:bg-[#d4af37]/30 border border-[#d4af37]/60 text-[#f5d77a] text-xs font-bold transition-colors"
                >
                  Depositar na Fenda (Toque Alternativo)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setStage('fill');
                    setFoldStep(0);
                    setDragOffset({ x: 0, y: 0 });
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Voltar à Cédula</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Stage 1: Unified Official British Ballot Paper (Cream/Ivory Parchment)
  return (
    <div className="rounded-3xl bg-[#122354] border border-[#d4af37]/40 p-3 sm:p-5 shadow-xl space-y-4">
      <div
        className="relative p-[6px] sm:p-[8px] rounded-2xl"
        style={{
          background:
            'repeating-linear-gradient(45deg, #112240 0px, #112240 7px, #1E3A6D 7px, #1E3A6D 10px, #C5A059 10px, #C5A059 12px)',
        }}
      >
        <div className="relative bg-[#FBF7EC] text-[#111827] border-2 border-[#8B1E24]/70 rounded-xl overflow-hidden shadow-inner">
          <div className="pointer-events-none absolute inset-1.5 sm:inset-2 border border-[#C5A059]/75 rounded-lg" />

          {/* Cabeçalho Oficial da Cédula */}
          <div className="relative z-10 px-5 pt-6 pb-4 text-center border-b-2 border-[#C5A059]/60 bg-gradient-to-b from-[#F4EEDB] to-[#FBF7EC] space-y-1.5">
            <div className="flex items-center justify-center gap-3">
              <UnionJackSvg className="w-6 h-4 rounded-[2px] shadow-xs" />
              <div className="w-11 h-11 rounded-full border-2 border-[#C5A059] bg-[#112240] text-[#F5D77A] flex items-center justify-center shadow-sm">
                <CrownSvg className="w-6 h-6" />
              </div>
              <UnionJackSvg className="w-6 h-4 rounded-[2px] shadow-xs" />
            </div>
            <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-[#8B1E24] pt-1">
              Comissão Eleitoral do Reino Unido
            </div>
            <h3
              className="text-2xl sm:text-3xl font-extrabold uppercase tracking-[0.06em] text-[#112240]"
              style={{ fontFamily: "'Fraunces', Georgia, serif" }}
            >
              Cédula Oficial
            </h3>
            <p className="text-xs font-medium text-[#334155]">
              {sanitizeElectionTitlePt(election.title)} · Rodada {election.round || 1} · Eleitor(a) de{' '}
              <strong>{getNation(me.nation).name}</strong>
            </p>
            <p className="text-[11px] text-[#64748B] max-w-lg mx-auto">
              Marque um <strong>“X”</strong> em apenas uma opção (candidato ou Voto em Branco) em cada seção abaixo. Seu voto é secreto.
            </p>
            {readOnlyPreview && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#112240] border border-[#C5A059] text-[#F5D77A] text-[10px] font-bold uppercase tracking-wider">
                <Lock className="w-3 h-3" />
                <span>{previewBanner || 'Pré-visualização Oficial — Votação Bloqueada'}</span>
              </div>
            )}
          </div>

          {/* Seções ordenadas: Câmara dos Comuns -> Casa dos Lordes -> Parlamento Regional do eleitor */}
          <div className="relative z-10 px-4 py-5 sm:px-7 sm:py-6 space-y-7">
            {eligibleHouses.map((houseId) => {
              const houseAlreadyVoted = alreadyVotedSet.has(houseId);
              const {
                candidates: visibleCands,
                strategicAssignedCandidateId,
                autoSelfAssigned,
                partyHasZeroCandidates,
              } = getVisibleCandidatesForVoterHouse(election, houseId, me, world.parties);
              const endorsement = partyHasZeroCandidates
                ? getPartyEndorsementForHouse(election, houseId, me.party, world.parties)
                : null;
              const selectedId = selections[houseId] || '';

              return (
                <section key={houseId} className="space-y-3">
                  {/* Cabeçalho da Seção */}
                  <div className="border-b-2 border-[#112240] pb-2 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h4
                        className="text-lg sm:text-xl font-extrabold text-[#112240] leading-tight"
                        style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                      >
                        {getBallotHouseTitle(houseId)}
                      </h4>
                      <div className="text-[11px] text-[#5C5340] font-medium">
                        {getBallotHouseSubtitle(houseId)}
                      </div>
                    </div>
                    {houseAlreadyVoted ? (
                      <span className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[10px] font-bold uppercase tracking-wider">
                        Voto Registrado ✓
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded bg-[#112240] text-[#F5D77A] text-[10px] font-bold uppercase tracking-wider">
                        {selectedId ? 'Marcado (X)' : 'Escolha 1 opção'}
                      </span>
                    )}
                  </div>

                  {houseAlreadyVoted ? (
                    <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium">
                      Seu voto secreto para <strong>{getBallotHouseTitle(houseId)}</strong> já foi depositado na urna nesta rodada.
                    </div>
                  ) : (
                    <>
                      {/* Aviso de Divisão Estratégica / Candidatura Própria Automática */}
                      {strategicAssignedCandidateId && (
                        <div className="p-2.5 rounded-lg bg-[#F4EEDB] border border-[#C5A059] text-[11px] text-[#112240] flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-[#9A7428] shrink-0" />
                          <span>
                            {autoSelfAssigned ? (
                              <>
                                <strong>Candidatura Própria Automática:</strong> como você está concorrendo nesta Casa pelo {getParty(me.party).shortName}, sua própria candidatura foi selecionada automaticamente. Os demais partidos e o Voto em Branco aparecem livremente para concorrência.
                              </>
                            ) : (
                              <>
                                <strong>Divisão Estratégica de Votos:</strong> a direção do seu partido ({getParty(me.party).shortName}) designou seu voto interno para este candidato. Os demais partidos e o Voto em Branco aparecem livremente.
                              </>
                            )}
                          </span>
                        </div>
                      )}

                      {/* Aviso de Apoio Oficial Informativo */}
                      {endorsement && (
                        <div className="p-2.5 rounded-lg bg-[#FEF9E7] border border-[#C5A059] text-[11px] text-[#112240] flex items-center gap-2">
                          <Star className="w-4 h-4 text-[#B45309] shrink-0" />
                          <span>
                            <strong>Apoio Oficial do {getParty(me.party).shortName} (apenas informativo):</strong>{' '}
                            {endorsement.candidateName
                              ? `${endorsement.candidateName} (${getParty(endorsement.partyCode).shortName})`
                              : getParty(endorsement.partyCode).name}
                            . A escolha permanece totalmente livre.
                          </span>
                        </div>
                      )}

                      {/* Lista de Candidatos na Cédula (papel timbrado) */}
                      <div className="rounded-lg border border-[#5C5340]/60 divide-y divide-[#5C5340]/35 overflow-hidden bg-[#FFFDFA]">
                        {visibleCands.length === 0 ? (
                          <div className="p-4 text-xs text-[#64748B] text-center">
                            Nenhum candidato deferido concorrendo nesta Casa. Você pode registrar seu Voto em Branco abaixo.
                          </div>
                        ) : (
                          visibleCands.map((cand) => {
                            const cit = citizensById.get(cand.userId);
                            const partyObj = getParty(cand.party);
                            const isChecked = selectedId === cand.userId;
                            const isEndorsedMatch =
                              endorsement &&
                              (endorsement.candidateUserId
                                ? endorsement.candidateUserId === cand.userId
                                : endorsement.partyCode === cand.party);

                            return (
                              <button
                                key={cand.userId}
                                type="button"
                                disabled={readOnlyPreview}
                                onClick={() => selectChoice(houseId, cand.userId)}
                                className={`w-full text-left px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-3 transition-colors ${
                                  readOnlyPreview
                                    ? 'cursor-default opacity-95'
                                    : isChecked
                                    ? 'bg-[#F5E9C4]'
                                    : 'hover:bg-[#F7F1DF]'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  {/* 1. Foto de perfil com borda dourada */}
                                  <div className="rounded-full p-[2px] bg-gradient-to-br from-[#F5D77A] via-[#C5A059] to-[#8A6A24] shrink-0">
                                    <CitizenAvatar
                                      avatarUrl={cit?.avatarUrl}
                                      avatar={cit?.avatar}
                                      name={cand.politicalName}
                                      partyColor={partyObj.color}
                                      sizeClass="w-11 h-11 sm:w-12 sm:h-12"
                                      textClass="text-lg"
                                      roundedClass="rounded-full"
                                    />
                                  </div>

                                  <div className="min-w-0 flex-1 space-y-1">
                                    {/* 2. Nome completo em destaque */}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className="font-bold text-sm sm:text-base text-[#112240] leading-tight"
                                        style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                                      >
                                        {cand.politicalName}
                                      </span>
                                      {isEndorsedMatch && (
                                        <span className="px-1.5 py-0.5 rounded bg-[#C5A059]/25 text-[#7C5B12] text-[9px] font-bold uppercase tracking-wider">
                                          Apoio Oficial
                                        </span>
                                      )}
                                    </div>

                                    {/* 3. Logotipo/Brasão do Partido + Nome/Sigla */}
                                    {!isUnaffiliatedParty(cand.party) && (
                                      <div className="flex flex-wrap items-center gap-2">
                                        <div className="h-5 w-[68px] shrink-0 rounded overflow-hidden shadow-xs">
                                          <PartyLogoBadge code={partyObj.code} className="w-full h-full object-contain" />
                                        </div>
                                        <span className="text-xs font-bold text-[#1E293B]">
                                          {partyObj.shortName} ({partyObj.code})
                                        </span>
                                        {/* 4. Ideologia em badge discreto */}
                                        <span className="px-2 py-0.5 rounded-full bg-[#EFE8D5] border border-[#C5A059]/50 text-[10px] font-semibold text-[#475569]">
                                          {partyObj.ideology}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* 5. Caixa quadrada clássica de marcação [ ] */}
                                <InkXMark checked={isChecked} />
                              </button>
                            );
                          })
                        )}

                        {/* Opção Obrigatória: Voto em Branco */}
                        <button
                          type="button"
                          disabled={readOnlyPreview}
                          onClick={() => selectChoice(houseId, BLANK_VOTE_CANDIDATE_ID)}
                          className={`w-full text-left px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-3 border-t-2 border-dashed border-[#8B1E24]/35 transition-colors ${
                            readOnlyPreview
                              ? 'bg-[#F6F2E7] cursor-default opacity-95'
                              : selectedId === BLANK_VOTE_CANDIDATE_ID
                              ? 'bg-[#EAE4D3]'
                              : 'bg-[#F6F2E7] hover:bg-[#EFE9D8]'
                          }`}
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div
                              className="font-bold text-sm sm:text-base text-[#334155]"
                              style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                            >
                              Voto em Branco (Nenhum Candidato)
                            </div>
                            <div className="text-[11px] text-[#64748B]">
                              Contabilizado separadamente na apuração sem atribuir voto a nenhum candidato.
                            </div>
                          </div>
                          <InkXMark checked={selectedId === BLANK_VOTE_CANDIDATE_ID} />
                        </button>
                      </div>
                    </>
                  )}
                </section>
              );
            })}
          </div>

          {/* Rodapé com confirmação */}
          <div className="relative z-10 px-4 py-4 sm:px-7 bg-[#F4EEDB] border-t-2 border-[#C5A059]/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[11px] text-[#334155]">
              <Lock className="w-4 h-4 text-[#8B1E24] shrink-0" />
              <span>
                {readOnlyPreview
                  ? 'Modo somente leitura: esta visualização não registra votos.'
                  : allPendingSelected
                  ? 'Todas as seções marcadas. Confirme para dobrar e lacrar a cédula.'
                  : `Faltam ${pendingHouses.filter((h) => !selections[h]).length} seção(ões) para marcar na cédula.`}
              </span>
            </div>

            <button
              type="button"
              disabled={readOnlyPreview || !allPendingSelected || busy}
              onClick={handleConfirmAndFold}
              className="w-full sm:w-auto px-5 py-3 rounded-xl bg-gradient-to-r from-[#C5A059] via-[#D4AF37] to-[#E5C068] hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed text-[#0B1120] text-xs sm:text-sm font-extrabold shadow-md transition-all"
            >
              {readOnlyPreview
                ? 'Urna em Visualização (Bloqueada)'
                : 'Confirmar Cédula e Preparar Voto'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
