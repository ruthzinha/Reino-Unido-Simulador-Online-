import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Flag,
  Handshake,
  History,
  Lock,
  LogOut,
  PenLine,
  Search,
  ShieldCheck,
  Split,
  Star,
  UserCheck,
  UserPlus,
  Users,
  Vote,
  XCircle,
} from 'lucide-react';
import {
  UK_PARTIES,
  getNation,
  getParty,
  hasActiveCivilRegistry,
  hasUnifiedIdentityDoc,
  isMonarchCitizen,
  isUnaffiliatedParty,
  type UKParty,
} from '../../data/ukData';
import type {
  Citizen,
  Election,
  ElectionContestedHouseId,
  GameSnapshot,
  NotaryDocument,
  PartyRecord,
  WorldState,
} from '../../types/game';
import {
  affiliateParty,
  candidatePartyBoard,
  closePartyBoardElection,
  openPartyBoardElection,
  partyAllianceAction,
  resignPartyBoard,
  setPartyEndorsement,
  setPartyVoteSplit,
  votePartyBoard,
} from '../../services/worldService';
import { getCitizenActivityDetails } from '../../utils/citizenOffices';
import {
  getContestedHouseLabel,
  getElectionContestedHouseIds,
  getHouseIdFromOffice,
  getLondonClockFormatted,
  isRegionalHouseId,
  sanitizeElectionTitlePt,
} from '../../utils/electionCalendar';
import { isCitizenCurrentlyImprisoned } from '../../utils/moderation';
import { isRulingMajorityParty } from '../../utils/pmSuccession';
import { PartyRebellionPanel } from '../PartyRebellionPanel';
import { PartyChatPanel } from '../PartyChatPanel';
import { PartyLogoBadge } from '../PartyLogoBadge';
import { PartyVoteSplitModal } from '../PartyVoteSplitModal';
import { CitizenAvatar } from '../UkSymbols';

type PartyInternalTab =
  | 'visao_geral'
  | 'rebeliao'
  | 'filiados'
  | 'mesa'
  | 'chat'
  | 'estrategia'
  | 'aliancas'
  | 'outros';
type PartyScopeFilter = 'todos' | 'union' | 'regional';
type BoardRole = 'president' | 'vicePresident' | 'secretaryGeneral';

interface PartyViewProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  elections?: Election[];
  notaryDocs?: NotaryDocument[];
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onOpenNotary?: () => void;
  onNotify: (msg: string) => void;
}

export function PartyView({
  world,
  me,
  citizens,
  elections = [],
  notaryDocs = [],
  sessionToken,
  onSnapshot,
  onOpenNotary,
  onNotify,
}: PartyViewProps) {
  const [scopeFilter, setScopeFilter] = useState<PartyScopeFilter>('todos');
  const [activeTab, setActiveTab] = useState<PartyInternalTab>('visao_geral');
  const [memberSearch, setMemberSearch] = useState('');
  const [otherScopeFilter, setOtherScopeFilter] = useState<PartyScopeFilter>('todos');
  const [durationMins, setDurationMins] = useState('15');
  const [busy, setBusy] = useState(false);
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [confirmResign, setConfirmResign] = useState<{ role: BoardRole; label: string } | null>(null);
  const [identityBlockAlert, setIdentityBlockAlert] = useState(false);

  const isAffiliated = !isUnaffiliatedParty(me.party);
  const isMonarch = isMonarchCitizen(me);
  const hasIdentityDoc = useMemo(() => hasUnifiedIdentityDoc(me, notaryDocs), [me, notaryDocs]);
  const myParty: UKParty = useMemo(() => getParty(me.party), [me.party]);

  // Ao se filiar, abre automaticamente na aba Visão Geral do painel interno "Meu Partido"
  useEffect(() => {
    if (isAffiliated) {
      setActiveTab('visao_geral');
    }
  }, [me.party, isAffiliated]);

  const allParties = useMemo(() => UK_PARTIES.filter((p) => p.code !== 'IND'), []);

  const filteredDirectoryParties = useMemo(() => {
    if (scopeFilter === 'union') return allParties.filter((p) => p.scope === 'union');
    if (scopeFilter === 'regional') return allParties.filter((p) => p.scope === 'regional');
    return allParties;
  }, [allParties, scopeFilter]);

  const myMembers = useMemo(
    () => (isAffiliated ? citizens.filter((c) => c.party === myParty.code) : []),
    [citizens, isAffiliated, myParty.code]
  );

  const myRec: PartyRecord = useMemo(
    () => world.parties?.[myParty.code] || { code: myParty.code, alliances: [] },
    [world.parties, myParty.code]
  );

  const isBoardRegular = Boolean(
    myRec.boardValid &&
      myRec.presidentId &&
      myRec.vicePresidentId &&
      myRec.secretaryGeneralId
  );

  const boardSlots: {
    role: BoardRole;
    label: string;
    occupantId?: string | null;
    occupantName?: string | null;
  }[] = [
    {
      role: 'president',
      label: 'Presidente',
      occupantId: myRec.presidentId,
      occupantName: myRec.presidentName,
    },
    {
      role: 'vicePresident',
      label: 'Vice-Presidente',
      occupantId: myRec.vicePresidentId,
      occupantName: myRec.vicePresidentName,
    },
    {
      role: 'secretaryGeneral',
      label: 'Secretário-Geral',
      occupantId: myRec.secretaryGeneralId,
      occupantName: myRec.secretaryGeneralName,
    },
  ];

  const myBoardSlot =
    boardSlots.find((s) => s.occupantId === me.userId) || null;

  const isOfficer = Boolean(myBoardSlot);

  const canManageAlliances = !isBoardRegular || isOfficer;

  function getMemberRoleLabel(uid: string): string {
    if (myRec.presidentId === uid) return 'Presidente';
    if (myRec.vicePresidentId === uid) return 'Vice-Presidente';
    if (myRec.secretaryGeneralId === uid) return 'Secretário-Geral';
    return 'Filiado';
  }

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const sorted = [...myMembers].sort((a, b) => {
      const rank = (uid: string) => {
        if (myRec.presidentId === uid) return 0;
        if (myRec.vicePresidentId === uid) return 1;
        if (myRec.secretaryGeneralId === uid) return 2;
        return 3;
      };
      const rDiff = rank(a.userId) - rank(b.userId);
      if (rDiff !== 0) return rDiff;
      return a.politicalName.localeCompare(b.politicalName, 'pt-BR');
    });
    if (!q) return sorted;
    return sorted.filter((c) => {
      const roleLabel = getMemberRoleLabel(c.userId).toLowerCase();
      return (
        c.politicalName.toLowerCase().includes(q) ||
        (c.constituency || '').toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [myMembers, memberSearch, myRec.presidentId, myRec.vicePresidentId, myRec.secretaryGeneralId]);

  async function handleAffiliate(partyCode: string) {
    if (isMonarch) {
      onNotify('O Monarca permanece suprapartidário e não pode se filiar a legendas políticas.');
      return;
    }
    if (partyCode !== 'IND' && !hasIdentityDoc) {
      setIdentityBlockAlert(true);
      onNotify(
        'Ação bloqueada: emita primeiro o Documento Oficial de Identidade e Registro Eleitoral no Cartório Real para se filiar a um partido.'
      );
      return;
    }
    setBusy(true);
    try {
      const next = await affiliateParty(partyCode, sessionToken);
      onSnapshot(next);
      setIdentityBlockAlert(false);
      if (partyCode === 'IND') {
        onNotify('Você saiu do partido e retornou à condição Sem Partido.');
      } else {
        onNotify(`Filiação ao ${getParty(partyCode).shortName} confirmada!`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível atualizar sua filiação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmResignSeat() {
    if (!confirmResign) return;
    const { role, label } = confirmResign;
    setBusy(true);
    try {
      const next = await resignPartyBoard(myParty.code, role, sessionToken);
      onSnapshot(next);
      setConfirmResign(null);
      onNotify(`Você renunciou ao cargo de ${label}. O assento agora está Vago.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao renunciar ao cargo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenElection() {
    const mins = Math.max(2, Math.min(1440, Number(durationMins) || 15));
    setBusy(true);
    try {
      const next = await openPartyBoardElection(myParty.code, mins, sessionToken);
      onSnapshot(next);
      onNotify('Eleição da Mesa Diretora convocada em voto secreto!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao convocar eleição da Mesa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCandidate(role: BoardRole) {
    setBusy(true);
    try {
      const next = await candidatePartyBoard(myParty.code, role, sessionToken);
      onSnapshot(next);
      onNotify('Candidatura registrada na Eleição da Mesa!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar candidatura.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSecretVote(role: BoardRole, candidateId: string) {
    setBusy(true);
    try {
      const next = await votePartyBoard(myParty.code, role, candidateId, sessionToken);
      onSnapshot(next);
      onNotify('Seu voto secreto foi computado com segurança.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar voto secreto.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseElection() {
    setBusy(true);
    try {
      const next = await closePartyBoardElection(myParty.code, sessionToken);
      onSnapshot(next);
      onNotify('Eleição da Mesa encerrada e nova composição proclamada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar eleição.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAllianceAction(
    targetCode: string,
    action: 'propose' | 'accept' | 'reject' | 'cancel' | 'end'
  ) {
    setBusy(true);
    try {
      const next = await partyAllianceAction(myParty.code, targetCode, action, sessionToken);
      onSnapshot(next);
      const targetName = getParty(targetCode).shortName;
      if (action === 'propose') onNotify(`Proposta de aliança enviada ao ${targetName}.`);
      if (action === 'accept') onNotify(`Aliança firmada com o ${targetName}!`);
      if (action === 'reject') onNotify(`Proposta de aliança do ${targetName} recusada.`);
      if (action === 'cancel') onNotify(`Proposta enviada ao ${targetName} cancelada.`);
      if (action === 'end') onNotify(`Aliança com o ${targetName} encerrada.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao gerenciar aliança partidária.');
    } finally {
      setBusy(false);
    }
  }

  // =========================================================================
  // FLUXO A: JOGADOR SEM PARTIDO — DIRETÓRIO PARA FILIAÇÃO
  // =========================================================================
  if (!isAffiliated) {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-[#d4af37]/35 bg-gradient-to-br from-[#182C61] via-[#122354] to-[#182C61] p-5 space-y-2 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                Sistema Partidário do Reino Unido
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
                Escolha Seu Partido Político
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Você está atualmente <strong>Sem Partido</strong>. Filie-se a uma legenda da União ou ao partido regional da sua nação de residência ({getNation(me.nation).name}) para acessar o painel interno <strong>Meu Partido</strong>.
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37] shrink-0">
              <Flag className="w-5 h-5" />
            </div>
          </div>

          {isMonarch && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-[#d4af37]/35 text-xs text-amber-200 flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#d4af37] shrink-0" />
              <span>O Monarca permanece suprapartidário e não pode se filiar a legendas políticas.</span>
            </div>
          )}

          {!isMonarch && !hasIdentityDoc && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 transition-colors ${
                identityBlockAlert
                  ? 'bg-rose-500/15 border-rose-400/60 text-rose-100'
                  : 'bg-amber-500/10 border-[#d4af37]/45 text-amber-100'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <Lock className="w-4 h-4 text-[#d4af37] shrink-0 mt-0.5" />
                <div>
                  <strong>Filiação bloqueada sem documento oficial:</strong> Para se filiar a qualquer partido político, você precisa emitir antes o{' '}
                  <strong>Documento Oficial de Identidade e Registro Eleitoral</strong> no Cartório Real.
                </div>
              </div>
              {onOpenNotary && (
                <button
                  type="button"
                  onClick={onOpenNotary}
                  className="px-3.5 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                >
                  Emitir no Cartório Real
                </button>
              )}
            </div>
          )}
        </div>

        {/* Sub-abas horizontais: Todos, União, Regionais */}
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-hide p-1.5 rounded-2xl bg-[#122354] border border-[#d4af37]/25">
          {[
            { id: 'todos' as const, label: `Todos (${allParties.length})` },
            { id: 'union' as const, label: `União (${allParties.filter((p) => p.scope === 'union').length})` },
            { id: 'regional' as const, label: `Regionais (${allParties.filter((p) => p.scope === 'regional').length})` },
          ].map((tab) => {
            const active = scopeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScopeFilter(tab.id)}
                className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  active
                    ? 'bg-[#d4af37] text-[#0b1120] shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Grade de partidos disponíveis */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDirectoryParties.map((p) => {
            const members = citizens.filter((c) => c.party === p.code);
            const rec = world.parties?.[p.code];
            const isRegionalRestricted =
              p.scope === 'regional' && Boolean(p.nationScope) && me.nation !== p.nationScope;
            const boardReady = Boolean(
              rec?.boardValid && rec?.presidentId && rec?.vicePresidentId && rec?.secretaryGeneralId
            );

            return (
              <div
                key={p.code}
                className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] overflow-hidden flex flex-col justify-between shadow-sm"
              >
                <div>
                  <PartyLogoBadge code={p.code} variant="banner" />
                  <div className="px-4 pt-3 pb-3 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-300">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="font-mono-num font-bold text-[#d4af37]">{p.code}</span>
                          <span>·</span>
                          <span>
                            {p.scope === 'union'
                              ? 'União (Reino Unido)'
                              : `Regional · ${getNation(p.nationScope).name}`}
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-white mt-1 truncate">
                          {p.shortName}
                        </h3>
                        <p className="text-[11px] text-slate-400 truncate">{p.name}</p>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono-num font-bold text-white text-sm">
                          {members.length}
                        </div>
                        <div className="text-[10px] text-slate-400">filiado(s)</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300 pt-1 border-t border-white/10">
                      <span>Ideologia: <strong className="text-white">{p.ideology}</strong></span>
                      <span>·</span>
                      <span>
                        Mesa:{' '}
                        <strong className={boardReady ? 'text-emerald-300' : 'text-amber-300'}>
                          {boardReady ? 'Regularizada' : 'Com vacância'}
                        </strong>
                      </span>
                    </div>

                    {isRegionalRestricted && p.nationScope && (
                      <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-[11px] text-rose-200">
                        Filiação exclusiva para residentes em <strong>{getNation(p.nationScope).name}</strong>.
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-4 pb-4 space-y-2">
                  {!isMonarch && !hasIdentityDoc && !isRegionalRestricted && (
                    <div className="text-[11px] text-amber-200/90 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                      <span>Requer Documento Oficial emitido no Cartório Real.</span>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={busy || isMonarch || isRegionalRestricted}
                    onClick={() => handleAffiliate(p.code)}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 ${
                      !isMonarch && !hasIdentityDoc
                        ? 'bg-[#182C61]/85 hover:bg-[#102657] border border-[#d4af37]/45 text-amber-200'
                        : 'bg-[#d4af37] hover:bg-amber-400 disabled:hover:bg-[#d4af37] text-[#0b1120]'
                    }`}
                  >
                    {!isMonarch && !hasIdentityDoc ? (
                      <Lock className="w-4 h-4 text-[#d4af37]" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>Filiar-se ao {p.shortName}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // FLUXO B: JOGADOR FILIADO — PAINEL INTERNO "MEU PARTIDO"
  // =========================================================================
  const isRulingParty = isRulingMajorityParty(world, myParty.code, citizens);
  const partyMotion = myRec.rebellionMotion || null;
  const partyElection = myRec.leadershipElection || null;
  const showRebellionTab = isRulingParty || partyMotion !== null || partyElection !== null;

  const partyTabs: { id: PartyInternalTab; label: string }[] = [
    { id: 'visao_geral', label: 'Visão Geral' },
    ...(showRebellionTab
      ? [
          {
            id: 'rebeliao' as const,
            label: `Rebelião & Liderança${partyMotion?.status === 'open' || partyElection?.status === 'open' ? ' (Ativa)' : ''}`,
          },
        ]
      : []),
    { id: 'filiados', label: `Filiados (${myMembers.length})` },
    { id: 'mesa', label: 'Mesa Diretora' },
    { id: 'chat', label: 'Sede / Chat' },
    { id: 'estrategia', label: 'Estratégia' },
    { id: 'aliancas', label: 'Alianças' },
    { id: 'outros', label: 'Outros Partidos' },
  ];

  const myAlliances = myRec.alliances || [];
  const sentProposals = myRec.pendingAlliances || [];
  const receivedProposals = myRec.receivedAlliances || [];

  const activeElections = elections.filter((e) => e.status !== 'finished');

  async function handleAssignVoteSplit(
    electionId: string,
    houseId: ElectionContestedHouseId,
    memberUserId: string,
    candidateUserId: string
  ) {
    setBusy(true);
    try {
      const next = await setPartyVoteSplit(
        myParty.code,
        electionId,
        houseId,
        memberUserId,
        candidateUserId || null,
        sessionToken
      );
      onSnapshot(next);
      onNotify(
        candidateUserId
          ? 'Atribuição estratégica salva na cédula do filiado!'
          : 'Filiado liberado para escolher livremente entre os candidatos do partido.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar divisão estratégica.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEndorsement(
    electionId: string,
    houseId: ElectionContestedHouseId,
    rawVal: string
  ) {
    setBusy(true);
    try {
      let endorsement: { partyCode: string; candidateUserId?: string; candidateName?: string } | null = null;
      if (rawVal) {
        const [pCode, cUid, ...rest] = rawVal.split('::');
        endorsement = {
          partyCode: pCode,
          ...(cUid ? { candidateUserId: cUid } : {}),
          ...(rest.length > 0 ? { candidateName: rest.join('::') } : {}),
        };
      }
      const next = await setPartyEndorsement(
        myParty.code,
        electionId,
        houseId,
        endorsement,
        sessionToken
      );
      onSnapshot(next);
      onNotify(
        endorsement
          ? 'Apoio oficial informativo registrado para a cédula dos filiados!'
          : 'Apoio oficial removido.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao registrar apoio oficial.');
    } finally {
      setBusy(false);
    }
  }

  const availableForCoalition = allParties.filter(
    (p) =>
      p.code !== myParty.code &&
      !myAlliances.includes(p.code) &&
      !sentProposals.includes(p.code) &&
      !receivedProposals.includes(p.code)
  );

  const otherPartiesList = allParties.filter((p) => {
    if (p.code === myParty.code) return false;
    if (otherScopeFilter === 'union') return p.scope === 'union';
    if (otherScopeFilter === 'regional') return p.scope === 'regional';
    return true;
  });

  const openElection = myRec.boardElection?.status === 'open' ? myRec.boardElection : null;

  return (
    <div className="space-y-5">
      {/* Cabeçalho Institucional do Partido */}
      <div className="rounded-2xl border border-[#d4af37]/35 bg-gradient-to-br from-[#182C61] via-[#122354] to-[#182C61] overflow-hidden shadow-lg">
        <div className="h-2.5 w-full" style={{ backgroundColor: myParty.color }} />
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 min-w-0">
            <PartyLogoBadge code={myParty.code} className="w-[180px] sm:w-[210px] h-auto rounded-xl shadow-md shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                Meu Partido · {myParty.scope === 'union' ? 'Legenda da União' : `Regional (${getNation(myParty.nationScope).name})`}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                {myParty.name}
              </h2>
              <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2 mt-0.5">
                <span>Ideologia: {myParty.ideology}</span>
                <span>·</span>
                <span className="font-mono-num">{myMembers.length} filiado(s)</span>
                <span>·</span>
                <span className={isBoardRegular ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                  {isBoardRegular ? 'Regularizada' : 'Vacância na Mesa'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleAffiliate('IND')}
            className="px-4 py-2 rounded-xl border border-rose-400/45 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Desfiliar-se</span>
          </button>
        </div>
      </div>

      {/* Sub-abas Horizontais Roláveis */}
      <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-hide p-1.5 rounded-2xl bg-[#122354] border border-[#d4af37]/25">
        {partyTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                active
                  ? 'bg-[#d4af37] text-[#0b1120] shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. ABA VISÃO GERAL */}
      {activeTab === 'visao_geral' && (
        <div className="space-y-5">
          <PartyRebellionPanel
            partyCode={myParty.code}
            partyName={myParty.name}
            partyRec={myRec}
            world={world}
            me={me}
            citizens={citizens}
            onSnapshot={onSnapshot}
            onNotify={onNotify}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-white">Identidade Partidária</h3>
              <span className="text-[11px] font-semibold text-[#d4af37]">
                Registro Oficial: {myParty.code}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">Nome Oficial</div>
                <div className="font-semibold text-white mt-1">{myParty.name}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">Sigla &amp; Cores Oficiais</div>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className="w-5 h-5 rounded-md border border-white/25 shrink-0"
                    style={{ backgroundColor: myParty.color }}
                  />
                  <span className="font-mono-num font-bold text-white">{myParty.code}</span>
                  <span className="text-slate-400 font-mono-num">({myParty.color})</span>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">Ideologia</div>
                <div className="font-semibold text-white mt-1">{myParty.ideology}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">Status de Regularidade</div>
                <div className={`font-bold mt-1 ${isBoardRegular ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {isBoardRegular ? 'Regularizada (Mesa Completa)' : 'Vacância / Eleição Pendente'}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="text-slate-300">
                Sua função atual: <strong className="text-[#d4af37]">{getMemberRoleLabel(me.userId)}</strong>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAffiliate('IND')}
                className="px-4 py-2 rounded-xl border border-rose-400/50 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 font-bold inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Desfiliar-se</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Resumo Orgânico</h3>
              <Users className="w-4 h-4 text-[#d4af37]" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                <div className="text-[10px] text-slate-400">Contagem de Membros</div>
                <div className="font-mono-num text-2xl font-bold text-white mt-1">
                  {myMembers.length}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40">
                <div className="text-[10px] text-slate-400">Alianças Ativas</div>
                <div className="font-mono-num text-2xl font-bold text-[#d4af37] mt-1">
                  {myAlliances.length}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold text-[#d4af37]">Direção Partidária</div>
              {boardSlots.map((slot) => (
                <div
                  key={slot.role}
                  className="px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-2"
                >
                  <span className="text-slate-400">{slot.label}</span>
                  <span className={`font-bold ${slot.occupantName ? 'text-white' : 'text-amber-300'}`}>
                    {slot.occupantName || 'Vago'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* ABA REBELIÃO & LIDERANÇA PARTIDÁRIA */}
      {activeTab === 'rebeliao' && (
        <div className="space-y-5">
          <PartyRebellionPanel
            partyCode={myParty.code}
            partyName={myParty.name}
            partyRec={myRec}
            world={world}
            me={me}
            citizens={citizens}
            onSnapshot={onSnapshot}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* 2. ABA FILIADOS (X) */}
      {activeTab === 'filiados' && (
        <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Filiados do {myParty.shortName} ({myMembers.length})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Membros registrados e status de atividade em tempo real.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Buscar filiado por nome ou cargo..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-white/15 bg-[#182C61]/85 text-xs text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          {filteredMembers.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-center text-xs text-slate-400">
              Nenhum filiado encontrado para esta busca.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredMembers.map((member) => {
                const roleLabel = getMemberRoleLabel(member.userId);
                const activity = getCitizenActivityDetails(
                  member,
                  Date.now(),
                  member.userId === me.userId
                );
                const isLeadership = roleLabel !== 'Filiado';

                return (
                  <div
                    key={member.userId}
                    className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CitizenAvatar
                        avatarUrl={member.avatarUrl}
                        avatar={member.avatar}
                        name={member.politicalName}
                        partyColor={myParty.color}
                        sizeClass="w-11 h-11"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {member.politicalName}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                          <span className={isLeadership ? 'font-bold text-[#d4af37]' : 'text-slate-300'}>
                            {roleLabel}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-400 truncate">
                            {getNation(member.nation).name}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-semibold">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${activity.dotClass}`} />
                      <span className="text-slate-200 whitespace-nowrap">{activity.label}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. ABA MESA DIRETORA */}
      {activeTab === 'mesa' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Composição Atual</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Os três cargos executivos que conduzem o partido e as coligações.
                </p>
              </div>
              <span
                className={`text-xs font-bold ${
                  isBoardRegular ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {isBoardRegular ? 'Mesa Regularizada' : 'Há cargo(s) vago(s)'}
              </span>
            </div>

            {/* 3 cards lado a lado */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {boardSlots.map((slot) => {
                const occupant = slot.occupantId
                  ? citizens.find((c) => c.userId === slot.occupantId) || null
                  : null;
                const displayName = occupant?.politicalName || slot.occupantName || 'Vago';
                const isOccupied = Boolean(slot.occupantId);
                const isMineSeat = slot.occupantId === me.userId;

                return (
                  <div
                    key={slot.role}
                    className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 text-xs ${
                      isOccupied
                        ? 'bg-[#182C61]/85 border-[#d4af37]/40'
                        : 'bg-[#182C61]/85/55 border-white/10'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#d4af37]">
                          {slot.label}
                        </span>
                        <Crown
                          className={`w-4 h-4 ${
                            isOccupied ? 'text-[#d4af37]' : 'text-slate-600'
                          }`}
                        />
                      </div>

                      <div className="flex items-center gap-3">
                        {isOccupied ? (
                          <CitizenAvatar
                            avatarUrl={occupant?.avatarUrl}
                            avatar={occupant?.avatar}
                            name={displayName}
                            partyColor={myParty.color}
                            sizeClass="w-12 h-12"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full border-2 border-dashed border-slate-600 bg-[#122354] flex items-center justify-center text-slate-500 shrink-0">
                            <Users className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div
                            className={`font-display text-base font-bold truncate ${
                              isOccupied ? 'text-white' : 'text-amber-300'
                            }`}
                          >
                            {displayName}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {isMineSeat
                              ? 'Você ocupa este cargo'
                              : isOccupied
                              ? 'Titular em exercício'
                              : 'Assento disponível'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {isMineSeat && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmResign({ role: slot.role, label: slot.label })}
                        className="w-full py-2 px-3 rounded-xl border border-rose-400/50 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <PenLine className="w-3.5 h-3.5" />
                        <span>Renunciar ao Cargo</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Painel de Controle Exclusivo da Mesa Diretora */}
            {isOfficer && myBoardSlot && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-[#182C61] via-[#122354] to-[#182C61] border border-[#d4af37]/40 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                    Painel de Controle da Mesa Diretora
                  </div>
                  <div className="text-xs text-slate-200 mt-0.5">
                    Ações exclusivas para <strong className="text-white">{myBoardSlot.label}</strong> do {myParty.shortName}.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setSplitModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] text-xs font-bold inline-flex items-center gap-2 shadow-sm transition-colors"
                  >
                    <Split className="w-4 h-4" />
                    <span>Dividir Votos na Eleição</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmResign({ role: myBoardSlot.role, label: myBoardSlot.label })
                    }
                    className="px-3.5 py-2 rounded-xl border border-rose-400/45 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Renunciar ao Cargo</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Histórico / Diário Oficial do Partido */}
          {(myRec.history || []).length > 0 && (
            <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#d4af37]" />
                <h3 className="font-display text-base font-bold text-white">
                  Histórico / Diário do Partido
                </h3>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {(myRec.history || []).slice(0, 15).map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                          entry.type === 'resignation'
                            ? 'bg-rose-500/20 text-rose-200 border border-rose-400/35'
                            : 'bg-[#d4af37]/20 text-[#f5d77a] border border-[#d4af37]/35'
                        }`}
                      >
                        {entry.type === 'resignation' ? 'Renúncia' : 'Estratégia'}
                      </span>
                      <span className="text-slate-100">{entry.text}</span>
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                      {getLondonClockFormatted(new Date(entry.createdAt))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Card Eleição da Mesa (voto secreto entre os filiados) */}
          <div className="rounded-2xl border border-[#d4af37]/30 bg-[#122354] p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37]">
                  <Vote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">Eleição da Mesa</h3>
                  <p className="text-[11px] text-slate-400">
                    Voto secreto entre os filiados para preencher cargos vagos ou renovar a diretoria.
                  </p>
                </div>
              </div>
              {openElection && (
                <span className="text-[11px] font-bold text-emerald-300">
                  Urna aberta até{' '}
                  {new Date(openElection.endsAt).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </div>

            {!openElection ? (
              <div className="p-4 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-bold text-white">Nenhuma votação ativa neste momento</div>
                  <div className="text-[11px] text-slate-400">
                    Qualquer filiado pode convocar eleição em voto secreto para preencher vagas ou renovar os cargos da Mesa.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={2}
                      max={1440}
                      value={durationMins}
                      onChange={(e) => setDurationMins(e.target.value)}
                      className="w-20 px-2.5 py-2 rounded-xl bg-[#122354] border border-white/15 font-mono-num text-white"
                      title="Duração em minutos"
                    />
                    <span className="text-[11px] text-slate-400">min</span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleOpenElection}
                    className="px-4 py-2.5 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] font-bold whitespace-nowrap"
                  >
                    Convocar eleição da Mesa
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {(
                    [
                      { role: 'president', label: 'Presidente' },
                      { role: 'vicePresident', label: 'Vice-Presidente' },
                      { role: 'secretaryGeneral', label: 'Secretário-Geral' },
                    ] as const
                  ).map(({ role, label }) => {
                    const cands = openElection.candidates?.[role] || [];
                    const votesMap = openElection.votes?.[role] || {};
                    const myVote = votesMap[me.userId];
                    const totalBallots = Object.keys(votesMap).length;
                    const alreadyCandidate = cands.some((c) => c.userId === me.userId);

                    return (
                      <div
                        key={role}
                        className="p-4 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-white">{label}</div>
                            <div className="text-[10px] text-slate-400 font-mono-num">
                              {totalBallots} voto(s) secreto(s)
                            </div>
                          </div>
                          {!alreadyCandidate && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleCandidate(role)}
                              className="px-2.5 py-1 rounded-lg bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] font-bold text-[11px]"
                            >
                              Candidatar-se
                            </button>
                          )}
                        </div>

                        {cands.length === 0 ? (
                          <div className="p-3 rounded-lg bg-[#122354] border border-white/10 text-[11px] text-slate-400">
                            Nenhum candidato inscrito ainda.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {cands.map((cand) => {
                              const selected = myVote === cand.userId;
                              return (
                                <button
                                  key={cand.userId}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleSecretVote(role, cand.userId)}
                                  className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                                    selected
                                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                                      : 'bg-[#122354] border-white/10 text-slate-200 hover:border-[#d4af37]/50'
                                  }`}
                                >
                                  <span className="truncate">{cand.nome}</span>
                                  <span className="text-[10px] shrink-0">
                                    {selected ? 'Seu voto' : 'Votar'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <span className="text-[11px] text-slate-400">
                    Os votos permanecem secretos durante a votação e são apurados ao encerrar.
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCloseElection}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
                  >
                    Encerrar e Proclamar Mesa
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3B. ABA SEDE / CHAT PRIVADO DO PARTIDO (EXCLUSIVO PARA FILIADOS) */}
      {activeTab === 'chat' && (
        <PartyChatPanel
          party={myParty}
          me={me}
          isOfficer={isOfficer}
          myRoleLabel={getMemberRoleLabel(me.userId)}
          onNotify={onNotify}
        />
      )}

      {/* 4. ABA ALIANÇAS */}
      {activeTab === 'aliancas' && (
        <div className="space-y-5 text-xs">
          {!canManageAlliances && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-[#d4af37]/35 text-amber-200 flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#d4af37] shrink-0" />
              <span>
                Enquanto a Mesa Diretora estiver completa, apenas seus membros (Presidente, Vice-Presidente ou Secretário-Geral) propõem, aceitam, recusam ou encerram alianças.
              </span>
            </div>
          )}

          {/* Alianças Ativas */}
          <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Handshake className="w-4 h-4 text-[#d4af37]" />
              <h3 className="font-display text-lg font-bold text-white">
                Alianças Ativas ({myAlliances.length})
              </h3>
            </div>

            {myAlliances.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-slate-400">
                Nenhuma coligação política ativa no momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {myAlliances.map((code) => {
                  const ally = getParty(code);
                  return (
                    <div
                      key={code}
                      className="p-4 rounded-xl bg-[#182C61]/85 border border-emerald-400/35 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center font-mono-num font-bold text-[11px] text-white shrink-0"
                          style={{ backgroundColor: ally.color }}
                        >
                          {ally.code}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{ally.shortName}</div>
                          <div className="text-[11px] text-emerald-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>
                              Coligação ativa ·{' '}
                              {ally.scope === 'union' ? 'União' : getNation(ally.nationScope).name}
                            </span>
                          </div>
                        </div>
                      </div>
                      {canManageAlliances && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAllianceAction(code, 'end')}
                          className="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white font-bold shrink-0"
                        >
                          Encerrar
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Propostas Recebidas & Enviadas */}
          {(receivedProposals.length > 0 || sentProposals.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {receivedProposals.length > 0 && (
                <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3">
                  <h4 className="font-display text-base font-bold text-white">
                    Propostas Recebidas ({receivedProposals.length})
                  </h4>
                  <div className="space-y-2.5">
                    {receivedProposals.map((code) => {
                      const other = getParty(code);
                      return (
                        <div
                          key={code}
                          className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-7 h-7 rounded-lg flex items-center justify-center font-mono-num font-bold text-[10px] text-white shrink-0"
                              style={{ backgroundColor: other.color }}
                            >
                              {other.code}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{other.shortName}</div>
                              <div className="text-[10px] text-amber-300">Convite de coligação</div>
                            </div>
                          </div>
                          {canManageAlliances && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAllianceAction(code, 'accept')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Aceitar</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleAllianceAction(code, 'reject')}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white font-bold inline-flex items-center gap-1"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Recusar</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {sentProposals.length > 0 && (
                <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3">
                  <h4 className="font-display text-base font-bold text-white">
                    Propostas Enviadas ({sentProposals.length})
                  </h4>
                  <div className="space-y-2.5">
                    {sentProposals.map((code) => {
                      const other = getParty(code);
                      return (
                        <div
                          key={code}
                          className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-7 h-7 rounded-lg flex items-center justify-center font-mono-num font-bold text-[10px] text-white shrink-0"
                              style={{ backgroundColor: other.color }}
                            >
                              {other.code}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{other.shortName}</div>
                              <div className="text-[10px] text-slate-400">Aguardando resposta</div>
                            </div>
                          </div>
                          {canManageAlliances && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleAllianceAction(code, 'cancel')}
                              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 font-bold"
                            >
                              Cancelar
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Lista de Partidos Disponíveis para Coligação */}
          <div className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">
              Partidos Disponíveis para Coligação ({availableForCoalition.length})
            </h3>
            {availableForCoalition.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#182C61]/85/60 border border-[#D4AF37]/40 text-slate-400">
                Todos os partidos disponíveis já possuem aliança ou proposta pendente.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {availableForCoalition.map((p) => {
                  const memberCount = citizens.filter((c) => c.party === p.code).length;
                  return (
                    <div
                      key={p.code}
                      className="p-4 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center font-mono-num font-bold text-[11px] text-white shrink-0"
                          style={{ backgroundColor: p.color }}
                        >
                          {p.code}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{p.shortName}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {p.scope === 'union' ? 'União' : `Regional · ${getNation(p.nationScope).name}`} · {memberCount} filiado(s)
                          </div>
                        </div>
                      </div>

                      {canManageAlliances && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAllianceAction(p.code, 'propose')}
                          className="px-3 py-1.5 rounded-lg bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] font-bold whitespace-nowrap shrink-0"
                        >
                          Propor Aliança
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

      {/* 4B. ABA ESTRATÉGIA ELEITORAL (DIVISÃO ESTRATÉGICA DE VOTOS & APOIO OFICIAL) */}
      {activeTab === 'estrategia' && (
        <div className="space-y-4">
          <div className="bg-[#122354] border border-[#d4af37]/30 rounded-2xl p-4 sm:p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center shrink-0">
                  <Split className="w-4 h-4 text-[#f5d77a]" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Divisão Estratégica de Votos &amp; Apoio Oficial
                  </h3>
                  <p className="text-xs text-slate-300">
                    Exclusivo da Mesa Diretora (Presidente, Vice-Presidente e Secretário-Geral) para evitar divisão desorganizada nas urnas.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isOfficer && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setSplitModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-[#d4af37] hover:bg-amber-400 text-[#0b1120] text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Split className="w-3.5 h-3.5" />
                    <span>Seleção em Lote</span>
                  </button>
                )}
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    isOfficer
                      ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40'
                      : 'bg-white/5 text-slate-300 border-white/15'
                  }`}
                >
                  {isOfficer ? 'Edição liberada (Mesa Diretora)' : 'Visualização (apenas direção edita)'}
                </span>
              </div>
            </div>
          </div>

          {activeElections.length === 0 ? (
            <div className="bg-[#122354] border border-white/10 rounded-2xl p-6 text-center text-xs text-slate-300 space-y-1.5">
              <Vote className="w-7 h-7 text-[#d4af37]/60 mx-auto" />
              <p className="font-bold text-white">Nenhuma eleição ativa no momento</p>
              <p>
                Quando houver pleitos em candidatura, campanha ou votação com candidatos deferidos do partido, as ferramentas de divisão estratégica aparecerão aqui.
              </p>
            </div>
          ) : (
            activeElections.map((el) => {
              const contested = getElectionContestedHouseIds(el);
              const fallbackHouse = getHouseIdFromOffice(el.office);
              return (
                <div
                  key={el.id}
                  className="bg-[#122354] border border-[#d4af37]/30 rounded-2xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
                        {el.status === 'voting'
                          ? 'Urnas Abertas'
                          : el.status === 'campaign'
                          ? 'Fase de Campanha'
                          : 'Candidaturas'}
                      </div>
                      <h4 className="font-display text-base font-bold text-white">
                        {sanitizeElectionTitlePt(el.title)}
                      </h4>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {contested.map((hId) => {
                      const allApproved = (el.candidates || []).filter(
                        (c) =>
                          (c.houseId || fallbackHouse) === hId &&
                          c.status === 'approved' &&
                          !isUnaffiliatedParty(c.party)
                      );
                      const ownCandidates = allApproved.filter((c) => c.party === myParty.code);
                      const otherCandidates = allApproved.filter((c) => c.party !== myParty.code);
                      const eligibleVoters = myMembers.filter(
                        (m) =>
                          hasActiveCivilRegistry(m, notaryDocs) &&
                          !isMonarchCitizen(m) &&
                          !isCitizenCurrentlyImprisoned(m) &&
                          (!isRegionalHouseId(hId) || m.nation === hId)
                      );
                      const splitsForHouse = myRec.voteSplits?.[el.id]?.[hId] || {};
                      const currentEndorsement = myRec.officialEndorsements?.[el.id]?.[hId] || null;
                      const currentEndorseValue = currentEndorsement
                        ? currentEndorsement.candidateUserId
                          ? `${currentEndorsement.partyCode}::${currentEndorsement.candidateUserId}::${currentEndorsement.candidateName || ''}`
                          : currentEndorsement.partyCode
                        : '';

                      return (
                        <div
                          key={`${el.id}-${hId}`}
                          className="p-4 rounded-xl bg-[#111c36] border border-white/10 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#f5d77a]">
                              {getContestedHouseLabel(hId)}
                            </span>
                            <span className="text-[11px] font-mono-num text-slate-300">
                              {ownCandidates.length} candidato(s) deferido(s) do partido · {eligibleVoters.length} filiado(s) apto(s)
                            </span>
                          </div>

                          {/* Caso 1: 2+ candidatos deferidos -> Divisão Estratégica de Votos */}
                          {ownCandidates.length >= 2 && (
                            <div className="space-y-3">
                              <div className="p-2.5 rounded-xl bg-[#d4af37]/10 border border-[#d4af37]/30 text-[11px] text-[#f5d77a]">
                                <strong>Divisão automática para candidatos:</strong> quem está concorrendo nesta Casa aparece automaticamente com sua própria candidatura na urna (concorrendo junto contra os demais partidos e o Voto em Branco), sem precisar ser dividido manualmente pela mesa diretora.
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {ownCandidates.map((cand) => {
                                  const assignedCount = eligibleVoters.filter((m) => {
                                    const isSelf = ownCandidates.some((c) => c.userId === m.userId);
                                    const effectiveId = isSelf
                                      ? m.userId
                                      : splitsForHouse[m.userId] || '';
                                    return effectiveId === cand.userId;
                                  }).length;
                                  return (
                                    <div
                                      key={cand.userId}
                                      className="p-2.5 rounded-xl bg-[#122354] border border-[#d4af37]/30 flex items-center justify-between gap-2 text-xs"
                                    >
                                      <span className="font-bold text-white truncate">
                                        {cand.politicalName}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full bg-[#d4af37]/20 text-[#f5d77a] font-mono-num text-[10px] font-bold shrink-0">
                                        {assignedCount} filiado(s)
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>

                              {isOfficer ? (
                                eligibleVoters.length === 0 ? (
                                  <p className="text-xs text-slate-400">
                                    Nenhum filiado com Registro Civil ativo apto a votar nesta Casa no momento.
                                  </p>
                                ) : (
                                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                                    {eligibleVoters.map((member) => {
                                      const isSelfCandidate = ownCandidates.some(
                                        (c) => c.userId === member.userId
                                      );
                                      const assigned = splitsForHouse[member.userId] || '';
                                      return (
                                        <div
                                          key={member.userId}
                                          className="p-2.5 rounded-xl bg-[#122354]/80 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <CitizenAvatar
                                              avatarUrl={member.avatarUrl}
                                              avatar={member.avatar}
                                              name={member.politicalName}
                                              partyColor={myParty.color}
                                              sizeClass="w-8 h-8"
                                              textClass="text-sm"
                                              roundedClass="rounded-lg"
                                            />
                                            <div className="min-w-0">
                                              <div className="font-bold text-white truncate">
                                                {member.politicalName}
                                              </div>
                                              <div className="text-[10px] text-slate-400">
                                                {getMemberRoleLabel(member.userId)} · {getNation(member.nation).name}
                                              </div>
                                            </div>
                                          </div>
                                          {isSelfCandidate ? (
                                            <span className="px-2.5 py-1.5 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/45 text-[11px] text-[#f5d77a] font-bold">
                                              Automático: própria candidatura
                                            </span>
                                          ) : (
                                            <select
                                              disabled={busy}
                                              value={assigned}
                                              onChange={(e) =>
                                                handleAssignVoteSplit(
                                                  el.id,
                                                  hId,
                                                  member.userId,
                                                  e.target.value
                                                )
                                              }
                                              className="px-2.5 py-1.5 rounded-lg bg-[#111c36] border border-[#d4af37]/35 text-[11px] text-white font-semibold max-w-[220px]"
                                            >
                                              <option value="">Livre (exibir todos do partido)</option>
                                              {ownCandidates.map((cand) => (
                                                <option key={cand.userId} value={cand.userId}>
                                                  Direcionar para: {cand.politicalName}
                                                </option>
                                              ))}
                                            </select>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )
                              ) : (
                                <div className="p-3 rounded-xl bg-[#122354]/70 border border-white/10 text-xs text-slate-200">
                                  {ownCandidates.some((c) => c.userId === me.userId) ? (
                                    <>
                                      Como você é candidato(a) deferido(a) nesta Casa, sua cédula exibirá automaticamente a sua própria candidatura ({' '}
                                      <strong className="text-[#f5d77a]">{me.politicalName}</strong> ) pelo {myParty.shortName}, concorrendo junto contra os demais partidos e o Voto em Branco.
                                    </>
                                  ) : splitsForHouse[me.userId] ? (
                                    <>
                                      A direção do partido designou sua cédula nesta Casa para{' '}
                                      <strong className="text-[#f5d77a]">
                                        {ownCandidates.find((c) => c.userId === splitsForHouse[me.userId])?.politicalName || 'candidato indicado'}
                                      </strong>
                                      . Candidatos de outros partidos e o Voto em Branco continuam visíveis normalmente.
                                    </>
                                  ) : (
                                    'A direção ainda não definiu uma designação específica para você — todos os candidatos deferidos do partido aparecerão normalmente na cédula.'
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Caso 2: 1 candidato deferido */}
                          {ownCandidates.length === 1 && (
                            <div className="p-3 rounded-xl bg-[#122354]/70 border border-white/10 text-xs text-slate-300">
                              O partido possui apenas <strong>1 candidato deferido</strong> nesta Casa (
                              <strong className="text-white">{ownCandidates[0].politicalName}</strong>). Não é necessária divisão estratégica; ele aparecerá normalmente junto aos demais partidos na cédula.
                            </div>
                          )}

                          {/* Caso 3: 0 candidatos deferidos -> Apoio Oficial Informativo */}
                          {ownCandidates.length === 0 && (
                            <div className="space-y-2.5">
                              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100 flex items-start gap-2">
                                <Star className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                                <div>
                                  O partido não possui candidatos deferidos nesta Casa. Na cédula oficial, os filiados verão livremente <strong>todos os candidatos de outros partidos</strong> (além do Voto em Branco).
                                </div>
                              </div>

                              {isOfficer ? (
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="text-slate-300 font-semibold">
                                    Apoio Oficial (apenas informativo):
                                  </span>
                                  <select
                                    disabled={busy}
                                    value={currentEndorseValue}
                                    onChange={(e) => handleSaveEndorsement(el.id, hId, e.target.value)}
                                    className="px-3 py-1.5 rounded-lg bg-[#122354] border border-[#d4af37]/35 text-xs text-white"
                                  >
                                    <option value="">Sem apoio oficial declarado</option>
                                    {UK_PARTIES.filter((p) => p.code !== 'IND' && p.code !== myParty.code).map((p) => (
                                      <option key={`p-${p.code}`} value={p.code}>
                                        Partido aliado: {p.shortName} ({p.code})
                                      </option>
                                    ))}
                                    {otherCandidates.map((cand) => (
                                      <option
                                        key={`c-${cand.userId}`}
                                        value={`${cand.party}::${cand.userId}::${cand.politicalName}`}
                                      >
                                        Candidato(a): {cand.politicalName} ({cand.party})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              ) : (
                                currentEndorsement && (
                                  <div className="p-2.5 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 text-xs text-[#f5d77a]">
                                    <strong>Apoio Oficial da Direção (informativo):</strong>{' '}
                                    {currentEndorsement.candidateName
                                      ? `${currentEndorsement.candidateName} (${getParty(currentEndorsement.partyCode).shortName})`
                                      : getParty(currentEndorsement.partyCode).name}
                                  </div>
                                )
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 5. ABA OUTROS PARTIDOS */}
      {activeTab === 'outros' && (
        <div className="space-y-4">
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-hide p-1.5 rounded-2xl bg-[#122354] border border-[#d4af37]/25">
            {[
              { id: 'todos' as const, label: 'Todos' },
              { id: 'union' as const, label: 'União' },
              { id: 'regional' as const, label: 'Regionais' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOtherScopeFilter(f.id)}
                className={`shrink-0 whitespace-nowrap px-4 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  otherScopeFilter === f.id
                    ? 'bg-[#d4af37] text-[#0b1120]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {otherPartiesList.map((p) => {
              const members = citizens.filter((c) => c.party === p.code);
              const rec = world.parties?.[p.code];
              const boardReady = Boolean(
                rec?.boardValid && rec?.presidentId && rec?.vicePresidentId && rec?.secretaryGeneralId
              );
              const allyCount = (rec?.alliances || []).length;

              return (
                <div
                  key={p.code}
                  className="rounded-2xl border border-[#d4af37]/25 bg-[#122354] overflow-hidden text-xs"
                >
                  <PartyLogoBadge code={p.code} variant="banner" />
                  <div className="px-4 pt-3 pb-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-slate-400">
                          <span className="font-mono-num font-bold text-[#d4af37]">{p.code}</span> ·{' '}
                          {p.scope === 'union' ? 'União' : `Regional · ${getNation(p.nationScope).name}`}
                        </div>
                        <h4 className="font-display text-lg font-bold text-white truncate">
                          {p.shortName}
                        </h4>
                        <div className="text-[11px] text-slate-400">{p.ideology}</div>
                      </div>
                      <span className="font-mono-num font-bold text-white">
                        {members.length} filiado(s)
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-[11px]">
                      <div className="p-2 rounded-lg bg-[#182C61]/85">
                        <div className="text-slate-400">Presidente</div>
                        <div className="font-bold text-white truncate">
                          {rec?.presidentName || 'Vago'}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#182C61]/85">
                        <div className="text-slate-400">Vice-Pres.</div>
                        <div className="font-bold text-white truncate">
                          {rec?.vicePresidentName || 'Vago'}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#182C61]/85">
                        <div className="text-slate-400">Sec.-Geral</div>
                        <div className="font-bold text-white truncate">
                          {rec?.secretaryGeneralName || 'Vago'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#d4af37]" />
                        {boardReady ? 'Mesa Regularizada' : 'Mesa com vacância'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-300" />
                        {allyCount} aliança(s)
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal de Divisão Estratégica de Votos em Lote (Exclusivo Mesa Diretora) */}
      <PartyVoteSplitModal
        open={splitModalOpen}
        onClose={() => setSplitModalOpen(false)}
        party={myParty}
        partyRecord={myRec}
        members={myMembers}
        elections={elections}
        notaryDocs={notaryDocs}
        getMemberRoleLabel={getMemberRoleLabel}
        sessionToken={sessionToken}
        onSnapshot={onSnapshot}
        onNotify={onNotify}
      />

      {/* Modal de Confirmação de Renúncia ao Cargo (sem window.confirm) */}
      {confirmResign && (
        <div
          className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !busy && setConfirmResign(null)}
        >
          <div
            className="max-w-md w-full rounded-3xl bg-[#122354] border border-rose-400/45 p-6 space-y-4 text-white text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center mx-auto text-rose-300">
              <LogOut className="w-6 h-6" />
            </div>
            <h3 className="font-display text-xl font-bold">
              Confirmar Renúncia Formal
            </h3>
            <p className="text-xs text-slate-200 leading-relaxed">
              Tem certeza que deseja renunciar ao cargo de{' '}
              <strong className="text-[#f5d77a]">{confirmResign.label}</strong> do partido? Esta ação deixará a cadeira vaga imediatamente.
            </p>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmResign(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmResignSeat}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-bold text-white"
              >
                {busy ? 'Renunciando...' : 'Confirmar Renúncia'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
