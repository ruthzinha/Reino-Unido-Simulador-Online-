import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Edit3,
  FileCheck2,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  ShieldOff,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  getParty,
  isMonarchCitizen,
  isUnaffiliatedParty,
} from '../data/ukData';
import { royalUpdateCitizen } from '../services/worldService';
import type {
  AgoraPost,
  BarExam,
  Citizen,
  Company,
  Election,
  GameSnapshot,
  IncorporationCertificate,
  NotaryDocument,
  PropertyRentalListing,
  WorldState,
} from '../types/game';
import {
  formatParliamentaryDisplayName,
  formatRelativeTime,
  getCitizenActivityDetails,
  getOfficialAddressLabel,
  getPartyBadgeInlineStyle,
  getProfileTitleBadgeClass,
  getUniqueProfileBadges,
  sortProfileBadgesByHierarchy,
} from '../utils/citizenOffices';
import {
  buildCitizenTrajectory,
  buildFamilyTreeData,
  type TrajectoryItem,
} from '../utils/familyTree';
import { formatDateTimePtBR, getPrisonReasonText, isCitizenCurrentlyImprisoned } from '../utils/moderation';
import { getCitizenLinkedNotaryDocs } from '../utils/notaryDocumentMatcher';
import { FamilyTreePanel } from './FamilyTreePanel';
import { MentionText } from './MentionText';
import { ProfileDocumentsSection } from './ProfileDocumentsSection';
import { CitizenAvatar, CrownSvg } from './UkSymbols';

export type UnifiedProfileTab = 'posts' | 'career' | 'docs' | 'diplomas' | 'family';

interface UnifiedProfileViewProps {
  citizen: Citizen;
  isMe: boolean;
  me?: Citizen | null;
  citizens: Citizen[];
  world: WorldState;
  elections?: Election[];
  posts?: AgoraPost[];
  companies?: Company[];
  notaryDocs?: NotaryDocument[];
  incorporationCertificates?: IncorporationCertificate[];
  barExams?: BarExam[];
  propertyRentals?: PropertyRentalListing[];
  variant?: 'page' | 'modal';
  initialTab?: UnifiedProfileTab;
  isFollowing?: boolean;
  resignableOffices?: string[];
  busy?: boolean;
  onClose?: () => void;
  onEditProfile?: () => void;
  onResignOffice?: () => Promise<void> | void;
  onToggleFollow?: (targetUid: string) => void;
  onOpenDirectMessage?: (target: Citizen) => void;
  onOpenProfile?: (target: Citizen) => void;
  onSelectFamilyMember?: (target: Citizen) => void;
  canDeleteDoc?: (doc: NotaryDocument) => boolean;
  onDeleteCertificate?: (doc: NotaryDocument) => Promise<void> | void;
  deletingDocId?: string | null;
  onOpenNotary?: () => void;
  sessionToken?: string | null;
  onSnapshot?: (snap: GameSnapshot) => void;
  onNotify?: (msg: string) => void;
  footerSlot?: React.ReactNode;
}

const CAREER_CATEGORY_META: Record<
  TrajectoryItem['category'],
  { label: string; className: string }
> = {
  executivo: {
    label: 'Executivo',
    className: 'bg-sky-500/15 border-sky-400/35 text-sky-200',
  },
  legislativo: {
    label: 'Legislativo',
    className: 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200',
  },
  partidario: {
    label: 'Partidário',
    className: 'bg-amber-500/15 border-amber-400/35 text-[#F3E5AB]',
  },
  institucional: {
    label: 'Institucional',
    className: 'bg-slate-600/25 border-slate-400/35 text-slate-200',
  },
};

function getCoverObjectPositionClass(pos?: Citizen['coverPosition']): string {
  if (pos === 'upper') return 'object-[50%_25%]';
  if (pos === 'center') return 'object-center';
  return 'object-top';
}

export function UnifiedProfileView({
  citizen,
  isMe,
  me,
  citizens,
  world,
  elections = [],
  posts = [],
  companies = [],
  notaryDocs = [],
  incorporationCertificates = [],
  barExams = [],
  propertyRentals = [],
  variant = 'page',
  initialTab = 'posts',
  isFollowing = false,
  resignableOffices = [],
  busy = false,
  onClose,
  onEditProfile,
  onResignOffice,
  onToggleFollow,
  onOpenDirectMessage,
  onOpenProfile,
  onSelectFamilyMember,
  canDeleteDoc,
  onDeleteCertificate,
  deletingDocId,
  onOpenNotary,
  sessionToken,
  onSnapshot,
  onNotify,
  footerSlot,
}: UnifiedProfileViewProps) {
  const isReigningMonarch = useMemo(
    () => isMonarchCitizen(citizen),
    [citizen]
  );
  const viewerIsMonarch = useMemo(
    () => Boolean(me?.isRoyalty || isMonarchCitizen(me)),
    [me]
  );

  const [sectionTab, setSectionTab] = useState<UnifiedProfileTab>(
    isReigningMonarch && initialTab === 'career' ? 'posts' : initialTab
  );
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmRevokeTitle, setConfirmRevokeTitle] = useState(false);
  const [revokingTitle, setRevokingTitle] = useState(false);

  const effectiveTab: UnifiedProfileTab =
    isReigningMonarch && sectionTab === 'career' ? 'posts' : sectionTab;

  const party = getParty(citizen.party);
  const isRoyalHouseMember = Boolean(citizen.isRoyalty || citizen.isRoyalMember);
  const hasRevokableRoyalTitle = Boolean(
    !isMe &&
      viewerIsMonarch &&
      !citizen.isRoyalty &&
      (citizen.royalTitle || citizen.royalHouseRole || citizen.isRoyalMember)
  );
  const activity = getCitizenActivityDetails(citizen, Date.now(), isMe);

  const formattedDisplayName = useMemo(
    () => formatParliamentaryDisplayName(citizen, world),
    [citizen, world]
  );

  const sortedBadges = useMemo(() => {
    const raw = getUniqueProfileBadges(citizen, world);
    return sortProfileBadgesByHierarchy(raw, isRoyalHouseMember);
  }, [citizen, world, isRoyalHouseMember]);

  const officialAddress = useMemo(
    () => getOfficialAddressLabel(citizen, propertyRentals),
    [citizen, propertyRentals]
  );

  const userPosts = useMemo(
    () =>
      posts
        .filter(
          (p) =>
            p.authorId === citizen.userId &&
            (!p.postAsType || p.postAsType === 'personal')
        )
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [posts, citizen.userId]
  );

  const careerItems = useMemo(
    () => (isReigningMonarch ? [] : buildCitizenTrajectory(citizen, world, elections)),
    [isReigningMonarch, citizen, world, elections]
  );

  const linkedDocsCount = useMemo(
    () =>
      getCitizenLinkedNotaryDocs(citizen, notaryDocs, {
        citizens,
        fictionalPeople: world.fictionalPeople,
      }).length,
    [citizen, notaryDocs, citizens, world.fictionalPeople]
  );

  const familyCount = useMemo(
    () => buildFamilyTreeData(citizen, citizens, world, notaryDocs).totalRelatives,
    [citizen, citizens, world, notaryDocs]
  );

  const tabs = useMemo(() => {
    const items: Array<{ id: UnifiedProfileTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { id: 'posts', label: `Publicações (${userPosts.length})`, icon: MessageSquare },
    ];
    if (!isReigningMonarch) {
      items.push({ id: 'career', label: 'Carreira', icon: Briefcase });
    }
    items.push(
      { id: 'docs', label: `Documentos (${linkedDocsCount})`, icon: FileCheck2 },
      { id: 'diplomas', label: 'Carteirinhas & Diplomas', icon: GraduationCap },
      { id: 'family', label: `Família (${familyCount})`, icon: Users }
    );
    return items;
  }, [userPosts.length, isReigningMonarch, linkedDocsCount, familyCount]);

  const handleFamilySelect = (target: Citizen) => {
    if (onSelectFamilyMember) {
      onSelectFamilyMember(target);
      return;
    }
    onOpenProfile?.(target);
  };

  async function handleMonarchRevokeAllTitles() {
    setRevokingTitle(true);
    try {
      const next = await royalUpdateCitizen(
        {
          userId: citizen.userId,
          royalTitle: '',
          royalHouseRole: '',
          isRoyalMember: false,
          revokeAllTitles: true,
        },
        sessionToken
      );
      onSnapshot?.(next);
      onNotify?.(`Títulos de ${citizen.politicalName} revogados pela Coroa.`);
      setConfirmRevokeTitle(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao revogar título.');
    } finally {
      setRevokingTitle(false);
    }
  }

  async function handleMonarchRevokeSingleBadge(badge: string) {
    const matchTitle = Boolean(citizen.royalTitle && badge.trim().toLowerCase() === citizen.royalTitle.trim().toLowerCase());
    const matchHouse = Boolean(citizen.royalHouseRole && badge.trim().toLowerCase() === citizen.royalHouseRole.trim().toLowerCase());
    if (!matchTitle && !matchHouse) return;
    setRevokingTitle(true);
    try {
      const next = await royalUpdateCitizen(
        {
          userId: citizen.userId,
          ...(matchTitle ? { royalTitle: '' } : {}),
          ...(matchHouse ? { royalHouseRole: '', isRoyalMember: false } : {}),
        },
        sessionToken
      );
      onSnapshot?.(next);
      onNotify?.(`Título "${badge}" revogado de ${citizen.politicalName}.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao revogar título.');
    } finally {
      setRevokingTitle(false);
    }
  }

  const coverPosClass = getCoverObjectPositionClass(citizen.coverPosition);

  return (
    <div className="w-full min-h-screen bg-[#090f1d] text-white">
      {/* FOTO DE CAPA ESTENDIDA: cobre toda a faixa superior, descendo por trás do Avatar e dos botões, parando logo acima do Nome */}
      <div className="relative w-full overflow-hidden bg-gradient-to-br from-[#182C61] via-[#132B5E] to-[#2B0F22]">
        {citizen.coverUrl ? (
          <img
            src={citizen.coverUrl}
            alt={`Capa de ${citizen.politicalName}`}
            className={`absolute inset-0 w-full h-full object-cover ${coverPosClass} pointer-events-none select-none`}
          />
        ) : (
          <div
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(212,175,55,0.22),transparent_62%)] pointer-events-none"
            aria-hidden="true"
          />
        )}

        {/* Degradê escuro suave APENAS na borda inferior da capa para contraste elegante do avatar e dos botões em vidro */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#090f1d] via-[#090f1d]/40 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Apenas o botão circular discreto X no canto superior direito */}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 border border-white/20 text-white flex items-center justify-center backdrop-blur-md transition-colors"
            aria-label="Fechar perfil"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Avatar e botões de ação em vidro escuro dentro da faixa inferior da capa */}
        <div className="relative z-10 max-w-4xl mx-auto w-full px-4 sm:px-6 pt-36 sm:pt-48 pb-3 flex items-end justify-between gap-3">
          <div className="w-24 h-24 rounded-full border-4 border-[#090f1d] overflow-hidden bg-[#090f1d] shrink-0 shadow-2xl">
            <CitizenAvatar
              avatarUrl={citizen.avatarUrl}
              avatar={citizen.avatar}
              name={citizen.politicalName}
              partyColor={party.color}
              sizeClass="w-full h-full"
              textClass="text-3xl"
              roundedClass="rounded-full"
              hideBorder
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pb-1">
            {isMe ? (
              <>
                {onEditProfile && (
                  <button
                    type="button"
                    onClick={onEditProfile}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 text-white transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar Perfil</span>
                  </button>
                )}
                {resignableOffices.length > 0 && onResignOffice && !confirmResign && (
                  <button
                    type="button"
                    onClick={() => setConfirmResign(true)}
                    className="rounded-full px-4 py-1.5 text-sm font-medium bg-black/55 hover:bg-[#36173a]/85 backdrop-blur-md border border-purple-300/35 text-purple-100 transition-colors"
                  >
                    Renunciar
                  </button>
                )}
              </>
            ) : (
              <>
                {onOpenDirectMessage && (
                  <button
                    type="button"
                    onClick={() => onOpenDirectMessage(citizen)}
                    aria-label="Enviar mensagem direta"
                    title="Enviar mensagem direta (DM)"
                    className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                  </button>
                )}
                {onToggleFollow && (
                  <button
                    type="button"
                    onClick={() => onToggleFollow(citizen.userId)}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium flex items-center gap-1.5 backdrop-blur-md border transition-colors ${
                      isFollowing
                        ? 'bg-black/55 border-white/20 text-white hover:bg-rose-600/45 hover:border-rose-300/50'
                        : 'bg-[#D4AF37] border-[#F3E5AB]/70 text-[#071124] hover:bg-[#E8C966] font-bold'
                    }`}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Seguindo</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Seguir</span>
                      </>
                    )}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* NOME, @USUARIO, BADGES, BIO, ENDEREÇO E ABAS — FORA/ABAIXO DA CAPA SOBRE FUNDO SÓLIDO #090f1d */}
      <div className="bg-[#090f1d] w-full">
        <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 pt-2 pb-24 sm:pb-12 space-y-4">
          {/* Confirmação de renúncia */}
          {isMe && confirmResign && resignableOffices.length > 0 && onResignOffice && (
            <div className="p-3 rounded-2xl bg-[#111c38] border border-[#D4AF37]/40 space-y-2 text-xs">
              <p className="text-[11px] text-[#F3E5AB]">
                Confirma sua renúncia de <strong>{resignableOffices.join(', ')}</strong>? O cargo ficará vago imediatamente.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await onResignOffice();
                    setConfirmResign(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                >
                  Confirmar Renúncia
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResign(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-white/25 text-white text-[11px]"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Confirmação de revogação de títulos pela Monarca */}
          {hasRevokableRoyalTitle && confirmRevokeTitle && (
            <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/45 space-y-2 text-xs">
              <p className="text-[11px] text-rose-100">
                Revogar todos os títulos reais/nobres de <strong>{citizen.politicalName}</strong>? As badges e a moldura na Árvore Genealógica serão atualizadas imediatamente.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={revokingTitle}
                  onClick={handleMonarchRevokeAllTitles}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold disabled:opacity-50"
                >
                  {revokingTitle ? 'Revogando...' : 'Confirmar Revogação'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRevokeTitle(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-white/25 text-white text-[11px]"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Nome com Prefixo Parlamentar + @usuario */}
          <div className="space-y-2.5">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                  {formattedDisplayName}
                </h2>
                {citizen.verified && (
                  <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" aria-label="Perfil verificado" />
                )}
                {isRoyalHouseMember && <CrownSvg className="w-4 h-4 shrink-0" />}
                {!isMe && (
                  <span
                    className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold leading-tight ${activity.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activity.dotClass}`} />
                    {activity.label}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
                @{citizen.handle || citizen.userId.slice(0, 8)}
              </div>
            </div>

            {/* Badges lado a lado: Casa Real → Nobreza externa → Cargos Políticos → Partido */}
            <div className="flex flex-wrap items-center gap-2">
              {sortedBadges.map((cargo) => {
                const canRevokeBadge =
                  hasRevokableRoyalTitle &&
                  ((citizen.royalTitle && cargo.trim().toLowerCase() === citizen.royalTitle.trim().toLowerCase()) ||
                    (citizen.royalHouseRole && cargo.trim().toLowerCase() === citizen.royalHouseRole.trim().toLowerCase()));
                return (
                  <span
                    key={cargo}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${getProfileTitleBadgeClass(
                      cargo,
                      isRoyalHouseMember
                    )}`}
                  >
                    <span>{cargo}</span>
                    {canRevokeBadge && (
                      <button
                        type="button"
                        disabled={revokingTitle}
                        onClick={() => handleMonarchRevokeSingleBadge(cargo)}
                        title={`Revogar título "${cargo}"`}
                        aria-label={`Revogar título ${cargo}`}
                        className="ml-0.5 rounded-full hover:bg-white/20 p-0.5 transition-colors disabled:opacity-40"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                );
              })}
              {!isUnaffiliatedParty(citizen.party) ? (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border"
                  style={getPartyBadgeInlineStyle(party.color)}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: party.color }}
                    aria-hidden="true"
                  />
                  <span>{party.shortName}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border bg-slate-800/75 border-slate-500/40 text-slate-300">
                  Sem Partido
                </span>
              )}

              {hasRevokableRoyalTitle && !confirmRevokeTitle && (
                <button
                  type="button"
                  disabled={revokingTitle}
                  onClick={() => setConfirmRevokeTitle(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border bg-rose-500/15 hover:bg-rose-500/30 border-rose-400/45 text-rose-200 transition-colors"
                >
                  <ShieldOff className="w-3 h-3" />
                  <span>Revogar Títulos</span>
                </button>
              )}
            </div>
          </div>

          {isCitizenCurrentlyImprisoned(citizen) && (
            <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-400/45 flex items-start gap-2.5 text-xs text-rose-100">
              <Lock className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-rose-200">
                  Detido(a) · Penitenciária de Sua Majestade (
                  {citizen.presoAte
                    ? `soltura em ${formatDateTimePtBR(citizen.presoAte)}`
                    : citizen.prisonUntilDay
                    ? `até Dia ${citizen.prisonUntilDay}`
                    : 'pena ativa'}
                  )
                </div>
                <div className="text-[11px] text-rose-100/85 mt-0.5">{getPrisonReasonText(citizen)}</div>
              </div>
            </div>
          )}

          {/* Biografia / Lema + Endereço Oficial */}
          <div className="space-y-2">
            {(citizen.slogan || citizen.bio) ? (
              <div className="space-y-1">
                {citizen.slogan && (
                  <p className="text-xs italic text-[#F3E5AB]">“{citizen.slogan}”</p>
                )}
                {citizen.bio && (
                  <p className="text-xs sm:text-[13.5px] text-slate-200 leading-relaxed whitespace-pre-line">
                    {citizen.bio.trim()}
                  </p>
                )}
              </div>
            ) : isMe ? (
              <p className="text-xs text-slate-400">
                Nenhuma biografia cadastrada ainda. Clique em &quot;Editar Perfil&quot; para adicionar seu lema e apresentação.
              </p>
            ) : null}

            <div className="flex items-center gap-1.5 text-[11.5px] text-slate-300">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span className="break-words">{officialAddress}</span>
            </div>
          </div>

          {/* 5 Abas Horizontais (Carreira oculta para o Monarca reinante) */}
          <div
            className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-hide p-1 rounded-2xl bg-[#131f3b]/80 border border-white/10"
            role="tablist"
            aria-label="Seções do Perfil"
          >
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = effectiveTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSectionTab(t.id)}
                  className={`flex-1 min-w-fit py-2 px-3 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'bg-[#D4AF37] text-[#071124] shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* ABA 1: PUBLICAÇÕES */}
          {effectiveTab === 'posts' && (
            <div className="space-y-2.5">
              {userPosts.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#111c36]/75 border border-white/10 text-center text-xs text-slate-300">
                  Nenhuma publicação realizada por este perfil ainda.
                </div>
              ) : (
                userPosts.slice(0, 20).map((post) => (
                  <article
                    key={post.id}
                    className="p-4 rounded-2xl bg-[#111c36]/85 border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="font-bold text-[#F3E5AB]">
                        @{citizen.handle || citizen.userId.slice(0, 8)}
                      </span>
                      <span>{formatRelativeTime(post.createdAt)}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-100 whitespace-pre-line leading-relaxed">
                      <MentionText text={post.content} citizens={citizens} />
                    </p>
                    {post.imageUrl && (
                      <img
                        src={post.imageUrl}
                        alt=""
                        className="w-full h-auto max-h-[520px] object-contain rounded-xl bg-[#070d1a] border border-white/10"
                      />
                    )}
                    <div className="flex items-center gap-4 text-[11px] text-slate-400 pt-1">
                      <span>{post.likedBy?.length || 0} curtidas</span>
                      <span>{post.comments?.length || 0} comentários</span>
                    </div>
                  </article>
                ))
              )}
            </div>
          )}

          {/* ABA 2: CARREIRA (oculta para o Monarca reinante) */}
          {effectiveTab === 'career' && !isReigningMonarch && (
            <div className="space-y-2.5">
              {careerItems.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#111c36]/75 border border-white/10 text-center text-xs text-slate-300">
                  Nenhum cargo registrado na carreira até o momento.
                </div>
              ) : (
                careerItems.map((item) => {
                  const cat = CAREER_CATEGORY_META[item.category];
                  return (
                    <div
                      key={`${item.category}_${item.label}`}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#111c36]/85 border border-white/10"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="min-w-[2.4rem] px-2 py-1 rounded-lg bg-[#1a1508]/85 border border-[#D4AF37]/50 text-[#F3E5AB] text-xs font-extrabold font-mono-num text-center shrink-0">
                          {item.count}x
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-white leading-snug">
                            {item.label}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${cat.className}`}
                            >
                              {cat.label}
                            </span>
                            {item.isActive && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-emerald-500/15 border-emerald-400/35 text-emerald-200 text-[10px] font-bold">
                                Em exercício
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ABA 3: DOCUMENTOS */}
          {effectiveTab === 'docs' && (
            <ProfileDocumentsSection
              citizen={citizen}
              citizens={citizens}
              fictionalPeople={world.fictionalPeople}
              companies={companies}
              notaryDocs={notaryDocs}
              incorporationCertificates={incorporationCertificates}
              world={world}
              barExams={barExams}
              monarchName={world.monarchName}
              activeTab="docs"
              onTabChange={(nextTab) => setSectionTab(nextTab === 'diplomas' ? 'diplomas' : 'docs')}
              showTabsBar={false}
              variant={variant}
              canDeleteDoc={canDeleteDoc}
              onDeleteCertificate={onDeleteCertificate}
              deletingDocId={deletingDocId}
              onOpenNotary={onOpenNotary}
              viewerUserId={me?.userId || (isMe ? citizen.userId : undefined)}
              sessionToken={sessionToken}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
            />
          )}

          {/* ABA 4: CARTEIRINHAS & DIPLOMAS */}
          {effectiveTab === 'diplomas' && (
            <ProfileDocumentsSection
              citizen={citizen}
              citizens={citizens}
              fictionalPeople={world.fictionalPeople}
              companies={companies}
              notaryDocs={notaryDocs}
              incorporationCertificates={incorporationCertificates}
              world={world}
              barExams={barExams}
              monarchName={world.monarchName}
              activeTab="diplomas"
              onTabChange={(nextTab) => setSectionTab(nextTab === 'docs' ? 'docs' : 'diplomas')}
              showTabsBar={false}
              variant={variant}
              viewerUserId={me?.userId || (isMe ? citizen.userId : undefined)}
              sessionToken={sessionToken}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
            />
          )}

          {/* ABA 5: FAMÍLIA */}
          {effectiveTab === 'family' && (
            <FamilyTreePanel
              focusCitizen={citizen}
              citizens={citizens}
              world={world}
              notaryDocs={notaryDocs}
              onSelectCitizen={handleFamilySelect}
            />
          )}

          {footerSlot}
        </div>
      </div>
    </div>
  );
}
