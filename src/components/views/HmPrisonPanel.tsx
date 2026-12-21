import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Lock, ShieldAlert, Unlock, UserX } from 'lucide-react';
import { getNation, getParty, isUnaffiliatedParty } from '../../data/ukData';
import type { Citizen, GameSnapshot } from '../../types/game';
import {
  formatDateTimePtBR,
  formatRemainingCountdown,
  getPrisonReasonText,
  isCitizenCurrentlyImprisoned,
} from '../../utils/moderation';
import { fsImprisonCitizen, fsReleaseCitizen } from '../../services/firestoreActions';
import { CitizenAvatar } from '../UkSymbols';
// Substitua esta imagem facilmente quando desejar alterar a foto oficial do prédio da penitenciária
import hmPrisonBanner from '../../assets/images/hm_prison_banner_1797890978917.jpg';

interface HmPrisonPanelProps {
  me: Citizen;
  citizens: Citizen[];
  canManagePrison: boolean;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

const DURATION_PRESETS: Array<{ label: string; amount: number; unit: 'hours' | 'days' }> = [
  { label: '6 horas', amount: 6, unit: 'hours' },
  { label: '12 horas', amount: 12, unit: 'hours' },
  { label: '1 dia', amount: 1, unit: 'days' },
  { label: '3 dias', amount: 3, unit: 'days' },
  { label: '7 dias', amount: 7, unit: 'days' },
];

export function HmPrisonPanel({
  me,
  citizens,
  canManagePrison,
  onSnapshot,
  onNotify,
}: HmPrisonPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [targetUid, setTargetUid] = useState('');
  const [reason, setReason] = useState('');
  const [durationAmount, setDurationAmount] = useState('1');
  const [durationUnit, setDurationUnit] = useState<'hours' | 'days'>('days');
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

  async function handleImprisonSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManagePrison) return;
    if (!targetUid) {
      onNotify('Selecione o jogador a ser detido.');
      return;
    }
    const amt = Math.max(1, Math.floor(Number(durationAmount) || 0));
    if (amt < 1) {
      onNotify('Defina uma duração válida para a detenção.');
      return;
    }
    setBusy(true);
    try {
      const next = await fsImprisonCitizen(targetUid, reason, amt, durationUnit);
      onSnapshot(next);
      setTargetUid('');
      setReason('');
      onNotify('Detenção executada na Penitenciária de Sua Majestade!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao executar prisão.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRelease(prisoner: Citizen) {
    if (!canManagePrison) return;
    setBusy(true);
    try {
      const next = await fsReleaseCitizen(prisoner.userId);
      onSnapshot(next);
      onNotify(`${prisoner.politicalName} foi solto(a) da Penitenciária de Sua Majestade.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao conceder soltura.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho Visual / Banner Substituível */}
      <div className="relative rounded-3xl overflow-hidden border border-[#d4af37]/40 bg-[#0b1120] shadow-xl">
        <img
          src={hmPrisonBanner}
          alt="Penitenciária de Sua Majestade"
          className="w-full h-44 sm:h-56 object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b1120] via-[#0b1120]/55 to-transparent" />
        <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
              <Lock className="w-3.5 h-3.5" />
              <span>Polícia Metropolitana · Sistema Penitenciário</span>
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
              Penitenciária de Sua Majestade
            </h3>
            <p className="text-xs text-slate-300 max-w-2xl">
              Registro público de detentos em custódia. Não há chat na prisão: durante o cumprimento da pena ficam bloqueadas votações, projetos de lei, discursos e publicações.
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-2xl bg-[#0b1120]/90 border border-[#d4af37]/45 text-center shrink-0">
            <div className="text-lg font-extrabold font-mono-num text-[#f5d77a] leading-none">
              {detainees.length}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300 mt-0.5">
              Detento(s)
            </div>
          </div>
        </div>
      </div>

      {/* Aviso se o próprio jogador está preso */}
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
              Sem chat na prisão. Votar, criar projetos de lei, discursar e fazer publicações permanecem bloqueados até o encerramento automático da pena.
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-black/40 border border-rose-400/40 text-right shrink-0">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Lista Pública de Detentos Atuais */}
        <div className={`${canManagePrison ? 'lg:col-span-7' : 'lg:col-span-12'} bg-[#0b1120] border border-[#d4af37]/30 rounded-2xl p-5 space-y-4`}>
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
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

          {detainees.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Lock className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-200">Nenhum detento sob custódia no momento</p>
              <p className="text-xs text-slate-400">
                Todas as celas da Penitenciária de Sua Majestade estão vazias.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {detainees.map((prisoner) => {
                const partyObj = getParty(prisoner.party);
                const unaffiliated = isUnaffiliatedParty(prisoner.party);
                const countdown = prisoner.presoAte
                  ? formatRemainingCountdown(prisoner.presoAte, nowMs)
                  : prisoner.prisonUntilDay
                  ? `Até o Dia ${prisoner.prisonUntilDay}`
                  : 'Prazo indeterminado';

                return (
                  <div
                    key={prisoner.userId}
                    className="p-4 rounded-2xl bg-[#111c36] border border-rose-500/35 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <CitizenAvatar
                          avatarUrl={prisoner.avatarUrl}
                          avatar={prisoner.avatar}
                          name={prisoner.politicalName}
                          partyColor={partyObj.color}
                          sizeClass="w-11 h-11"
                          textClass="text-lg"
                          roundedClass="rounded-xl"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-white truncate">
                              {prisoner.politicalName}
                            </span>
                            {unaffiliated ? (
                              <span className="px-2 py-0.5 rounded bg-slate-700 text-[10px] font-bold text-slate-200">
                                Sem partido
                              </span>
                            ) : (
                              <span
                                className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                style={{ backgroundColor: partyObj.color }}
                              >
                                {partyObj.shortName}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {getNation(prisoner.nation).name}
                            {prisoner.prisonOrderedBy ? ` · Ordem de: ${prisoner.prisonOrderedBy}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="px-3 py-1.5 rounded-xl bg-[#0b1120] border border-[#d4af37]/35 text-right shrink-0">
                        <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-[#d4af37]">
                          <Clock className="w-3 h-3" />
                          <span>Tempo restante</span>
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

                    <div className="p-2.5 rounded-xl bg-black/30 border border-white/10 text-xs text-slate-200">
                      <span className="font-bold text-rose-300">Motivo da prisão:</span>{' '}
                      {getPrisonReasonText(prisoner)}
                    </div>

                    {canManagePrison && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRelease(prisoner)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Soltar Agora</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Painel de Execução de Prisão (Autoridades / Administradora) */}
        {canManagePrison && (
          <form
            onSubmit={handleImprisonSubmit}
            className="lg:col-span-5 bg-[#0b1120] border border-[#d4af37]/35 rounded-2xl p-5 space-y-4 h-fit"
          >
            <div className="border-b border-white/10 pb-3">
              <h4 className="font-display text-lg font-bold text-[#f5d77a]">
                Expedir Ordem de Prisão
              </h4>
              <p className="text-xs text-slate-300 mt-0.5">
                Restrito à Polícia Metropolitana, Suprema Corte e Administradora.
              </p>
            </div>

            <label className="block space-y-1 text-xs">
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

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-slate-200">Motivo da Prisão</span>
              <textarea
                required
                rows={3}
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Descreva a infração, mandado judicial ou justificativa da detenção..."
                className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#111c36] text-white placeholder:text-slate-400"
              />
            </label>

            <div className="space-y-2 text-xs">
              <span className="font-bold text-slate-200 block">Duração da Pena</span>
              <div className="flex flex-wrap gap-1.5">
                {DURATION_PRESETS.map((preset) => {
                  const active =
                    Number(durationAmount) === preset.amount && durationUnit === preset.unit;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setDurationAmount(String(preset.amount));
                        setDurationUnit(preset.unit);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                        active
                          ? 'bg-[#d4af37] text-[#0b1120] border-[#f5d77a]'
                          : 'bg-[#111c36] text-slate-200 border-white/15 hover:border-[#d4af37]/50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <input
                  type="number"
                  min={1}
                  max={durationUnit === 'days' ? 365 : 8760}
                  value={durationAmount}
                  onChange={(e) => setDurationAmount(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-white/15 bg-[#111c36] text-white font-mono-num"
                />
                <select
                  value={durationUnit}
                  onChange={(e) => setDurationUnit(e.target.value as 'hours' | 'days')}
                  className="px-3 py-2 rounded-xl border border-white/15 bg-[#111c36] text-white"
                >
                  <option value="hours">Hora(s)</option>
                  <option value="days">Dia(s)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Lock className="w-4 h-4" />
              <span>Executar Prisão na Penitenciária</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
