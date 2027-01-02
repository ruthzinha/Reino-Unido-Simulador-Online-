import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Crown,
  Handshake,
  Landmark,
  Send,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import type { Citizen, GameSnapshot, WorldState } from '../types/game';
import {
  declareGovernmentSupport,
  openCommonsNoConfidence,
  respondGovernmentFormationInvite,
  sendGovernmentFormationInvite,
  voteCommonsNoConfidence,
} from '../services/worldService';
import {
  COMMONS_ABSOLUTE_MAJORITY,
  formatSuccessionDuration,
  getPmSuccessionCooldownRemainingMs,
  hasCommonsSeat,
  isLordsOnlyMember,
} from '../utils/pmSuccession';
import { getPartyCodeOrLabel } from '../data/ukData';
import { getOfficeMandateInfo } from '../utils/mandates';

interface CommonsNoConfidencePanelProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  isRoyalAdmin: boolean;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

export function CommonsNoConfidencePanel({
  world,
  me,
  citizens,
  isRoyalAdmin,
  onSnapshot,
  onNotify,
}: CommonsNoConfidencePanelProps) {
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [showOpenForm, setShowOpenForm] = useState(false);
  const [inviteTargetId, setInviteTargetId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const myIsCommonsMp = hasCommonsSeat(world, me.userId);
  const myIsLordsOnly = isLordsOnlyMember(world, me.userId);
  const commonsSeats = world.commonsSeats || [];
  const motion = world.commonsNoConfidence || null;
  const formation = world.governmentFormation || null;
  const cooldownLeftMs = getPmSuccessionCooldownRemainingMs(world, nowMs);

  const canOpen =
    !isRoyalAdmin &&
    !me.isRoyalty &&
    myIsCommonsMp &&
    !world.parliamentDissolved &&
    Boolean(world.pmUserId) &&
    cooldownLeftMs === 0 &&
    motion?.status !== 'open' &&
    formation?.status !== 'open';

  const myVote = motion?.votes?.[me.userId];
  const pendingInvitesForMe = (formation?.invites || []).filter(
    (inv) => inv.toUserId === me.userId && inv.status === 'pending'
  );
  const inviteCandidates = commonsSeats.filter((s) => s.userId !== me.userId);
  const bidList = Object.values(formation?.bids || {}).sort(
    (a, b) => (b.supporterIds?.length || 0) - (a.supporterIds?.length || 0)
  );

  async function runAction(fn: () => Promise<GameSnapshot>, okMsg: string) {
    setBusy(true);
    try {
      const next = await fn();
      onSnapshot(next);
      onNotify(okMsg);
      setShowOpenForm(false);
      setReason('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao executar ação.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-sky-400/30 bg-gradient-to-br from-[#0f1d42] via-[#122354] to-[#182C61] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
            <Landmark className="w-3.5 h-3.5" />
            <span>Controle Parlamentar · Casa dos Comuns</span>
          </div>
          <h3 className="font-display text-base sm:text-lg font-bold text-white">
            Moção de Desconfiança contra o Governo
          </h3>
          <p className="text-xs text-slate-300 max-w-2xl">
            Qualquer um dos 7 deputados pode protocolar uma moção (24h). Com <strong>4 ou mais votos Sim</strong>, o
            Primeiro-Ministro e todos os Ministros perdem o cargo e abre-se uma janela de 48h para formar nova maioria
            (4/7). Se expirar, a Casa dos Comuns é dissolvida e uma Eleição Geral Extraordinária é convocada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[#F5D77A] text-[11px] font-bold font-mono-num inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Mandato: {getOfficeMandateInfo(world, 'commons', 'unionLegislativeDays').shortCountLabel}</span>
          </div>
          {cooldownLeftMs > 0 && (
            <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Cooldown de 7d: {formatSuccessionDuration(cooldownLeftMs)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Moção de Desconfiança ABERTA (24h) */}
      {motion?.status === 'open' && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-400/45 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-200 text-xs font-bold">
              <ShieldAlert className="w-4 h-4" />
              <span>Plenário em Votação: Queda do Governo {motion.targetPmName}</span>
            </div>
            <span className="text-[11px] font-mono-num text-rose-200 bg-rose-500/20 px-2.5 py-1 rounded-lg">
              Encerra em {formatSuccessionDuration(motion.endsAt - nowMs)}
            </span>
          </div>
          {motion.reason && (
            <p className="text-xs text-slate-200 italic">“{motion.reason}”</p>
          )}
          <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-3">
            <span>Protocolada por: <strong className="text-white">{motion.openedByName}</strong></span>
            <span>·</span>
            <span>
              Placar: <strong className="text-emerald-300">{motion.yesCount} Sim</strong> /{' '}
              <strong className="text-rose-300">{motion.noCount} Não</strong>
            </span>
            <span>·</span>
            <span>Maioria absoluta: <strong className="text-amber-300">{COMMONS_ABSOLUTE_MAJORITY} / 7 votos Sim</strong></span>
          </div>

          {!isRoyalAdmin && myIsCommonsMp ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => voteCommonsNoConfidence(true),
                    'Voto "Sim" registrado na Moção de Desconfiança!'
                  )
                }
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 ${
                  myVote === 'yes'
                    ? 'bg-rose-600 text-white ring-2 ring-rose-300'
                    : 'bg-rose-600/80 hover:bg-rose-600 text-white'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Votar Sim (Derrubar Governo)</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => voteCommonsNoConfidence(false),
                    'Voto "Não" registrado na Moção de Desconfiança!'
                  )
                }
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 ${
                  myVote === 'no'
                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-300'
                    : 'bg-emerald-600/80 hover:bg-emerald-600 text-white'
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Votar Não (Manter Governo)</span>
              </button>
              {myVote && (
                <span className="text-[11px] text-slate-300">
                  Seu voto: <strong>{myVote === 'yes' ? 'Sim' : 'Não'}</strong>
                </span>
              )}
            </div>
          ) : (
            <div className="text-[11px] text-slate-300">
              Apenas os 7 deputados com assento na Câmara dos Comuns votam nesta moção.
            </div>
          )}
        </div>
      )}

      {/* Janela de Formação de Governo ABERTA (48h) */}
      {formation?.status === 'open' && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/50 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-200 text-xs font-bold">
              <Handshake className="w-4 h-4" />
              <span>Janela de Formação de Novo Governo (Meta: 4 de 7 Deputados)</span>
            </div>
            <span className="text-[11px] font-mono-num text-amber-200 bg-amber-500/20 px-2.5 py-1 rounded-lg">
              Prazo: {formatSuccessionDuration(formation.deadlineAt - nowMs)}
            </span>
          </div>

          <p className="text-xs text-slate-200">
            O gabinete anterior caiu. Qualquer deputado da Casa dos Comuns pode enviar convites de coalizão ou declarar
            apoio formal. O primeiro líder a reunir <strong>{formation.majorityNeeded} apoios</strong> assume imediatamente
            como Primeiro-Ministro em 10 Downing Street. Se o prazo de 48h expirar, a Câmara será dissolvida e haverá
            Eleição Geral Extraordinária.
          </p>

          {/* Convites pendentes para mim */}
          {pendingInvitesForMe.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                Convites de Coalizão Recebidos
              </div>
              {pendingInvitesForMe.map((inv) => (
                <div
                  key={inv.id}
                  className="p-3 rounded-xl bg-[#0b1430] border border-amber-400/40 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="text-xs text-white">
                    <strong>{inv.fromName}</strong> ({getPartyCodeOrLabel(inv.fromParty)}) convidou você para apoiar a nova maioria.
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          () => respondGovernmentFormationInvite(inv.id, true),
                          `Você apoiou formalmente ${inv.fromName}!`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
                    >
                      Aceitar Apoio
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          () => respondGovernmentFormationInvite(inv.id, false),
                          `Convite de ${inv.fromName} recusado.`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-400/40 text-rose-200 text-[11px] font-bold"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Enviar convite de coalizão */}
          {!isRoyalAdmin && myIsCommonsMp && !myIsLordsOnly && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={inviteTargetId}
                onChange={(e) => setInviteTargetId(e.target.value)}
                className="flex-1 min-w-[200px] rounded-xl bg-[#0b1430] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="">Selecionar deputado(a) para convite de coalizão...</option>
                {inviteCandidates.map((s) => (
                  <option key={s.userId} value={s.userId}>
                    {s.nome} ({getPartyCodeOrLabel(s.party)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !inviteTargetId}
                onClick={() =>
                  runAction(
                    () => sendGovernmentFormationInvite(inviteTargetId),
                    'Convite de coalizão enviado ao deputado!'
                  ).then(() => setInviteTargetId(''))
                }
                className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e5c453] text-[#071124] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar Convite</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => declareGovernmentSupport(me.userId),
                    'Seu bloco de formação de governo foi iniciado!'
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold"
              >
                Iniciar Meu Bloco
              </button>
            </div>
          )}

          {/* Blocos em disputa */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Blocos & Apoios Formais</span>
            </div>
            {bidList.length === 0 ? (
              <div className="text-xs text-slate-300">
                Nenhum deputado iniciou um bloco ainda. Envie um convite ou clique em &ldquo;Iniciar Meu Bloco&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {bidList.map((bid) => {
                  const supCount = bid.supporterIds?.length || 0;
                  const iSupport = (bid.supporterIds || []).includes(me.userId);
                  return (
                    <div
                      key={bid.leaderUserId}
                      className={`p-3 rounded-xl border space-y-2 ${
                        iSupport
                          ? 'bg-emerald-500/15 border-emerald-400/50'
                          : 'bg-[#0b1430]/80 border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{bid.leaderName}</div>
                          <div className="text-[10px] text-slate-300">{getPartyCodeOrLabel(bid.leaderParty)}</div>
                        </div>
                        <span className="font-mono-num text-xs font-bold text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-lg">
                          {supCount}/{formation.majorityNeeded}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-300">
                        Apoiadores:{' '}
                        {(bid.supporterIds || [])
                          .map((uid) => {
                            const c = citizens.find((x) => x.userId === uid);
                            const s = commonsSeats.find((x) => x.userId === uid);
                            return c?.politicalName || s?.nome || 'MP';
                          })
                          .join(', ')}
                      </div>
                      {!isRoyalAdmin && myIsCommonsMp && !iSupport && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              () => declareGovernmentSupport(bid.leaderUserId),
                              `Você declarou apoio formal a ${bid.leaderName}!`
                            )
                          }
                          className="w-full px-3 py-1.5 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-[11px] font-bold"
                        >
                          Declarar Apoio Formal
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dissolução automática por expiração das 48h */}
      {formation?.status === 'dissolved' && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/45 text-xs text-rose-100 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <div>
            <strong>Câmara dos Comuns dissolvida automaticamente:</strong> o prazo de 48h expirou sem nova maioria
            (4/7). Uma <strong>Eleição Geral Extraordinária</strong> foi convocada no calendário eleitoral (horário de Brasília).
          </div>
        </div>
      )}

      {/* Estado e Ações quando não há moção nem janela de formação aberta */}
      {motion?.status !== 'open' && formation?.status !== 'open' && (
        <div className="pt-2 border-t border-white/10 space-y-2.5">
          {!world.pmUserId && (
            <div className="p-3 rounded-xl bg-[#182C61]/85 border border-blue-400/20 text-xs text-slate-300">
              Não há Primeiro-Ministro ativo no momento (cargo vago). Moções de desconfiança contra o Governo só podem ser abertas quando há um Primeiro-Ministro empossado.
            </div>
          )}

          {world.parliamentDissolved && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200">
              A Câmara dos Comuns está dissolvida. Uma Eleição Geral Extraordinária foi convocada.
            </div>
          )}

          {Boolean(world.pmUserId) && !world.parliamentDissolved && cooldownLeftMs > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200">
              Trava de segurança ativa: É necessário aguardar o período de resfriamento de 7 dias após uma votação para protocolar uma nova moção (restando {formatSuccessionDuration(cooldownLeftMs)}).
            </div>
          )}

          {Boolean(world.pmUserId) && !world.parliamentDissolved && cooldownLeftMs === 0 && !myIsCommonsMp && !isRoyalAdmin && (
            <div className="p-3 rounded-xl bg-[#182C61]/85 border border-blue-400/20 text-xs text-slate-300">
              Apenas os <strong>7 deputados (MPs) eleitos</strong> com assento na Câmara dos Comuns têm a prerrogativa constitucional de protocolar e votar moções de desconfiança contra o Governo.
            </div>
          )}

          {canOpen && !showOpenForm && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-300">
                Governo atual: <strong className="text-white">{world.pmName}</strong>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowOpenForm(true)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-400/50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Protocolar Moção de Desconfiança (24h)</span>
              </button>
            </div>
          )}
        </div>
      )}

      {canOpen && showOpenForm && (
        <div className="p-4 rounded-xl bg-black/25 border border-rose-400/35 space-y-3">
          <div className="text-xs font-bold text-rose-200">
            Protocolar Moção de Desconfiança contra o Governo {world.pmName} (24h)
          </div>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={320}
            rows={2}
            placeholder="Justificativa parlamentar opcional..."
            className="w-full rounded-xl bg-[#0b1430] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => openCommonsNoConfidence(reason),
                  'Moção de Desconfiança protocolada nos Comuns! Votação aberta por 24h.'
                )
              }
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
            >
              Protocolar & Abrir Votação (24h)
            </button>
            <button
              type="button"
              onClick={() => {
                setShowOpenForm(false);
                setReason('');
              }}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {formation?.status === 'formed' && formation.winnerName && (
        <div className="text-[11px] text-emerald-200 border-t border-white/10 pt-3 flex items-center gap-1.5">
          <Crown className="w-3.5 h-3.5 text-amber-300" />
          <span>Último governo formado nos Comuns: <strong>{formation.winnerName}</strong></span>
        </div>
      )}
      {motion && motion.status !== 'open' && !formation?.status && (
        <div className="text-[11px] text-slate-300 border-t border-white/10 pt-3">
          Última moção parlamentar:{' '}
          <strong className={motion.status === 'approved' ? 'text-rose-300' : 'text-emerald-300'}>
            {motion.status === 'approved' ? 'Aprovada' : 'Rejeitada'}
          </strong>{' '}
          ({motion.yesCount} Sim / {motion.noCount} Não) contra {motion.targetPmName}.
        </div>
      )}
    </div>
  );
}
