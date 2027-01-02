import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getPartyCodeOrLabel } from '../data/ukData';
import type { Citizen, GameSnapshot, MinisterialAppointment, WorldState } from '../types/game';
import {
  requestMinisterialAppointmentRevision,
  sanctionMinisterialAppointment,
} from '../services/worldService';
import {
  buildMinisterialGazetteCopy,
  formatConstitutionalInstrument,
  getAppointmentStatusMeta,
  getGovernmentScopeLabel,
  getMonarchFormsFromWorld,
} from '../utils/royalAppointments';
import { CrownSvg, RoyalCoatOfArmsSvg } from './UkSymbols';

interface CrownDispatchBoxPanelProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  isRoyalAdmin: boolean;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

export function CrownDispatchBoxPanel({
  world,
  citizens,
  isRoyalAdmin,
  onSnapshot,
  onNotify,
}: CrownDispatchBoxPanelProps) {
  const monarchForms = useMemo(() => getMonarchFormsFromWorld(citizens, world), [citizens, world]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revisionOpenId, setRevisionOpenId] = useState<string | null>(null);
  const [revisionNotes, setRevisionNotes] = useState<Record<string, string>>({});

  const allAppointments = useMemo(() => {
    return (world.ministerialAppointments || [])
      .slice()
      .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  }, [world.ministerialAppointments]);

  const pendingDispatches = useMemo(
    () => allAppointments.filter((a) => a.status === 'awaiting_royal_assent'),
    [allAppointments]
  );
  const processedDispatches = useMemo(
    () =>
      allAppointments.filter(
        (a) => a.status === 'sanctioned' || a.status === 'revision_requested'
      ),
    [allAppointments]
  );

  async function handleSanction(appt: MinisterialAppointment) {
    setBusyId(appt.id);
    try {
      const next = await sanctionMinisterialAppointment(appt.id);
      onSnapshot(next);
      onNotify(
        `Sanção Real concedida! ${appt.nomineeName} assumiu ${appt.ministryTitle} e o ato foi publicado na Gazeta Real.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao conceder Sanção Real.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRequestRevision(appt: MinisterialAppointment) {
    setBusyId(appt.id);
    try {
      const note = (revisionNotes[appt.id] || '').trim();
      const next = await requestMinisterialAppointmentRevision(appt.id, note);
      onSnapshot(next);
      setRevisionOpenId(null);
      setRevisionNotes((prev) => ({ ...prev, [appt.id]: '' }));
      onNotify(`Pedido de revisão encaminhado a ${appt.recommenderName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao solicitar revisão.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Cabeçalho da Caixa de Despacho da Coroa */}
      <div className="rounded-2xl bg-[#0B192C] border border-[#D4AF37]/55 p-4 sm:p-5 shadow-lg space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
              <CrownSvg className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                Caixa de Despacho Real · Palácio de Buckingham
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                Despachos da Coroa / Assinaturas Reais
              </h3>
            </div>
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-center shrink-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#F5D77A]">
              Pendentes
            </div>
            <div className="font-mono-num text-lg font-bold text-white leading-tight">
              {pendingDispatches.length}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-200/90 leading-relaxed">
          Recomendações ministeriais enviadas pelos governos de Westminster, Escócia, País de Gales
          e Irlanda do Norte (após assinatura dupla) aguardam a assinatura e entrega dos selos{' '}
          <strong>{monarchForms.byMonarch}</strong> ({monarchForms.majesty}).
        </p>
      </div>

      {/* Lista de Despachos Pendentes */}
      {pendingDispatches.length === 0 ? (
        <div className="rounded-2xl bg-[#0B192C]/90 border border-[#D4AF37]/35 p-8 text-center space-y-2">
          <Crown className="w-8 h-8 text-[#D4AF37]/65 mx-auto" />
          <div className="font-display text-base font-bold text-white">
            Caixa de Despacho em Dia
          </div>
          <p className="text-xs text-slate-300 max-w-md mx-auto">
            Nenhuma recomendação ministerial aguarda Sanção Real de {monarchForms.majestyShort} no
            momento.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pendingDispatches.map((appt) => {
            const scopeMeta = getGovernmentScopeLabel(appt.scope);
            const instMeta = formatConstitutionalInstrument(appt.instrumentType);
            const gazPreview = buildMinisterialGazetteCopy(appt, monarchForms.gender);
            const isBusy = busyId === appt.id;
            const revOpen = revisionOpenId === appt.id;

            return (
              <article
                key={appt.id}
                className="rounded-2xl bg-[#0B192C] border-2 border-[#D4AF37]/60 overflow-hidden shadow-xl"
              >
                {/* Topo Azul-Marinho e Dourado */}
                <div className="px-4 sm:px-5 py-3 bg-gradient-to-r from-[#0B192C] via-[#182C61] to-[#0B192C] border-b border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CrownSvg className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#F5D77A]">
                      {scopeMeta.full}
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#F5D77A] text-[10px] font-bold">
                    {instMeta.label}
                  </span>
                </div>

                {/* Corpo em Pergaminho/Marfim #FAF8F5 */}
                <div className="p-4 sm:p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-[#D4AF37] font-bold">
                        Governo de Origem
                      </div>
                      <div className="text-white font-semibold mt-0.5">{scopeMeta.short}</div>
                      <div className="text-[10px] text-slate-300">{scopeMeta.seat}</div>
                    </div>

                    <div className="rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-[#D4AF37] font-bold">
                        Recomendado por
                      </div>
                      <div className="text-white font-semibold mt-0.5">{appt.recommenderName}</div>
                      <div className="text-[10px] text-slate-300">{appt.recommenderRole}</div>
                    </div>

                    <div className="rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-[#D4AF37] font-bold">
                        Cidadão Indicado
                      </div>
                      <div className="text-white font-semibold mt-0.5">{appt.nomineeName}</div>
                      <div className="text-[10px] text-slate-300">
                        {getPartyCodeOrLabel(appt.nomineeParty)}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#122354]/85 border border-[#D4AF37]/30 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-[#D4AF37] font-bold">
                        Pasta / Secretaria
                      </div>
                      <div className="text-white font-semibold mt-0.5 leading-snug">
                        {appt.ministryTitle}
                      </div>
                    </div>
                  </div>

                  {/* Requisitos constitucionais registrados */}
                  {(appt.holyroodConsent || appt.scope === 'northern_ireland') && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {appt.holyroodConsent && (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Concordância do Parlamento Escocês (Holyrood) registrada
                        </span>
                      )}
                      {appt.scope === 'northern_ireland' && (
                        <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-200 font-semibold inline-flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Assinatura dupla: {appt.fmSignedByName} &amp; {appt.dfmSignedByName} (D&apos;Hondt)
                        </span>
                      )}
                    </div>
                  )}

                  {/* Instrumento Oficial em Papel Pergaminho #FAF8F5 */}
                  <div className="rounded-xl bg-[#FAF8F5] border-2 border-[#D4AF37] p-4 text-[#0B192C] space-y-2 shadow-inner">
                    <div className="flex items-center justify-between gap-2 border-b border-[#D4AF37]/45 pb-2">
                      <div className="flex items-center gap-2">
                        <RoyalCoatOfArmsSvg className="w-7 h-7" />
                        <div>
                          <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#8C6A1B]">
                            Minuta Oficial da Gazeta Real · {instMeta.label}
                          </div>
                          <div className="font-display text-xs sm:text-sm font-bold text-[#0B192C]">
                            {gazPreview.heading}
                          </div>
                        </div>
                      </div>
                      <ScrollText className="w-4 h-4 text-[#8C6A1B] shrink-0" />
                    </div>
                    <p className="font-serif text-xs sm:text-[13px] leading-relaxed whitespace-pre-line text-[#1B2B44]">
                      {gazPreview.body}
                    </p>
                  </div>

                  {/* Ações do Monarca */}
                  {isRoyalAdmin ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSanction(appt)}
                          className="flex-1 min-w-[220px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F2D16B] to-[#C69C2E] hover:brightness-105 text-[#0B192C] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-md disabled:opacity-50 transition-all"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>
                            {isBusy
                              ? 'Sancionando e Publicando...'
                              : 'Conceder Sanção Real e Entregar Selos'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setRevisionOpenId((prev) => (prev === appt.id ? null : appt.id))
                          }
                          className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4AF37]/40 text-slate-100 text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>Solicitar Revisão ao Primeiro-Ministro</span>
                        </button>
                      </div>

                      {revOpen && (
                        <div className="rounded-xl bg-[#122354]/90 border border-rose-400/40 p-3 space-y-2">
                          <label className="block text-[11px] font-semibold text-rose-100">
                            Orientação constitucional / motivo da revisão:
                            <textarea
                              value={revisionNotes[appt.id] || ''}
                              onChange={(e) =>
                                setRevisionNotes((prev) => ({
                                  ...prev,
                                  [appt.id]: e.target.value,
                                }))
                              }
                              rows={2}
                              placeholder={`Ex.: ${monarchForms.majestyShort} solicita nova indicação ou esclarecimento formal...`}
                              className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0B192C] border border-[#D4AF37]/35 text-xs text-white"
                            />
                          </label>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setRevisionOpenId(null)}
                              className="px-3 py-1.5 rounded-lg border border-white/20 text-xs text-slate-200"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRequestRevision(appt)}
                              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                            >
                              Enviar Pedido de Revisão
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-200/90 bg-[#D4AF37]/10 border border-[#D4AF37]/30 rounded-xl px-3 py-2">
                      Aguardando assinatura e entrega dos selos {monarchForms.byMonarch} (
                      {monarchForms.majesty}).
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Histórico Recente de Despachos */}
      {processedDispatches.length > 0 && (
        <div className="rounded-2xl bg-[#0B192C]/90 border border-[#D4AF37]/35 p-4 space-y-2.5">
          <h4 className="font-display text-sm font-bold text-[#F5D77A] uppercase tracking-wider">
            Arquivo de Despachos Realizados ({processedDispatches.length})
          </h4>
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {processedDispatches.map((appt) => {
              const scopeMeta = getGovernmentScopeLabel(appt.scope);
              const statusMeta = getAppointmentStatusMeta(appt.status);
              return (
                <div
                  key={appt.id}
                  className="rounded-xl bg-[#182C61]/80 border border-[#D4AF37]/25 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white">
                      {appt.nomineeName} — {appt.ministryTitle}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {scopeMeta.short} · {formatConstitutionalInstrument(appt.instrumentType).label}{' '}
                      · {appt.gameDateLabel}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
