import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  ShieldAlert,
  UserCheck,
  Vote,
  XCircle,
} from 'lucide-react';
import type { Citizen, GameSnapshot, PartyRecord, WorldState } from '../types/game';
import {
  candidatePartyLeadership,
  finalizePartyLeadershipElection,
  openPartyRebellion,
  votePartyLeadership,
  votePartyRebellion,
} from '../services/worldService';
import {
  formatSuccessionDuration,
  getPartyCommonsSeats,
  getPmSuccessionCooldownRemainingMs,
  hasCommonsSeat,
  isLordsOnlyMember,
  isRulingMajorityParty,
} from '../utils/pmSuccession';

interface PartyRebellionPanelProps {
  partyCode: string;
  partyName: string;
  partyRec: PartyRecord;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

export function PartyRebellionPanel({
  partyCode,
  partyName,
  partyRec,
  world,
  me,
  citizens,
  onSnapshot,
  onNotify,
}: PartyRebellionPanelProps) {
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [showOpenForm, setShowOpenForm] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const normCode = partyCode.trim().toUpperCase();
  const isRuling = isRulingMajorityParty(world, normCode, citizens);
  const motion = partyRec.rebellionMotion || null;
  const leadershipEl = partyRec.leadershipElection || null;

  // Exibe se for o partido governista OU houver moção/eleição de liderança ativa/recente
  if (!isRuling && !motion && !leadershipEl) return null;

  const myIsCommonsMp = hasCommonsSeat(world, me.userId);
  const myIsLordsOnly = isLordsOnlyMember(world, me.userId);
  const partySeats = getPartyCommonsSeats(world, normCode);
  const cooldownLeftMs = getPmSuccessionCooldownRemainingMs(world, nowMs);
  const hasActivePmInParty = Boolean(
    world.pmUserId &&
      ((partySeats.some((s) => s.userId === world.pmUserId)) ||
        citizens.some(
          (c) =>
            c.userId === world.pmUserId &&
            (c.party || '').trim().toUpperCase() === normCode
        ))
  );

  const canOpen =
    !me.isRoyalty &&
    myIsCommonsMp &&
    isRuling &&
    hasActivePmInParty &&
    cooldownLeftMs === 0 &&
    motion?.status !== 'open' &&
    leadershipEl?.status !== 'open';

  const myRebellionVote = motion?.votes?.[me.userId];
  const isEligibleRebellionVoter = Boolean(
    motion?.status === 'open' &&
      myIsCommonsMp &&
      motion.eligibleMpIds.includes(me.userId)
  );
  const majorityRequired = motion
    ? Math.floor(Math.max(motion.eligibleMpIds.length, 1) / 2) + 1
    : Math.floor(Math.max(partySeats.length, 1) / 2) + 1;

  const myLeadershipVote = leadershipEl?.votes?.[me.userId];
  const alreadyCandidate = Boolean(
    leadershipEl?.candidates.some((c) => c.userId === me.userId)
  );
  const canCandidate = Boolean(
    leadershipEl?.status === 'open' &&
      !me.isRoyalty &&
      myIsCommonsMp &&
      !myIsLordsOnly &&
      !alreadyCandidate
  );
  const canFinalizeLeadership = Boolean(
    leadershipEl?.status === 'open' &&
      (nowMs >= leadershipEl.endsAt || me.isRoyalty)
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
    <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#1b1530] via-[#122354] to-[#182C61] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Flame className="w-3.5 h-3.5" />
            <span>Sucessão Interna · Partido Governista</span>
          </div>
          <h3 className="font-display text-base sm:text-lg font-bold text-white">
            Moção de Desconfiança Interna & Liderança ({normCode})
          </h3>
          <p className="text-xs text-slate-300 max-w-2xl">
            Deputados de <strong>{partyName}</strong> na Câmara dos Comuns ({partySeats.length} cadeira(s)) podem
            desafiar o Líder / Primeiro-Ministro. Aprovada por mais de 50% da bancada, abre-se uma Eleição Interna
            de Liderança de 24h com transição automática de poderes e 10 Downing Street.
          </p>
        </div>

        {cooldownLeftMs > 0 && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Cooldown de 7d: {formatSuccessionDuration(cooldownLeftMs)}</span>
          </div>
        )}
      </div>

      {/* Rebelião Interna ABERTA (24h) */}
      {motion?.status === 'open' && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-400/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-200 text-xs font-bold">
              <ShieldAlert className="w-4 h-4" />
              <span>Votação Aberta contra {motion.targetPmName}</span>
            </div>
            <span className="text-[11px] font-mono-num text-rose-200 bg-rose-500/20 px-2.5 py-1 rounded-lg">
              Encerra em {formatSuccessionDuration(motion.endsAt - nowMs)}
            </span>
          </div>
          {motion.reason && (
            <p className="text-xs text-slate-200 italic">“{motion.reason}”</p>
          )}
          <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-3">
            <span>Aberta por: <strong className="text-white">{motion.openedByName}</strong></span>
            <span>·</span>
            <span>
              Placar: <strong className="text-emerald-300">{motion.yesCount} Sim</strong> /{' '}
              <strong className="text-rose-300">{motion.noCount} Não</strong>
            </span>
            <span>·</span>
            <span>Quórum para aprovação: <strong className="text-amber-300">{majorityRequired} voto(s) Sim</strong></span>
          </div>

          {isEligibleRebellionVoter ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => votePartyRebellion(normCode, true),
                    'Voto "Sim" registrado na Moção de Desconfiança Interna.'
                  )
                }
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                  myRebellionVote === 'yes'
                    ? 'bg-rose-600 text-white ring-2 ring-rose-300'
                    : 'bg-rose-600/80 hover:bg-rose-600 text-white'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Votar Sim (Depor Líder / PM)</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => votePartyRebellion(normCode, false),
                    'Voto "Não" registrado na Moção de Desconfiança Interna.'
                  )
                }
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                  myRebellionVote === 'no'
                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-300'
                    : 'bg-emerald-600/80 hover:bg-emerald-600 text-white'
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Votar Não (Manter Líder / PM)</span>
              </button>
              {myRebellionVote && (
                <span className="text-[11px] text-slate-300">
                  Seu voto atual: <strong>{myRebellionVote === 'yes' ? 'Sim' : 'Não'}</strong>
                </span>
              )}
            </div>
          ) : (
            <div className="text-[11px] text-slate-300">
              Apenas os deputados de <strong>{normCode}</strong> na Câmara dos Comuns podem votar nesta rebelião.
            </div>
          )}
        </div>
      )}

      {/* Eleição Interna de Liderança ABERTA (24h) */}
      {leadershipEl?.status === 'open' && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/45 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-200 text-xs font-bold">
              <Crown className="w-4 h-4" />
              <span>Eleição Interna de Liderança & Novo Primeiro-Ministro</span>
            </div>
            <span className="text-[11px] font-mono-num text-amber-200 bg-amber-500/20 px-2.5 py-1 rounded-lg">
              {nowMs >= leadershipEl.endsAt
                ? 'Prazo encerrado — pronto para apurar'
                : `Encerra em ${formatSuccessionDuration(leadershipEl.endsAt - nowMs)}`}
            </span>
          </div>
          <p className="text-[11px] text-slate-200">
            Qualquer deputado de <strong>{normCode}</strong> nos Comuns pode se candidatar. Filiados e deputados
            votam no próximo Líder do Partido e Primeiro-Ministro. Sem candidaturas ao final das 24h, o vice-líder assume.
          </p>

          <div className="flex flex-wrap gap-2">
            {canCandidate && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => candidatePartyLeadership(normCode),
                    'Candidatura registrada na Eleição Interna de Liderança!'
                  )
                }
                className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e5c453] text-[#071124] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Candidatar-se (MP dos Comuns)</span>
              </button>
            )}
            {canFinalizeLeadership && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => finalizePartyLeadershipElection(normCode),
                    'Eleição interna apurada e novo Primeiro-Ministro empossado!'
                  )
                }
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Apurar & Empossar Novo Líder / PM</span>
              </button>
            )}
          </div>

          {leadershipEl.candidates.length === 0 ? (
            <div className="p-3 rounded-xl bg-black/20 border border-white/10 text-xs text-slate-300">
              Nenhum deputado se candidatou ainda. Caso permaneça assim após 24h, o vice-líder assumirá (desde que possua assento nos Comuns).
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {leadershipEl.candidates.map((cand) => {
                const votesFor = Object.values(leadershipEl.votes || {}).filter(
                  (id) => id === cand.userId
                ).length;
                const votedMe = myLeadershipVote === cand.userId;
                return (
                  <div
                    key={cand.userId}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                      votedMe
                        ? 'bg-emerald-500/15 border-emerald-400/50'
                        : 'bg-[#182C61]/85/80 border-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{cand.nome}</div>
                      <div className="text-[10px] text-slate-300 font-mono-num">
                        {votesFor} voto(s)
                      </div>
                    </div>
                    {!me.isRoyalty && (
                      <button
                        type="button"
                        disabled={busy || nowMs >= leadershipEl.endsAt}
                        onClick={() =>
                          runAction(
                            () => votePartyLeadership(normCode, cand.userId),
                            `Voto registrado para ${cand.nome}!`
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-50 ${
                          votedMe
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                        }`}
                      >
                        <Vote className="w-3 h-3" />
                        <span>{votedMe ? 'Votado' : 'Votar'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Estado e Ações quando não há rebelião nem eleição interna aberta */}
      {motion?.status !== 'open' && leadershipEl?.status !== 'open' && (
        <div className="pt-2 border-t border-white/10 space-y-2.5">
          {!hasActivePmInParty && (
            <div className="p-3 rounded-xl bg-[#182C61]/85 border border-blue-400/20 text-xs text-slate-300">
              O Primeiro-Ministro atual não pertence a esta legenda. A Moção de Desconfiança Interna Partidária aplica-se exclusivamente à bancada do partido governista na Câmara dos Comuns.
            </div>
          )}

          {hasActivePmInParty && cooldownLeftMs > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200">
              Trava de segurança ativa: É necessário aguardar o período de resfriamento de 7 dias após uma votação para abrir nova moção (restando {formatSuccessionDuration(cooldownLeftMs)}).
            </div>
          )}

          {hasActivePmInParty && cooldownLeftMs === 0 && !myIsCommonsMp && (
            <div className="p-3 rounded-xl bg-[#182C61]/85 border border-blue-400/20 text-xs text-slate-300">
              Apenas deputados eleitos com assento na Câmara dos Comuns pertencentes a esta bancada podem protocolar e votar uma Moção de Desconfiança Interna contra o Líder.
            </div>
          )}

          {canOpen && !showOpenForm && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-300">
                Alvo atual: <strong className="text-white">{world.pmName}</strong> (Líder do Partido e PM)
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowOpenForm(true)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-400/50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Iniciar Moção de Desconfiança Interna (24h)</span>
              </button>
            </div>
          )}
        </div>
      )}

      {canOpen && showOpenForm && (
        <div className="p-4 rounded-xl bg-black/25 border border-rose-400/35 space-y-3">
          <div className="text-xs font-bold text-rose-200">
            Confirmar abertura contra {world.pmName} (votação de 24h)
          </div>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={320}
            rows={2}
            placeholder="Justificativa política opcional para a bancada..."
            className="w-full rounded-xl bg-[#0b1430] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => openPartyRebellion(normCode, reason),
                  'Moção de Desconfiança Interna aberta! Votação válida por 24 horas.'
                )
              }
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
            >
              Confirmar & Abrir Votação (24h)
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

      {/* Último resultado encerrado */}
      {motion && motion.status !== 'open' && !leadershipEl?.winnerName && (
        <div className="text-[11px] text-slate-300 border-t border-white/10 pt-3">
          Última moção interna:{' '}
          <strong className={motion.status === 'approved' ? 'text-rose-300' : 'text-emerald-300'}>
            {motion.status === 'approved' ? 'Aprovada' : 'Rejeitada'}
          </strong>{' '}
          ({motion.yesCount} Sim / {motion.noCount} Não) contra {motion.targetPmName}.
        </div>
      )}
      {leadershipEl?.status === 'closed' && leadershipEl.winnerName && (
        <div className="text-[11px] text-emerald-200 border-t border-white/10 pt-3">
          Última eleição interna de liderança: <strong>{leadershipEl.winnerName}</strong> assumiu como Líder de {normCode} e Primeiro-Ministro.
        </div>
      )}
    </div>
  );
}
