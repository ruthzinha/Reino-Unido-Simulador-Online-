import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Compass,
  Flame,
  Heart,
  ImagePlus,
  Landmark,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Newspaper,
  Pin,
  Repeat2,
  Send,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  OFFICIAL_JOURNAL_POWERS,
  REGIONAL_MINISTRIES,
  SOCIAL_NETWORK_NAME,
  UK_ASSETS,
  getNation,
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
  PostAuthorProfileType,
  WorldState,
} from '../../types/game';
import {
  boostAgoraPost,
  commentAgoraPost,
  createAgoraPost,
  deleteAgoraPost,
  likeAgoraPost,
  pinAgoraPost,
  publishGazette,
  repostAgoraPost,
  updateCompanyMedia,
} from '../../services/worldService';
import { formatRelativeTime, getCitizenOffices } from '../../utils/citizenOffices';
import { getGenderedCitizenNoun } from '../../utils/gender';
import { resizeImageToDataUrl, resizeImageWithMeta } from '../../utils/imageUpload';
import { isOfficialPostType, resolvePostAuthorVisual } from '../../utils/postAuthorIdentity';
import { isCitizenCurrentlyImprisoned } from '../../utils/moderation';
import {
  applyMentionSelection,
  filterMentionCandidates,
  getActiveMentionQuery,
  normalizeCitizenHandle,
  type ActiveMentionQuery,
} from '../../utils/mentions';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { MentionAutocomplete } from '../MentionAutocomplete';
import { MentionText } from '../MentionText';
import { CitizenAvatar, CrownSvg, RoyalCoatOfArmsSvg } from '../UkSymbols';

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
type FeedFilter = 'all' | 'following' | 'photos' | 'perfil';

function InstitutionThumb({
  imageUrl,
  alt,
  accentColor,
  sizeClass = 'w-11 h-11',
  roundedClass = 'rounded-xl',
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
        className={`${sizeClass} ${roundedClass} object-cover shrink-0 border-2 bg-[#081530] shadow-xs`}
        style={{ borderColor: accentColor }}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} flex items-center justify-center shrink-0 border-2 bg-gradient-to-br from-[#0F2859] to-[#081530] text-amber-300 shadow-xs`}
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
  gazette,
  chats,
  claims,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onOpenProfile,
  onOpenDirectory,
  onNavigate,
  onClaimGift,
  onNotify,
}: CommsViewProps) {
  const initialComm: CommSub =
    initialSub === 'jornais'
      ? 'jornais'
      : initialSub === 'oficial' || initialSub === 'instituicoes'
      ? 'instituicoes'
      : 'rede';
  const initialFeedFilter: FeedFilter = initialSub === 'perfil' ? 'perfil' : 'all';

  const [sub, setSub] = useState<CommSub>(initialComm);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>(initialFeedFilter);
  const [selectedJournalId, setSelectedJournalId] = useState<string | null>(null);
  const [publishJournalId, setPublishJournalId] = useState<string>('');
  const [journalUploading, setJournalUploading] = useState(false);

  // Composer state
  const [postContent, setPostContent] = useState('');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [postImageDims, setPostImageDims] = useState<{ width: number; height: number } | null>(null);
  const [postTag] = useState<AgoraPost['tag']>(
    initialSub === 'jornais' ? 'imprensa' : 'debate'
  );
  const [postAsKey, setPostAsKey] = useState<string>('personal');
  const [postDocUrl, setPostDocUrl] = useState('');
  const [postPdfName, setPostPdfName] = useState('');
  const [postPdfDataUrl, setPostPdfDataUrl] = useState('');
  const [expandedPosts, setExpandedPosts] = useState<Record<string, boolean>>({});

  // Post interactions state
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [postMention, setPostMention] = useState<ActiveMentionQuery | null>(null);
  const [commentMention, setCommentMention] = useState<{ postId: string; active: ActiveMentionQuery } | null>(null);
  const [repostTarget, setRepostTarget] = useState<AgoraPost | null>(null);
  const [repostQuote, setRepostQuote] = useState('');
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  const myParty = getParty(me.party);
  const myOffices = getCitizenOffices(me, world);
  const isImprisoned = isCitizenCurrentlyImprisoned(me);

  const allMediaCompanies = useMemo(
    () => companies.filter((c) => c.sector === 'media' && c.authorized),
    [companies]
  );

  const myMediaCompanies = useMemo(
    () =>
      allMediaCompanies.filter(
        (c) =>
          isRoyalAdmin ||
          c.ownerId === me.userId ||
          c.presidentId === me.userId ||
          (c.employees || []).some((e) => e.userId === me.userId)
      ),
    [allMediaCompanies, me.userId, isRoyalAdmin]
  );

  const activeJournal = useMemo(
    () =>
      selectedJournalId
        ? allMediaCompanies.find((c) => c.id === selectedJournalId) || null
        : null,
    [allMediaCompanies, selectedJournalId]
  );

  const activePublishJournal = useMemo(() => {
    if (activeJournal && myMediaCompanies.some((c) => c.id === activeJournal.id)) {
      return activeJournal;
    }
    return myMediaCompanies.find((c) => c.id === publishJournalId) || myMediaCompanies[0] || null;
  }, [activeJournal, myMediaCompanies, publishJournalId]);

  const canManageActiveJournal = Boolean(
    activeJournal &&
      (isRoyalAdmin ||
        activeJournal.ownerId === me.userId ||
        activeJournal.presidentId === me.userId ||
        (activeJournal.employees || []).some((e) => e.userId === me.userId))
  );

  const authorProfileOptions = useMemo(() => {
    const opts: {
      key: string;
      type: PostAuthorProfileType;
      id: string;
      title: string;
      subtitle: string;
      imageUrl?: string;
      accentColor: string;
      isOfficial: boolean;
    }[] = [
      {
        key: 'personal',
        type: 'personal',
        id: me.userId,
        title: me.politicalName,
        subtitle: 'Perfil Pessoal',
        accentColor: myParty.color,
        isOfficial: false,
      },
    ];

    const pushVisualOpt = (key: string, type: PostAuthorProfileType, id: string, customTitle?: string) => {
      const vis = resolvePostAuthorVisual(type, id, customTitle, me.party, customTitle);
      if (!vis) return;
      opts.push({
        key,
        type,
        id,
        title: customTitle || vis.title,
        subtitle: vis.subtitle,
        imageUrl: vis.imageUrl,
        accentColor: vis.accentColor,
        isOfficial: vis.isOfficial,
      });
    };

    myMediaCompanies.forEach((mc) => {
      pushVisualOpt(`journal:${mc.id}`, 'journal', mc.id, mc.name);
    });
    if (world.pmUserId === me.userId || world.deputyPmUserId === me.userId) {
      pushVisualOpt('government', 'government', 'uk_gov');
    }
    Object.entries(world.cabinet || {}).forEach(([minId, entry]) => {
      if (entry?.userId === me.userId) {
        pushVisualOpt(`ministry:${minId}`, 'ministry', minId);
      }
    });
    if (me.isRoyalty || me.isRoyalMember) {
      pushVisualOpt('crown', 'crown', 'crown');
    }
    if (world.speakerCommonsUserId === me.userId || world.viceSpeakerCommonsUserId === me.userId) {
      pushVisualOpt('speaker_commons', 'speaker_commons', 'speaker_commons');
    }
    if (world.lordSpeakerUserId === me.userId || world.viceLordSpeakerUserId === me.userId) {
      pushVisualOpt('speaker_lords', 'speaker_lords', 'speaker_lords');
    }
    Object.entries(world.nations || {}).forEach(([nid, natState]) => {
      if (natState?.firstMinisterId === me.userId || natState?.deputyFirstMinisterId === me.userId) {
        pushVisualOpt(`regional_gov:${nid}`, 'regional_gov', nid);
      }
      if (natState?.presidingOfficerId === me.userId || natState?.vicePresidingOfficerId === me.userId) {
        pushVisualOpt(`regional_parliament:${nid}`, 'regional_parliament', nid);
      }
      Object.entries(natState?.cabinet || {}).forEach(([minId, entry]) => {
        if (entry?.userId === me.userId) {
          const minMeta = REGIONAL_MINISTRIES.find((m) => m.id === minId);
          pushVisualOpt(
            `regional_ministry:${nid}:${minId}`,
            'regional_ministry',
            `${nid}:${minId}`,
            `${minMeta?.department || 'Secretaria Regional'} · ${getNation(nid).name}`
          );
        }
      });
    });
    if (
      world.supremeCourtPresidentId === me.userId ||
      world.supremeCourtVicePresidentId === me.userId ||
      (world.supremeCourt || []).some((m) => m.userId === me.userId)
    ) {
      pushVisualOpt('supreme_court', 'supreme_court', 'supreme_court');
    }
    if (
      world.centralBankGovernorId === me.userId ||
      (world.monetaryCommittee || []).some((m) => m.userId === me.userId)
    ) {
      pushVisualOpt('central_bank', 'central_bank', 'central_bank');
    }
    if (
      world.cpsPresidentId === me.userId ||
      world.cpsVicePresidentId === me.userId ||
      (world.cps || []).some((m) => m.userId === me.userId)
    ) {
      pushVisualOpt('cps', 'cps', 'cps');
    }
    if (
      world.scotlandYardPresidentId === me.userId ||
      world.scotlandYardVicePresidentId === me.userId ||
      (world.scotlandYard || []).some((m) => m.userId === me.userId)
    ) {
      pushVisualOpt('scotland_yard', 'scotland_yard', 'scotland_yard');
    }
    if (
      world.electoralCommissionPresidentId === me.userId ||
      world.electoralCommissionVicePresidentId === me.userId ||
      (world.electoralCommission || []).some((m) => m.userId === me.userId)
    ) {
      pushVisualOpt('electoral_commission', 'electoral_commission', 'electoral_commission');
    }
    if (
      world.auditOfficePresidentId === me.userId ||
      world.auditOfficeVicePresidentId === me.userId ||
      (world.auditOffice || []).some((m) => m.userId === me.userId)
    ) {
      pushVisualOpt('audit_office', 'audit_office', 'audit_office');
    }
    if (world.barPresidentId === me.userId || world.barVicePresidentId === me.userId) {
      pushVisualOpt('bar_association', 'bar_association', 'bar_association');
    }
    if (
      world.notaryHeadId === me.userId ||
      (world.notaryStaff || []).some((m) => m.userId === me.userId)
    ) {
      pushVisualOpt('notary', 'notary', 'notary');
    }
    if (
      me.party !== 'IND' &&
      (world.parties?.[me.party]?.presidentId === me.userId || !world.parties?.[me.party]?.presidentId)
    ) {
      pushVisualOpt(`party:${me.party}`, 'party', me.party, myParty.name);
    }
    return opts;
  }, [
    me.isRoyalMember,
    me.isRoyalty,
    me.party,
    me.politicalName,
    me.userId,
    myMediaCompanies,
    myParty.color,
    myParty.name,
    world.auditOffice,
    world.auditOfficePresidentId,
    world.auditOfficeVicePresidentId,
    world.barPresidentId,
    world.barVicePresidentId,
    world.cabinet,
    world.centralBankGovernorId,
    world.cps,
    world.cpsPresidentId,
    world.cpsVicePresidentId,
    world.deputyPmUserId,
    world.electoralCommission,
    world.electoralCommissionPresidentId,
    world.electoralCommissionVicePresidentId,
    world.lordSpeakerUserId,
    world.monetaryCommittee,
    world.nations,
    world.notaryHeadId,
    world.notaryStaff,
    world.parties,
    world.pmUserId,
    world.scotlandYard,
    world.scotlandYardPresidentId,
    world.scotlandYardVicePresidentId,
    world.speakerCommonsUserId,
    world.supremeCourt,
    world.supremeCourtPresidentId,
    world.supremeCourtVicePresidentId,
    world.viceLordSpeakerUserId,
    world.viceSpeakerCommonsUserId,
  ]);

  const selectedAuthor =
    authorProfileOptions.find((o) => o.key === postAsKey) || authorProfileOptions[0];

  const allowedJournalTypes = useMemo(() => {
    const allowed: GazetteEntry['type'][] = [];
    if (isRoyalAdmin || me.isRoyalty || me.isRoyalMember) {
      allowed.push('royal_proclamation');
    }
    if (
      !isRoyalAdmin &&
      (world.pmUserId === me.userId ||
        world.deputyPmUserId === me.userId ||
        Object.values(world.cabinet || {}).some((c) => c.userId === me.userId))
    ) {
      allowed.push('downing_street');
    }
    if (
      !isRoyalAdmin &&
      (world.speakerCommonsUserId === me.userId ||
        world.lordSpeakerUserId === me.userId ||
        (world.commonsSeats || []).some((s) => s.userId === me.userId) ||
        (world.lordsSeats || []).some((s) => s.userId === me.userId))
    ) {
      allowed.push('act_of_parliament');
    }
    if (
      !isRoyalAdmin &&
      (Object.values(world.nations || {}).some((n) => n.firstMinisterId === me.userId) ||
        Object.values(world.devolvedSeats || {}).some((arr) =>
          arr.some((s) => s.userId === me.userId)
        ))
    ) {
      allowed.push('regional_gazette');
    }
    if (
      !isRoyalAdmin &&
      ((world.supremeCourt || []).some((s) => s.userId === me.userId) ||
        world.supremeCourtPresidentId === me.userId)
    ) {
      allowed.push('supreme_court');
    }
    if (
      (!isRoyalAdmin && (world.electoralCommission || []).some((s) => s.userId === me.userId)) ||
      (isRoyalAdmin && (world.electoralCommission || []).length === 0)
    ) {
      allowed.push('electoral_commission');
    }
    return allowed;
  }, [isRoyalAdmin, me.isRoyalMember, me.isRoyalty, me.userId, world]);

  const [gazFilter, setGazFilter] = useState<'all' | GazetteEntry['type']>('all');

  // Gazette & Chat
  const [gazTitle, setGazTitle] = useState('');
  const [gazBody, setGazBody] = useState('');
  const [gazDocUrl, setGazDocUrl] = useState('');
  const [gazPdfName, setGazPdfName] = useState('');
  const [gazPdfDataUrl, setGazPdfDataUrl] = useState('');
  const [gazType, setGazType] = useState<GazetteEntry['type']>(
    allowedJournalTypes[0] || 'royal_proclamation'
  );
  const effectiveGazType = allowedJournalTypes.includes(gazType)
    ? gazType
    : allowedJournalTypes[0] || 'royal_proclamation';

  const [channelId, setChannelId] = useState('westminster_geral');
  const [chatText, setChatText] = useState('');
  const [busy, setBusy] = useState(false);

  const followingSet = useMemo(() => new Set(me.followingIds || []), [me.followingIds]);
  const followersCount = useMemo(
    () => citizens.filter((c) => c.followingIds?.includes(me.userId)).length,
    [citizens, me.userId]
  );
  const followingCount = me.followingIds?.length || 0;

  const citizensById = useMemo(
    () => Object.fromEntries(citizens.map((c) => [c.userId, c])),
    [citizens]
  );

  const chatChannels = [
    { id: 'westminster_geral', label: 'Westminster Geral' },
    { id: 'commons_plenario', label: 'Plenário dos Comuns' },
    { id: 'royal_audience', label: 'Audiência da Coroa' },
    { id: `party_${me.party}`, label: `Bancada ${myParty.shortName}` },
  ];

  const messages = chats[channelId] || [];

  const now = Date.now();
  const visiblePosts = useMemo(() => {
    if (sub === 'instituicoes') {
      return posts.filter((p) => isOfficialPostType(p.postAsType));
    }
    if (sub === 'jornais') {
      const onlyJournals = posts.filter(
        (p) => Boolean(p.journalName) || p.postAsType === 'journal' || p.tag === 'imprensa'
      );
      if (!activeJournal) return onlyJournals;
      return onlyJournals.filter(
        (p) =>
          p.postAsId === activeJournal.id ||
          (p.journalName && p.journalName.toLowerCase() === activeJournal.name.toLowerCase())
      );
    }
    // sub === 'rede': general feed (citizen & politician posts, clean without institutional/journal flood)
    const generalPosts = posts.filter(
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
    if (feedFilter === 'perfil') {
      const mine = generalPosts.filter((p) => p.authorId === me.userId);
      if (!me.pinnedPostId) return mine;
      const pinned = mine.filter((p) => p.id === me.pinnedPostId);
      const others = mine.filter((p) => p.id !== me.pinnedPostId);
      return [...pinned, ...others];
    }
    return generalPosts;
  }, [sub, activeJournal, feedFilter, followingSet, me.pinnedPostId, me.userId, now, posts]);

  const officialAuthorOptions = useMemo(
    () => authorProfileOptions.filter((opt) => opt.isOfficial),
    [authorProfileOptions]
  );

  async function handlePickPostImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await resizeImageWithMeta(file, 900, false, 0.82);
      setPostImageUrl(processed.dataUrl);
      setPostImageDims({
        width: processed.naturalWidth || processed.width,
        height: processed.naturalHeight || processed.height,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao processar foto.');
    }
  }

  async function handlePublishPost(e: React.FormEvent) {
    e.preventDefault();
    if (isImprisoned) {
      onNotify('Você está detido na Penitenciária de Sua Majestade e não pode fazer publicações.');
      return;
    }
    if (!postContent.trim() && !postImageUrl && !postDocUrl.trim() && !postPdfDataUrl) return;
    setBusy(true);
    try {
      const effectiveAuthor =
        sub === 'rede'
          ? { type: 'personal' as PostAuthorProfileType, id: me.userId, title: me.politicalName, isOfficial: false }
          : sub === 'jornais'
          ? activePublishJournal
            ? { type: 'journal' as PostAuthorProfileType, id: activePublishJournal.id, title: activePublishJournal.name, isOfficial: false }
            : null
          : officialAuthorOptions.find((o) => o.key === postAsKey) || officialAuthorOptions[0] || null;

      if (!effectiveAuthor) {
        onNotify(
          sub === 'jornais'
            ? 'Apenas proprietários de jornais e empresas de mídia autorizadas podem publicar nesta aba.'
            : 'Você não possui cargo de liderança em nenhuma instituição para publicar aqui.'
        );
        return;
      }

      const journalId = effectiveAuthor.type === 'journal' ? effectiveAuthor.id : undefined;
      const effectiveTag =
        effectiveAuthor.type === 'journal'
          ? 'imprensa'
          : effectiveAuthor.type === 'crown'
          ? 'coroa'
          : postTag;
      const next = await createAgoraPost(
        postContent,
        effectiveTag,
        sessionToken,
        postImageUrl || undefined,
        journalId,
        {
          postAsType: effectiveAuthor.type,
          postAsId: effectiveAuthor.id,
          docUrl: postDocUrl.trim() || undefined,
          pdfName: postPdfName || undefined,
          pdfDataUrl: postPdfDataUrl || undefined,
        }
      );
      onSnapshot(next);
      setPostContent('');
      setPostMention(null);
      setPostImageUrl('');
      setPostImageDims(null);
      setPostDocUrl('');
      setPostPdfName('');
      setPostPdfDataUrl('');
      if (effectiveAuthor.isOfficial) {
        onNotify(
          `Nota oficial de ${effectiveAuthor.title} publicada com selo verificado na ${SOCIAL_NETWORK_NAME}!`
        );
      } else {
        onNotify(
          journalId
            ? `Matéria de ${effectiveAuthor.title} publicada na ${SOCIAL_NETWORK_NAME}!`
            : `Publicação enviada na ${SOCIAL_NETWORK_NAME}!`
        );
      }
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

  async function handlePublishGazette(e: React.FormEvent) {
    e.preventDefault();
    if (gazTitle.trim().length < 3 || gazBody.trim().length < 3) return;
    if (allowedJournalTypes.length === 0) {
      onNotify('Apenas titulares de um Poder ou Órgão publicam na Gazeta Oficial do Reino Unido.');
      return;
    }
    setBusy(true);
    try {
      const next = await publishGazette(effectiveGazType, gazTitle, gazBody, sessionToken, {
        docUrl: gazDocUrl.trim() || undefined,
        pdfName: gazPdfName || undefined,
        pdfDataUrl: gazPdfDataUrl || undefined,
      });
      onSnapshot(next);
      setGazTitle('');
      setGazBody('');
      setGazDocUrl('');
      setGazPdfName('');
      setGazPdfDataUrl('');
      onNotify('Nota oficial publicada na Gazeta Oficial do Reino Unido!');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Erro ao publicar na Gazeta Oficial do Reino Unido.'
      );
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
    <div className="space-y-5">
      {/* 3 Sub-abas principais: Rede Britânia | Jornais | Instituições (sem Bate-papo ao Vivo) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[#071124] border border-[#D4AF37]/30 shadow-md">
          {[
            { id: 'rede' as const, label: SOCIAL_NETWORK_NAME, icon: Megaphone },
            { id: 'jornais' as const, label: 'Jornais', icon: Newspaper },
            { id: 'instituicoes' as const, label: 'Instituições', icon: Landmark },
          ].map((t) => {
            const Icon = t.icon;
            const active = sub === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSub(t.id);
                  if (t.id === 'rede') {
                    setPostAsKey('personal');
                  } else if (t.id === 'jornais' && myMediaCompanies.length > 0) {
                    const currentOwned = myMediaCompanies.find((c) => c.id === selectedJournalId);
                    if (!currentOwned) setSelectedJournalId(myMediaCompanies[0].id);
                  } else if (t.id === 'instituicoes' && officialAuthorOptions.length > 0) {
                    const exists = officialAuthorOptions.some((o) => o.key === postAsKey);
                    if (!exists) setPostAsKey(officialAuthorOptions[0].key);
                  }
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  active
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89225] text-[#071124] shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Atalho discreto Meu Perfil Social (exclusivo da aba Rede Britânia) */}
        {sub === 'rede' && (
          <button
            type="button"
            onClick={() => onOpenProfile(me)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#071124] hover:bg-[#0D1D3A] border border-[#D4AF37]/35 text-xs font-semibold text-[#F5D77A] transition-colors shrink-0"
          >
            <User className="w-3.5 h-3.5" />
            <span>Meu Perfil Social</span>
          </button>
        )}
      </div>

      {/* ABA JORNAIS: Carrossel horizontal de logos circulares com borda dourada */}
      {sub === 'jornais' && (
        <div className="space-y-4">
          <div className="bg-[#071124] border border-[#D4AF37]/30 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A] flex items-center gap-1.5">
                <Newspaper className="w-3.5 h-3.5" />
                <span>Jornais &amp; Empresas de Mídia Registradas</span>
              </span>
              {activeJournal && (
                <button
                  type="button"
                  onClick={() => setSelectedJournalId(null)}
                  className="text-[11px] font-semibold text-slate-300 hover:text-[#F5D77A]"
                >
                  Ver todos os jornais
                </button>
              )}
            </div>

            <div className="flex items-start gap-4 overflow-x-auto pb-2 pt-1">
              <button
                type="button"
                onClick={() => setSelectedJournalId(null)}
                className="flex flex-col items-center gap-1.5 shrink-0 w-20 group"
              >
                <div
                  className={`w-14 h-14 rounded-full flex items-center justify-center border-2 transition-all ${
                    selectedJournalId === null
                      ? 'border-[#F5D77A] bg-[#D4AF37]/20 shadow-[0_0_16px_rgba(212,175,55,0.35)]'
                      : 'border-[#D4AF37]/40 bg-[#0D1D3A] group-hover:border-[#F5D77A]'
                  }`}
                >
                  <Newspaper className="w-6 h-6 text-[#F5D77A]" />
                </div>
                <span className="text-[11px] font-semibold text-center leading-tight text-slate-200 line-clamp-2">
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
                    className="flex flex-col items-center gap-1.5 shrink-0 w-20 group"
                  >
                    <div
                      className={`w-14 h-14 rounded-full overflow-hidden flex items-center justify-center border-2 bg-[#0D1D3A] transition-all ${
                        isSelected
                          ? 'border-[#F5D77A] ring-2 ring-[#D4AF37]/40 shadow-[0_0_16px_rgba(212,175,55,0.4)]'
                          : 'border-[#D4AF37]/45 group-hover:border-[#F5D77A]'
                      }`}
                    >
                      {comp.logoUrl ? (
                        <img
                          src={comp.logoUrl}
                          alt={comp.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-display text-lg font-bold text-[#F5D77A]">
                          {comp.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[11px] font-semibold text-center leading-tight line-clamp-2 ${
                        isSelected ? 'text-[#F5D77A]' : 'text-slate-200'
                      }`}
                    >
                      {comp.name}
                    </span>
                  </button>
                );
              })}

              {allMediaCompanies.length === 0 && (
                <div className="text-xs text-slate-400 self-center pl-2">
                  Nenhuma empresa de mídia autorizada ainda (registre em Mais → Empresas).
                </div>
              )}
            </div>
          </div>

          {/* Cabeçalho & capa do jornal selecionado + formulário MATÉRIA para dono/editor */}
          {activeJournal && (
            <div className="rounded-2xl overflow-hidden bg-[#071124] border border-[#D4AF37]/40 shadow-lg">
              <div className="relative h-28 sm:h-36 bg-gradient-to-r from-[#0B2358] via-[#0D1D3A] to-[#2B0F22]">
                {activeJournal.coverUrl && (
                  <img
                    src={activeJournal.coverUrl}
                    alt={`Capa de ${activeJournal.name}`}
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#071124] via-transparent to-black/30" />
                {canManageActiveJournal && (
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    <label className="cursor-pointer px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 border border-[#D4AF37]/45 text-[11px] font-bold text-[#F5D77A] backdrop-blur-xs">
                      <input
                        type="file"
                        accept="image/*"
                        disabled={journalUploading}
                        onChange={(e) => handleJournalMediaUpload(activeJournal.id, 'coverUrl', e)}
                        className="hidden"
                      />
                      Alterar Capa
                    </label>
                    <label className="cursor-pointer px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 border border-[#D4AF37]/45 text-[11px] font-bold text-[#F5D77A] backdrop-blur-xs">
                      <input
                        type="file"
                        accept="image/*"
                        disabled={journalUploading}
                        onChange={(e) => handleJournalMediaUpload(activeJournal.id, 'logoUrl', e)}
                        className="hidden"
                      />
                      Alterar Logo
                    </label>
                  </div>
                )}
              </div>

              <div className="px-4 sm:px-5 pb-4 -mt-8 relative z-10 flex flex-wrap items-end justify-between gap-3">
                <div className="flex items-end gap-3">
                  <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#F5D77A] bg-[#0D1D3A] flex items-center justify-center shadow-lg">
                    {activeJournal.logoUrl ? (
                      <img src={activeJournal.logoUrl} alt={activeJournal.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-display text-xl font-bold text-[#F5D77A]">
                        {activeJournal.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="pb-1">
                    <h3 className="font-display text-lg font-bold text-white leading-tight">
                      {activeJournal.name}
                    </h3>
                    <div className="text-[11px] text-[#F5D77A]/85">
                      Imprensa Registrada · {activeJournal.companyNumber}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* FEED INTEGRADO: REDE BRITÂNIA | JORNAIS | INSTITUIÇÕES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT: Composer (Rede Britânia, Jornais ou Instituições) */}
        {(sub === 'rede' || sub === 'jornais' || (sub === 'instituicoes' && officialAuthorOptions.length > 0)) && (
          <div className="lg:col-span-4 space-y-4">
            {sub === 'rede' && feedFilter === 'perfil' ? (
              <div className="bg-gradient-to-br from-[#0F2859] via-[#193A7A] to-[#561126] border border-amber-300/30 rounded-2xl p-5 space-y-4 text-white">
                <div className="flex items-center gap-3">
                  <CitizenAvatar
                    avatarUrl={me.avatarUrl}
                    avatar={me.avatar}
                    name={me.politicalName}
                    partyColor={myParty.color}
                    sizeClass="w-16 h-16"
                    textClass="text-3xl"
                    roundedClass="rounded-full"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-display text-lg font-bold truncate">
                        {me.politicalName}
                      </h3>
                      {me.verified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                      {(me.isRoyalty || me.isRoyalMember) && (
                        <CrownSvg className="w-4 h-4 shrink-0" />
                      )}
                    </div>
                    <div className="text-xs font-mono-num text-amber-200/85">
                      @{me.handle || me.userId.slice(0, 8)}
                    </div>
                    <div className="text-[11px] text-blue-100/80 truncate">
                      {myOffices[0] || getGenderedCitizenNoun(me.gender)} · {getNation(me.nation).name}
                    </div>
                  </div>
                </div>

                {(me.slogan || me.bio) && (
                  <div className="p-3 rounded-xl bg-black/25 text-xs space-y-1">
                    {me.slogan && <div className="italic text-amber-200">“{me.slogan}”</div>}
                    {me.bio && <p className="text-blue-100/85">{me.bio}</p>}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center bg-black/25 p-3 rounded-xl">
                  <div>
                    <div className="font-mono-num font-bold text-base">
                      {posts.filter((p) => p.authorId === me.userId).length}
                    </div>
                    <div className="text-[10px] text-blue-200/75">Posts</div>
                  </div>
                  <div>
                    <div className="font-mono-num font-bold text-base">{followersCount}</div>
                    <div className="text-[10px] text-blue-200/75">Seguidores</div>
                  </div>
                  <div>
                    <div className="font-mono-num font-bold text-base">{followingCount}</div>
                    <div className="text-[10px] text-blue-200/75">Seguindo</div>
                  </div>
                </div>
              </div>
            ) : null}

            {sub === 'jornais' && myMediaCompanies.length === 0 ? (
              <div className="bg-[var(--card)] border border-[#D4AF37]/40 rounded-2xl p-5 space-y-4 h-fit shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#081530] border border-[#D4AF37]/50 flex items-center justify-center text-[#F5D77A] shrink-0">
                    <Newspaper className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-white leading-tight">
                      Redação &amp; Imprensa
                    </h3>
                    <div className="text-[11px] text-[#F5D77A]">
                      Publicação exclusiva de jornais
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  Apenas proprietários de jornais e empresas de mídia autorizadas podem publicar nesta aba. Registre sua empresa de mídia para publicar notícias e matérias.
                </p>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('more', 'companies')}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] text-xs font-bold transition-colors flex items-center justify-center gap-2"
                  >
                    <Newspaper className="w-4 h-4" />
                    <span>Registrar Jornal</span>
                  </button>
                )}
              </div>
            ) : (
              <form
                onSubmit={handlePublishPost}
                className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3.5 h-fit shadow-sm"
              >
                {sub === 'rede' ? (
                  /* REDE BRITÂNIA: Publicação exclusivamente com perfil pessoal padrão (sem seletor PUBLICAR COMO) */
                  <div className="flex items-center gap-3">
                    <CitizenAvatar
                      avatarUrl={me.avatarUrl}
                      avatar={me.avatar}
                      name={me.politicalName}
                      partyColor={myParty.color}
                      sizeClass="w-11 h-11"
                      textClass="text-lg"
                      roundedClass="rounded-full"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-display text-base font-bold leading-tight text-white truncate">
                          Nova Publicação
                        </h3>
                        {me.verified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-[var(--ink-soft)] truncate">
                        Publicando como <strong className="text-amber-200">{me.politicalName}</strong>
                      </div>
                    </div>
                  </div>
                ) : sub === 'jornais' && activePublishJournal ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-[#F5D77A] bg-[#0D1D3A] flex items-center justify-center shrink-0">
                          {activePublishJournal.logoUrl ? (
                            <img
                              src={activePublishJournal.logoUrl}
                              alt={activePublishJournal.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="font-display text-sm font-bold text-[#F5D77A]">
                              {activePublishJournal.name.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-bold leading-tight text-white truncate">
                            Nova Publicação
                          </h3>
                          <div className="text-[11px] text-[var(--ink-soft)] truncate">
                            Em nome de <strong className="text-[#F5D77A]">{activePublishJournal.name}</strong>
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#D4AF37] text-[#071124] text-[10px] font-black tracking-wider shrink-0">
                        MATÉRIA
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#F5D77A]">
                        Publicar pelo Jornal
                      </label>
                      <select
                        value={activePublishJournal.id}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setPublishJournalId(nextId);
                          if (selectedJournalId) setSelectedJournalId(nextId);
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs font-semibold text-white outline-none"
                      >
                        {myMediaCompanies.map((jc) => (
                          <option key={jc.id} value={jc.id}>
                            {jc.name} ({jc.companyNumber})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (() => {
                  /* INSTITUIÇÕES: Exibe EXCLUSIVAMENTE brasão/emblema e nome oficial da instituição selecionada (nunca foto pessoal) */
                  const activeInst =
                    officialAuthorOptions.find((o) => o.key === postAsKey) || officialAuthorOptions[0];
                  return (
                    <>
                      <div className="flex items-center gap-3">
                        {activeInst.type === 'crown' ? (
                          <div className="w-11 h-11 rounded-xl bg-[#081530] border-2 border-amber-400 flex items-center justify-center shrink-0 p-1 shadow-xs">
                            <RoyalCoatOfArmsSvg className="w-9 h-9" />
                          </div>
                        ) : (
                          <InstitutionThumb
                            imageUrl={activeInst.imageUrl}
                            alt={activeInst.title}
                            accentColor={activeInst.accentColor}
                            sizeClass="w-11 h-11"
                            roundedClass="rounded-xl"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h3 className="font-display text-base font-bold leading-tight text-white truncate">
                              {activeInst.title}
                            </h3>
                            <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />
                          </div>
                          <div className="text-[11px] text-sky-300 truncate">
                            Comunicado Oficial Verificado
                          </div>
                        </div>
                      </div>

                      {officialAuthorOptions.length > 1 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-bold text-[#F5D77A] tracking-wide">
                            <span>ESCOLHER INSTITUIÇÃO</span>
                            <span className="text-[10px] font-normal text-[var(--ink-soft)]">
                              {officialAuthorOptions.length} órgãos
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
                            {officialAuthorOptions.map((opt) => {
                              const isSelected = activeInst.key === opt.key;
                              return (
                                <button
                                  key={opt.key}
                                  type="button"
                                  onClick={() => setPostAsKey(opt.key)}
                                  className={`group flex items-center gap-2.5 p-2 rounded-xl border text-left transition-all ${
                                    isSelected
                                      ? 'border-sky-400 bg-sky-500/15 ring-1 ring-sky-400/50 shadow-xs'
                                      : 'border-[var(--line)] bg-[var(--paper-2)] hover:border-white/30'
                                  }`}
                                >
                                  {opt.type === 'crown' ? (
                                    <div className="w-9 h-9 rounded-lg bg-[#081530] border border-amber-400 flex items-center justify-center shrink-0 p-1">
                                      <RoyalCoatOfArmsSvg className="w-7 h-7" />
                                    </div>
                                  ) : (
                                    <InstitutionThumb
                                      imageUrl={opt.imageUrl}
                                      alt={opt.title}
                                      accentColor={opt.accentColor}
                                      sizeClass="w-9 h-9"
                                      roundedClass="rounded-lg"
                                    />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1">
                                      <span className="text-[11px] font-bold text-white leading-tight line-clamp-2">
                                        {opt.title}
                                      </span>
                                      <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                    </div>
                                    <div className="text-[10px] text-[var(--ink-soft)] truncate mt-0.5">
                                      {opt.subtitle}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                <div className="space-y-1 relative">
                  <textarea
                    rows={5}
                    maxLength={5000}
                    value={postContent}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPostContent(val);
                      const caret = e.target.selectionStart ?? val.length;
                      setPostMention(getActiveMentionQuery(val, caret));
                    }}
                    onKeyUp={(e) => {
                      const target = e.currentTarget;
                      setPostMention(getActiveMentionQuery(target.value, target.selectionStart ?? target.value.length));
                    }}
                    onBlur={() => setPostMention(null)}
                    placeholder="Escreva comunicados, análises ou marque alguém com @usuario..."
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white leading-relaxed"
                  />
                  {postMention && (
                    <MentionAutocomplete
                      candidates={filterMentionCandidates(citizens, postMention.query)}
                      position="below"
                      onSelect={(cit) => {
                        const { nextText } = applyMentionSelection(
                          postContent,
                          postMention,
                          normalizeCitizenHandle(cit)
                        );
                        setPostContent(nextText);
                        setPostMention(null);
                      }}
                    />
                  )}
                  <div className="flex justify-between text-[10px] text-[var(--ink-soft)] font-mono-num">
                    <span>Digite @ para marcar um cidadão</span>
                    <span>{postContent.length.toLocaleString('pt-BR')} / 5.000</span>
                  </div>
                </div>

                {postImageUrl && (
                  <div className="relative w-full rounded-2xl overflow-hidden border border-[var(--line)] bg-black/30 flex flex-col items-center justify-center">
                    <img
                      src={postImageUrl}
                      alt="Prévia da foto"
                      onLoad={(ev) => {
                        const nw = ev.currentTarget.naturalWidth;
                        const nh = ev.currentTarget.naturalHeight;
                        if (nw > 0 && nh > 0 && (!postImageDims || postImageDims.width !== nw || postImageDims.height !== nh)) {
                          setPostImageDims({ width: nw, height: nh });
                        }
                      }}
                      className="w-full h-auto max-h-[520px] object-contain rounded-xl bg-black/30"
                    />
                    {postImageDims && (
                      <div className="w-full px-3 py-1.5 border-t border-white/10 bg-[#081530]/80 text-[10px] text-slate-300 flex items-center justify-between gap-2">
                        <span>
                          Enquadramento:{' '}
                          <strong className="text-white">
                            {postImageDims.height > postImageDims.width
                              ? 'Vertical (inteira)'
                              : Math.abs(postImageDims.width - postImageDims.height) < postImageDims.width * 0.08
                              ? 'Quadrado (inteira)'
                              : 'Horizontal (inteira)'}
                          </strong>
                        </span>
                        <span className="font-mono-num text-slate-400">
                          {postImageDims.width} × {postImageDims.height}px
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setPostImageUrl('');
                        setPostImageDims(null);
                      }}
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

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-400/40 bg-[var(--paper-2)] hover:bg-[#1A3873] text-xs font-semibold text-amber-200">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Anexar Foto</span>
                      <input type="file" accept="image/*" onChange={handlePickPostImage} className="hidden" />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || (!postContent.trim() && !postImageUrl && !postDocUrl.trim() && !postPdfDataUrl)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#C8102E] to-[#9E0B24] text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Publicar</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

            {/* RIGHT: Feed for active sub-tab */}
            <div className={sub === 'instituicoes' && officialAuthorOptions.length === 0 ? 'lg:col-span-12 space-y-3' : 'lg:col-span-8 space-y-3'}>
              {sub === 'rede' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'all', label: 'Todos', icon: Compass },
                      { id: 'following', label: 'Seguindo', icon: Users },
                      { id: 'photos', label: 'Com Fotos', icon: ImagePlus },
                      { id: 'perfil', label: 'Meu Perfil', icon: User },
                    ].map((f) => {
                      const Icon = f.icon;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFeedFilter(f.id as FeedFilter)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                            feedFilter === f.id
                              ? 'bg-[#D4AF37] text-[#071124] border-[#E8C966]'
                              : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink-soft)] hover:text-white'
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
                      className="px-3 py-1.5 rounded-lg bg-[#012169] border border-sky-400/35 text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Encontrar Perfis</span>
                    </button>
                  )}
                </div>
              )}

              <div className="space-y-3">
                {visiblePosts.length === 0 ? (
                  <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-6 text-center text-xs text-[var(--ink-soft)]">
                    Nenhuma publicação encontrada neste filtro ainda.
                  </div>
                ) : (
                  visiblePosts.map((p) => {
                    const partyObj = getParty(p.authorParty);
                    const liveAuthor = citizensById[p.authorId];
                    const avatarUrl = liveAuthor?.avatarUrl || p.authorAvatarUrl;
                    const avatar = liveAuthor?.avatar || p.authorAvatar;
                    const activeCargo = liveAuthor
                      ? getCitizenOffices(liveAuthor, world)[0]
                      : p.authorTitle;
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
                    const isJournal = p.postAsType === 'journal';
                    const isVerified = Boolean(liveAuthor?.verified || p.authorVerified || isOfficial);
                    const isLongText = (p.content || '').length > 650;
                    const isExpanded = Boolean(expandedPosts[p.id]);
                    const displayContent =
                      isLongText && !isExpanded ? `${p.content.slice(0, 650)}...` : p.content;

                    return (
                      <article
                        key={p.id}
                        className={`p-4 rounded-2xl bg-[var(--card)] border space-y-3 shadow-sm ${
                          isOfficial
                            ? 'border-sky-400/50'
                            : isPinned
                            ? 'border-amber-400'
                            : isBoosted
                            ? 'border-sky-400/60'
                            : 'border-[var(--line)]'
                        }`}
                      >
                        {isPinned && (
                          <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                            <Pin className="w-3.5 h-3.5" />
                            <span>Publicação fixada no perfil</span>
                          </div>
                        )}
                        {p.repostAuthorName && (
                          <div className="text-[11px] text-sky-300 flex items-center gap-1">
                            <Repeat2 className="w-3.5 h-3.5" />
                            <span>Repostado de {p.repostAuthorName}</span>
                          </div>
                        )}

                        <div className="flex items-start justify-between gap-3">
                          {authorVisual ? (
                            <div className="flex items-center gap-3 min-w-0">
                              {p.postAsType === 'crown' ? (
                                <div className="w-11 h-11 rounded-xl bg-[#081530] border-2 border-amber-400 flex items-center justify-center shrink-0 p-1 shadow-xs">
                                  <RoyalCoatOfArmsSvg className="w-9 h-9" />
                                </div>
                              ) : (
                                <InstitutionThumb
                                  imageUrl={authorVisual.imageUrl}
                                  alt={authorVisual.title}
                                  accentColor={authorVisual.accentColor}
                                  sizeClass="w-11 h-11"
                                  roundedClass="rounded-xl"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold text-sm text-white truncate">
                                    {authorVisual.title}
                                  </span>
                                  {isOfficial && (
                                    <BadgeCheck
                                      className="w-4 h-4 text-sky-400 shrink-0"
                                      aria-label="Órgão Oficial Verificado"
                                    />
                                  )}
                                  {isOfficial && (
                                    <span className="text-[11px] font-semibold text-sky-300">
                                      · {p.postAsBadge || authorVisual.badge}
                                    </span>
                                  )}
                                  {isJournal && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#D4AF37] text-[#071124] text-[9px] font-black tracking-wider">
                                      MATÉRIA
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
                                  · {authorVisual.subtitle} · {formatRelativeTime(p.createdAt)}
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
                                  <span className="font-bold text-sm text-white group-hover:text-amber-300 transition-colors">
                                    {liveAuthor?.politicalName || p.authorName}
                                  </span>
                                  {isVerified && (
                                    <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" aria-label="Verificado" />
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
                                  @{liveAuthor?.handle || p.authorHandle || p.authorId.slice(0, 8)} ·{' '}
                                  {activeCargo || getGenderedCitizenNoun(liveAuthor?.gender)} ·{' '}
                                  {formatRelativeTime(p.createdAt)}
                                </div>
                              </div>
                            </button>
                          )}

                          <span
                            className={`text-[11px] font-bold uppercase tracking-wide shrink-0 ${
                              isOfficial
                                ? 'text-sky-300'
                                : isBoosted
                                ? 'text-amber-300'
                                : 'text-[var(--ink-soft)]'
                            }`}
                          >
                            {isOfficial ? 'Oficial' : isBoosted ? 'Impulsionado' : p.tag}
                          </span>
                        </div>

                        {p.content && (
                          <div className="space-y-1.5">
                            <p className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--ink)]">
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
                                className="text-xs font-bold text-sky-300 hover:underline"
                              >
                                {isExpanded ? 'Recolher texto' : 'Ler publicação completa'}
                              </button>
                            )}
                          </div>
                        )}

                        {p.repostContent && (
                          <div className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs text-blue-100/85">
                            <div className="font-bold text-amber-200 mb-0.5">{p.repostAuthorName}</div>
                            <MentionText
                              text={p.repostContent}
                              citizens={citizens}
                              onOpenProfile={onOpenProfile}
                            />
                          </div>
                        )}

                        {p.imageUrl && (
                          <button
                            type="button"
                            onClick={() => setZoomImageUrl(p.imageUrl || null)}
                            className="flex items-center justify-center w-full rounded-2xl overflow-hidden border border-[var(--line)] bg-black/30 hover:opacity-95 transition-opacity"
                          >
                            <img
                              src={p.imageUrl}
                              alt={`Foto publicada por ${p.authorName}`}
                              className="w-full h-auto max-h-[520px] object-contain rounded-xl bg-black/30"
                            />
                          </button>
                        )}

                        <AttachmentBadges
                          docUrl={p.docUrl}
                          pdfName={p.pdfName}
                          pdfDataUrl={p.pdfDataUrl}
                        />

                        {/* Actions Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)]/60">
                          <div className="flex flex-wrap items-center gap-1.5">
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
                              onClick={() => setRepostTarget(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--paper-2)] text-xs font-semibold text-[var(--ink-soft)] hover:text-sky-300"
                              title="Repostar"
                            >
                              <Repeat2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Repostar</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {isMine && !isBoosted && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleBoost(p.id)}
                                title="Impulsionar publicação por £40"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-400/35 text-amber-200 hover:bg-amber-400/30 text-[11px] font-bold"
                              >
                                <Flame className="w-3 h-3" />
                                <span>Impulsionar (£40)</span>
                              </button>
                            )}
                            {isMine && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handlePin(p.id)}
                                title={isPinned ? 'Desafixar do perfil' : 'Fixar no perfil'}
                                className={`p-1.5 rounded-full border ${
                                  isPinned
                                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                                    : 'bg-[var(--paper-2)] border-[var(--line)] text-[var(--ink-soft)] hover:text-white'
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
                                className="p-1.5 rounded-full bg-[var(--paper-2)] border border-[var(--line)] text-rose-300 hover:bg-rose-500/25"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Comments Drawer */}
                        {(commentsOpen || comments.length > 0) && (
                          <div className="space-y-2 pt-1">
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
                                      <span className="font-bold text-white">{cm.authorName}</span>
                                      <span className="text-[10px] text-[var(--ink-soft)]">
                                        {formatRelativeTime(cm.createdAt)}
                                      </span>
                                    </div>
                                      <p className="text-[var(--ink)]/95 mt-0.5">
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
                              <div className="relative flex gap-2">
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
                                    onBlur={() =>
                                      setCommentMention((prev) => (prev?.postId === p.id ? null : prev))
                                    }
                                    placeholder="Comentar na publicação... (use @ para marcar)"
                                    className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white"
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
                                  className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-45 shrink-0"
                                >
                                  Comentar
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </div>
        </div>

      {/* GAZETA OFICIAL LEGADA (desativada — aba própria no menu) */}
      {false && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit shadow-xs">
            <h3 className="font-display text-lg font-bold">Publicar na Gazeta Oficial</h3>
            <p className="text-xs text-[var(--ink-soft)]">
              Atos oficiais dos Poderes e Órgãos na Gazeta Oficial do Reino Unido, separados da imprensa privada dos jogadores.
            </p>
            {isImprisoned ? (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-100">
                Você está cumprindo pena no Sistema Penitenciário e não pode publicar notas oficiais.
              </div>
            ) : allowedJournalTypes.length === 0 ? (
              <div className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs text-[var(--ink-soft)] space-y-1.5">
                <p>
                  Apenas integrantes de um Poder (Família Real, PM/Ministros, Parlamento, Parlamentos Regionais, Suprema Corte ou Comissão Eleitoral) publicam aqui.
                </p>
                <p className="text-amber-200">
                  Para criar e publicar no seu próprio jornal, abra uma empresa no setor <strong>Jornais & Mídia</strong> e acesse o filtro <strong>Jornais</strong> na {SOCIAL_NETWORK_NAME}.
                </p>
              </div>
            ) : (
              <form onSubmit={handlePublishGazette} className="space-y-3">
                <label className="block">
                  <span className="text-xs text-[var(--ink-soft)]">Seção da Gazeta Oficial</span>
                  <select
                    value={effectiveGazType}
                    onChange={(e) => setGazType(e.target.value as GazetteEntry['type'])}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white"
                  >
                    {OFFICIAL_JOURNAL_POWERS.filter((oj) =>
                      allowedJournalTypes.includes(oj.id as GazetteEntry['type'])
                    ).map((oj) => (
                      <option key={oj.id} value={oj.id}>
                        {oj.label}
                      </option>
                    ))}
                  </select>
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={gazTitle}
                  onChange={(e) => setGazTitle(e.target.value)}
                  placeholder="Título / Ementa do Ato Oficial"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white"
                />
                <textarea
                  rows={4}
                  required
                  maxLength={1000}
                  value={gazBody}
                  onChange={(e) => setGazBody(e.target.value)}
                  placeholder="Texto oficial publicado na Gazeta Oficial do Reino Unido..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white"
                />
                <AttachmentPicker
                  compact
                  docUrl={gazDocUrl}
                  pdfName={gazPdfName}
                  pdfDataUrl={gazPdfDataUrl}
                  onChangeDocUrl={setGazDocUrl}
                  onChangePdf={(name, data) => {
                    setGazPdfName(name);
                    setGazPdfDataUrl(data);
                  }}
                  onError={onNotify}
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
                >
                  Publicar na Gazeta Oficial
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-8 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold">Gazeta Oficial do Reino Unido</h3>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setGazFilter('all')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                  gazFilter === 'all'
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-[var(--paper-2)] border-[var(--line)] text-[var(--ink-soft)] hover:text-white'
                }`}
              >
                Todos
              </button>
              {OFFICIAL_JOURNAL_POWERS.map((oj) => (
                <button
                  key={oj.id}
                  type="button"
                  onClick={() => setGazFilter(oj.id as GazetteEntry['type'])}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                    gazFilter === oj.id
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-[var(--paper-2)] border-[var(--line)] text-[var(--ink-soft)] hover:text-white'
                  }`}
                >
                  {oj.short}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {gazette
                .filter((g) => {
                  if (gazFilter === 'all') return true;
                  if (gazFilter === 'royal_proclamation' && g.type === 'royal_assent') return true;
                  return g.type === gazFilter;
                })
                .map((g) => {
                  const matched = OFFICIAL_JOURNAL_POWERS.find((oj) => oj.id === g.type);
                  const badgeLabel =
                    g.type === 'royal_assent'
                      ? 'Gazeta Oficial · Sanção Real (Família Real)'
                      : matched?.label || 'Gazeta Oficial do Reino Unido';
                  return (
                    <article key={g.id} className="p-4 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase text-amber-300">
                        <span>{badgeLabel}</span>
                        <span className="text-[var(--ink-soft)] font-normal">· {g.authorName}</span>
                      </div>
                      <h4 className="font-display text-base font-bold text-white">{g.title}</h4>
                      <p className="text-xs text-[var(--ink-soft)] leading-relaxed">{g.body}</p>
                      <AttachmentBadges
                        docUrl={g.docUrl}
                        pdfName={g.pdfName}
                        pdfDataUrl={g.pdfDataUrl}
                      />
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
      )}

      {/* Repost / Quote Modal */}
      {repostTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRepostTarget(null)}
        >
          <form
            onSubmit={handleConfirmRepost}
            className="max-w-md w-full rounded-3xl bg-[var(--card)] border border-amber-300/35 p-5 space-y-3 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold flex items-center gap-2">
                <Repeat2 className="w-5 h-5 text-sky-400" />
                <span>Repostar na {SOCIAL_NETWORK_NAME}</span>
              </h3>
              <button
                type="button"
                onClick={() => setRepostTarget(null)}
                className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              rows={3}
              maxLength={300}
              value={repostQuote}
              onChange={(e) => setRepostQuote(e.target.value)}
              placeholder="Adicionar comentário ao repost (opcional)..."
              className="w-full px-3 py-2 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs text-white"
            />

            <div className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs text-blue-100/85">
              <div className="font-bold text-amber-200 mb-0.5">{repostTarget.authorName}</div>
              {repostTarget.content || 'Publicação com foto'}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
            >
              Confirmar Repost
            </button>
          </form>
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
