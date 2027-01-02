import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Compass,
  Flame,
  Heart,
  ImagePlus,
  Landmark,
  MessageCircle,
  Newspaper,
  Pin,
  Repeat2,
  Send,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  SOCIAL_NETWORK_NAME,
  getParty,
  getPartyCodeOrLabel,
  isUnaffiliatedParty,
} from '../../data/ukData';
import type {
  AgoraPost,
  ChatMessage,
  ChristmasClaim,
  Citizen,
  Company,
  GameSnapshot,
  GazetteEntry,
  WorldState,
} from '../../types/game';
import {
  boostAgoraPost,
  commentAgoraPost,
  deleteAgoraPost,
  likeAgoraPost,
  pinAgoraPost,
  repostAgoraPost,
  updateCompanyMedia,
} from '../../services/worldService';
import { getCitizenOffices } from '../../utils/citizenOffices';
import { resizeImageToDataUrl } from '../../utils/imageUpload';
import { isOfficialPostType, resolvePostAuthorVisual } from '../../utils/postAuthorIdentity';
import {
  applyMentionSelection,
  filterMentionCandidates,
  getActiveMentionQuery,
  normalizeCitizenHandle,
  type ActiveMentionQuery,
} from '../../utils/mentions';
import {
  filterActivePosts,
  formatCompactRelativeTime,
  getJournalCategoryMeta,
} from '../../utils/postLifecycle';
import { AttachmentBadges } from '../AttachmentControls';
import { MentionAutocomplete } from '../MentionAutocomplete';
import { MentionText } from '../MentionText';
import { CitizenAvatar, RoyalCoatOfArmsSvg } from '../UkSymbols';

interface CommsViewProps {
  initialSub?: string;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  companies: Company[];
  posts: AgoraPost[];
  gazette: GazetteEntry[];
  chats: Record<string, ChatMessage[]>;
  claims: ChristmasClaim[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onOpenProfile: (citizen: Citizen) => void;
  onOpenDirectory: () => void;
  onNavigate?: (tab: 'home' | 'comms' | 'powers' | 'elections' | 'gazette' | 'more', sub?: string) => void;
  onClaimGift: (giftKey: string, label: string, rewardGBP: number) => Promise<void>;
  onNotify: (msg: string) => void;
}

type CommSub = 'rede' | 'jornais' | 'instituicoes';
type FeedFilter = 'all' | 'following' | 'photos';

function InstitutionThumb({
  imageUrl,
  alt,
  accentColor,
  sizeClass = 'w-11 h-11',
  roundedClass = 'rounded-full',
}: {
  imageUrl?: string;
  alt: string;
  accentColor: string;
  sizeClass?: string;
  roundedClass?: string;
}) {
  const [imgErr, setImgErr] = useState(false);

  if (imageUrl && !imgErr) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
        className={`${sizeClass} ${roundedClass} object-cover shrink-0 border-2 bg-[#182C61]/85 shadow-xs`}
        style={{ borderColor: accentColor }}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} flex items-center justify-center shrink-0 border-2 bg-gradient-to-br from-[#0F2859] to-[#182C61] text-[#D4AF37] shadow-xs`}
      style={{ borderColor: accentColor }}
    >
      <Landmark className="w-5 h-5" />
    </div>
  );
}

export function CommsView({
  initialSub,
  world,
  me,
  citizens,
  companies,
  posts,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onOpenProfile,
  onOpenDirectory,
  onNotify,
}: CommsViewProps) {
  const initialComm: CommSub =
    initialSub === 'jornais'
      ? 'jornais'
      : initialSub === 'oficial' || initialSub === 'instituicoes'
      ? 'instituicoes'
      : 'rede';

  const [sub, setSub] = useState<CommSub>(initialComm);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [selectedJournalId, setSelectedJournalId] = useState<string | null>(null);
  const [journalUploading, setJournalUploading] = useState(false);

  const [expandedPosts, setExpandedPosts] = useState<Record<string, boolean>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentMention, setCommentMention] = useState<{ postId: string; active: ActiveMentionQuery } | null>(null);
  const [repostTarget, setRepostTarget] = useState<AgoraPost | null>(null);
  const [repostQuote, setRepostQuote] = useState('');
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const allMediaCompanies = useMemo(
    () => companies.filter((c) => c.sector === 'media' && c.authorized),
    [companies]
  );

  const activeJournal = useMemo(
    () =>
      selectedJournalId
        ? allMediaCompanies.find((c) => c.id === selectedJournalId) || null
        : null,
    [allMediaCompanies, selectedJournalId]
  );

  const canManageActiveJournal = Boolean(
    activeJournal &&
      (isRoyalAdmin ||
        activeJournal.ownerId === me.userId ||
        activeJournal.presidentId === me.userId ||
        (activeJournal.employees || []).some((e) => e.userId === me.userId))
  );

  const followingSet = useMemo(() => new Set(me.followingIds || []), [me.followingIds]);
  const followingCount = me.followingIds?.length || 0;

  const citizensById = useMemo(
    () => Object.fromEntries(citizens.map((c) => [c.userId, c])),
    [citizens]
  );

  const mediaById = useMemo(
    () => Object.fromEntries(allMediaCompanies.map((c) => [c.id, c])),
    [allMediaCompanies]
  );

  const now = Date.now();
  const activePosts = useMemo(() => filterActivePosts(posts, now), [posts, now]);

  const visiblePosts = useMemo(() => {
    if (sub === 'instituicoes') {
      return activePosts.filter((p) => isOfficialPostType(p.postAsType));
    }
    if (sub === 'jornais') {
      const onlyJournals = activePosts.filter(
        (p) => Boolean(p.journalName) || p.postAsType === 'journal' || p.tag === 'imprensa'
      );
      if (!activeJournal) return onlyJournals;
      return onlyJournals.filter(
        (p) =>
          p.postAsId === activeJournal.id ||
          p.journalCompanyId === activeJournal.id ||
          (p.journalName && p.journalName.toLowerCase() === activeJournal.name.toLowerCase())
      );
    }
    const generalPosts = activePosts.filter(
      (p) => !isOfficialPostType(p.postAsType) && p.postAsType !== 'journal'
    );
    if (feedFilter === 'following') {
      return generalPosts.filter(
        (p) =>
          p.authorId === me.userId ||
          followingSet.has(p.authorId) ||
          (p.boostedUntil && p.boostedUntil > now)
      );
    }
    if (feedFilter === 'photos') {
      return generalPosts.filter((p) => Boolean(p.imageUrl));
    }
    return generalPosts;
  }, [sub, activeJournal, feedFilter, followingSet, me.userId, now, activePosts]);

  function openCitizenProfileById(userId: string, fallbackPost?: AgoraPost) {
    if (userId === me.userId) {
      onOpenProfile(me);
      return;
    }
    const found = citizensById[userId];
    if (found) {
      onOpenProfile(found);
      return;
    }
    if (fallbackPost && fallbackPost.authorId === userId) {
      const strip = (s?: string | null) =>
        (s || '')
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/^@+/, '');
      const targetHandle = strip(fallbackPost.authorHandle);
      const targetName = strip(fallbackPost.authorName);
      const byHandleOrName = citizens.find((c) => {
        if (targetHandle && strip(c.handle) === targetHandle) return true;
        if (targetName && strip(c.politicalName) === targetName) return true;
        return false;
      });
      if (byHandleOrName) {
        onOpenProfile(byHandleOrName);
        return;
      }
      onOpenProfile({
        userId: fallbackPost.authorId,
        politicalName: fallbackPost.authorName || 'Cidadão',
        handle: fallbackPost.authorHandle,
        party: fallbackPost.authorParty || 'IND',
        nation: 'england',
        constituency: 'Westminster & Londres',
        avatar: fallbackPost.authorAvatar || 'user',
        avatarUrl: fallbackPost.authorAvatarUrl || '',
        slogan: '',
        bio: '',
        roleBadge: fallbackPost.authorTitle || 'Cidadão Eleitor',
        verified: Boolean(fallbackPost.authorVerified),
        isRoyalty: false,
        balanceGBP: 0,
        savingsGBP: 0,
        loanGBP: 0,
        creditScore: 700,
        popularity: 50,
        approvalStatus: 'approved',
        coursesCompleted: [],
        ownedProperties: [],
        suspended: false,
        createdAt: fallbackPost.createdAt || Date.now(),
      });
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

  async function handleComment(postId: string) {
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    setBusy(true);
    try {
      const next = await commentAgoraPost(postId, text, sessionToken);
      onSnapshot(next);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      setCommentMention((prev) => (prev?.postId === postId ? null : prev));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao comentar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRepost(e: React.FormEvent) {
    e.preventDefault();
    if (!repostTarget) return;
    setBusy(true);
    try {
      const next = await repostAgoraPost(repostTarget.id, repostQuote, sessionToken);
      onSnapshot(next);
      setRepostTarget(null);
      setRepostQuote('');
      onNotify(`Repost publicado na ${SOCIAL_NETWORK_NAME}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao repostar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSharePost(p: AgoraPost) {
    const authorLabel = p.journalName || p.postAsLabel || p.authorName;
    const excerpt = (p.content || 'Publicação com mídia').trim().slice(0, 220);
    const shareText = `${authorLabel} na ${SOCIAL_NETWORK_NAME}: "${excerpt}"`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${authorLabel} · ${SOCIAL_NETWORK_NAME}`, text: shareText });
        return;
      }
    } catch {
      // Fallback para área de transferência se usuário cancelar ou navegador não suportar
    }
    try {
      await navigator.clipboard.writeText(shareText);
      onNotify('Publicação copiada para compartilhar!');
    } catch {
      onNotify('Não foi possível copiar o texto agora.');
    }
  }

  async function handleBoost(postId: string) {
    setBusy(true);
    try {
      const next = await boostAgoraPost(postId, sessionToken);
      onSnapshot(next);
      onNotify('Publicação impulsionada por £40! Agora aparece em destaque.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao impulsionar.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePin(postId: string) {
    setBusy(true);
    try {
      const next = await pinAgoraPost(postId, sessionToken);
      onSnapshot(next);
      onNotify(
        me.pinnedPostId === postId ? 'Post desafixado do seu perfil.' : 'Post fixado no seu perfil!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao fixar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePost(postId: string) {
    setBusy(true);
    try {
      const next = await deleteAgoraPost(postId, sessionToken);
      onSnapshot(next);
      onNotify('Publicação removida.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao remover publicação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJournalMediaUpload(
    compId: string,
    field: 'logoUrl' | 'coverUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setJournalUploading(true);
    try {
      const maxDim = field === 'logoUrl' ? 320 : 960;
      const dataUrl = await resizeImageToDataUrl(file, maxDim, field === 'logoUrl', 0.8);
      const next = await updateCompanyMedia(compId, { [field]: dataUrl }, sessionToken);
      onSnapshot(next);
      onNotify(field === 'logoUrl' ? 'Logo do jornal atualizada!' : 'Capa do jornal atualizada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar imagem do jornal.');
    } finally {
      setJournalUploading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto pb-6">
      {/* Sub-abas limpas com indicador dourado inferior (estilo timeline moderna) */}
      <div className="sticky top-0 z-10 bg-[#182C61]/85 backdrop-blur-md border-b border-white/10 -mx-4 sm:mx-0 px-4 sm:px-0">
        <div className="grid grid-cols-3">
          {[
            { id: 'rede' as const, label: SOCIAL_NETWORK_NAME },
            { id: 'jornais' as const, label: 'Jornais' },
            { id: 'instituicoes' as const, label: 'Instituições' },
          ].map((t) => {
            const active = sub === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSub(t.id)}
                className={`relative py-3.5 text-xs sm:text-sm font-bold text-center transition-colors ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="truncate block px-1">{t.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 inset-x-4 sm:inset-x-8 h-[3px] rounded-full bg-[#D4AF37]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filtros compactos (Rede Britânia: Todos | Seguindo | Com Fotos) */}
      {sub === 'rede' && (
        <div className="flex flex-wrap items-center justify-between gap-2 py-3 border-b border-white/10">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { id: 'all' as const, label: 'Todos', icon: Compass },
              { id: 'following' as const, label: 'Seguindo', icon: Users },
              { id: 'photos' as const, label: 'Com Fotos', icon: ImagePlus },
            ].map((f) => {
              const Icon = f.icon;
              const active = feedFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFeedFilter(f.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#D4AF37] text-[#071124] border-[#E8C966]'
                      : 'bg-[#182C61]/85/75 border-white/10 text-slate-300 hover:text-white hover:border-[#D4AF37]/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>

          {followingCount === 0 && (
            <button
              type="button"
              onClick={onOpenDirectory}
              className="px-3 py-1.5 rounded-full bg-[#182C61]/85 border border-sky-400/35 text-sky-200 hover:text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Descobrir</span>
            </button>
          )}
        </div>
      )}

      {/* Carrossel horizontal de Jornais */}
      {sub === 'jornais' && (
        <div className="py-3.5 border-b border-white/10 space-y-3">
          <div className="flex items-start gap-3.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedJournalId(null)}
              className="flex flex-col items-center gap-1.5 shrink-0 w-16 group"
            >
              <div
                className={`w-13 h-13 rounded-full flex items-center justify-center border-2 transition-all ${
                  selectedJournalId === null
                    ? 'border-[#D4AF37] bg-[#D4AF37]/20 shadow-[0_0_14px_rgba(212,175,55,0.3)]'
                    : 'border-[#D4AF37]/35 bg-[#182C61]/85 group-hover:border-[#D4AF37]'
                }`}
              >
                <Newspaper className="w-5 h-5 text-[#F5D77A]" />
              </div>
              <span
                className={`text-[10.5px] font-semibold text-center leading-tight ${
                  selectedJournalId === null ? 'text-[#F5D77A]' : 'text-slate-300'
                }`}
              >
                Todos
              </span>
            </button>

            {allMediaCompanies.map((comp) => {
              const isSelected = selectedJournalId === comp.id;
              return (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => setSelectedJournalId(comp.id)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-16 group"
                >
                  <div
                    className={`w-13 h-13 rounded-full overflow-hidden flex items-center justify-center border-2 bg-[#182C61]/85 transition-all ${
                      isSelected
                        ? 'border-[#F5D77A] ring-2 ring-[#D4AF37]/40'
                        : 'border-[#D4AF37]/35 group-hover:border-[#F5D77A]'
                    }`}
                  >
                    {comp.logoUrl ? (
                      <img
                        src={comp.logoUrl}
                        alt={comp.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-sm font-bold text-[#F5D77A]">
                        {comp.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10.5px] font-semibold text-center leading-tight line-clamp-2 ${
                      isSelected ? 'text-[#F5D77A]' : 'text-slate-300'
                    }`}
                  >
                    {comp.name}
                  </span>
                </button>
              );
            })}

            {allMediaCompanies.length === 0 && (
              <div className="text-xs text-slate-400 self-center pl-2">
                Nenhum jornal autorizado ainda.
              </div>
            )}
          </div>

          {activeJournal && (
            <div className="rounded-2xl overflow-hidden bg-[#182C61]/85 border border-[#D4AF37]/35">
              <div className="relative h-24 sm:h-32 bg-gradient-to-r from-[#182C61] via-[#182C61] to-[#2B0F22]">
                {activeJournal.coverUrl && (
                  <img
                    src={activeJournal.coverUrl}
                    alt={`Capa de ${activeJournal.name}`}
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#122354] via-transparent to-[#122354]/50" />
                {canManageActiveJournal && (
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    <label className="cursor-pointer px-2.5 py-1 rounded-full bg-[#0F1A3B]/65 hover:bg-[#122354]/85 border border-[#D4AF37]/45 text-[10.5px] font-bold text-[#F5D77A] backdrop-blur-xs">
                      <input
                        type="file"
                        accept="image/*"
                        disabled={journalUploading}
                        onChange={(e) => handleJournalMediaUpload(activeJournal.id, 'coverUrl', e)}
                        className="hidden"
                      />
                      Capa
                    </label>
                    <label className="cursor-pointer px-2.5 py-1 rounded-full bg-[#0F1A3B]/65 hover:bg-[#122354]/85 border border-[#D4AF37]/45 text-[10.5px] font-bold text-[#F5D77A] backdrop-blur-xs">
                      <input
                        type="file"
                        accept="image/*"
                        disabled={journalUploading}
                        onChange={(e) => handleJournalMediaUpload(activeJournal.id, 'logoUrl', e)}
                        className="hidden"
                      />
                      Logo
                    </label>
                  </div>
                )}
              </div>
              <div className="px-4 pb-3 -mt-6 relative z-10 flex items-end gap-3">
                <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-[#F5D77A] bg-[#182C61]/85 flex items-center justify-center shrink-0">
                  {activeJournal.logoUrl ? (
                    <img
                      src={activeJournal.logoUrl}
                      alt={activeJournal.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-sm font-bold text-[#F5D77A]">
                      {activeJournal.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="pb-0.5 min-w-0">
                  <h3 className="font-display text-base font-bold text-white leading-tight truncate">
                    {activeJournal.name}
                  </h3>
                  <div className="text-[11px] text-[#F5D77A]/80">
                    Imprensa Registrada · {activeJournal.companyNumber}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Feed Timeline Contínuo */}
      <div className="divide-y divide-white/10 -mx-4 sm:mx-0">
        {visiblePosts.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <MessageCircle className="w-8 h-8 text-[#D4AF37]/45 mx-auto" />
            <p className="text-sm font-semibold text-slate-200">
              Nenhuma publicação encontrada por aqui ainda.
            </p>
            <p className="text-xs text-slate-400">
              Use o botão <strong className="text-[#F5D77A]">+</strong> para publicar. As postagens ficam disponíveis por 14 dias.
            </p>
          </div>
        ) : (
          visiblePosts.map((p) => {
            const partyObj = getParty(p.authorParty);
            const liveAuthor = citizensById[p.authorId];
            const authorAvatarUrl = liveAuthor?.avatarUrl || p.authorAvatarUrl;
            const authorAvatar = liveAuthor?.avatar || p.authorAvatar;
            const authorDisplayName = liveAuthor?.politicalName || p.authorName;
            const authorHandle = normalizeCitizenHandle(
              liveAuthor || { handle: p.authorHandle, userId: p.authorId }
            );
            const activeCargo = liveAuthor ? getCitizenOffices(liveAuthor, world)[0] : p.authorTitle;
            const likedByMe = (p.likedBy || []).includes(me.userId);
            const comments = p.comments || [];
            const commentsOpen = Boolean(openComments[p.id]);
            const isMine = p.authorId === me.userId;
            const isPinned = isMine && me.pinnedPostId === p.id;
            const isBoosted = Boolean(p.boostedUntil && p.boostedUntil > now);
            const authorVisual = resolvePostAuthorVisual(
              p.postAsType,
              p.postAsId,
              p.postAsLabel,
              p.authorParty,
              p.journalName
            );
            const isOfficial = isOfficialPostType(p.postAsType);
            const isJournal =
              p.postAsType === 'journal' || Boolean(p.journalName) || p.tag === 'imprensa';
            const journalComp =
              (p.journalCompanyId && mediaById[p.journalCompanyId]) ||
              (p.postAsId && mediaById[p.postAsId]) ||
              null;
            const journalCatMeta = isJournal ? getJournalCategoryMeta(p.journalCategory) : null;
            const isVerified = Boolean(liveAuthor?.verified || p.authorVerified || isOfficial);
            const isLongText = (p.content || '').length > 520;
            const isExpanded = Boolean(expandedPosts[p.id]);
            const displayContent =
              isLongText && !isExpanded ? `${p.content.slice(0, 520)}...` : p.content;

            return (
              <article
                key={p.id}
                className={`px-4 sm:px-3 py-4 transition-colors hover:bg-white/[0.02] ${
                  isOfficial
                    ? 'bg-sky-950/15'
                    : isBoosted
                    ? 'bg-[#D4AF37]/[0.04]'
                    : ''
                }`}
              >
                {/* Pin / Repost header indicator */}
                {(isPinned || p.repostAuthorName) && (
                  <div className="ml-13 mb-1.5 flex flex-wrap items-center gap-3 text-[11px] font-medium">
                    {isPinned && (
                      <span className="inline-flex items-center gap-1 text-[#F5D77A]">
                        <Pin className="w-3 h-3" />
                        Fixado
                      </span>
                    )}
                    {p.repostAuthorName && (
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <Repeat2 className="w-3.5 h-3.5" />
                        Republicado de {p.repostAuthorName}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-start gap-3">
                  {/* Left Column: Avatar (sempre clicável para abrir Perfil Social) */}
                  <div className="shrink-0">
                    {authorVisual ? (
                      p.postAsType === 'crown' ? (
                        <button
                          type="button"
                          onClick={() => openCitizenProfileById(p.authorId, p)}
                          title={`Ver perfil de ${authorDisplayName}`}
                          className="w-10 h-10 rounded-full bg-[#182C61]/85 border-2 border-[#D4AF37] flex items-center justify-center p-1 hover:opacity-90 transition-opacity"
                        >
                          <RoyalCoatOfArmsSvg className="w-8 h-8" />
                        </button>
                      ) : isJournal && journalComp?.logoUrl ? (
                        <button
                          type="button"
                          onClick={() => openCitizenProfileById(p.authorId, p)}
                          title={`Ver perfil de ${authorDisplayName}`}
                          className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#D4AF37]/80 bg-[#182C61]/85 block hover:opacity-90 transition-opacity"
                        >
                          <img
                            src={journalComp.logoUrl}
                            alt={journalComp.name}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openCitizenProfileById(p.authorId, p)}
                          title={`Ver perfil de ${authorDisplayName}`}
                          className="block hover:opacity-90 transition-opacity"
                        >
                          <InstitutionThumb
                            imageUrl={authorVisual.imageUrl}
                            alt={authorVisual.title}
                            accentColor={authorVisual.accentColor}
                            sizeClass="w-10 h-10"
                            roundedClass="rounded-full"
                          />
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCitizenProfileById(p.authorId, p)}
                        title={`Ver perfil de ${authorDisplayName}`}
                        className="rounded-full ring-1 ring-white/15 hover:ring-[#D4AF37]/70 transition-all block"
                      >
                        <CitizenAvatar
                          avatarUrl={authorAvatarUrl}
                          avatar={authorAvatar}
                          name={authorDisplayName}
                          partyColor={partyObj.color}
                          sizeClass="w-10 h-10"
                          textClass="text-base"
                          roundedClass="rounded-full"
                        />
                      </button>
                    )}
                  </div>

                  {/* Right Column: Post Header, Content, Media & Interaction Bar */}
                  <div className="flex-1 min-w-0 space-y-2">
                    {/* Header Row (sem etiqueta "DEBATE" no canto superior direito) */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
                          {authorVisual ? (
                            <span className="font-bold text-[14px] text-white truncate max-w-full">
                              {authorVisual.title}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCitizenProfileById(p.authorId, p)}
                              className="font-bold text-[14px] text-white hover:text-[#F5D77A] transition-colors text-left"
                            >
                              {authorDisplayName}
                            </button>
                          )}

                          {isVerified && (
                            <BadgeCheck
                              className="w-4 h-4 text-sky-400 shrink-0"
                              aria-label="Verificado"
                            />
                          )}

                          {!authorVisual && !isUnaffiliatedParty(liveAuthor?.party || p.authorParty) && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[9.5px] font-bold text-white leading-none"
                              style={{ backgroundColor: partyObj.color }}
                            >
                              {getPartyCodeOrLabel(liveAuthor?.party || p.authorParty)}
                            </span>
                          )}

                          {!authorVisual && activeCargo && (
                            <span className="text-[10.5px] font-medium text-[#F5D77A]/85 truncate max-w-[160px]">
                              · {activeCargo}
                            </span>
                          )}

                          {journalCatMeta && (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[9.5px] font-black tracking-wider leading-none ${journalCatMeta.pillClass}`}
                            >
                              {journalCatMeta.badge}
                            </span>
                          )}
                        </div>

                        <div className="text-[12px] text-slate-400 truncate mt-0.5">
                          {authorVisual ? (
                            <>
                              Por{' '}
                              <button
                                type="button"
                                onClick={() => openCitizenProfileById(p.authorId, p)}
                                className="font-medium text-slate-300 hover:text-[#F5D77A] hover:underline"
                              >
                                {authorDisplayName}
                              </button>
                              {' · '}
                              <span>{authorVisual.subtitle}</span>
                              {' · '}
                              <span>{formatCompactRelativeTime(p.createdAt, now)}</span>
                            </>
                          ) : (
                            <>
                              <span>@{authorHandle}</span>
                              {' · '}
                              <span>{formatCompactRelativeTime(p.createdAt, now)}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {(isOfficial || isBoosted) && (
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                            isOfficial ? 'text-sky-300' : 'text-[#F5D77A]'
                          }`}
                        >
                          {isOfficial ? 'Oficial' : 'Destaque'}
                        </span>
                      )}
                    </div>

                    {/* Text Content */}
                    {p.content && (
                      <div className="space-y-1">
                        <p className="text-[14px] sm:text-[14.5px] leading-[1.55] whitespace-pre-wrap break-words text-slate-100">
                          <MentionText
                            text={displayContent}
                            citizens={citizens}
                            onOpenProfile={onOpenProfile}
                          />
                        </p>
                        {isLongText && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPosts((prev) => ({ ...prev, [p.id]: !isExpanded }))
                            }
                            className="text-xs font-bold text-[#F5D77A] hover:underline"
                          >
                            {isExpanded ? 'Mostrar menos' : 'Ler mais'}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Quoted Repost Block */}
                    {p.repostContent && (
                      <div className="p-3 rounded-2xl bg-[#122354]/90 border border-white/10 text-xs text-slate-200 space-y-1">
                        <div className="font-bold text-[#F5D77A]">{p.repostAuthorName}</div>
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          <MentionText
                            text={p.repostContent}
                            citizens={citizens}
                            onOpenProfile={onOpenProfile}
                          />
                        </p>
                      </div>
                    )}

                    {/* Media Image (arredondada e responsiva) */}
                    {p.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setZoomImageUrl(p.imageUrl || null)}
                        className="block w-full rounded-2xl overflow-hidden border border-white/10 bg-[#122354]/50 hover:opacity-95 transition-opacity"
                      >
                        <img
                          src={p.imageUrl}
                          alt={`Imagem publicada por ${authorDisplayName}`}
                          className="w-full h-auto max-h-[520px] object-contain bg-[#122354]/45"
                        />
                      </button>
                    )}

                    {/* Compact clickable PDF / Document attachments */}
                    <AttachmentBadges
                      docUrl={p.docUrl}
                      pdfName={p.pdfName}
                      pdfDataUrl={p.pdfDataUrl}
                    />

                    {/* Modern Bottom Interaction Bar */}
                    <div className="flex items-center justify-between gap-2 pt-1.5">
                      <div className="flex items-center gap-1 sm:gap-3 -ml-2">
                        <button
                          type="button"
                          onClick={() => handleLike(p.id)}
                          aria-label="Curtir"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium font-mono-num transition-colors ${
                            likedByMe
                              ? 'text-rose-400 bg-rose-500/10'
                              : 'text-slate-400 hover:text-rose-300 hover:bg-rose-500/10'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${likedByMe ? 'fill-current' : ''}`} />
                          <span>{p.likesCount > 0 ? p.likesCount : ''}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setOpenComments((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                          }
                          aria-label="Responder"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium font-mono-num transition-colors ${
                            commentsOpen
                              ? 'text-sky-300 bg-sky-500/10'
                              : 'text-slate-400 hover:text-sky-300 hover:bg-sky-500/10'
                          }`}
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>{comments.length > 0 ? comments.length : ''}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setRepostTarget(p)}
                          aria-label="Republicar"
                          title="Republicar ou citar"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/10 transition-colors"
                        >
                          <Repeat2 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSharePost(p)}
                          aria-label="Compartilhar"
                          title="Compartilhar publicação"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium text-slate-400 hover:text-[#F5D77A] hover:bg-[#D4AF37]/10 transition-colors"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Owner / Admin compact actions */}
                      <div className="flex items-center gap-1">
                        {isMine && !isBoosted && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleBoost(p.id)}
                            title="Impulsionar publicação (£40)"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10.5px] font-semibold text-[#F5D77A] hover:bg-[#D4AF37]/15 transition-colors"
                          >
                            <Flame className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">£40</span>
                          </button>
                        )}
                        {isMine && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePin(p.id)}
                            title={isPinned ? 'Desafixar do perfil' : 'Fixar no perfil'}
                            className={`p-1.5 rounded-full transition-colors ${
                              isPinned
                                ? 'text-[#D4AF37] bg-[#D4AF37]/15'
                                : 'text-slate-400 hover:text-[#F5D77A] hover:bg-white/5'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {(isMine || isRoyalAdmin) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeletePost(p.id)}
                            title="Excluir publicação"
                            className="p-1.5 rounded-full text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Replies / Comments Thread */}
                    {(commentsOpen || comments.length > 0) && (
                      <div className="space-y-2.5 pt-2 mt-1 border-t border-white/[0.07]">
                        {comments.map((cm) => {
                          const cmAuthor = citizensById[cm.authorId];
                          const cmName = cmAuthor?.politicalName || cm.authorName;
                          return (
                            <div key={cm.id} className="flex items-start gap-2.5">
                              <button
                                type="button"
                                onClick={() => openCitizenProfileById(cm.authorId)}
                                title={`Ver perfil de ${cmName}`}
                                className="shrink-0 rounded-full ring-1 ring-white/10 hover:ring-[#D4AF37]/65 transition-all"
                              >
                                <CitizenAvatar
                                  avatarUrl={cmAuthor?.avatarUrl || cm.authorAvatarUrl}
                                  avatar={cmAuthor?.avatar || cm.authorAvatar}
                                  name={cmName}
                                  partyColor={getParty(cm.authorParty).color}
                                  sizeClass="w-7 h-7"
                                  textClass="text-xs"
                                  roundedClass="rounded-full"
                                />
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 leading-tight">
                                  <button
                                    type="button"
                                    onClick={() => openCitizenProfileById(cm.authorId)}
                                    className="font-bold text-xs text-white hover:text-[#F5D77A] transition-colors truncate"
                                  >
                                    {cmName}
                                  </button>
                                  <span className="text-[10.5px] text-slate-400 shrink-0">
                                    · {formatCompactRelativeTime(cm.createdAt, now)}
                                  </span>
                                </div>
                                <p className="text-[13px] text-slate-200 mt-0.5 leading-snug break-words">
                                  <MentionText
                                    text={cm.text}
                                    citizens={citizens}
                                    onOpenProfile={onOpenProfile}
                                  />
                                </p>
                              </div>
                            </div>
                          );
                        })}

                        {commentsOpen && (
                          <div className="relative flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => onOpenProfile(me)}
                              title="Meu perfil"
                              className="shrink-0 rounded-full"
                            >
                              <CitizenAvatar
                                avatarUrl={me.avatarUrl}
                                avatar={me.avatar}
                                name={me.politicalName}
                                partyColor={getParty(me.party).color}
                                sizeClass="w-7 h-7"
                                textClass="text-xs"
                                roundedClass="rounded-full"
                              />
                            </button>
                            <div className="relative flex-1">
                              <input
                                type="text"
                                maxLength={300}
                                value={commentDrafts[p.id] || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCommentDrafts((prev) => ({ ...prev, [p.id]: val }));
                                  const caret = e.target.selectionStart ?? val.length;
                                  const active = getActiveMentionQuery(val, caret);
                                  setCommentMention(active ? { postId: p.id, active } : null);
                                }}
                                onKeyUp={(e) => {
                                  const target = e.currentTarget;
                                  const active = getActiveMentionQuery(
                                    target.value,
                                    target.selectionStart ?? target.value.length
                                  );
                                  setCommentMention(active ? { postId: p.id, active } : null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && (commentDrafts[p.id] || '').trim()) {
                                    e.preventDefault();
                                    void handleComment(p.id);
                                  }
                                }}
                                onBlur={() =>
                                  setCommentMention((prev) => (prev?.postId === p.id ? null : prev))
                                }
                                placeholder="Escrever resposta... (use @ para marcar)"
                                className="w-full px-3.5 py-1.5 rounded-full border border-white/15 bg-[#122354] focus:border-[#D4AF37]/60 text-xs text-white placeholder:text-slate-500 outline-none"
                              />
                              {commentMention && commentMention.postId === p.id && (
                                <MentionAutocomplete
                                  candidates={filterMentionCandidates(
                                    citizens,
                                    commentMention.active.query
                                  )}
                                  position="above"
                                  onSelect={(cit) => {
                                    const currentVal = commentDrafts[p.id] || '';
                                    const { nextText } = applyMentionSelection(
                                      currentVal,
                                      commentMention.active,
                                      normalizeCitizenHandle(cit)
                                    );
                                    setCommentDrafts((prev) => ({ ...prev, [p.id]: nextText }));
                                    setCommentMention(null);
                                  }}
                                />
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={busy || !(commentDrafts[p.id] || '').trim()}
                              onClick={() => handleComment(p.id)}
                              className="w-8 h-8 rounded-full bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] flex items-center justify-center disabled:opacity-40 shrink-0 transition-colors"
                              aria-label="Enviar resposta"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Repost / Quote Modal */}
      {repostTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRepostTarget(null)}
        >
          <form
            onSubmit={handleConfirmRepost}
            className="max-w-md w-full rounded-3xl bg-[#182C61]/85 border border-[#D4AF37]/40 p-5 space-y-3 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Repeat2 className="w-5 h-5 text-[#D4AF37]" />
                <span>Republicar na {SOCIAL_NETWORK_NAME}</span>
              </h3>
              <button
                type="button"
                onClick={() => setRepostTarget(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              rows={3}
              maxLength={300}
              value={repostQuote}
              onChange={(e) => setRepostQuote(e.target.value)}
              placeholder="Adicionar comentário ao citar (opcional)..."
              className="w-full px-3 py-2.5 rounded-2xl bg-[#122354] border border-white/15 focus:border-[#D4AF37]/60 text-xs text-white outline-none"
            />

            <div className="p-3 rounded-2xl bg-[#122354]/85 border border-[#D4AF37]/30 text-xs text-slate-200 space-y-1">
              <div className="font-bold text-[#F5D77A]">
                {repostTarget.journalName || repostTarget.postAsLabel || repostTarget.authorName}
              </div>
              <p className="line-clamp-4">{repostTarget.content || 'Publicação com foto'}</p>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#B89225] hover:from-[#E8C966] hover:to-[#D4AF37] text-[#071124] text-xs font-extrabold disabled:opacity-50"
            >
              Confirmar Republicação
            </button>
          </form>
        </div>
      )}

      {/* Photo Lightbox */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-[#122354]/85 flex items-center justify-center p-4"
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
