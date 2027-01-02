import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Lock, ShieldAlert, Unlock, UserX, X } from 'lucide-react';
import { getNation, getParty, isUnaffiliatedParty } from '../../data/ukData';
import type { Citizen, GameSnapshot } from '../../types/game';
import {
  formatDateTimePtBR,
  formatRemainingCountdown,
  getPrisonReasonText,
  isCitizenCurrentlyImprisoned,
} from '../../utils/moderation';
import { imprisonCitizen, releaseCitizen } from '../../services/worldService';
import { CitizenAvatar, InstitutionBanner } from '../UkSymbols';
// Substitua esta imagem facilmente quando desejar alterar a foto oficial do prédio da penitenciária
import hmPrisonBanner from '../../assets/images/hm_prison_banner_1797890978917.jpg';

interface HmPrisonPanelProps {
  me: Citizen;
  citizens: Citizen[];
  canManagePrison: boolean;
  sessionToken?: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

const DURATION_PRESETS: Array<{ label: string; amount: number; unit: 'hours' | 'days' }> = [
  { label: '6h', amount: 6, unit: 'hours' },
  { label: '12h', amount: 12, unit: 'hours' },
  { label: '1 dia', amount: 1, unit: 'days' },
  { label: '3 dias', amount: 3, unit: 'days' },
  { label: '7 dias', amount: 7, unit: 'days' },
];

export function HmPrisonPanel({
  me,
  citizens,
  canManagePrison,
  sessionToken,
  onSnapshot,
  onNotify,
}: HmPrisonPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeModal, setActiveModal] = useState<'imprison' | 'release' | null>(null);

  // Formulário do modal de Ordem de Prisão
  const [targetUid, setTargetUid] = useState('');
  const [reason, setReason] = useState('');
  const [customDurationMode, setCustomDurationMode] = useState(false);
  const [durationAmount, setDurationAmount] = useState('1');
  const [durationUnit, setDurationUnit] = useState<'hours' | 'days'>('days');

  // Formulário do modal de Alvará de Soltura
  const [releaseTargetUid, setReleaseTargetUid] = useState('');
  const [releaseNote, setReleaseNote] = useState('');

  const [busy, setBusy] = useState(false);

  // Atualiza cronômetros de soltura a cada segundo
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const detainees = useMemo(
    () =>
      citizens
        .filter((c) => isCitizenCurrentlyImprisoned(c, nowMs))
        .sort((a, b) => (a.presoAte || 0) - (b.presoAte || 0)),
    [citizens, nowMs]
  );

  const eligibleTargets = useMemo(
    () =>
      citizens
        .filter((c) => !c.isRoyalty && c.userId !== me.userId && !isCitizenCurrentlyImprisoned(c, nowMs))
        .sort((a, b) => a.politicalName.localeCompare(b.politicalName)),
    [citizens, me.userId, nowMs]
  );

  const selectedReleasePrisoner = useMemo(
    () => detainees.find((d) => d.userId === releaseTargetUid) || null,
    [detainees, releaseTargetUid]
  );

  function openImprisonModal() {
    if (!canManagePrison) return;
    setActiveModal('imprison');
  }

  function openReleaseModal() {
    if (!canManagePrison) return;
    setReleaseTargetUid((prev) =>
      detainees.some((d) => d.userId === prev) ? prev : detainees[0]?.userId || ''
    );
    setReleaseNote('');
    setActiveModal('release');
  }

  async function handleImprisonSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManagePrison) return;
    if (!targetUid) {
      onNotify('Selecione o jogador a ser detido.');
      return;
    }
    const amt = Math.floor(Number(durationAmount) || 0);
    if (amt < 1) {
      onNotify('Defina uma duração válida para a pena.');
      return;
    }
    setBusy(true);
    try {
      const next = await imprisonCitizen(targetUid, reason, amt, durationUnit, sessionToken);
      onSnapshot(next);
      setTargetUid('');
      setReason('');
      setCustomDurationMode(false);
      setDurationAmount('1');
      setDurationUnit('days');
      setActiveModal(null);
      onNotify('Ordem de prisão cumprida na Penitenciária de Sua Majestade!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao executar ordem de prisão.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReleaseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManagePrison) return;
    if (!releaseTargetUid) {
      onNotify('Selecione o detento para expedir o Alvará de Soltura.');
      return;
    }
    const prisoner = detainees.find((d) => d.userId === releaseTargetUid);
    if (!prisoner) {
      onNotify('Detento não encontrado sob custódia.');
      return;
    }
    setBusy(true);
    try {
      const next = await releaseCitizen(prisoner.userId, releaseNote, sessionToken);
      onSnapshot(next);
      setReleaseTargetUid('');
      setReleaseNote('');
      setActiveModal(null);
      onNotify(`Alvará de Soltura cumprido: ${prisoner.politicalName} foi liberado(a).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao expedir alvará de soltura.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Banner Principal (limpo, sem cortes no topo e sem excesso de texto) */}
      <InstitutionBanner
        src={hmPrisonBanner}
        alt="Penitenciária de Sua Majestade"
        subtitle="SISTEMA PRISIONAL · EXECUÇÃO PENAL"
        title="Penitenciária de Sua Majestade"
        heightClass="min-h-[13rem] sm:min-h-[15.5rem]"
      />

      {/* Barra de Ações Rápidas (exclusiva para Polícia Metropolitana, Suprema Corte e Administração) */}
      {canManagePrison && (
        <div className="grid grid-cols-2 gap-2.5 items-stretch">
          <button
            type="button"
            onClick={openImprisonModal}
            className={`relative h-full min-h-[96px] flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-2xl border text-center transition-all ${
              activeModal === 'imprison'
                ? 'bg-[#182C61]/85 border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]'
                : 'bg-[#182C61]/85 border-[#1e3560] hover:bg-[#1E3779]/80 hover:border-rose-400/60'
            }`}
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-rose-500/15">
              <Lock className="w-4 h-4 text-rose-300" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold leading-tight text-slate-100">
              Expedir Ordem de Prisão
            </span>
          </button>

          <button
            type="button"
            onClick={openReleaseModal}
            className={`relative h-full min-h-[96px] flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-2xl border text-center transition-all ${
              activeModal === 'release'
                ? 'bg-[#182C61]/85 border-[#d4af37] shadow-[0_0_0_1px_rgba(212,175,55,0.45)]'
                : 'bg-[#182C61]/85 border-[#1e3560] hover:bg-[#1E3779]/80 hover:border-emerald-400/60'
            }`}
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-emerald-500/15">
              <Unlock className="w-4 h-4 text-emerald-300" />
            </div>
            <span className="text-[11px] sm:text-xs font-bold leading-tight text-slate-100">
              Alvará de Soltura
            </span>
          </button>
        </div>
      )}

      {/* Aviso pessoal se o jogador logado estiver cumprindo pena */}
      {isCitizenCurrentlyImprisoned(me, nowMs) && (
        <div className="p-4 sm:p-5 rounded-2xl bg-rose-950/50 border border-rose-500/60 text-rose-100 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-bold text-sm text-rose-200">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Você está detido(a) na Penitenciária de Sua Majestade</span>
            </div>
            <p className="text-xs text-rose-100/90">
              <strong>Motivo:</strong> {getPrisonReasonText(me)}
            </p>
            <p className="text-[11px] text-rose-200/80">
              Durante o cumprimento da pena ficam bloqueadas votações, projetos de lei, discursos, publicações e chats até a liberação automática ou Alvará de Soltura.
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[#122354]/60 border border-rose-400/40 text-right shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-rose-300 font-bold">
              Tempo restante
            </div>
            <div className="font-mono-num text-base font-extrabold text-white">
              {formatRemainingCountdown(me.presoAte, nowMs)}
            </div>
            {me.presoAte && (
              <div className="text-[10px] text-rose-200/75 font-mono-num">
                Soltura: {formatDateTimePtBR(me.presoAte)}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lista Pública de Detentos Atuais */}
      <div className="bg-[#122354] border border-[#d4af37]/30 rounded-2xl p-5 space-y-4">
        <div className="space-y-1.5 border-b border-white/10 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserX className="w-5 h-5 text-[#d4af37]" />
              <h4 className="font-display text-lg font-bold text-white">
                Detentos Atuais ({detainees.length})
              </h4>
            </div>
            <span className="text-[11px] text-slate-400">
              Liberação automática ao fim do prazo
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Não há chat na prisão: durante o cumprimento da pena ficam bloqueadas votações, projetos de lei, discursos e publicações.
          </p>
        </div>

        {detainees.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <Lock className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-200">Nenhum detento sob custódia no momento</p>
            <p className="text-xs text-slate-400">
              Todas as celas da Penitenciária de Sua Majestade estão vazias.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {detainees.map((prisoner) => {
              const partyObj = getParty(prisoner.party);
              const unaffiliated = isUnaffiliatedParty(prisoner.party);
              const countdown = prisoner.presoAte
                ? formatRemainingCountdown(prisoner.presoAte, nowMs)
                : prisoner.prisonUntilDay
                ? `Até o Dia ${prisoner.prisonUntilDay}`
                : 'Prazo indeterminado';
              const authorityText =
                (prisoner.prisonOrderedBy || '').trim() || 'Polícia Metropolitana / Suprema Corte';

              return (
                <div
                  key={prisoner.userId}
                  className="p-4 rounded-2xl bg-[#111c36] border border-rose-500/35 space-y-3 flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {/* Avatar do detento com sobreposição visual de grades metálicas verticais */}
                      <div
                        className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden shrink-0 border-2 border-slate-500/80 bg-[#122354] shadow-inner"
                        aria-label={`Detento ${prisoner.politicalName} atrás das grades`}
                      >
                        <div className="w-full h-full brightness-90 contrast-105">
                          <CitizenAvatar
                            avatarUrl={prisoner.avatarUrl}
                            avatar={prisoner.avatar}
                            name={prisoner.politicalName}
                            partyColor={partyObj.color}
                            sizeClass="w-full h-full"
                            textClass="text-xl"
                            roundedClass="rounded-none"
                          />
                        </div>
                        {/* Overlay de grades metálicas da cela */}
                        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_12px_rgba(0,0,0,0.75)]">
                          <div className="absolute inset-x-0 top-1.5 h-[2px] bg-gradient-to-r from-slate-600 via-slate-300/90 to-slate-700 opacity-85" />
                          <div className="absolute inset-x-0 bottom-1.5 h-[2px] bg-gradient-to-r from-slate-700 via-slate-300/80 to-slate-700 opacity-85" />
                          <div className="h-full w-full flex justify-evenly items-stretch px-1">
                            {[0, 1, 2, 3, 4].map((bar) => (
                              <span
                                key={bar}
                                className="w-[3px] h-full bg-gradient-to-r from-slate-700 via-slate-200/90 to-slate-800 shadow-[1px_0_3px_rgba(0,0,0,0.9)]"
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-sm sm:text-base text-white truncate">
                          {prisoner.politicalName}
                        </div>
                        <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-1.5">
                          <span>{unaffiliated ? 'Sem partido' : partyObj.shortName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{getNation(prisoner.nation).name}</span>
                        </div>
                        <div className="text-[11px] text-[#d4af37]/95 truncate">
                          Autoridade: <span className="font-semibold text-slate-200">{authorityText}</span>
                        </div>
                      </div>
                    </div>

                    <div className="px-2.5 py-1.5 rounded-xl bg-[#122354] border border-[#d4af37]/35 text-right shrink-0">
                      <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-[#d4af37]">
                        <Clock className="w-3 h-3" />
                        <span>Restante</span>
                      </div>
                      <div className="font-mono-num text-xs font-extrabold text-white">
                        {countdown}
                      </div>
                      {prisoner.presoAte && (
                        <div className="text-[10px] text-slate-400 font-mono-num">
                          {formatDateTimePtBR(prisoner.presoAte)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[#122354]/50 border border-white/10 text-xs text-slate-200 leading-relaxed">
                    <span className="font-bold text-rose-300">Motivo da detenção:</span>{' '}
                    {getPrisonReasonText(prisoner)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal 1: Expedir Ordem de Prisão */}
      {canManagePrison && activeModal === 'imprison' && (
        <div
          className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !busy && setActiveModal(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#122354] border border-[#d4af37]/45 p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h4 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-rose-400" />
                  <span>Expedir Ordem de Prisão</span>
                </h4>
                <p className="text-xs text-slate-300 mt-0.5">
                  Exclusivo para Polícia Metropolitana, Suprema Corte e Administração.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300"
                aria-label="Fechar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleImprisonSubmit} className="space-y-4">
              <label className="block space-y-1.5 text-xs">
                <span className="font-bold text-slate-200">Jogador</span>
                <select
                  required
                  value={targetUid}
                  onChange={(e) => setTargetUid(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#111c36] text-white"
                >
                  <option value="">Selecionar jogador...</option>
                  {eligibleTargets.map((cit) => (
                    <option key={cit.userId} value={cit.userId}>
                      {cit.politicalName} ({getParty(cit.party).shortName})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-bold text-slate-200">Motivo da Detenção</span>
                <textarea
                  required
                  rows={3}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Descreva a infração, mandado judicial ou justificativa da prisão..."
                  className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#111c36] text-white placeholder:text-slate-400"
                />
              </label>

              <div className="space-y-2 text-xs">
                <span className="font-bold text-slate-200 block">Duração da Pena</span>
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_PRESETS.map((preset) => {
                    const active =
                      !customDurationMode &&
                      Number(durationAmount) === preset.amount &&
                      durationUnit === preset.unit;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setCustomDurationMode(false);
                          setDurationAmount(String(preset.amount));
                          setDurationUnit(preset.unit);
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                          active
                            ? 'bg-[#d4af37] text-[#0b1120] border-[#f5d77a]'
                            : 'bg-[#111c36] text-slate-200 border-white/15 hover:border-[#d4af37]/50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setCustomDurationMode(true)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                      customDurationMode
                        ? 'bg-[#d4af37] text-[#0b1120] border-[#f5d77a]'
                        : 'bg-[#111c36] text-slate-200 border-white/15 hover:border-[#d4af37]/50'
                    }`}
                  >
                    Personalizado
                  </button>
                </div>

                {customDurationMode && (
                  <div className="grid grid-cols-2 gap-2 pt-1.5">
                    <input
                      type="number"
                      min={1}
                      max={durationUnit === 'days' ? 365 : 8760}
                      value={durationAmount}
                      onChange={(e) => setDurationAmount(e.target.value)}
                      className="px-3 py-2.5 rounded-xl border border-white/15 bg-[#111c36] text-white font-mono-num"
                    />
                    <select
                      value={durationUnit}
                      onChange={(e) => setDurationUnit(e.target.value as 'hours' | 'days')}
                      className="px-3 py-2.5 rounded-xl border border-white/15 bg-[#111c36] text-white"
                    >
                      <option value="hours">Hora(s)</option>
                      <option value="days">Dia(s)</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-extrabold flex items-center gap-2 disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{busy ? 'Executando...' : 'Executar Ordem de Prisão'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Alvará de Soltura */}
      {canManagePrison && activeModal === 'release' && (
        <div
          className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !busy && setActiveModal(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#122354] border border-[#d4af37]/45 p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h4 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Unlock className="w-4 h-4 text-emerald-400" />
                  <span>Alvará de Soltura</span>
                </h4>
                <p className="text-xs text-slate-300 mt-0.5">
                  Encerra antecipadamente a pena de um detento ativo (ex: cumprimento de Habeas Corpus).
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300"
                aria-label="Fechar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detainees.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <Unlock className="w-8 h-8 text-slate-500 mx-auto" />
                <p className="text-sm font-bold text-slate-200">
                  Não há detentos ativos para liberação no momento.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
                >
                  Fechar
                </button>
              </div>
            ) : (
              <form onSubmit={handleReleaseSubmit} className="space-y-4">
                <label className="block space-y-1.5 text-xs">
                  <span className="font-bold text-slate-200">Detento Ativo</span>
                  <select
                    required
                    value={releaseTargetUid}
                    onChange={(e) => setReleaseTargetUid(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#111c36] text-white"
                  >
                    <option value="">Selecionar detento...</option>
                    {detainees.map((prisoner) => (
                      <option key={prisoner.userId} value={prisoner.userId}>
                        {prisoner.politicalName} ·{' '}
                        {prisoner.presoAte
                          ? `Restam ${formatRemainingCountdown(prisoner.presoAte, nowMs)}`
                          : 'Detido'}
                      </option>
                    ))}
                  </select>
                </label>

                {selectedReleasePrisoner && (
                  <div className="p-3 rounded-xl bg-[#111c36] border border-white/10 text-xs space-y-1">
                    <div className="text-slate-300">
                      <span className="font-bold text-white">Motivo atual:</span>{' '}
                      {getPrisonReasonText(selectedReleasePrisoner)}
                    </div>
                    <div className="text-slate-400">
                      Autoridade: {selectedReleasePrisoner.prisonOrderedBy || 'Polícia Metropolitana / Justiça'}
                    </div>
                  </div>
                )}

                <label className="block space-y-1.5 text-xs">
                  <span className="font-bold text-slate-200">Justificativa do Alvará (opcional)</span>
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={releaseNote}
                    onChange={(e) => setReleaseNote(e.target.value)}
                    placeholder="Ex: Cumprimento de Habeas Corpus concedido pela Suprema Corte..."
                    className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#111c36] text-white placeholder:text-slate-400"
                  />
                </label>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-2 disabled:opacity-50"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>{busy ? 'Liberando...' : 'Expedir Alvará de Soltura'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
