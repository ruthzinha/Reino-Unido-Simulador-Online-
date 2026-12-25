import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  ShieldAlert,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { getParty } from '../../data/ukData';
import type { Citizen, GameSnapshot } from '../../types/game';
import {
  formatDateTimePtBR,
  formatRemainingCountdown,
  getSuspensionReasonText,
  isCitizenCurrentlySuspended,
  type BannedEmailRecord,
} from '../../utils/moderation';
import {
  fsBanCitizenPermanently,
  fsListBannedEmails,
  fsSuspendCitizen,
  fsUnsuspendCitizen,
} from '../../services/firestoreActions';
import { CitizenAvatar } from '../UkSymbols';

interface AccountModerationPanelProps {
  me: Citizen;
  citizens: Citizen[];
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

const SUSPENSION_PRESET_DAYS = [1, 3, 7, 15, 30];

export function AccountModerationPanel({
  me,
  citizens,
  onSnapshot,
  onNotify,
}: AccountModerationPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);

  // Suspensão Temporária
  const [suspendUid, setSuspendUid] = useState('');
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendDays, setSuspendDays] = useState('7');

  // Banimento Permanente (dupla confirmação)
  const [banUid, setBanUid] = useState('');
  const [banReason, setBanReason] = useState('');
  const [banStep, setBanStep] = useState<0 | 1 | 2>(0);
  const [banConfirmText, setBanConfirmText] = useState('');
  const [bannedEmails, setBannedEmails] = useState<BannedEmailRecord[]>([]);
  const [loadingBans, setLoadingBans] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function refreshBannedEmails() {
    setLoadingBans(true);
    try {
      const list = await fsListBannedEmails();
      setBannedEmails(list);
    } catch {
      // ignore read failures when disconnected
    } finally {
      setLoadingBans(false);
    }
  }

  useEffect(() => {
    void refreshBannedEmails();
  }, []);

  const manageableCitizens = useMemo(
    () =>
      citizens
        .filter((c) => !c.isRoyalty && c.userId !== me.userId)
        .sort((a, b) => a.politicalName.localeCompare(b.politicalName)),
    [citizens, me.userId]
  );

  const suspendedCitizens = useMemo(
    () =>
      manageableCitizens
        .filter((c) => isCitizenCurrentlySuspended(c, nowMs))
        .sort((a, b) => (a.suspensoAte || 0) - (b.suspensoAte || 0)),
    [manageableCitizens, nowMs]
  );

  const banTarget = useMemo(
    () => manageableCitizens.find((c) => c.userId === banUid) || null,
    [manageableCitizens, banUid]
  );

  async function handleSuspendSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!suspendUid) {
      onNotify('Selecione o jogador que deseja suspender.');
      return;
    }
    const daysNum = Math.max(1, Math.floor(Number(suspendDays) || 0));
    if (daysNum < 1) {
      onNotify('Informe a duração da suspensão em dias.');
      return;
    }
    setBusy(true);
    try {
      const next = await fsSuspendCitizen(suspendUid, suspendReason, daysNum);
      onSnapshot(next);
      setSuspendUid('');
      setSuspendReason('');
      onNotify(`Conta suspensa temporariamente por ${daysNum} dia(s).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao suspender conta.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUnsuspend(cit: Citizen) {
    setBusy(true);
    try {
      const next = await fsUnsuspendCitizen(cit.userId);
      onSnapshot(next);
      onNotify(`Suspensão removida! ${cit.politicalName} já pode acessar o jogo.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao remover suspensão.');
    } finally {
      setBusy(false);
    }
  }

  function openBanModal() {
    if (!banTarget) {
      onNotify('Selecione um jogador para banir.');
      return;
    }
    if (!banTarget.email) {
      onNotify('Este jogador não possui e-mail cadastrado para inclusão na lista de banimento.');
      return;
    }
    setBanConfirmText('');
    setBanStep(1);
  }

  async function handleConfirmBan() {
    if (!banTarget || banConfirmText.trim().toUpperCase() !== 'BANIR') return;
    setBusy(true);
    try {
      const next = await fsBanCitizenPermanently(banTarget.userId, banReason);
      onSnapshot(next);
      setBanStep(0);
      setBanUid('');
      setBanReason('');
      setBanConfirmText('');
      await refreshBannedEmails();
      onNotify(`Conta de ${banTarget.politicalName} banida permanentemente e e-mail bloqueado.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao banir conta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-[#121F46] border border-[#d4af37]/35 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#d4af37] text-xs font-bold uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4" />
            <span>Painel da Administradora · Moderação</span>
          </div>
          <h3 className="font-display text-xl font-bold text-white">Gestão de Contas</h3>
          <p className="text-xs text-slate-300">
            Aplique suspensões temporárias com prazo automático ou realize banimento permanente com bloqueio de e-mail na coleção <code className="font-mono-num text-[#f5d77a]">emails_banidos</code>.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-center">
            <div className="text-base font-extrabold font-mono-num text-amber-300 leading-none">
              {suspendedCitizens.length}
            </div>
            <div className="text-[10px] font-bold text-slate-300 mt-0.5">Suspenso(s)</div>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-400/40 text-center">
            <div className="text-base font-extrabold font-mono-num text-rose-300 leading-none">
              {bannedEmails.length}
            </div>
            <div className="text-[10px] font-bold text-slate-300 mt-0.5">Banido(s)</div>
          </div>
        </div>
      </div>

      {/* A) SUSPENSÃO TEMPORÁRIA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSuspendSubmit}
          className="lg:col-span-5 bg-[#121F46] border border-amber-400/35 rounded-2xl p-5 space-y-4 h-fit"
        >
          <div className="border-b border-white/10 pb-3">
            <h4 className="font-display text-lg font-bold text-amber-300 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span>A) Suspensão Temporária</span>
            </h4>
            <p className="text-xs text-slate-300 mt-0.5">
              Enquanto suspenso, o perfil fica oculto no Parlamento, listas e rankings e o acesso é bloqueado até a data de liberação.
            </p>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-bold text-slate-200">Selecionar Jogador</span>
            <select
              required
              value={suspendUid}
              onChange={(e) => setSuspendUid(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#111c36] text-white"
            >
              <option value="">Escolher jogador...</option>
              {manageableCitizens.map((c) => (
                <option key={c.userId} value={c.userId}>
                  {c.politicalName} {c.email ? `(${c.email})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-bold text-slate-200">Motivo da Suspensão</span>
            <textarea
              required
              rows={3}
              maxLength={300}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Descreva o motivo exibido ao jogador na tela de bloqueio..."
              className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#111c36] text-white placeholder:text-slate-400"
            />
          </label>

          <div className="space-y-2 text-xs">
            <span className="font-bold text-slate-200 block">Duração (em dias)</span>
            <div className="flex flex-wrap gap-1.5">
              {SUSPENSION_PRESET_DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSuspendDays(String(d))}
                  className={`px-3 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                    Number(suspendDays) === d
                      ? 'bg-[#d4af37] text-[#0b1120] border-[#f5d77a]'
                      : 'bg-[#111c36] text-slate-200 border-white/15 hover:border-[#d4af37]/50'
                  }`}
                >
                  {d} {d === 1 ? 'dia' : 'dias'}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={1}
              max={3650}
              required
              value={suspendDays}
              onChange={(e) => setSuspendDays(e.target.value)}
              placeholder="Número personalizado de dias"
              className="w-full px-3 py-2 rounded-xl border border-white/15 bg-[#111c36] text-white font-mono-num"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b1120] text-xs font-extrabold disabled:opacity-50"
          >
            Suspender Conta Temporariamente
          </button>
        </form>

        {/* Lista de Contas Suspensas Atualmente */}
        <div className="lg:col-span-7 bg-[#121F46] border border-[#d4af37]/30 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h4 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <UserX className="w-4 h-4 text-amber-300" />
              <span>Contas Suspensas Atualmente ({suspendedCitizens.length})</span>
            </h4>
          </div>

          {suspendedCitizens.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500/70 mx-auto" />
              <p className="text-sm font-bold text-slate-200">Nenhuma conta suspensa no momento</p>
              <p className="text-xs text-slate-400">Todos os jogadores cadastrados estão com acesso regular.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {suspendedCitizens.map((cit) => {
                const partyObj = getParty(cit.party);
                return (
                  <div
                    key={cit.userId}
                    className="p-4 rounded-2xl bg-[#111c36] border border-amber-400/35 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <CitizenAvatar
                          avatarUrl={cit.avatarUrl}
                          avatar={cit.avatar}
                          name={cit.politicalName}
                          partyColor={partyObj.color}
                          sizeClass="w-10 h-10"
                          textClass="text-base"
                          roundedClass="rounded-xl"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-white truncate">
                            {cit.politicalName}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {cit.email || 'Sem e-mail'} · {partyObj.shortName}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-extrabold font-mono-num text-amber-300">
                          {cit.suspensoAte
                            ? formatRemainingCountdown(cit.suspensoAte, nowMs)
                            : 'Prazo indeterminado'}
                        </div>
                        {cit.suspensoAte && (
                          <div className="text-[10px] text-slate-400 font-mono-num">
                            Até {formatDateTimePtBR(cit.suspensoAte)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#121F46]/50 border border-white/10 text-xs text-slate-200">
                      <span className="font-bold text-amber-300">Motivo:</span>{' '}
                      {getSuspensionReasonText(cit)}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUnsuspend(cit)}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Remover Suspensão</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* B) BANIMENTO PERMANENTE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-[#121F46] border border-rose-500/45 rounded-2xl p-5 space-y-4 h-fit">
          <div className="border-b border-white/10 pb-3">
            <h4 className="font-display text-lg font-bold text-rose-300 flex items-center gap-2">
              <Ban className="w-4 h-4" />
              <span>B) Banimento Permanente</span>
            </h4>
            <p className="text-xs text-slate-300 mt-0.5">
              Salva o e-mail na coleção <code className="font-mono-num text-rose-200">emails_banidos</code>, libera imediatamente todos os cargos/assentos ocupados e exclui permanentemente o personagem do banco de dados.
            </p>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-bold text-slate-200">Conta a Banir</span>
            <select
              value={banUid}
              onChange={(e) => setBanUid(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-rose-500/35 bg-[#111c36] text-white"
            >
              <option value="">Selecionar jogador...</option>
              {manageableCitizens.map((c) => (
                <option key={c.userId} value={c.userId}>
                  {c.politicalName} {c.email ? `(${c.email})` : '(Sem e-mail)'}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-bold text-slate-200">Motivo do Banimento</span>
            <textarea
              rows={3}
              maxLength={300}
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Informe a justificativa oficial do banimento permanente..."
              className="w-full px-3 py-2 rounded-xl border border-rose-500/35 bg-[#111c36] text-white placeholder:text-slate-400"
            />
          </label>

          <button
            type="button"
            disabled={busy || !banUid}
            onClick={openBanModal}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Ban className="w-4 h-4" />
            <span>Banir Conta</span>
          </button>
        </div>

        {/* Lista de E-mails Banidos Permanentemente */}
        <div className="lg:col-span-7 bg-[#121F46] border border-rose-500/30 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h4 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <span>E-mails Banidos Permanentemente ({bannedEmails.length})</span>
            </h4>
            <button
              type="button"
              onClick={() => void refreshBannedEmails()}
              disabled={loadingBans}
              className="text-xs font-bold text-[#f5d77a] hover:underline disabled:opacity-50"
            >
              {loadingBans ? 'Atualizando...' : 'Atualizar'}
            </button>
          </div>

          {bannedEmails.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Nenhum e-mail registrado na lista de banimento permanente.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {bannedEmails.map((entry) => (
                <div
                  key={entry.id}
                  className="p-3.5 rounded-xl bg-[#111c36] border border-rose-500/30 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-rose-200 font-mono-num">{entry.email}</span>
                    <span className="text-[10px] text-slate-400 font-mono-num">
                      {formatDateTimePtBR(entry.banidoEm)}
                    </span>
                  </div>
                  {entry.nomeAnterior && (
                    <div className="text-[11px] text-slate-300">
                      Personagem anterior: <strong>{entry.nomeAnterior}</strong>
                    </div>
                  )}
                  <div className="text-[11px] text-slate-400">
                    <strong>Motivo:</strong> {entry.motivo}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal de Confirmação Dupla de Banimento Permanente */}
      {banStep > 0 && banTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#0F1A3B]/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!busy) {
              setBanStep(0);
              setBanConfirmText('');
            }
          }}
        >
          <div
            className="max-w-md w-full rounded-3xl bg-[#121F46] border border-rose-500/60 p-6 space-y-4 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>
                  {banStep === 1
                    ? 'Confirmar Banimento (Etapa 1 de 2)'
                    : 'Confirmação Final Irreversível (Etapa 2 de 2)'}
                </span>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setBanStep(0);
                  setBanConfirmText('');
                }}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {banStep === 1 ? (
              <>
                <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs space-y-1.5 text-rose-100">
                  <p>
                    Você está prestes a <strong>banir permanentemente</strong> a conta de{' '}
                    <strong>{banTarget.politicalName}</strong>.
                  </p>
                  <p className="font-mono-num text-rose-200">E-mail: {banTarget.email}</p>
                  <p>
                    Todos os cargos e assentos serão liberados, o personagem será excluído e o e-mail ficará bloqueado para sempre em <code className="font-mono-num">emails_banidos</code>.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBanStep(0)}
                    className="flex-1 py-2.5 rounded-xl border border-white/15 text-xs font-bold text-slate-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => setBanStep(2)}
                    className="flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-xs font-extrabold"
                  >
                    Avançar para Etapa Final
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Esta ação <strong className="text-rose-300">não pode ser desfeita</strong>. Para confirmar o banimento definitivo de <strong>{banTarget.politicalName}</strong>, digite <strong className="font-mono-num text-rose-300">BANIR</strong> abaixo:
                </p>
                <input
                  type="text"
                  autoFocus
                  value={banConfirmText}
                  onChange={(e) => setBanConfirmText(e.target.value)}
                  placeholder="Digite BANIR para confirmar"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-rose-500/50 bg-[#111c36] text-white font-mono-num text-sm uppercase tracking-wider text-center"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setBanStep(1)}
                    className="flex-1 py-2.5 rounded-xl border border-white/15 text-xs font-bold text-slate-200"
                  >
                    Voltar
                  </button>
                  <button
                    type="button"
                    disabled={busy || banConfirmText.trim().toUpperCase() !== 'BANIR'}
                    onClick={handleConfirmBan}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold disabled:opacity-40"
                  >
                    {busy ? 'Banindo...' : 'Confirmar Banimento Permanente'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
