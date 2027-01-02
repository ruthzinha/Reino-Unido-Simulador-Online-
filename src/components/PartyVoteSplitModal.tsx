import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Search,
  Split,
  Square,
  Users,
  X,
} from 'lucide-react';
import {
  getNation,
  hasActiveCivilRegistry,
  isMonarchCitizen,
  isUnaffiliatedParty,
  type UKParty,
} from '../data/ukData';
import type {
  Citizen,
  Election,
  ElectionContestedHouseId,
  GameSnapshot,
  NotaryDocument,
  PartyRecord,
} from '../types/game';
import {
  getContestedHouseLabel,
  getElectionContestedHouseIds,
  getHouseIdFromOffice,
  isRegionalHouseId,
  sanitizeElectionTitlePt,
} from '../utils/electionCalendar';
import { isCitizenCurrentlyImprisoned } from '../utils/moderation';
import { setPartyVoteSplitBatch } from '../services/worldService';
import { CitizenAvatar } from './UkSymbols';

interface PartyVoteSplitModalProps {
  open: boolean;
  onClose: () => void;
  party: UKParty;
  partyRecord: PartyRecord;
  members: Citizen[];
  elections: Election[];
  notaryDocs?: NotaryDocument[];
  getMemberRoleLabel: (uid: string) => string;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

interface EligibleHouseOption {
  key: string;
  election: Election;
  houseId: ElectionContestedHouseId;
  ownCandidates: { userId: string; politicalName: string; nation: string }[];
}

export function PartyVoteSplitModal({
  open,
  onClose,
  party,
  partyRecord,
  members,
  elections,
  notaryDocs = [],
  getMemberRoleLabel,
  sessionToken,
  onSnapshot,
  onNotify,
}: PartyVoteSplitModalProps) {
  const options = useMemo<EligibleHouseOption[]>(() => {
    const out: EligibleHouseOption[] = [];
    for (const el of elections) {
      if (el.status === 'finished') continue;
      const fallbackHouse = getHouseIdFromOffice(el.office);
      for (const hId of getElectionContestedHouseIds(el)) {
        const own = (el.candidates || []).filter(
          (c) =>
            (c.houseId || fallbackHouse) === hId &&
            c.status === 'approved' &&
            !isUnaffiliatedParty(c.party) &&
            c.party === party.code
        );
        if (own.length >= 2) {
          out.push({
            key: `${el.id}::${hId}`,
            election: el,
            houseId: hId,
            ownCandidates: own.map((c) => ({
              userId: c.userId,
              politicalName: c.politicalName,
              nation: c.nation,
            })),
          });
        }
      }
    }
    return out;
  }, [elections, party.code]);

  const [selectedHouseKey, setSelectedHouseKey] = useState<string>('');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());
  const [memberFilter, setMemberFilter] = useState<'all' | 'unassigned'>('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (options.length > 0 && !options.some((o) => o.key === selectedHouseKey)) {
      setSelectedHouseKey(options[0].key);
      setSelectedCandidateId(options[0].ownCandidates[0]?.userId || '');
    }
    setSelectedMemberIds(new Set());
    setSearch('');
  }, [open, options, selectedHouseKey]);

  const activeOpt = options.find((o) => o.key === selectedHouseKey) || options[0] || null;

  useEffect(() => {
    if (!activeOpt) return;
    if (
      selectedCandidateId !== '__CLEAR__' &&
      !activeOpt.ownCandidates.some((c) => c.userId === selectedCandidateId)
    ) {
      setSelectedCandidateId(activeOpt.ownCandidates[0]?.userId || '');
    }
  }, [activeOpt, selectedCandidateId]);

  const splitsForHouse = useMemo(() => {
    if (!activeOpt) return {} as Record<string, string>;
    return partyRecord.voteSplits?.[activeOpt.election.id]?.[activeOpt.houseId] || {};
  }, [partyRecord.voteSplits, activeOpt]);

  const eligibleVoters = useMemo(() => {
    if (!activeOpt) return [];
    return members
      .filter(
        (m) =>
          hasActiveCivilRegistry(m, notaryDocs) &&
          !isMonarchCitizen(m) &&
          !isCitizenCurrentlyImprisoned(m) &&
          (!isRegionalHouseId(activeOpt.houseId) || m.nation === activeOpt.houseId)
      )
      .sort((a, b) => a.politicalName.localeCompare(b.politicalName, 'pt-BR'));
  }, [members, activeOpt, notaryDocs]);

  const visibleVoters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return eligibleVoters.filter((m) => {
      const isSelfCandidate = Boolean(
        activeOpt?.ownCandidates.some((c) => c.userId === m.userId)
      );
      if (memberFilter === 'unassigned' && (splitsForHouse[m.userId] || isSelfCandidate)) {
        return false;
      }
      if (!q) return true;
      return (
        m.politicalName.toLowerCase().includes(q) ||
        getMemberRoleLabel(m.userId).toLowerCase().includes(q)
      );
    });
  }, [eligibleVoters, memberFilter, search, splitsForHouse, getMemberRoleLabel, activeOpt]);

  if (!open) return null;

  function toggleMember(uid: string) {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  }

  function handleSelectAllVisible() {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      visibleVoters.forEach((m) => {
        const isSelfCandidate = Boolean(
          activeOpt?.ownCandidates.some((c) => c.userId === m.userId)
        );
        if (!isSelfCandidate) next.add(m.userId);
      });
      return next;
    });
  }

  function handleClearSelection() {
    setSelectedMemberIds(new Set());
  }

  async function handleSave() {
    if (!activeOpt || selectedMemberIds.size === 0 || !selectedCandidateId) return;
    const isClear = selectedCandidateId === '__CLEAR__';
    const chosenCand = isClear
      ? null
      : activeOpt.ownCandidates.find((c) => c.userId === selectedCandidateId) || null;
    if (!isClear && !chosenCand) return;

    setBusy(true);
    try {
      const next = await setPartyVoteSplitBatch(
        party.code,
        activeOpt.election.id,
        activeOpt.houseId,
        Array.from(selectedMemberIds),
        isClear ? null : chosenCand!.userId,
        chosenCand?.politicalName,
        sessionToken
      );
      onSnapshot(next);
      onNotify(
        isClear
          ? `${selectedMemberIds.size} filiado(s) liberado(s) para escolha livre na cédula!`
          : `Divisão salva: ${selectedMemberIds.size} filiado(s) designado(s) para ${chosenCand!.politicalName}!`
      );
      setSelectedMemberIds(new Set());
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar divisão estratégica em lote.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-[#122354] border border-[#d4af37]/45 text-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#182C61] to-[#182C61] border-b border-[#d4af37]/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37] shrink-0">
              <Split className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                Mesa Diretora · {party.shortName}
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold truncate">
                Dividir Votos na Eleição
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 shrink-0"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {!activeOpt ? (
            <div className="p-6 rounded-2xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-center space-y-2">
              <Users className="w-8 h-8 text-[#d4af37]/60 mx-auto" />
              <div className="font-display text-base font-bold text-white">
                Nenhuma disputa exige divisão estratégica agora
              </div>
              <p className="text-slate-300 max-w-md mx-auto leading-relaxed">
                A divisão estratégica é habilitada quando há uma eleição ativa com <strong>2 ou mais candidatos deferidos</strong> do {party.shortName} disputando a mesma Casa.
              </p>
            </div>
          ) : (
            <>
              {/* Passo 1: Casa em disputa */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                  1. Escolha a Casa em Disputa
                </label>
                <select
                  value={activeOpt.key}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    setSelectedHouseKey(nextKey);
                    setSelectedMemberIds(new Set());
                    const found = options.find((o) => o.key === nextKey);
                    setSelectedCandidateId(found?.ownCandidates[0]?.userId || '');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-xs text-white font-semibold"
                >
                  {options.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {getContestedHouseLabel(opt.houseId)} · {sanitizeElectionTitlePt(opt.election.title)} ({opt.ownCandidates.length} candidatos)
                    </option>
                  ))}
                </select>
              </div>

              {/* Passo 2: Candidato do partido */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                  2. Selecione o Candidato do Partido
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeOpt.ownCandidates.map((cand) => {
                    const selected = selectedCandidateId === cand.userId;
                    const assignedCount = eligibleVoters.filter(
                      (m) => splitsForHouse[m.userId] === cand.userId
                    ).length;
                    return (
                      <button
                        key={cand.userId}
                        type="button"
                        onClick={() => setSelectedCandidateId(cand.userId)}
                        className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                          selected
                            ? 'bg-[#d4af37]/20 border-[#d4af37] text-white shadow-xs'
                            : 'bg-[#182C61]/85 border-white/10 text-slate-200 hover:border-[#d4af37]/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">{cand.politicalName}</div>
                          <div className="text-[10px] text-slate-300">
                            {getNation(cand.nation).name}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[#d4af37]/20 text-[#f5d77a] font-mono-num text-[10px] font-bold shrink-0">
                          {assignedCount}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedCandidateId('__CLEAR__')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selectedCandidateId === '__CLEAR__'
                        ? 'bg-rose-500/20 border-rose-400 text-rose-100'
                        : 'bg-[#182C61]/85 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="font-bold">Remover designação (Livre)</div>
                    <div className="text-[10px] opacity-80">
                      Voltar a exibir todos os candidatos do partido
                    </div>
                  </button>
                </div>
              </div>

              {/* Passo 3: Seleção em lote dos membros */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                    3. Marque os Filiados ({selectedMemberIds.size} selecionado(s))
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMemberFilter('all')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                        memberFilter === 'all'
                          ? 'bg-[#d4af37] text-[#0b1120] border-[#d4af37]'
                          : 'bg-[#182C61]/85 text-slate-300 border-white/15'
                      }`}
                    >
                      Todos ({eligibleVoters.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMemberFilter('unassigned')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                        memberFilter === 'unassigned'
                          ? 'bg-[#d4af37] text-[#0b1120] border-[#d4af37]'
                          : 'bg-[#182C61]/85 text-slate-300 border-white/15'
                      }`}
                    >
                      Não atribuídos ({eligibleVoters.filter((m) => !splitsForHouse[m.userId]).length})
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filtrar filiado por nome ou cargo..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-xs text-white placeholder:text-slate-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSelectAllVisible}
                    className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 hover:bg-white/10 border border-[#d4af37]/35 text-[#f5d77a] text-[11px] font-bold"
                  >
                    Selecionar Todos
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-slate-300 text-[11px] font-semibold"
                  >
                    Limpar
                  </button>
                </div>

                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {visibleVoters.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-center text-slate-400">
                      Nenhum filiado apto corresponde a este filtro.
                    </div>
                  ) : (
                    visibleVoters.map((member) => {
                      const isSelfCandidate = activeOpt.ownCandidates.some(
                        (c) => c.userId === member.userId
                      );
                      const checked = selectedMemberIds.has(member.userId);
                      const assignedId = splitsForHouse[member.userId];
                      const assignedCand = assignedId
                        ? activeOpt.ownCandidates.find((c) => c.userId === assignedId)
                        : null;
                      return (
                        <button
                          key={member.userId}
                          type="button"
                          disabled={isSelfCandidate}
                          onClick={() => !isSelfCandidate && toggleMember(member.userId)}
                          className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-colors ${
                            isSelfCandidate
                              ? 'bg-[#d4af37]/10 border-[#d4af37]/30 opacity-90 cursor-default'
                              : checked
                              ? 'bg-[#d4af37]/15 border-[#d4af37]/60'
                              : 'bg-[#182C61]/85/80 border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isSelfCandidate ? (
                              <CheckSquare className="w-4 h-4 text-[#f5d77a] shrink-0" />
                            ) : checked ? (
                              <CheckSquare className="w-4 h-4 text-[#d4af37] shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <CitizenAvatar
                              avatarUrl={member.avatarUrl}
                              avatar={member.avatar}
                              name={member.politicalName}
                              partyColor={party.color}
                              sizeClass="w-8 h-8"
                              textClass="text-sm"
                              roundedClass="rounded-lg"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {member.politicalName}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {getMemberRoleLabel(member.userId)} · {getNation(member.nation).name}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 max-w-[160px] truncate ${
                              isSelfCandidate
                                ? 'bg-[#d4af37]/20 text-[#f5d77a] border border-[#d4af37]/45'
                                : assignedCand
                                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/35'
                                : 'bg-white/5 text-slate-400 border border-white/10'
                            }`}
                          >
                            {isSelfCandidate
                              ? 'Auto: própria candidatura'
                              : assignedCand
                              ? assignedCand.politicalName
                              : 'Não atribuído'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Ao abrir a Cédula Oficial Britânica, os filiados vinculados verão <strong>apenas o candidato designado do {party.shortName}</strong>, mantendo todos os candidatos de outros partidos e o Voto em Branco normalmente.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3.5 bg-[#182C61]/85 border-t border-white/10 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-white/15 text-xs font-semibold text-slate-200 hover:bg-white/5"
          >
            Fechar
          </button>
          {activeOpt && (
            <button
              type="button"
              disabled={busy || selectedMemberIds.size === 0 || !selectedCandidateId}
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0b1120] text-xs font-bold transition-colors"
            >
              {busy
                ? 'Salvando...'
                : `Aplicar para ${selectedMemberIds.size} filiado(s)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
