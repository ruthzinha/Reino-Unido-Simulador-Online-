import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  BookOpen,
  Building2,
  ChevronRight,
  Coins,
  Compass,
  Gavel,
  Landmark,
  LineChart,
  Newspaper,
  PartyPopper,
  Percent,
  ScrollText,
  Sparkles,
  ThumbsUp,
  TrendingUp,
  Users,
  Vote,
  Wine,
} from 'lucide-react';
import {
  formatGBP,
  getNation,
  getNewYearCountdown,
  getParty,
  type SeasonalPreviewMode,
} from '../../data/ukData';
import type {
  ApprovalRating,
  Bill,
  Citizen,
  Company,
  Election,
  GameSnapshot,
  InternalElection,
  OpinionPoll,
  WorldState,
} from '../../types/game';
import { resignOffice } from '../../services/worldService';
import { getCitizenOffices, getResignableOffices } from '../../utils/citizenOffices';
import { getGenderedCitizenNoun } from '../../utils/gender';
import { hasPendingVoteInInternalElection } from '../../utils/internalElections';
import { ArtDecoGoldFrame, CitizenAvatar, CrownSvg } from '../UkSymbols';

interface HomeViewProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  bills: Bill[];
  elections: Election[];
  internalElections?: InternalElection[];
  polls: OpinionPoll[];
  approvals?: ApprovalRating[];
  companies: Company[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  seasonalPreviewMode?: SeasonalPreviewMode;
  onSnapshot: (snap: GameSnapshot) => void;
  onNavigate: (
    tab: 'home' | 'comms' | 'powers' | 'elections' | 'gazette' | 'more',
    sub?: string
  ) => void;
  onOpenProfile: (citizen: Citizen) => void;
  onOpenTutorial: () => void;
  onVoteBill: (bill: Bill, choice: 'aye' | 'no' | 'abstain') => Promise<void>;
  onNotify: (msg: string) => void;
}

export function HomeView({
  world,
  me,
  citizens,
  bills,
  elections,
  internalElections = [],
  polls,
  approvals = [],
  companies,
  isRoyalAdmin,
  sessionToken,
  seasonalPreviewMode = 'auto',
  onSnapshot,
  onNavigate,
  onOpenProfile,
  onOpenTutorial,
  onVoteBill,
  onNotify,
}: HomeViewProps) {
  const [confirmResignHome, setConfirmResignHome] = useState(false);
  const [busy, setBusy] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const myParty = getParty(me.party);
  const myNation = getNation(me.nation);
  const myOffices = getCitizenOffices(me, world);
  const resignableOffices = getResignableOffices(me, world, companies);
  const isPM = world.pmUserId === me.userId && !isRoyalAdmin;

  async function handleResignOfficeHome() {
    setBusy(true);
    try {
      const next = await resignOffice(sessionToken);
      onSnapshot(next);
      setConfirmResignHome(false);
      onNotify('Renúncia confirmada! Cargo limpo no banco e vaga liberada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível renunciar ao cargo.');
    } finally {
      setBusy(false);
    }
  }

  const activeBills = bills.filter(
    (b) => b.status === 'commons_debate' || b.status === 'lords_review'
  );
  const awaitingAssent = bills.filter((b) => b.status === 'awaiting_royal_assent');
  const openElections = elections.filter((e) => e.status !== 'finished');
  const pendingSabatinas = (world.sabatinas || []).filter((s) => s.status === 'pending');
  const pendingCompanies = companies.filter((c) => !c.authorized && !c.rejected);
  const myCompanies = companies.filter((c) => c.ownerId === me.userId && c.authorized);
  const openTenders = (world.tenders || []).filter((t) => t.status === 'open');

  const myBillsCount = bills.filter((b) => b.authorId === me.userId).length;
  const totalWealth = me.balanceGBP + me.savingsGBP;

  // "Sua vez" — immediate player & state action queue
  const urgentTasks: {
    id: string;
    badge: string;
    colorClass: string;
    title: string;
    subtitle: string;
    actionLabel: string;
    onClick: () => void;
  }[] = [];

  const pendingApprovals = citizens.filter((c) => !c.isRoyalty && c.approvalStatus === 'pending');
  if (isRoyalAdmin && pendingApprovals.length > 0) {
    urgentTasks.push({
      id: 'task_approvals',
      badge: 'Cadastros',
      colorClass: 'bg-emerald-500 text-slate-950',
      title: `${pendingApprovals.length} conta(s) aguardando aceitação`,
      subtitle: 'Aceite novos jogadores no Painel da Coroa.',
      actionLabel: 'Aceitar',
      onClick: () => onNavigate('more', 'royal_admin'),
    });
  }

  if ((isRoyalAdmin || isPM) && pendingCompanies.length > 0) {
    urgentTasks.push({
      id: 'task_comp_auth',
      badge: 'Empresas',
      colorClass: 'bg-cyan-400 text-slate-950',
      title: `${pendingCompanies.length} empresa(s) aguardando alvará`,
      subtitle: 'Autorize ou recuse novos registros empresariais.',
      actionLabel: 'Analisar',
      onClick: () => onNavigate('more', 'companies'),
    });
  }

  if (isRoyalAdmin && awaitingAssent.length > 0) {
    urgentTasks.push({
      id: 'task_assent',
      badge: 'Coroa',
      colorClass: 'bg-amber-400 text-slate-950',
      title: `${awaitingAssent.length} lei(s) aguardando Sanção Real`,
      subtitle: 'Aprovadas pelos Comuns e Lordes.',
      actionLabel: 'Decidir',
      onClick: () => onNavigate('powers', 'crown'),
    });
  }

  for (const el of openElections.slice(0, 2)) {
    const isJoined = el.candidates?.some((c) => c.userId === me.userId);
    if (el.status === 'voting' && !el.hasVoted) {
      urgentTasks.push({
        id: `task_vote_${el.id}`,
        badge: 'Urna',
        colorClass: 'bg-rose-500 text-white',
        title: el.title,
        subtitle: 'Votação aberta agora.',
        actionLabel: 'Votar',
        onClick: () => onNavigate('elections'),
      });
    } else if ((el.status === 'candidacy' || el.status === 'campaign') && !isJoined && !isRoyalAdmin) {
      urgentTasks.push({
        id: `task_cand_${el.id}`,
        badge: el.status === 'campaign' ? 'Campanha' : 'Eleição',
        colorClass: 'bg-sky-400 text-slate-950',
        title: el.title,
        subtitle: el.status === 'campaign' ? 'Fase de campanha ativa.' : 'Candidaturas abertas.',
        actionLabel: 'Ver',
        onClick: () => onNavigate('elections'),
      });
    }
  }

  for (const iel of internalElections) {
    if (hasPendingVoteInInternalElection(iel, me, world)) {
      urgentTasks.push({
        id: `task_internal_${iel.id}`,
        badge: 'Eleição Interna',
        colorClass: 'bg-amber-400 text-slate-950',
        title: `Eleição Interna aberta em ${iel.institutionName}`,
        subtitle: `Votar agora — ${iel.title}`,
        actionLabel: 'Votar',
        onClick: () => onNavigate('elections', `internal:${iel.id}`),
      });
    }
  }

  const unvotedBills = activeBills.filter((b) => !b.votedBy?.includes(me.userId));
  if (!isRoyalAdmin && unvotedBills.length > 0) {
    urgentTasks.push({
      id: `task_bill_${unvotedBills[0].id}`,
      badge: unvotedBills[0].status === 'commons_debate' ? 'Comuns' : 'Lordes',
      colorClass: 'bg-indigo-500 text-white',
      title: `${unvotedBills[0].number}: ${unvotedBills[0].title}`,
      subtitle: 'Projeto de lei aberto para seu voto.',
      actionLabel: 'Votar',
      onClick: () =>
        onNavigate('powers', unvotedBills[0].status === 'commons_debate' ? 'commons' : 'lords'),
    });
  }

  if (!isRoyalAdmin && pendingSabatinas.length > 0) {
    urgentTasks.push({
      id: 'task_sab',
      badge: 'Sabatina',
      colorClass: 'bg-purple-500 text-white',
      title: `${pendingSabatinas.length} Sabatina(s) na Suprema Corte`,
      subtitle: 'Votação na Câmara dos Lordes.',
      actionLabel: 'Votar',
      onClick: () => onNavigate('powers', 'judiciary'),
    });
  }

  if (myCompanies.length > 0 && openTenders.length > 0) {
    urgentTasks.push({
      id: 'task_tender',
      badge: 'Licitação',
      colorClass: 'bg-amber-400 text-slate-950',
      title: `${openTenders[0].title}`,
      subtitle: `Orçamento: ${formatGBP(openTenders[0].budgetGBP)} · Envie proposta`,
      actionLabel: 'Disputar',
      onClick: () => onNavigate('more', 'companies'),
    });
  }

  const unansweredPoll = polls.find((p) => !p.votedBy.includes(me.userId));
  if (unansweredPoll) {
    urgentTasks.push({
      id: `task_poll_${unansweredPoll.id}`,
      badge: 'Enquete',
      colorClass: 'bg-teal-400 text-slate-950',
      title: unansweredPoll.question,
      subtitle: 'Pesquisa de opinião aberta.',
      actionLabel: 'Opinar',
      onClick: () => onNavigate('more', 'polls'),
    });
  }

  // Colorful Quick Access Icon Grid
  const quickIcons = [
    {
      label: 'Gazeta Oficial',
      icon: Newspaper,
      colorClass: 'from-sky-500 to-blue-600 shadow-sky-900/40',
      onClick: () => onNavigate('gazette'),
    },
    {
      label: 'Urnas',
      icon: Vote,
      colorClass: 'from-emerald-500 to-teal-600 shadow-emerald-900/40',
      onClick: () => onNavigate('elections'),
    },
    {
      label: 'Bolsa Londres',
      icon: LineChart,
      colorClass: 'from-violet-500 to-purple-600 shadow-purple-900/40',
      onClick: () => onNavigate('more', 'stock_exchange'),
    },
    {
      label: 'Empresas',
      icon: Building2,
      colorClass: 'from-amber-500 to-orange-600 shadow-orange-900/40',
      onClick: () => onNavigate('more', 'companies'),
    },
    {
      label: 'Leis',
      icon: ScrollText,
      colorClass: 'from-indigo-500 to-blue-700 shadow-indigo-900/40',
      onClick: () => onNavigate('powers', 'commons'),
    },
    {
      label: 'Justiça',
      icon: Gavel,
      colorClass: 'from-rose-500 to-red-700 shadow-rose-900/40',
      onClick: () => onNavigate('powers', 'judiciary'),
    },
    {
      label: 'Banco (£)',
      icon: Coins,
      colorClass: 'from-emerald-600 to-green-700 shadow-emerald-900/40',
      onClick: () => onNavigate('more', 'bank'),
    },
    {
      label: 'Mapas & Guia',
      icon: Compass,
      colorClass: 'from-cyan-500 to-sky-600 shadow-cyan-900/40',
      onClick: () => onNavigate('elections', 'map'),
    },
  ];

  // Government Approval calculation
  const totalApprovals = approvals.length;
  const approveCount = approvals.filter(
    (a) => a.stance === 'aprovo' || (!a.stance && a.stars >= 4)
  ).length;
  const reproveCount = approvals.filter(
    (a) => a.stance === 'reprovo' || (!a.stance && a.stars <= 2)
  ).length;
  const approvePct = totalApprovals ? Math.round((approveCount / totalApprovals) * 100) : 0;
  const reprovePct = totalApprovals ? Math.round((reproveCount / totalApprovals) * 100) : 0;

  const nyCountdown = getNewYearCountdown(currentTime, 2027);

  return (
    <div className="space-y-5">
      {/* BANNER EXCLUSIVO DE ANO NOVO 2027 (SEM DATA REDUNDANTE) */}
      <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/45 bg-gradient-to-r from-[#071124] via-[#0F244F] to-[#071124] shadow-xl px-5 py-5 sm:px-7 sm:py-6 text-center">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(212,175,55,0.22),transparent_62%)]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,rgba(245,215,122,0.12),transparent_55%)]"
          aria-hidden="true"
        />
        <ArtDecoGoldFrame compact />

        <div className="relative z-20 max-w-2xl mx-auto space-y-3">
          <div className="flex items-center justify-center gap-3 text-[#F5D77A]">
            <PartyPopper className="w-4 h-4 sm:w-5 sm:h-5 opacity-90 shrink-0" strokeWidth={1.75} />
            <span className="text-[11px] sm:text-xs font-semibold tracking-[0.18em] uppercase text-[#F5D77A]">
              Celebração de Réveillon · Reino Unido
            </span>
            <Wine className="w-4 h-4 sm:w-5 sm:h-5 opacity-90 shrink-0" strokeWidth={1.75} />
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight flex items-center justify-center gap-2.5 flex-wrap">
            <Sparkles className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.75} />
            <span className="bg-gradient-to-r from-[#FFF3C4] via-[#F5D77A] to-[#D4AF37] bg-clip-text text-transparent">
              Feliz 2027
            </span>
            <span className="text-white/40 font-normal">•</span>
            <span className="text-white">Contagem Regressiva para o Ano Novo</span>
            <Sparkles className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.75} />
          </h1>

          {nyCountdown.isPast ? (
            <div className="pt-1 font-display text-lg font-bold text-[#F5D77A]">
              Um próspero e feliz 2027 a todo o Reino Unido!
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:gap-3 max-w-md mx-auto pt-1">
              {[
                { label: 'Dias', value: String(nyCountdown.days) },
                { label: 'Horas', value: String(nyCountdown.hours).padStart(2, '0') },
                { label: 'Min', value: String(nyCountdown.minutes).padStart(2, '0') },
                { label: 'Seg', value: String(nyCountdown.seconds).padStart(2, '0') },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className="rounded-2xl bg-[#07132B]/80 border border-[#D4AF37]/35 px-2 py-2.5 sm:py-3 shadow-inner"
                >
                  <div className="font-mono-num tabular-nums text-xl sm:text-3xl font-bold text-[#F5D77A] leading-none">
                    {unit.value}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-medium text-slate-300 mt-1">
                    {unit.label}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: PLAYER IDENTITY HEADER + QUICK ACCESS APP GRID + SUA VEZ */}
        <div className="lg:col-span-6 space-y-5">
          {/* 1. COMPACT IDENTITY & CARGOS HEADER */}
          <section className="relative rounded-3xl overflow-hidden bg-[#07132B] text-white shadow-xl border border-[#D4AF37]/40">
            <img
              src="/assets/aistudio/image_57f72b53_6c79dedf.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-[center_36%] opacity-50 brightness-95 saturate-110"
            />
            <div
              className="absolute inset-0 bg-gradient-to-br from-[#071124]/75 via-[#0B1C3E]/60 to-[#071124]/92 pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 bg-gradient-to-tr from-[#D4AF37]/12 via-transparent to-[#FBBF24]/12 pointer-events-none"
              aria-hidden="true"
            />
            <ArtDecoGoldFrame compact />

            <div className="relative z-20 p-4 sm:p-5 space-y-3.5">
              {/* Top Action Row (sem data redundante) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-[#F5D77A]/90 tracking-wide">
                  {myNation.name} · {myNation.capital}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onOpenTutorial}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-slate-100 text-[11px] font-semibold transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Guia</span>
                  </button>
                  {isRoyalAdmin && (
                    <button
                      type="button"
                      onClick={() => onNavigate('more', 'royal_admin')}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] text-[11px] font-bold transition-colors"
                    >
                      <CrownSvg className="w-3.5 h-3.5" />
                      <span>Painel da Coroa</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Player Identity */}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenProfile(me)}
                  className="flex items-center gap-3 min-w-0 text-left group"
                >
                  <CitizenAvatar
                    avatarUrl={me.avatarUrl}
                    avatar={me.avatar}
                    name={me.politicalName}
                    partyColor={myParty.color}
                    sizeClass="w-13 h-13"
                    textClass="text-2xl"
                    roundedClass="rounded-full"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h1 className="font-display text-xl sm:text-2xl font-bold text-white truncate group-hover:text-amber-200 transition-colors">
                        {me.politicalName}
                      </h1>
                      {me.verified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                      {(me.isRoyalty || me.isRoyalMember) && <CrownSvg className="w-4 h-4 shrink-0" />}
                    </div>
                    <div className="text-xs text-blue-100/85 truncate">
                      @{me.handle || me.userId.slice(0, 8)} · {myParty.shortName} · {myNation.name} ({myNation.capital})
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('more', 'profile_edit')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold shrink-0 transition-colors whitespace-nowrap"
                >
                  Editar Perfil
                </button>
              </div>

              {/* Offices */}
              <div className="flex flex-wrap gap-1.5">
                {myOffices.length > 0 ? (
                  myOffices.map((cargo) => (
                    <span
                      key={cargo}
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                        cargo.includes('Monarca') || cargo.includes('Casa Real')
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/18 text-white border border-white/15'
                      }`}
                    >
                      {cargo}
                    </span>
                  ))
                ) : (
                  <span className="px-2.5 py-0.5 rounded-lg bg-white/15 text-[11px] font-semibold text-blue-100">
                    {getGenderedCitizenNoun(me.gender)} · Sem cargo eletivo ainda
                  </span>
                )}
              </div>

              {!isRoyalAdmin && resignableOffices.length > 0 && (
                <div className="pt-0.5">
                  {!confirmResignHome ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmResignHome(true)}
                      className="px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/45 text-amber-200 text-[11px] font-bold transition-colors"
                    >
                      Renunciar ao Cargo
                    </button>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-black/35 border border-amber-300/40 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-amber-100">
                        Confirmar renúncia de <strong>{resignableOffices.join(', ')}</strong>? A vaga será liberada imediatamente.
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleResignOfficeHome}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
                        >
                          Confirmar Renúncia
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResignHome(false)}
                          className="px-2.5 py-1 rounded-lg border border-white/25 text-white"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 3 Player Stats */}
              <div className="grid grid-cols-3 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onNavigate('more', 'bank')}
                  className="text-left rounded-2xl bg-black/25 hover:bg-black/35 px-3 py-2.5 transition-colors min-w-0"
                >
                  <div className="text-[10px] text-blue-100/75">Patrimônio</div>
                  <div className="font-mono-num text-sm sm:text-base font-bold text-white truncate">
                    {formatGBP(totalWealth)}
                  </div>
                  <div className="text-[10px] text-emerald-300 font-semibold truncate">conta + tesouro</div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('more', 'rankings')}
                  className="text-left rounded-2xl bg-black/25 hover:bg-black/35 px-3 py-2.5 transition-colors min-w-0"
                >
                  <div className="text-[10px] text-blue-100/75">Pontos</div>
                  <div className="font-mono-num text-sm sm:text-base font-bold text-white truncate">
                    {me.popularity}
                  </div>
                  <div className="text-[10px] text-amber-300 font-semibold truncate">popularidade</div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('powers', 'commons')}
                  className="text-left rounded-2xl bg-black/25 hover:bg-black/35 px-3 py-2.5 transition-colors min-w-0"
                >
                  <div className="text-[10px] text-blue-100/75">Projetos</div>
                  <div className="font-mono-num text-sm sm:text-base font-bold text-white truncate">
                    {myBillsCount}
                  </div>
                  <div className="text-[10px] text-sky-300 font-semibold truncate">de sua autoria</div>
                </button>
              </div>
            </div>
          </section>

          {/* 2. APP-STYLE QUICK ACCESS ICON GRID (NOBLE NAVY + ROYAL GOLD ART DÉCO 2027) */}
          <section className="relative overflow-hidden bg-[var(--card)] border border-[#D4AF37]/35 rounded-2xl p-4 space-y-3 shadow-sm">
            <ArtDecoGoldFrame compact />
            <div className="relative z-20 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">Acesso Rápido</h2>
              <span className="text-[11px] text-slate-400">Serviços do Reino Unido</span>
            </div>
            <div className="relative z-20 grid grid-cols-4 gap-2.5">
              {quickIcons.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-[#0D1E42] active:scale-95 transition-all group"
                  >
                    <div
                      className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${act.colorClass} text-white flex items-center justify-center shadow-md ring-1 ring-white/20 group-hover:scale-105 transition-transform`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={2} />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-200 group-hover:text-white text-center leading-tight">
                      {act.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. "SUA VEZ" IMMEDIATE TASKS */}
          <section className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">Sua vez</h2>
              <span className="font-mono-num text-[11px] text-amber-300 font-bold">
                {urgentTasks.length} pendência(s)
              </span>
            </div>

            {urgentTasks.length === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                Tudo em dia! Você já votou nas pautas abertas e pode acompanhar a Gazeta Oficial ou os debates nos Poderes.
              </div>
            ) : (
              <div className="space-y-2">
                {urgentTasks.slice(0, 6).map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={task.onClick}
                    className="w-full min-h-[52px] text-left p-3 rounded-xl bg-[var(--paper-2)] hover:bg-white/10 border border-[var(--line)] transition-colors flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${task.colorClass}`}
                        >
                          {task.badge}
                        </span>
                        <span className="text-xs font-bold text-white truncate">{task.title}</span>
                      </div>
                      <div className="text-[11px] text-[var(--ink-soft)] truncate mt-0.5">
                        {task.subtitle}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 shrink-0 whitespace-nowrap">
                      {task.actionLabel}
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: HIGHLIGHTED ECONOMY & GOVERNMENT APPROVAL + WESTMINSTER AGENDA */}
        <div className="lg:col-span-6 space-y-5">
          {/* 4. HIGHLIGHTED ECONOMY & GOVERNMENT APPROVAL BLOCK */}
          <section className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#0A1E45] via-[#0F2758] to-[#0B1938] border border-amber-300/35 p-5 space-y-4 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Landmark className="w-4 h-4 text-amber-300" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Painel do País · Banco da Inglaterra
                  </div>
                  <h2 className="font-display text-lg font-bold text-white leading-tight">
                    Economia & Aprovação
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('more', 'bank')}
                className="text-xs font-bold text-amber-300 hover:underline whitespace-nowrap"
              >
                Banco Central →
              </button>
            </div>

            {/* Colored Economic Indicators Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-400/35 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-amber-200/85">
                  <span>Juros</span>
                  <Percent className="w-3.5 h-3.5 text-amber-300" />
                </div>
                <div className="font-mono-num text-xl font-bold text-amber-300">
                  {world.bankRate.toFixed(2)}%
                </div>
                <div className="text-[10px] text-amber-100/70">Taxa básica</div>
              </div>

              <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-400/35 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-rose-200/85">
                  <span>Inflação</span>
                  <TrendingUp className="w-3.5 h-3.5 text-rose-300" />
                </div>
                <div className="font-mono-num text-xl font-bold text-rose-300">
                  {world.inflation.toFixed(1)}%
                </div>
                <div className="text-[10px] text-rose-100/70">Preços anuais</div>
              </div>

              <div className="p-3.5 rounded-2xl bg-sky-500/12 border border-sky-400/35 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-sky-200/85">
                  <span>Desemprego</span>
                  <Users className="w-3.5 h-3.5 text-sky-300" />
                </div>
                <div className="font-mono-num text-xl font-bold text-sky-300">
                  {world.unemployment.toFixed(1)}%
                </div>
                <div className="text-[10px] text-sky-100/70">Força de trabalho</div>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-400/35 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-200/85">
                  <span>PIB</span>
                  <LineChart className="w-3.5 h-3.5 text-emerald-300" />
                </div>
                <div className="font-mono-num text-xl font-bold text-emerald-300">
                  {world.gdpGrowth >= 0 ? `+${world.gdpGrowth.toFixed(1)}%` : `${world.gdpGrowth.toFixed(1)}%`}
                </div>
                <div className="text-[10px] text-emerald-100/70">Crescimento</div>
              </div>
            </div>

            {/* Government Approval Bar & Prominent Action Button */}
            <div className="p-4 rounded-2xl bg-black/30 border border-white/15 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">Aprovação do Governo</div>
                  <div className="text-[11px] text-blue-100/75 font-mono-num">
                    {totalApprovals} avaliação(ões) registrada(s)
                  </div>
                </div>
                <div className="font-mono-num text-sm font-bold">
                  {totalApprovals ? (
                    <span>
                      <span className="text-emerald-300">{approvePct}% Aprovo</span>
                      <span className="text-white/40 mx-1.5">·</span>
                      <span className="text-rose-300">{reprovePct}% Reprovo</span>
                    </span>
                  ) : (
                    <span className="text-blue-100/70">Sem votos ainda</span>
                  )}
                </div>
              </div>

              <div className="w-full h-3 rounded-full bg-white/10 overflow-hidden flex">
                <div
                  className="bg-gradient-to-r from-emerald-500 to-emerald-400 h-full transition-all"
                  style={{ width: `${approvePct}%` }}
                />
                <div
                  className="bg-gradient-to-r from-rose-500 to-rose-400 h-full transition-all"
                  style={{ width: `${reprovePct}%` }}
                />
              </div>

              <button
                type="button"
                onClick={() => onNavigate('more', 'polls')}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
              >
                <ThumbsUp className="w-4 h-4" />
                <span>Avaliar Governo</span>
              </button>
            </div>
          </section>

          {/* 5. QUICK SUMMARY: PAUTA DE WESTMINSTER */}
          <section className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScrollText className="w-4 h-4 text-amber-300 shrink-0" />
                <h2 className="font-display text-base font-bold text-white">Pauta de Westminster</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('powers', 'commons')}
                className="text-xs font-semibold text-amber-300 hover:underline whitespace-nowrap"
              >
                Abrir Comuns →
              </button>
            </div>

            {activeBills.length === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                Nenhum projeto de lei em votação no momento.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeBills.slice(0, 3).map((bill) => (
                  <div
                    key={bill.id}
                    className="p-3.5 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-amber-300 font-bold">
                        {bill.number} · {bill.status === 'commons_debate' ? 'Câmara dos Comuns' : 'Câmara dos Lordes'}
                      </span>
                      <span className="font-mono-num text-[var(--ink-soft)]">
                        Sim {bill.yesVotes} · Não {bill.noVotes}
                      </span>
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-white leading-snug">
                      {bill.title}
                    </div>
                    {!isRoyalAdmin && (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onVoteBill(bill, 'aye')}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                        >
                          Votar Sim
                        </button>
                        <button
                          type="button"
                          onClick={() => onVoteBill(bill, 'no')}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors"
                        >
                          Votar Não
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
