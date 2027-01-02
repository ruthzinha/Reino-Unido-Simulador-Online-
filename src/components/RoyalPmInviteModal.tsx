import React, { useState } from 'react';
import { CheckCircle2, Landmark, ShieldAlert, X, XCircle } from 'lucide-react';
import { getParty, isUnaffiliatedParty } from '../data/ukData';
import type { Citizen, GameSnapshot, WorldState } from '../types/game';
import {
  acceptPrimeMinisterInvite,
  declinePrimeMinisterInvite,
} from '../services/worldService';
import { CrownSvg, UnionJackSvg } from './UkSymbols';

interface RoyalPmInviteModalProps {
  open: boolean;
  world: WorldState;
  me: Citizen;
  sessionToken?: string | null;
  onDismissTemporarily: () => void;
  onAccepted: (next: GameSnapshot) => void;
  onDeclined: (next: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

export function RoyalPmInviteModal({
  open,
  world,
  me,
  sessionToken,
  onDismissTemporarily,
  onAccepted,
  onDeclined,
  onNotify,
}: RoyalPmInviteModalProps) {
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [showDeclineForm, setShowDeclineForm] = useState(false);
  const [declineReason, setDeclineReason] = useState('');

  const nom = world.pmNomination;
  if (!open || !nom || nom.status !== 'invited' || nom.userId !== me.userId) {
    return null;
  }

  const partyMeta = getParty(nom.party || me.party);
  const unaffiliated = isUnaffiliatedParty(nom.party || me.party);
  const monarchLabel = nom.invitedByName || world.monarchName || 'Sua Majestade';
  const majoritySeats = nom.majoritySeats || 0;
  const totalSeats = nom.totalSeats || 0;

  async function handleAccept() {
    setBusy('accept');
    try {
      const next = await acceptPrimeMinisterInvite(sessionToken);
      onAccepted(next);
      onNotify(
        'Audiência concluída! Você aceitou o Convite Real e assumiu 10 Downing Street como Primeiro-Ministro(a)!'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Não foi possível aceitar o Convite Real.'
      );
    } finally {
      setBusy(null);
    }
  }

  async function handleDecline() {
    setBusy('decline');
    try {
      const next = await declinePrimeMinisterInvite(declineReason, sessionToken);
      setShowDeclineForm(false);
      setDeclineReason('');
      onDeclined(next);
      onNotify('Você recusou formalmente o Convite Real. A Monarca foi notificada.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Não foi possível recusar o Convite Real.'
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#060D21]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="royal-pm-invite-title"
    >
      <div className="relative w-full max-w-2xl rounded-3xl bg-gradient-to-b from-[#182C61] via-[#122354] to-[#0B132B] border-2 border-[#D4AF37] shadow-[0_28px_80px_rgba(0,0,0,0.65)] overflow-hidden my-auto">
        {/* Top Royal Accent Bar */}
        <div className="h-1.5 bg-gradient-to-r from-[#7F1D1D] via-[#D4AF37] to-[#7F1D1D]" />

        <button
          type="button"
          onClick={onDismissTemporarily}
          disabled={busy !== null}
          aria-label="Fechar temporariamente"
          title="Ver depois (um aviso ficará visível no topo)"
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 flex items-center justify-center transition-colors disabled:opacity-40"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header: Buckingham Palace Crest */}
        <div className="px-5 sm:px-8 pt-6 pb-4 text-center space-y-2.5 border-b border-[#D4AF37]/25">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[#F5D77A]">
            <UnionJackSvg className="w-4 h-2.5" />
            <span>Palácio de Buckingham · Audiência Real</span>
          </div>

          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#D4AF37]/25 to-[#0B1530] border border-[#D4AF37]/55 flex items-center justify-center shadow-inner">
            <CrownSvg className="w-10 h-10" />
          </div>

          <h2
            id="royal-pm-invite-title"
            className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
          >
            Convite Real para Formar o Governo
          </h2>
          <p className="text-xs sm:text-sm text-amber-200/90 font-medium">
            Cerimônia de Posse · Primeiro-Ministro(a) do Reino Unido
          </p>
        </div>

        {/* Official Parchment Decree */}
        <div className="px-5 sm:px-8 py-5 space-y-4">
          <div className="rounded-2xl bg-[#F7F2E4] text-[#1C1917] border-2 border-[#B8860B] p-4 sm:p-5 shadow-inner space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#B8860B]/30 pb-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-[#7F1D1D]">
              <span>Proclamação de {monarchLabel}</span>
              <span>10 Downing Street</span>
            </div>
            <p className="font-display text-sm sm:text-base leading-relaxed text-[#1C1917]">
              Sua Majestade <strong>{monarchLabel}</strong> convoca formalmente{' '}
              <strong>{me.politicalName}</strong>{' '}
              {!unaffiliated && (
                <span>
                  ({partyMeta.name})
                </span>
              )}{' '}
              a aceitar o encargo constitucional de <strong>Primeiro-Ministro(a) do Reino Unido</strong> e formar um novo Governo capaz de manter a confiança da Câmara dos Comuns.
            </p>
            {nom.reason && (
              <p className="text-xs text-stone-700 italic leading-relaxed">
                “{nom.reason}”
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold text-stone-700">
              <span>
                Partido:{' '}
                <strong className="text-[#1C1917]">
                  {unaffiliated ? 'Independente' : partyMeta.shortName}
                </strong>
              </span>
              {majoritySeats > 0 && (
                <span>
                  Base / Votos indicados:{' '}
                  <strong className="text-[#1C1917]">
                    {majoritySeats}
                    {totalSeats > 0 ? ` / ${totalSeats}` : ''}
                  </strong>
                </span>
              )}
              {nom.coalitionParties && nom.coalitionParties.length > 0 && (
                <span>
                  Coalizão:{' '}
                  <strong className="text-[#1C1917]">
                    {nom.coalitionParties.map((p) => getParty(p).shortName).join(' + ')}
                  </strong>
                </span>
              )}
            </div>
          </div>

          {/* What happens upon accepting */}
          <div className="rounded-2xl bg-[#122354]/90 border border-white/10 p-3.5 sm:p-4 text-xs text-slate-200 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-[#F5D77A]">
              <Landmark className="w-4 h-4 shrink-0" />
              <span>Como funciona no sistema parlamentarista britânico:</span>
            </div>
            <ul className="space-y-1 text-[11px] sm:text-xs text-slate-300 list-disc pl-5">
              <li>
                Ao <strong>Aceitar</strong>, você se torna oficialmente o(a) Chefe de Governo em{' '}
                <strong>10 Downing Street</strong>.
              </li>
              <li>
                Você poderá nomear o(a) <strong>Vice-Primeiro-Ministro(a)</strong> e todo o{' '}
                <strong>Gabinete de Ministros</strong> imediatamente na aba{' '}
                <strong>Poderes → Executivo</strong>.
              </li>
              <li>
                Se <strong>Recusar</strong>, a Coroa será notificada imediatamente para convocar outro(a) líder parlamentar ou negociar uma coalizão.
              </li>
            </ul>
          </div>

          {/* Inline Decline Reason Form */}
          {showDeclineForm && (
            <div className="rounded-2xl bg-rose-950/55 border border-rose-400/45 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-200">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Confirmar recusa do Convite Real</span>
              </div>
              <textarea
                rows={2}
                maxLength={280}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="Motivo opcional (ex.: falta de maioria, acordo de coalizão pendente, decisão pessoal)..."
                className="w-full rounded-xl bg-[#0B132B] border border-rose-400/35 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-rose-300 resize-none"
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setShowDeclineForm(false)}
                  className="px-3.5 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleDecline()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" />
                  <span>{busy === 'decline' ? 'Recusando...' : 'Confirmar Recusa'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Primary Actions */}
          {!showDeclineForm && (
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setShowDeclineForm(true)}
                  className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Recusar Convite</span>
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={onDismissTemporarily}
                  className="px-3.5 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  Ver depois
                </button>
              </div>

              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleAccept()}
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#E8C966] via-[#D4AF37] to-[#C89D28] hover:brightness-110 text-[#071124] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg shadow-amber-900/35 transition-all disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {busy === 'accept'
                    ? 'Tomando posse...'
                    : 'Aceitar e Formar Governo'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
