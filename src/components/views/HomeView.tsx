import React, { useState } from 'react';
import {
  BadgeCheck,
  BookOpen,
  Building2,
  ChevronRight,
  Coins,
  Compass,
  Gavel,
  Heart,
  ImagePlus,
  Landmark,
  LineChart,
  Megaphone,
  MessageCircle,
  Newspaper,
  Repeat2,
  ScrollText,
  Send,
  Trash2,
  TrendingUp,
  Vote,
  X,
} from 'lucide-react';
import {
  SOCIAL_NETWORK_NAME,
  UK_ASSETS,
  formatGBP,
  getNation,
  getParty,
  getPartyCodeOrLabel,
  getSeasonalGifts,
  getUkSeasonMode,
  isUnaffiliatedParty,
} from '../../data/ukData';
import type {
  AgoraPost,
  ApprovalRating,
  Bill,
  ChatMessage,
  ChristmasClaim,
  Citizen,
  Company,
  Election,
  GameSnapshot,
  GazetteEntry,
  OpinionPoll,
  WorldState,
} from '../../types/game';
import {
  commentAgoraPost,
  createAgoraPost,
  likeAgoraPost,
  repostAgoraPost,
  resignOffice,
  sendChatMessage,
} from '../../services/worldService';
import { formatRelativeTime, getCitizenOffices, getResignableOffices } from '../../utils/citizenOffices';
import { getGenderedCitizenNoun } from '../../utils/gender';
import { resizeImageToDataUrl } from '../../utils/imageUpload';
import { isOfficialPostType, resolvePostAuthorVisual } from '../../utils/postAuthorIdentity';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { CitizenAvatar, CrownSvg, GiftBoxSvg, RoyalCoatOfArmsSvg, UnionJackSvg } from '../UkSymbols';
import { StoryViewerModal, type StorySlide } from '../StoryViewerModal';

interface HomeViewProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  bills: Bill[];
  elections: Election[];
  posts: AgoraPost[];
  gazette: GazetteEntry[];
  polls: OpinionPoll[];
  approvals?: ApprovalRating[];
  claims: ChristmasClaim[];
  companies: Company[];
  chats: Record<string, ChatMessage[]>;
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNavigate: (tab: 'home' | 'powers' | 'elections' | 'comms' | 'more', sub?: string) => void;
  onOpenProfile: (citizen: Citizen) => void;
  onOpenTutorial: () => void;
  onVoteBill: (bill: Bill, choice: 'aye' | 'no' | 'abstain') => Promise<void>;
  onClaimGift: (giftKey: string, label: string, rewardGBP: number) => Promise<void>;
  onNotify: (msg: string) => void;
}

type TrayId = 'gazette' | 'lse' | 'votes' | 'chat' | null;

export function HomeView({
  world,
  me,
  citizens,
  bills,
  elections,
  posts,
  gazette,
  polls,
  approvals = [],
  claims,
  companies,
  chats,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNavigate,
  onOpenProfile,
  onOpenTutorial,
  onVoteBill,
  onClaimGift,
  onNotify,
}: HomeViewProps) {
  const [storyIndex, setStoryIndex] = useState<number | null>(null);
  const [activeTray, setActiveTray] = useState<TrayId>(null);
  const [trayChatDraft, setTrayChatDraft] = useState('');

  const [postText, setPostText] = useState('');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [postDocUrl, setPostDocUrl] = useState('');
  const [postPdfName, setPostPdfName] = useState('');
  const [postPdfDataUrl, setPostPdfDataUrl] = useState('');
  const [postTag, setPostTag] = useState<AgoraPost['tag']>('debate');
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [confirmResignHome, setConfirmResignHome] = useState(false);
  const [busy, setBusy] = useState(false);

  const myParty = getParty(me.party);
  const myNation = getNation(me.nation);
  const myOffices = getCitizenOffices(me, world);
  const resignableOffices = getResignableOffices(me, world, companies);
  const citizensById = Object.fromEntries(citizens.map((c) => [c.userId, c]));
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
  const listedCompanies = companies.filter((c) => c.authorized && (c.ipoActive || c.ticker));
  const pendingCompanies = companies.filter((c) => !c.authorized && !c.rejected);
  const myCompanies = companies.filter((c) => c.ownerId === me.userId && c.authorized);
  const openTenders = (world.tenders || []).filter((t) => t.status === 'open');
  const generalChat = chats['westminster_geral'] || [];

  const seasonMode = getUkSeasonMode(world.christmasMode);
  const seasonalGifts = getSeasonalGifts(seasonMode);
  const isNewYear = seasonMode === 'new_year';

  const todayClaims = claims.filter((c) => c.day === world.day);
  const claimedKeys = new Set(todayClaims.map((c) => c.giftKey));
  const homeGift = seasonalGifts[0];

  const myBillsCount = bills.filter((b) => b.authorId === me.userId).length;
  const totalWealth = me.balanceGBP + me.savingsGBP;

  // LSE-UK index value calculated from listed shares
  const lseIndex = listedCompanies.length
    ? Math.round(
        1000 +
          listedCompanies.reduce((acc, c) => acc + c.sharePriceGBP * 8, 0) /
            listedCompanies.length
      )
    : 1000;

  const stories: (StorySlide & { label: string; ring: string })[] = [
    {
      id: 'st_agora',
      label: SOCIAL_NETWORK_NAME,
      ring: 'from-sky-400 via-blue-500 to-indigo-600',
      emoji: '📣',
      gradient: 'from-[#0F2859] via-[#1D4ED8] to-[#312E81]',
      title: posts[0] ? `${posts[0].authorName}` : SOCIAL_NETWORK_NAME,
      subtitle: `${posts.length} publicações ativas`,
      body:
        posts[0]?.content ||
        'Publique fotos, propostas, reposts e jornais independentes na rede social política do Reino Unido.',
      ctaLabel: `Abrir ${SOCIAL_NETWORK_NAME}`,
      ctaAction: () => onNavigate('comms', 'agora'),
    },
    {
      id: 'st_lse',
      label: 'Bolsa de Londres',
      ring: 'from-emerald-400 via-cyan-500 to-blue-600',
      emoji: '📈',
      gradient: 'from-[#064E3B] via-[#047857] to-[#0F172A]',
      title: `Índice da Bolsa · ${lseIndex} pts`,
      subtitle: `${listedCompanies.length} ações negociadas`,
      body: listedCompanies[0]
        ? `${listedCompanies[0].ticker || listedCompanies[0].companyNumber}: ${listedCompanies[0].name} cotada a ${formatGBP(listedCompanies[0].sharePriceGBP)}.`
        : 'Abra uma empresa ou banco de investimentos e lance ações na Bolsa de Valores de Londres!',
      ctaLabel: 'Abrir Bolsa de Londres',
      ctaAction: () => onNavigate('more', 'stock_exchange'),
    },
    {
      id: 'st_gazette',
      label: 'Gazeta Oficial',
      ring: 'from-amber-400 via-rose-500 to-indigo-600',
      emoji: '🗞️',
      gradient: 'from-[#4C1D95] via-[#7C2D12] to-[#0F172A]',
      title: gazette[0]?.title || 'Edição do Dia em Westminster',
      subtitle: 'Gazeta Oficial do Reino Unido',
      body:
        gazette[0]?.body ||
        'Acompanhe a Gazeta Oficial do Reino Unido com atos da Família Real, 10 Downing Street, Parlamento, Regiões, Suprema Corte e Comissão Eleitoral.',
      ctaLabel: 'Abrir Gazeta Oficial',
      ctaAction: () => onNavigate('comms', 'gazette'),
    },
    {
      id: 'st_regions',
      label: 'Mapas & Regiões',
      ring: 'from-red-500 via-amber-500 to-blue-600',
      emoji: '🗺️',
      gradient: 'from-[#7F1D1D] via-[#012169] to-[#0F172A]',
      title: `${myNation.name} · ${myNation.capital}`,
      subtitle: 'Inglaterra · Escócia · Gales · Irlanda do Norte',
      body: 'Explore os mapas dedicados do Reino Unido e das Regiões com distritos eleitorais e casas legislativas.',
      ctaLabel: 'Abrir Mapa Eleitoral',
      ctaAction: () => onNavigate('elections', 'map'),
    },
    {
      id: 'st_christmas',
      label: isNewYear ? 'Ano Novo Real' : 'Natal Real',
      ring: isNewYear
        ? 'from-amber-400 via-sky-400 to-indigo-600'
        : 'from-rose-500 via-amber-400 to-emerald-500',
      emoji: isNewYear ? '🎆' : '🎁',
      gradient: isNewYear
        ? 'from-[#0F172A] via-[#1E3A8A] to-[#7C2D12]'
        : 'from-[#9F1239] via-[#B45309] to-[#064E3B]',
      title: isNewYear
        ? `Ano Novo no Reino Unido (${todayClaims.length}/${seasonalGifts.length})`
        : `Presentes de Natal (${todayClaims.length}/${seasonalGifts.length})`,
      subtitle: `Dia ${world.day} · Ciclo ${world.cycle || 1}`,
      body: isNewYear
        ? 'Celebre a virada em Londres, no Parlamento e no Festival de Ano Novo em Edimburgo recolhendo bônus especiais!'
        : 'Recolha bônus natalinos em Londres, Westminster, Suprema Corte e Banco Central.',
      ctaLabel: 'Ir ao Banco (£)',
      ctaAction: () => onNavigate('more', 'bank'),
    },
  ];

  // Comprehensive Governa-style "Sua vez" pending action queue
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

  // Governa-style 4x2 colorful quick icons
  const quickIcons = [
    {
      label: 'Urnas',
      gradient: 'from-blue-500 to-indigo-700',
      icon: Vote,
      onClick: () => onNavigate('elections'),
    },
    {
      label: 'Bolsa Londres',
      gradient: 'from-emerald-500 to-teal-700',
      icon: LineChart,
      onClick: () => onNavigate('more', 'stock_exchange'),
    },
    {
      label: 'Empresas',
      gradient: 'from-cyan-500 to-blue-700',
      icon: Building2,
      onClick: () => onNavigate('more', 'companies'),
    },
    {
      label: 'Leis',
      gradient: 'from-rose-500 to-red-700',
      icon: ScrollText,
      onClick: () => onNavigate('powers', 'commons'),
    },
    {
      label: 'Justiça',
      gradient: 'from-purple-500 to-violet-700',
      icon: Gavel,
      onClick: () => onNavigate('powers', 'judiciary'),
    },
    {
      label: 'Banco (£)',
      gradient: 'from-amber-400 to-orange-600',
      icon: Coins,
      onClick: () => onNavigate('more', 'bank'),
    },
    {
      label: 'Mapas',
      gradient: 'from-pink-500 to-rose-700',
      icon: Compass,
      onClick: () => onNavigate('elections', 'map'),
    },
    {
      label: 'Como Jogar',
      gradient: 'from-indigo-500 to-slate-800',
      icon: BookOpen,
      onClick: onOpenTutorial,
    },
  ];

  async function handlePickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 720, false, 0.82);
      setPostImageUrl(dataUrl);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível carregar a foto.');
    }
  }

  async function handlePublishPost(e: React.FormEvent) {
    e.preventDefault();
    if (!postText.trim() && !postImageUrl && !postDocUrl.trim() && !postPdfDataUrl) return;
    setBusy(true);
    try {
      const next = await createAgoraPost(postText, postTag, sessionToken, postImageUrl || undefined, undefined, {
        postAsType: 'personal',
        docUrl: postDocUrl.trim() || undefined,
        pdfName: postPdfName || undefined,
        pdfDataUrl: postPdfDataUrl || undefined,
      });
      onSnapshot(next);
      setPostText('');
      setPostImageUrl('');
      setPostDocUrl('');
      setPostPdfName('');
      setPostPdfDataUrl('');
      onNotify(`Publicado na ${SOCIAL_NETWORK_NAME}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLike(postId: string) {
    try {
      const next = await likeAgoraPost(postId, sessionToken);
      onSnapshot(next);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao curtir.');
    }
  }

  async function handleRepost(postId: string) {
    try {
      const next = await repostAgoraPost(postId, '', sessionToken);
      onSnapshot(next);
      onNotify(`Repostado na ${SOCIAL_NETWORK_NAME}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao repostar.');
    }
  }

  async function handleSendComment(postId: string) {
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    setBusy(true);
    try {
      const next = await commentAgoraPost(postId, text, sessionToken);
      onSnapshot(next);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao comentar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTrayChatSend(e: React.FormEvent) {
    e.preventDefault();
    if (!trayChatDraft.trim()) return;
    setBusy(true);
    try {
      const next = await sendChatMessage('westminster_geral', trayChatDraft, sessionToken);
      onSnapshot(next);
      setTrayChatDraft('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT / CENTER COLUMN: GOVERNA-STYLE HERO + STORIES + BANDEJA + REDE BRITÂNIA */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. COMPACT GOVERNA-STYLE IDENTITY & CARGOS HERO */}
          <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#0F2859] via-[#193A7A] to-[#63122A] text-white shadow-lg border border-amber-300/20">
            <img
              src={UK_ASSETS.buckingham}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-15 mix-blend-luminosity"
            />
            <div className="relative p-4 sm:p-5 space-y-3.5">
              {/* Top Chips Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/25 border border-white/15 text-[11px] font-semibold">
                    <UnionJackSvg className="w-4 h-2.5" />
                    <span className="font-mono-num">
                      Dia {world.day} · Ciclo {world.cycle || 1}
                    </span>
                    <span>·</span>
                    <span>{world.parliamentDissolved ? 'Dissolvido' : 'Westminster'}</span>
                  </span>
                  {seasonMode !== 'regular' && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-xs ${
                        isNewYear
                          ? 'bg-gradient-to-r from-amber-400 to-sky-500 text-slate-950'
                          : 'bg-gradient-to-r from-rose-600 to-red-700 text-white'
                      }`}
                    >
                      {isNewYear ? 'Ano Novo Real' : 'Natal Real'}
                    </span>
                  )}
                </div>
                {isRoyalAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate('more', 'royal_admin')}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold transition-colors"
                  >
                    <CrownSvg className="w-3.5 h-3.5" />
                    <span>Painel da Coroa</span>
                  </button>
                )}
              </div>

              {/* Compact Identity Row */}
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
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold shrink-0 transition-colors"
                >
                  Editar Perfil
                </button>
              </div>

              {/* Active Cargos Pills */}
              <div className="flex flex-wrap gap-1.5">
                {myOffices.length > 0 ? (
                  myOffices.map((cargo) => (
                    <span
                      key={cargo}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        cargo.includes('Monarca') || cargo.includes('Casa Real')
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/18 text-white border border-white/15'
                      }`}
                    >
                      {cargo}
                    </span>
                  ))
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold text-blue-100">
                    {getGenderedCitizenNoun(me.gender)} · Sem cargo eletivo ainda
                  </span>
                )}
              </div>

              {!isRoyalAdmin && resignableOffices.length > 0 && (
                <div className="pt-1">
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

              {/* 3 Compact Translucent Stat Pills */}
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

          {/* 2. CLICKABLE CIRCULAR DESTAQUES (STORIES) */}
          <section className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-3.5">
            <div className="flex items-center gap-4 overflow-x-auto pb-1">
              {stories.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStoryIndex(idx)}
                  className="flex flex-col items-center gap-1.5 shrink-0 group"
                >
                  <div className={`p-[2.5px] rounded-full bg-gradient-to-tr ${st.ring} shadow-sm group-hover:scale-105 transition-transform`}>
                    <div className="w-13 h-13 rounded-full bg-[#0C1B3A] border-2 border-[#0C1B3A] flex items-center justify-center">
                      {st.id === 'st_agora' && <Megaphone className="w-5 h-5 text-sky-300" />}
                      {st.id === 'st_lse' && <TrendingUp className="w-5 h-5 text-emerald-300" />}
                      {st.id === 'st_gazette' && <Newspaper className="w-5 h-5 text-amber-300" />}
                      {st.id === 'st_regions' && <Compass className="w-5 h-5 text-rose-300" />}
                      {st.id === 'st_christmas' && <GiftBoxSvg className="w-6 h-6" />}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--ink)] max-w-[84px] truncate">
                    {st.label}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* 3. GOVERNA-STYLE BANDEJA QUICK LIVE TRAYS */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTray('gazette')}
              className="p-3 rounded-2xl bg-gradient-to-br from-[#1B3A7A] to-[#0D214A] border border-sky-400/25 text-left hover:brightness-110 transition-all"
            >
              <div className="flex items-center justify-between">
                <Newspaper className="w-4 h-4 text-amber-300" />
                <span className="text-[10px] font-mono-num text-sky-200">{gazette.length}</span>
              </div>
              <div className="text-xs font-bold text-white mt-1.5">Gazeta Oficial</div>
              <div className="text-[10px] text-blue-200/75 truncate">Gazeta do Reino Unido</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTray('lse')}
              className="p-3 rounded-2xl bg-gradient-to-br from-[#0B5345] to-[#08332B] border border-emerald-400/25 text-left hover:brightness-110 transition-all"
            >
              <div className="flex items-center justify-between">
                <LineChart className="w-4 h-4 text-emerald-300" />
                <span className="text-[10px] font-mono-num text-emerald-200">{lseIndex}</span>
              </div>
              <div className="text-xs font-bold text-white mt-1.5">Bolsa de Londres</div>
              <div className="text-[10px] text-emerald-100/75 truncate">{listedCompanies.length} ações</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTray('votes')}
              className="p-3 rounded-2xl bg-gradient-to-br from-[#78122E] to-[#4A0B1D] border border-rose-400/25 text-left hover:brightness-110 transition-all"
            >
              <div className="flex items-center justify-between">
                <Vote className="w-4 h-4 text-rose-200" />
                <span className="text-[10px] font-mono-num text-rose-200">
                  {activeBills.length + openElections.length}
                </span>
              </div>
              <div className="text-xs font-bold text-white mt-1.5">Votações</div>
              <div className="text-[10px] text-rose-100/75 truncate">Urnas e leis</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTray('chat')}
              className="p-3 rounded-2xl bg-gradient-to-br from-[#4338CA] to-[#241E75] border border-indigo-400/25 text-left hover:brightness-110 transition-all"
            >
              <div className="flex items-center justify-between">
                <MessageCircle className="w-4 h-4 text-indigo-200" />
                <span className="text-[10px] font-mono-num text-indigo-200">{generalChat.length}</span>
              </div>
              <div className="text-xs font-bold text-white mt-1.5">Bate-papo Geral</div>
              <div className="text-[10px] text-indigo-100/75 truncate">Westminster ao vivo</div>
            </button>
          </section>

          {/* 4. REDE BRITÂNIA SOCIAL BANNER + COMPOSER + FEED */}
          <section className="space-y-3.5">
            <button
              type="button"
              onClick={() => onNavigate('comms', 'agora')}
              className="w-full text-left rounded-2xl p-3.5 bg-gradient-to-r from-[#17397A] via-[#264B9E] to-[#6B132C] border border-sky-400/25 text-white flex items-center justify-between gap-3 shadow-sm hover:brightness-110 transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Megaphone className="w-5 h-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-base font-bold">{SOCIAL_NETWORK_NAME}</span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-num">
                      {posts.length} publicações
                    </span>
                  </div>
                  <div className="text-xs text-blue-100/85 truncate">
                    {posts[0]
                      ? `${posts[0].postAsLabel || posts[0].authorName}: ${posts[0].content || 'Publicou uma mídia'}`
                      : 'Publicações de cidadãos, jornais, secretarias e instituições'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:flex -space-x-2">
                  {citizens.slice(0, 3).map((c) => (
                    <CitizenAvatar
                      key={c.userId}
                      avatarUrl={c.avatarUrl}
                      avatar={c.avatar}
                      name={c.politicalName}
                      partyColor={getParty(c.party).color}
                      sizeClass="w-7 h-7"
                      textClass="text-xs"
                      roundedClass="rounded-full"
                    />
                  ))}
                </div>
                <ChevronRight className="w-5 h-5 text-amber-300" />
              </div>
            </button>

            <form
              onSubmit={handlePublishPost}
              className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <CitizenAvatar
                  avatarUrl={me.avatarUrl}
                  avatar={me.avatar}
                  name={me.politicalName}
                  partyColor={myParty.color}
                  sizeClass="w-10 h-10"
                  textClass="text-lg"
                  roundedClass="rounded-full"
                />
                <textarea
                  rows={2}
                  maxLength={500}
                  value={postText}
                  onChange={(e) => setPostText(e.target.value)}
                  placeholder={`Compartilhe uma foto, proposta ou opinião na ${SOCIAL_NETWORK_NAME}...`}
                  className="flex-1 px-3.5 py-2.5 rounded-2xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-[var(--ink)] placeholder:text-[var(--ink-soft)] focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              {postImageUrl && (
                <div className="relative rounded-2xl overflow-hidden border border-[var(--line)] bg-black/25">
                  <img src={postImageUrl} alt="Prévia da foto" className="w-full max-h-56 object-cover" />
                  <button
                    type="button"
                    onClick={() => setPostImageUrl('')}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/75 text-white hover:bg-rose-600"
                    aria-label="Remover foto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <AttachmentPicker
                compact
                docUrl={postDocUrl}
                pdfName={postPdfName}
                pdfDataUrl={postPdfDataUrl}
                onChangeDocUrl={setPostDocUrl}
                onChangePdf={(name, data) => {
                  setPostPdfName(name);
                  setPostPdfDataUrl(data);
                }}
                onError={onNotify}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <select
                    value={postTag}
                    onChange={(e) => setPostTag(e.target.value as AgoraPost['tag'])}
                    className="px-2.5 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-[var(--ink)]"
                  >
                    <option value="debate">Debate</option>
                    <option value="campanha">Campanha</option>
                    <option value="economia">Economia</option>
                    <option value="coroa">Coroa</option>
                    <option value="imprensa">Imprensa</option>
                  </select>

                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] hover:bg-[#1A3873] text-xs font-semibold text-amber-200 transition-colors">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Foto</span>
                    <input type="file" accept="image/*" onChange={handlePickPhoto} className="hidden" />
                  </label>

                  <button
                    type="button"
                    onClick={() => onNavigate('comms', 'agora')}
                    className="px-2.5 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-[11px] font-semibold text-sky-300 hover:text-white"
                  >
                    Publicar como órgão →
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy || (!postText.trim() && !postImageUrl && !postDocUrl.trim() && !postPdfDataUrl)}
                  className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#C8102E] to-[#9E0B24] hover:brightness-110 text-white text-xs font-bold disabled:opacity-45 flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Publicar</span>
                </button>
              </div>
            </form>

            {/* Social Feed Posts */}
            <div className="space-y-3">
              {posts.length === 0 ? (
                <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-6 text-center space-y-2">
                  <Megaphone className="w-7 h-7 mx-auto text-amber-300" />
                  <div className="text-sm font-bold">Mural da {SOCIAL_NETWORK_NAME}</div>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Ainda não há publicações. Escreva a primeira mensagem ou envie uma foto acima!
                  </p>
                </div>
              ) : (
                posts.slice(0, 6).map((p) => {
                  const partyObj = getParty(p.authorParty);
                  const liveAuthor = citizensById[p.authorId];
                  const avatarUrl = liveAuthor?.avatarUrl || p.authorAvatarUrl;
                  const avatar = liveAuthor?.avatar || p.authorAvatar;
                  const activeCargo = liveAuthor
                    ? getCitizenOffices(liveAuthor, world)[0]
                    : p.authorTitle;
                  const likedByMe = (p.likedBy || []).includes(me.userId);
                  const comments = p.comments || [];
                  const commentsVisible = Boolean(openComments[p.id]);
                  const isBoosted = Boolean(p.boostedUntil && p.boostedUntil > Date.now());
                  const authorVisual = resolvePostAuthorVisual(
                    p.postAsType,
                    p.postAsId,
                    p.postAsLabel,
                    p.authorParty,
                    p.journalName
                  );
                  const isOfficial = isOfficialPostType(p.postAsType);

                  return (
                    <article
                      key={p.id}
                      className={`bg-[var(--card)] border rounded-2xl p-4 space-y-3 shadow-sm ${
                        isOfficial
                          ? 'border-sky-400/45'
                          : isBoosted
                          ? 'border-amber-400/60'
                          : 'border-[var(--line)]'
                      }`}
                    >
                      {p.repostAuthorName && (
                        <div className="text-[11px] text-sky-300 flex items-center gap-1">
                          <Repeat2 className="w-3.5 h-3.5" />
                          <span>Repostado de {p.repostAuthorName}</span>
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-2">
                        {authorVisual ? (
                          <div className="flex items-center gap-2.5 min-w-0">
                            {p.postAsType === 'crown' ? (
                              <div className="w-10 h-10 rounded-xl bg-[#081530] border-2 border-amber-400 flex items-center justify-center shrink-0 p-1">
                                <RoyalCoatOfArmsSvg className="w-8 h-8" />
                              </div>
                            ) : (
                              <img
                                src={authorVisual.imageUrl}
                                alt={authorVisual.title}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-xl object-cover shrink-0 border-2 bg-[#081530]"
                                style={{ borderColor: authorVisual.accentColor }}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-sm text-white truncate">
                                  {authorVisual.title}
                                </span>
                                {isOfficial && (
                                  <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" aria-label="Selo Oficial" />
                                )}
                                {isOfficial && (
                                  <span className="text-[10px] font-semibold text-sky-300">
                                    · {p.postAsBadge || authorVisual.badge}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--ink-soft)] truncate">
                                Por{' '}
                                <button
                                  type="button"
                                  onClick={() => liveAuthor && onOpenProfile(liveAuthor)}
                                  className="font-semibold text-amber-200 hover:underline"
                                >
                                  {liveAuthor?.politicalName || p.authorName}
                                </button>{' '}
                                · {formatRelativeTime(p.createdAt)}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => liveAuthor && onOpenProfile(liveAuthor)}
                            className="flex items-center gap-2.5 min-w-0 text-left group"
                          >
                            <CitizenAvatar
                              avatarUrl={avatarUrl}
                              avatar={avatar}
                              name={p.authorName}
                              partyColor={partyObj.color}
                              sizeClass="w-10 h-10"
                              textClass="text-lg"
                              roundedClass="rounded-full"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-sm text-white group-hover:text-amber-300 transition-colors truncate">
                                  {liveAuthor?.politicalName || p.authorName}
                                </span>
                                {(liveAuthor?.verified || p.authorVerified) && (
                                  <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                )}
                                {!isUnaffiliatedParty(liveAuthor?.party || p.authorParty) ? (
                                  <span
                                    className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                    style={{ backgroundColor: partyObj.color }}
                                  >
                                    {getPartyCodeOrLabel(liveAuthor?.party || p.authorParty)}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-[var(--ink-soft)]">
                                    Sem partido
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--ink-soft)] truncate">
                                {activeCargo || getGenderedCitizenNoun(liveAuthor?.gender)} ·{' '}
                                {formatRelativeTime(p.createdAt)}
                              </div>
                            </div>
                          </button>
                        )}
                        <span className="text-[10px] font-bold uppercase text-amber-200 shrink-0">
                          {isOfficial ? 'Oficial' : isBoosted ? 'Impulsionado' : p.tag}
                        </span>
                      </div>

                      {p.content && (
                        <p className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--ink)]">
                          {p.content}
                        </p>
                      )}

                      {p.repostContent && (
                        <div className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs text-blue-100/85">
                          <div className="font-bold text-amber-200 mb-0.5">{p.repostAuthorName}</div>
                          {p.repostContent}
                        </div>
                      )}

                      {p.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setZoomImageUrl(p.imageUrl || null)}
                          className="block w-full rounded-2xl overflow-hidden border border-[var(--line)] bg-black/25 hover:opacity-95 transition-opacity"
                        >
                          <img
                            src={p.imageUrl}
                            alt={`Foto de ${p.authorName}`}
                            className="w-full max-h-80 object-cover"
                          />
                        </button>
                      )}

                      <AttachmentBadges docUrl={p.docUrl} pdfName={p.pdfName} pdfDataUrl={p.pdfDataUrl} />

                      <div className="flex items-center justify-between pt-1 border-t border-[var(--line)]/70">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleLike(p.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors font-mono-num ${
                              likedByMe
                                ? 'bg-rose-500 text-white'
                                : 'bg-[var(--paper-2)] text-[var(--ink-soft)] hover:text-white'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${likedByMe ? 'fill-current' : ''}`} />
                            <span>{p.likesCount}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setOpenComments((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--paper-2)] text-xs font-semibold text-[var(--ink-soft)] hover:text-white font-mono-num"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>{comments.length}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRepost(p.id)}
                            title="Repostar"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--paper-2)] text-xs font-semibold text-[var(--ink-soft)] hover:text-sky-300"
                          >
                            <Repeat2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onNavigate('comms', 'agora')}
                          className="text-[11px] font-semibold text-amber-300 hover:underline"
                        >
                          Abrir {SOCIAL_NETWORK_NAME} →
                        </button>
                      </div>

                      {commentsVisible && (
                        <div className="pt-2 space-y-2 border-t border-[var(--line)]/60">
                          {comments.map((cm) => {
                            const cmAuthor = citizensById[cm.authorId];
                            return (
                              <div
                                key={cm.id}
                                className="flex items-start gap-2 p-2.5 rounded-xl bg-[var(--paper-2)] text-xs"
                              >
                                <CitizenAvatar
                                  avatarUrl={cmAuthor?.avatarUrl || cm.authorAvatarUrl}
                                  avatar={cmAuthor?.avatar || cm.authorAvatar}
                                  name={cm.authorName}
                                  partyColor={getParty(cm.authorParty).color}
                                  sizeClass="w-7 h-7"
                                  textClass="text-xs"
                                  roundedClass="rounded-full"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-white truncate">{cm.authorName}</span>
                                    <span className="text-[10px] text-[var(--ink-soft)]">
                                      {formatRelativeTime(cm.createdAt)}
                                    </span>
                                  </div>
                                  <p className="text-[var(--ink)]/95 mt-0.5">{cm.text}</p>
                                </div>
                              </div>
                            );
                          })}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={300}
                              value={commentDrafts[p.id] || ''}
                              onChange={(e) =>
                                setCommentDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              placeholder="Escrever comentário..."
                              className="flex-1 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white"
                            />
                            <button
                              type="button"
                              disabled={busy || !(commentDrafts[p.id] || '').trim()}
                              onClick={() => handleSendComment(p.id)}
                              className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-45"
                            >
                              Enviar
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* RIGHT SOCIAL RAIL: SUA VEZ + 4x2 COLORFUL ICON GRID + NATAL + PAUTA + GAZETA */}
        <div className="lg:col-span-5 space-y-5">
          {/* Sua vez */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Sua vez</h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono-num ${
                  urgentTasks.length > 0 ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-slate-950'
                }`}
              >
                {urgentTasks.length}
              </span>
            </div>

            {urgentTasks.length === 0 ? (
              <div className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                <strong className="text-emerald-300">Tudo em dia!</strong> Nenhuma pendência imediata para você agora.
              </div>
            ) : (
              <div className="space-y-2">
                {urgentTasks.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${t.colorClass}`}>
                        {t.badge}
                      </span>
                      <div className="text-xs font-bold text-white mt-1 truncate">{t.title}</div>
                      <div className="text-[11px] text-[var(--ink-soft)] truncate">{t.subtitle}</div>
                    </div>
                    <button
                      type="button"
                      onClick={t.onClick}
                      className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shrink-0"
                    >
                      {t.actionLabel}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4x2 Colorful Quick Icons */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3 shadow-sm">
            <h3 className="font-display text-base font-bold text-white">Acesso Rápido</h3>
            <div className="grid grid-cols-4 gap-2.5">
              {quickIcons.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className="flex flex-col items-center gap-1.5 group"
                  >
                    <span
                      className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${act.gradient} text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--ink-soft)] group-hover:text-white text-center leading-tight">
                      {act.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seasonal Gift Banner (Natal until Dec 25 / Ano Novo UK Dec 26–Jan 6) */}
          {seasonMode !== 'regular' && (
            <div className="bg-gradient-to-r from-[#133372] via-[#1B3F8B] to-[#7A102A] text-white rounded-2xl p-4 border border-amber-400/35 shadow-sm flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <GiftBoxSvg className="w-10 h-10 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-amber-300 uppercase">
                    {isNewYear ? 'Ano Novo Real' : 'Natal Real'} ({todayClaims.length}/{seasonalGifts.length})
                  </div>
                  <div className="text-xs text-blue-100 truncate">
                    {isNewYear
                      ? 'Recolha bônus de Ano Novo em Londres e nas Regiões'
                      : 'Recolha bônus em £ nas instituições'}
                  </div>
                </div>
              </div>
              {!claimedKeys.has(homeGift.key) ? (
                <button
                  type="button"
                  onClick={() => onClaimGift(homeGift.key, homeGift.label, homeGift.rewardGBP)}
                  className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shrink-0"
                >
                  +{formatGBP(homeGift.rewardGBP)}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('more', 'bank')}
                  className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold shrink-0"
                >
                  Banco →
                </button>
              )}
            </div>
          )}

          {/* Compact Economy & Government Approval Card */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white">Economia & Aprovação</h3>
              <button
                type="button"
                onClick={() => onNavigate('more', 'polls')}
                className="text-xs font-semibold text-amber-300 hover:underline"
              >
                Avaliar Governo →
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
              <div className="p-2 rounded-xl bg-[var(--paper-2)]">
                <div className="text-[10px] text-[var(--ink-soft)]">Juros</div>
                <div className="font-mono-num font-bold text-amber-300">{world.bankRate.toFixed(2)}%</div>
              </div>
              <div className="p-2 rounded-xl bg-[var(--paper-2)]">
                <div className="text-[10px] text-[var(--ink-soft)]">Inflação</div>
                <div className="font-mono-num font-bold text-rose-300">{world.inflation.toFixed(1)}%</div>
              </div>
              <div className="p-2 rounded-xl bg-[var(--paper-2)]">
                <div className="text-[10px] text-[var(--ink-soft)]">Desemp.</div>
                <div className="font-mono-num font-bold text-sky-300">{world.unemployment.toFixed(1)}%</div>
              </div>
              <div className="p-2 rounded-xl bg-[var(--paper-2)]">
                <div className="text-[10px] text-[var(--ink-soft)]">PIB</div>
                <div className="font-mono-num font-bold text-emerald-300">{world.gdpGrowth.toFixed(1)}%</div>
              </div>
            </div>
            {(() => {
              const total = approvals.length;
              const appCount = approvals.filter((a) => a.stance === 'aprovo' || (!a.stance && a.stars >= 4)).length;
              const repCount = approvals.filter((a) => a.stance === 'reprovo' || (!a.stance && a.stars <= 2)).length;
              const appPct = total ? Math.round((appCount / total) * 100) : 0;
              const repPct = total ? Math.round((repCount / total) * 100) : 0;
              return (
                <div className="text-[11px] space-y-1">
                  <div className="flex justify-between text-[var(--ink-soft)]">
                    <span>Aprovação do Governo ({total} voto{total === 1 ? '' : 's'})</span>
                    <span className="font-mono-num font-bold text-emerald-300">
                      {total ? `${appPct}% Aprovo · ${repPct}% Reprovo` : 'Sem votos ainda'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--paper-2)] overflow-hidden flex">
                    <div className="bg-emerald-500 h-full" style={{ width: `${appPct}%` }} />
                    <div className="bg-rose-500 h-full" style={{ width: `${repPct}%` }} />
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Compact Pauta de Westminster */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white">Pauta de Westminster</h3>
              <button
                type="button"
                onClick={() => onNavigate('powers', 'commons')}
                className="text-xs font-semibold text-amber-300 hover:underline"
              >
                Abrir Comuns →
              </button>
            </div>
            {activeBills.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">
                Nenhum projeto em votação no momento.
              </p>
            ) : (
              <div className="space-y-2.5">
                {activeBills.slice(0, 2).map((bill) => (
                  <div key={bill.id} className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] space-y-2">
                    <div className="text-[11px] text-amber-300 font-bold">
                      {bill.number} · {bill.status === 'commons_debate' ? 'Comuns' : 'Lordes'}
                    </div>
                    <div className="text-xs font-bold text-white">{bill.title}</div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-[var(--ink-soft)]">
                      <span>Sim {bill.yesVotes} · Não {bill.noVotes}</span>
                      {!isRoyalAdmin && (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => onVoteBill(bill, 'aye')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            Sim
                          </button>
                          <button
                            type="button"
                            onClick={() => onVoteBill(bill, 'no')}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold"
                          >
                            Não
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Gazeta Oficial do Reino Unido */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Gazeta Oficial do Reino Unido</h3>
              <button
                type="button"
                onClick={() => onNavigate('comms', 'gazette')}
                className="text-xs font-semibold text-amber-300 hover:underline"
              >
                ver todos
              </button>
            </div>
            <div className="divide-y divide-[var(--line)]">
              {gazette.slice(0, 4).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onNavigate('comms', 'gazette')}
                  className="w-full text-left py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5 hover:opacity-90"
                >
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      g.type === 'royal_proclamation' || g.type === 'royal_assent'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{g.title}</div>
                    <div className="text-[11px] text-[var(--ink-soft)] truncate">
                      {g.authorName} · {formatRelativeTime(g.createdAt)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Story Slideshow Modal */}
      <StoryViewerModal
        stories={stories}
        initialIndex={storyIndex}
        onClose={() => setStoryIndex(null)}
      />

      {/* Bandeja Live Preview Modal (Governa hmBandeja) */}
      {activeTray && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveTray(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl bg-[var(--card)] border border-amber-300/30 text-white shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#081736] border-b border-[var(--line)] flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">
                {activeTray === 'gazette' && 'Gazeta Oficial do Reino Unido'}
                {activeTray === 'lse' && 'Bolsa de Valores de Londres'}
                {activeTray === 'votes' && 'Votações & Urnas Abertas'}
                {activeTray === 'chat' && 'Bate-papo Geral — Westminster'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveTray(null)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {activeTray === 'gazette' && (
                <>
                  {gazette.slice(0, 6).map((g) => (
                    <div key={g.id} className="p-3 rounded-2xl bg-[var(--paper-2)] border border-[var(--line)] space-y-1.5">
                      <div className="text-xs font-bold text-amber-300">{g.title}</div>
                      <p className="text-xs text-blue-100/90">{g.body}</p>
                      <AttachmentBadges docUrl={g.docUrl} pdfName={g.pdfName} pdfDataUrl={g.pdfDataUrl} />
                      <div className="text-[10px] text-[var(--ink-soft)]">{g.authorName}</div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTray(null);
                      onNavigate('comms', 'gazette');
                    }}
                    className="w-full py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
                  >
                    Abrir Gazeta Oficial do Reino Unido
                  </button>
                </>
              )}

              {activeTray === 'lse' && (
                <>
                  <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#0B3B2E] border border-emerald-400/30 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-emerald-200">Índice da Bolsa de Londres</div>
                      <div className="font-mono-num text-2xl font-bold">{lseIndex} pts</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTray(null);
                        onNavigate('more', 'stock_exchange');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
                    >
                      Negociar Ações
                    </button>
                  </div>
                  {listedCompanies.map((c) => (
                    <div key={c.id} className="p-3 rounded-2xl bg-[var(--paper-2)] border border-[var(--line)] flex items-center justify-between text-xs">
                      <div>
                        <span className="font-mono-num font-bold text-amber-300 mr-2">
                          {c.ticker || c.companyNumber}
                        </span>
                        <span className="font-bold">{c.name}</span>
                      </div>
                      <span className="font-mono-num font-bold text-emerald-300">
                        {formatGBP(c.sharePriceGBP)}
                      </span>
                    </div>
                  ))}
                </>
              )}

              {activeTray === 'votes' && (
                <>
                  {openElections.map((el) => (
                    <div key={el.id} className="p-3 rounded-2xl bg-[var(--paper-2)] border border-[var(--line)] flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold">{el.title}</div>
                        <div className="text-[var(--ink-soft)]">
                          {el.status === 'voting' ? 'Votação Aberta' : el.status === 'campaign' ? 'Campanha' : 'Candidaturas'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTray(null);
                          onNavigate('elections');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-bold"
                      >
                        Ir à Urna
                      </button>
                    </div>
                  ))}
                  {activeBills.map((b) => (
                    <div key={b.id} className="p-3 rounded-2xl bg-[var(--paper-2)] border border-[var(--line)] flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold text-amber-300">{b.number} · {b.title}</div>
                        <div className="text-[var(--ink-soft)] font-mono-num">
                          Sim {b.yesVotes} · Não {b.noVotes}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTray(null);
                          onNavigate('powers', b.status === 'commons_debate' ? 'commons' : 'lords');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold"
                      >
                        Abrir
                      </button>
                    </div>
                  ))}
                </>
              )}

              {activeTray === 'chat' && (
                <>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {generalChat.slice(-15).map((m) => (
                      <div key={m.id} className="p-2.5 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs">
                        <span className="font-bold text-amber-300">{m.authorName} ({getPartyCodeOrLabel(m.authorParty)}): </span>
                        <span>{m.text}</span>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleTrayChatSend} className="flex gap-2">
                    <input
                      type="text"
                      value={trayChatDraft}
                      onChange={(e) => setTrayChatDraft(e.target.value)}
                      placeholder="Enviar mensagem para Westminster Geral..."
                      className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white"
                    />
                    <button type="submit" disabled={busy || !trayChatDraft.trim()} className="px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold">
                      Enviar
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImageUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Fechar foto"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomImageUrl}
            alt="Foto ampliada"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
