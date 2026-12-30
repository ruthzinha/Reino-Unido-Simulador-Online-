import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Clock, Lock, Map as MapIcon, Scale, Trophy } from 'lucide-react';
import {
  getNation,
  getParty,
  isUnaffiliatedParty,
} from '../data/ukData';
import type {
  Citizen,
  Election,
  ElectionCandidate,
  ElectionContestedHouseId,
} from '../types/game';
import {
  computeCommonsMajoritySummary,
  dedupeElectionCandidates,
  getCandidateVotesForHouse,
  getContestedHouseLabel,
  getElectionContestedHouseIds,
  getHouseIdFromOffice,
  getHouseTallyReleaseState,
  sanitizeElectionTitlePt,
} from '../utils/electionCalendar';
import { CitizenAvatar } from './UkSymbols';

interface ElectionTallyPanelProps {
  election: Election | null;
  citizens: Citizen[];
  activeHouseId?: ElectionContestedHouseId;
  onChangeHouseId?: (houseId: ElectionContestedHouseId) => void;
  onJumpToMap?: () => void;
  now?: Date;
}

const NEUTRAL_UNAFFILIATED_BAR = '#64748B';

export function ElectionTallyPanel({
  election,
  citizens,
  activeHouseId,
  onChangeHouseId,
  onJumpToMap,
  now,
}: ElectionTallyPanelProps) {
  const [animateBars, setAnimateBars] = useState(false);
  const [localNow, setLocalNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (now) return;
    const id = window.setInterval(() => setLocalNow(new Date()), 5000);
    return () => window.clearInterval(id);
  }, [now]);

  const effectiveNow = now || localNow;

  const contestedHouses = useMemo<ElectionContestedHouseId[]>(
    () => (election ? getElectionContestedHouseIds(election) : []),
    [election]
  );

  const [localHouseId, setLocalHouseId] = useState<ElectionContestedHouseId>(
    contestedHouses[0] || 'commons'
  );

  useEffect(() => {
    if (!contestedHouses.length) return;
    if (!contestedHouses.includes(localHouseId)) {
      setLocalHouseId(contestedHouses[0]);
    }
  }, [contestedHouses, localHouseId]);

  const effectiveHouseId: ElectionContestedHouseId =
    activeHouseId && contestedHouses.includes(activeHouseId)
      ? activeHouseId
      : contestedHouses.includes(localHouseId)
      ? localHouseId
      : contestedHouses[0] || 'commons';

  const handleSelectHouse = (houseId: ElectionContestedHouseId) => {
    setLocalHouseId(houseId);
    onChangeHouseId?.(houseId);
  };

  const citizensById = useMemo(
    () => new Map(citizens.map((c) => [c.userId, c])),
    [citizens]
  );

  const validCandidates = useMemo<ElectionCandidate[]>(() => {
    if (!election) return [];
    const fallbackHouse = getHouseIdFromOffice(election.office);
    return dedupeElectionCandidates(election.candidates || [], fallbackHouse, election.id)
      .filter(
        (c) =>
          c.status === 'approved' &&
          !isUnaffiliatedParty(c.party) &&
          (c.houseId || fallbackHouse) === effectiveHouseId
      )
      .sort(
        (a, b) =>
          getCandidateVotesForHouse(election, effectiveHouseId, b) -
          getCandidateVotesForHouse(election, effectiveHouseId, a)
      );
  }, [election, effectiveHouseId]);

  const houseWinnersById = useMemo(() => {
    const map = new Map<string, { tieBreakReason?: string }>();
    if (!election) return map;
    const list =
      election.winnersByHouse?.[effectiveHouseId] ||
      (election.winners || []).filter(
        (w) => (w.houseId || getHouseIdFromOffice(election.office)) === effectiveHouseId
      );
    for (const w of list) {
      map.set(w.userId, { tieBreakReason: w.tieBreakReason });
    }
    return map;
  }, [election, effectiveHouseId]);

  const blankVotes = useMemo(
    () => election?.blankVotesByHouse?.[effectiveHouseId] || 0,
    [election, effectiveHouseId]
  );

  const validTotalVotes = useMemo(() => {
    return validCandidates.reduce(
      (acc, c) => acc + getCandidateVotesForHouse(election, effectiveHouseId, c),
      0
    );
  }, [election, effectiveHouseId, validCandidates]);

  const totalVotes = validTotalVotes;

  const maxVotes = useMemo(
    () =>
      Math.max(
        1,
        ...validCandidates.map((c) => getCandidateVotesForHouse(election, effectiveHouseId, c))
      ),
    [election, effectiveHouseId, validCandidates]
  );

  const commonsMajority = useMemo(
    () =>
      effectiveHouseId === 'commons' && election?.status === 'finished'
        ? computeCommonsMajoritySummary(election)
        : null,
    [election, effectiveHouseId]
  );

  useEffect(() => {
    setAnimateBars(false);
    const id = window.setTimeout(() => setAnimateBars(true), 50);
    return () => window.clearTimeout(id);
  }, [election?.id, effectiveHouseId, totalVotes]);

  if (!election) {
    return null;
  }

  const isSecretVoting = election.status === 'voting';
  const houseRelease = getHouseTallyReleaseState(election, effectiveHouseId, effectiveNow);
  const isHouseLockedTally = election.status === 'finished' && !houseRelease.released;
  const isResultsHidden = isSecretVoting || isHouseLockedTally;

  const statusMeta =
    election.status === 'voting'
      ? { label: 'Voto Secreto · Urnas Abertas', cls: 'bg-amber-400 text-slate-950' }
      : election.status === 'finished'
      ? isHouseLockedTally
        ? {
            label:
              houseRelease.status === 'AGENDADA'
                ? 'Apuração Agendada'
                : 'Aguardando Comissão',
            cls: 'bg-sky-500 text-slate-950',
          }
        : { label: 'Resultado Oficial', cls: 'bg-emerald-400 text-slate-950' }
      : election.status === 'campaign'
      ? { label: 'Fase de Campanha', cls: 'bg-sky-500 text-slate-950' }
      : { label: 'Fase de Candidaturas', cls: 'bg-blue-600 text-white' };

  const tvColumns = validCandidates.slice(0, 6);

  return (
    <section className="rounded-3xl bg-[#121F46] border border-[#d4af37]/35 text-white p-5 sm:p-6 shadow-md space-y-5">
      {/* Cabeçalho estilo transmissão eleitoral */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d4af37]/20 pb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5 text-[#d4af37]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${statusMeta.cls}`}>
                {statusMeta.label}
              </span>
              <span className="text-[11px] text-slate-300">
                {getContestedHouseLabel(effectiveHouseId)}
                {' · '}
                {election.nationScope === 'uk' ? 'Todo o Reino Unido' : getNation(election.nationScope).name}
              </span>
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold mt-0.5 truncate">
              Painel de Apuração · {sanitizeElectionTitlePt(election.title)}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isResultsHidden ? (
            <div className="px-3.5 py-2 rounded-xl bg-[#121F46]/55 border border-[#d4af37]/35 flex items-center gap-2 text-xs font-bold text-[#f5d77a]">
              <Lock className="w-3.5 h-3.5" />
              <span>{isHouseLockedTally ? 'Aguardando Liberação' : 'Apuração Sigilosa'}</span>
            </div>
          ) : (
            <>
              <div className="px-3.5 py-1.5 rounded-xl bg-[#121F46]/55 border border-[#d4af37]/25 text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Votos Válidos
                </div>
                <div className="font-mono-num text-base font-extrabold text-[#f5d77a]">
                  {totalVotes}
                </div>
              </div>
              {election.status === 'finished' && (
                <div className="px-3.5 py-1.5 rounded-xl bg-[#121F46]/55 border border-white/15 text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-300">
                    Em Branco
                  </div>
                  <div className="font-mono-num text-base font-extrabold text-slate-200">
                    {blankVotes}
                  </div>
                </div>
              )}
            </>
          )}
          {onJumpToMap && (
            <button
              type="button"
              onClick={onJumpToMap}
              className="px-3.5 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e8c966] text-[#0b1120] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <MapIcon className="w-4 h-4" />
              <span>Ver no Mapa</span>
            </button>
          )}
        </div>
      </div>

      {/* Mini abas por Casa / Parlamento quando o pleito for multi-casa */}
      {contestedHouses.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {contestedHouses.map((hId) => {
            const active = hId === effectiveHouseId;
            const hRel = getHouseTallyReleaseState(election, hId, effectiveNow);
            const hLocked = election.status === 'finished' && !hRel.released;
            const fallbackHouse = getHouseIdFromOffice(election.office);
            const hVotes = dedupeElectionCandidates(
              election.candidates || [],
              fallbackHouse,
              election.id
            )
              .filter(
                (c) =>
                  c.status === 'approved' &&
                  !isUnaffiliatedParty(c.party) &&
                  (c.houseId || fallbackHouse) === hId
              )
              .reduce((acc, c) => acc + getCandidateVotesForHouse(election, hId, c), 0);
            return (
              <button
                key={hId}
                type="button"
                onClick={() => handleSelectHouse(hId)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#d4af37] text-[#0b1120] border-[#d4af37]'
                    : 'bg-[#111c36] text-slate-200 border-white/15 hover:border-[#d4af37]/50'
                }`}
              >
                <span>{getContestedHouseLabel(hId)}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num ${
                    active ? 'bg-[#121F46]/20 text-[#0b1120]' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {isSecretVoting
                    ? 'Voto secreto'
                    : hLocked
                    ? hRel.status === 'AGENDADA'
                      ? 'Agendada'
                      : 'Em apuração'
                    : hVotes}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {isSecretVoting ? (
        <div className="rounded-2xl bg-[#121F46]/55 border border-[#d4af37]/30 px-5 py-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-[#f5d77a]" />
          </div>
          <h4 className="font-display text-lg font-bold text-white">
            Voto Secreto — Urnas Abertas
          </h4>
          <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
            A contagem de votos, porcentagens e o mapa regional serão revelados somente após o encerramento oficial do pleito pela Comissão Eleitoral.
          </p>
        </div>
      ) : isHouseLockedTally ? (
        <div className="rounded-2xl bg-[#121F46]/55 border border-sky-400/35 px-5 py-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center mx-auto">
            <Clock className="w-6 h-6 text-sky-300" />
          </div>
          <h4 className="font-display text-lg font-bold text-white">
            Apuração em Andamento — {getContestedHouseLabel(effectiveHouseId)}
          </h4>
          <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
            As urnas foram encerradas. A Comissão Eleitoral libera o resultado de cada Casa separadamente — esta seção ainda aguarda divulgação oficial.
          </p>
          {houseRelease.scheduledLabel && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/35 text-xs font-bold text-sky-200 font-mono-num">
              <Clock className="w-3.5 h-3.5" />
              <span>Previsão: {houseRelease.scheduledLabel} (Brasília)</span>
            </div>
          )}
        </div>
      ) : validCandidates.length === 0 ? (
        <div className="py-8 text-center text-xs text-blue-100/75">
          Nenhum candidato partidário com candidatura deferida nesta Casa/Parlamento ainda.
        </div>
      ) : (
        <>
          {/* Resumo oficial do Partido Vencedor na Câmara dos Comuns */}
          {commonsMajority && commonsMajority.leadingParty && (() => {
            const leadParty = getParty(commonsMajority.leadingParty);
            return (
              <div className="rounded-2xl bg-[#0b1530] border border-[#d4af37]/45 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-xs shrink-0 shadow-sm"
                    style={{ backgroundColor: leadParty.color }}
                  >
                    {leadParty.code}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#f5d77a]">
                      {commonsMajority.hasAbsoluteMajority
                        ? 'Partido Vencedor · Maioria Absoluta nos Comuns'
                        : commonsMajority.hasClearLead
                        ? 'Partido Vencedor · Maior Bancada nos Comuns'
                        : 'Empate na Câmara dos Comuns · Coalizão Necessária'}
                    </div>
                    <div className="font-display text-base sm:text-lg font-bold text-white truncate">
                      {leadParty.name}
                    </div>
                    <div className="text-[11px] text-slate-300 font-mono-num">
                      {commonsMajority.leadingSeats}/{commonsMajority.totalSeats} assentos · {commonsMajority.leadingVotes} voto{commonsMajority.leadingVotes === 1 ? '' : 's'} na Câmara dos Comuns
                    </div>
                  </div>
                </div>
                {commonsMajority.ranking.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {commonsMajority.ranking.map((entry) => {
                      const p = getParty(entry.party);
                      return (
                        <span
                          key={entry.party}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-white font-mono-num"
                          style={{ backgroundColor: p.color }}
                        >
                          {p.code}: {entry.seats} cad. · {entry.votes}v
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Gráfico de Colunas Animado */}
          <div className="rounded-2xl bg-[#121F46]/45 border border-white/10 p-4 sm:p-5">
            <div className="flex items-end justify-around gap-2 sm:gap-4 min-h-[240px] pt-4">
              {tvColumns.map((cand, index) => {
                const cit = citizensById.get(cand.userId);
                const unaffiliated = isUnaffiliatedParty(cand.party);
                const partyObj = getParty(cand.party);
                const barColor = unaffiliated ? NEUTRAL_UNAFFILIATED_BAR : partyObj.color;
                const votes = getCandidateVotesForHouse(election, effectiveHouseId, cand);
                const pctExact = totalVotes > 0 ? (votes / totalVotes) * 100 : 0;
                const pctLabel = totalVotes > 0 ? pctExact.toFixed(1).replace('.', ',') : '0,0';
                const heightPct =
                  votes > 0
                    ? Math.max(18, Math.round((votes / maxVotes) * 100))
                    : 8;

                return (
                  <div
                    key={`${effectiveHouseId}-${cand.userId}`}
                    className="flex-1 min-w-[54px] max-w-[120px] flex flex-col items-center gap-2"
                  >
                    <div className="flex flex-col items-center text-center gap-1">
                      <span className="font-mono-num text-xs sm:text-sm font-extrabold text-amber-300">
                        {pctLabel}%
                      </span>
                      <div className="relative">
                        <CitizenAvatar
                          avatarUrl={cit?.avatarUrl}
                          avatar={cit?.avatar}
                          name={cand.politicalName}
                          partyColor={barColor}
                          sizeClass="w-11 h-11 sm:w-13 sm:h-13"
                          textClass="text-xl"
                          roundedClass="rounded-2xl"
                        />
                        {index === 0 && votes > 0 && (
                          <span
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-sm"
                            title="1º Lugar"
                          >
                            <Trophy className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="w-full h-28 sm:h-32 rounded-xl bg-white/5 border border-white/10 flex items-end overflow-hidden p-1">
                      <div
                        className="w-full rounded-lg transition-all duration-700 ease-out relative overflow-hidden"
                        style={{
                          height: animateBars ? `${heightPct}%` : '4%',
                          backgroundColor: barColor,
                        }}
                      >
                        <div className="absolute inset-0 bg-gradient-to-t from-[#121F46]/45 via-transparent to-white/20 pointer-events-none" />
                      </div>
                    </div>

                    <div className="text-center w-full space-y-0.5">
                      <div className="text-[11px] sm:text-xs font-bold text-white truncate">
                        {cand.politicalName}
                      </div>
                      <div className="font-mono-num text-[10px] text-blue-200/80">
                        {votes} voto{votes === 1 ? '' : 's'}
                      </div>
                      {!unaffiliated ? (
                        <span
                          className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold text-white"
                          style={{ backgroundColor: partyObj.color }}
                        >
                          {partyObj.code}
                        </span>
                      ) : (
                        <span className="block text-[9px] text-blue-200/70">
                          Sem partido
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Lista Completa Animada (Ranking Detalhado) */}
          <div className="space-y-2.5">
            {validCandidates.map((cand, index) => {
              const cit = citizensById.get(cand.userId);
              const unaffiliated = isUnaffiliatedParty(cand.party);
              const partyObj = getParty(cand.party);
              const barColor = unaffiliated ? NEUTRAL_UNAFFILIATED_BAR : partyObj.color;
              const votes = getCandidateVotesForHouse(election, effectiveHouseId, cand);
              const pctExact = totalVotes > 0 ? (votes / totalVotes) * 100 : 0;
              const pctLabel = totalVotes > 0 ? pctExact.toFixed(1).replace('.', ',') : '0,0';
              const winnerMeta = houseWinnersById.get(cand.userId);

              return (
                <div
                  key={`${effectiveHouseId}-${cand.userId}`}
                  className="p-3 rounded-2xl bg-[#121F46]/45 border border-white/10 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num text-xs font-extrabold text-amber-300 w-5 shrink-0">
                        {index + 1}º
                      </span>
                      <CitizenAvatar
                        avatarUrl={cit?.avatarUrl}
                        avatar={cit?.avatar}
                        name={cand.politicalName}
                        partyColor={barColor}
                        sizeClass="w-10 h-10"
                        textClass="text-lg"
                        roundedClass="rounded-xl"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white truncate">
                            {cand.politicalName}
                          </span>
                          {!unaffiliated ? (
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                              style={{ backgroundColor: partyObj.color }}
                            >
                              {partyObj.shortName}
                            </span>
                          ) : (
                            <span className="text-[11px] text-blue-200/75 shrink-0">
                              Sem partido
                            </span>
                          )}
                          {winnerMeta && election.status === 'finished' && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold shrink-0">
                              Eleito(a)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-blue-200/75 truncate">
                          {getNation(cand.nation).name} · {cand.constituency}
                        </div>
                        {winnerMeta?.tieBreakReason && (
                          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-semibold text-amber-200">
                            <Scale className="w-3 h-3 shrink-0" />
                            <span>Desempate: {winnerMeta.tieBreakReason}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-extrabold text-amber-300">
                        {pctLabel}%
                      </div>
                      <div className="font-mono-num text-[11px] text-blue-200/80">
                        {votes} voto{votes === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out"
                      style={{
                        width: animateBars ? `${Math.max(votes > 0 ? 3 : 0, pctExact)}%` : '0%',
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
