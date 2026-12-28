import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Edit3,
  FileCheck2,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getParty, isUnaffiliatedParty } from '../data/ukData';
import type {
  AgoraPost,
  BarExam,
  Citizen,
  Company,
  FamilyLink,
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
import { formatDateTimePtBR, getPrisonReasonText, isCitizenCurrentlyImprisoned } from '../utils/moderation';
import { getCitizenLinkedNotaryDocs } from '../utils/notaryDocumentMatcher';
import { MentionText } from './MentionText';
import { ProfileDocumentsSection } from './ProfileDocumentsSection';
import { CitizenAvatar, CrownSvg } from './UkSymbols';

export type UnifiedProfileTab = 'posts' | 'docs' | 'diplomas' | 'family';

interface UnifiedProfileViewProps {
  citizen: Citizen;
  isMe: boolean;
  me?: Citizen | null;
  citizens: Citizen[];
  world: WorldState;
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
  uploadingCover?: boolean;
  onTriggerCoverUpload?: () => void;
  onClose?: () => void;
  onEditProfile?: () => void;
  onResignOffice?: () => Promise<void> | void;
  onToggleFollow?: (targetUid: string) => void;
  onOpenDirectMessage?: (target: Citizen) => void;
  onOpenProfile?: (target: Citizen) => void;
  canDeleteDoc?: (doc: NotaryDocument) => boolean;
  onDeleteCertificate?: (doc: NotaryDocument) => Promise<void> | void;
  deletingDocId?: string | null;
  onOpenNotary?: () => void;
  sessionToken?: string | null;
  onSnapshot?: (snap: GameSnapshot) => void;
  onNotify?: (msg: string) => void;
  footerSlot?: React.ReactNode;
}

export function UnifiedProfileView({
  citizen,
  isMe,
  me,
  citizens,
  world,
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
  uploadingCover = false,
  onTriggerCoverUpload,
  onClose,
  onEditProfile,
  onResignOffice,
  onToggleFollow,
  onOpenDirectMessage,
  onOpenProfile,
  canDeleteDoc,
  onDeleteCertificate,
  deletingDocId,
  onOpenNotary,
  sessionToken,
  onSnapshot,
  onNotify,
  footerSlot,
}: UnifiedProfileViewProps) {
  const [sectionTab, setSectionTab] = useState<UnifiedProfileTab>(initialTab);
  const [confirmResign, setConfirmResign] = useState(false);

  const party = getParty(citizen.party);
  const isRoyalHouseMember = Boolean(citizen.isRoyalty || citizen.isRoyalMember);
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

  const linkedDocsCount = useMemo(
    () =>
      getCitizenLinkedNotaryDocs(citizen, notaryDocs, {
        citizens,
        fictionalPeople: world.fictionalPeople,
      }).length,
    [citizen, notaryDocs, citizens, world.fictionalPeople]
  );

  const familyGroups = useMemo(() => {
    const links: FamilyLink[] = citizen.familyLinks || [];
    const parents = links.filter((l) => l.relation === 'pai_mae');
    const children = links.filter((l) => l.relation === 'filho');
    const siblings = links.filter((l) => l.relation === 'irmao');
    const spouseCit = citizen.spouseId
      ? citizens.find((c) => c.userId === citizen.spouseId)
      : undefined;
    const hasSpouse = Boolean(citizen.maritalStatus === 'casado' && (citizen.spouseName || spouseCit));
    const total = parents.length + children.length + siblings.length + (hasSpouse ? 1 : 0);
    return { parents, children, siblings, spouseCit, hasSpouse, total };
  }, [citizen, citizens]);

  const renderFamilyPersonCard = (
    key: string,
    name: string,
    roleLabel: string,
    targetUserId?: string | null
  ) => {
    const targetCit = targetUserId ? citizens.find((c) => c.userId === targetUserId) : undefined;
    const clickable = Boolean(targetCit && onOpenProfile);
    const targetParty = getParty(targetCit?.party);

    const inner = (
      <div className="flex items-center gap-3 min-w-0 w-full">
        {targetCit ? (
          <CitizenAvatar
            avatarUrl={targetCit.avatarUrl}
            avatar={targetCit.avatar}
            name={targetCit.politicalName}
            partyColor={targetParty.color}
            sizeClass="w-10 h-10"
            textClass="text-lg"
            roundedClass="rounded-full"
          />
        ) : (
          <div className="w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-[#F3E5AB] shrink-0">
            <Users className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0 flex-1 text-left">
          <div className="text-xs sm:text-sm font-bold text-white truncate">
            {targetCit ? formatParliamentaryDisplayName(targetCit, world) : name}
          </div>
          <div className="text-[11px] text-slate-300 truncate">
            {roleLabel}
            {targetCit?.handle ? ` · @${targetCit.handle}` : ''}
          </div>
        </div>
        {clickable && (
          <span className="text-[11px] font-bold text-[#F3E5AB] shrink-0">Ver perfil →</span>
        )}
      </div>
    );

    if (clickable && targetCit) {
      return (
        <button
          key={key}
          type="button"
          onClick={() => onOpenProfile?.(targetCit)}
          className="w-full p-3 rounded-2xl bg-[#121F46]/65 hover:bg-[#172c64] border border-white/10 hover:border-[#D4AF37]/45 transition-colors flex items-center"
        >
          {inner}
        </button>
      );
    }

    return (
      <div
        key={key}
        className="w-full p-3 rounded-2xl bg-[#121F46]/45 border border-white/10 flex items-center"
      >
        {inner}
      </div>
    );
  };

  const containerCls =
    variant === 'page'
      ? 'overflow-hidden rounded-3xl bg-[#121F46] border border-[#D4AF37]/35 text-white shadow-2xl'
      : 'text-white';

  return (
    <div className={containerCls}>
      {/* CABEÇALHO UNIFICADO (Capa desde o topo + Avatar à esquerda + Botões condicionais à direita + Botão circular X) */}
      <div className="relative overflow-hidden rounded-t-3xl bg-gradient-to-br from-[#172554] via-[#132B5E] to-[#2B0F22]">
        {citizen.coverUrl ? (
          <>
            <img
              src={citizen.coverUrl}
              alt={`Capa de ${citizen.politicalName}`}
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
            />
            <div
              className="absolute inset-0 bg-gradient-to-b from-[#071124]/50 via-[#071124]/68 to-[#071124]/92 pointer-events-none"
              aria-hidden="true"
            />
          </>
        ) : (
          <>
            <div
              className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(212,175,55,0.26),transparent_62%)] pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 bg-gradient-to-b from-[#071124]/25 via-transparent to-[#071124]/65 pointer-events-none"
              aria-hidden="true"
            />
          </>
        )}

        {/* Controles no canto superior direito da capa */}
        <div className="relative z-10 flex items-center justify-end gap-2 px-4 pt-3.5">
          {isMe && onTriggerCoverUpload && (
            <button
              type="button"
              disabled={uploadingCover}
              onClick={onTriggerCoverUpload}
              className="px-3 py-1.5 rounded-full bg-[#071124]/65 hover:bg-[#071124]/85 border border-[#D4AF37]/45 text-[11px] font-bold text-[#F3E5AB] flex items-center gap-1.5 backdrop-blur-xs transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{uploadingCover ? 'Enviando...' : 'Alterar Capa'}</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-[#071124]/65 hover:bg-[#071124]/85 border border-white/25 text-white flex items-center justify-center backdrop-blur-xs transition-colors"
              aria-label="Fechar perfil"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Avatar à esquerda + Botões condicionais na mesma linha horizontal */}
        <div className="relative z-10 px-4 sm:px-6 pt-4 pb-5 space-y-3.5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="rounded-full p-1 bg-[#071124]/70 ring-2 ring-[#D4AF37]/70 shadow-xl backdrop-blur-xs">
              <CitizenAvatar
                avatarUrl={citizen.avatarUrl}
                avatar={citizen.avatar}
                name={citizen.politicalName}
                partyColor={party.color}
                sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                textClass="text-2xl sm:text-3xl"
                roundedClass="rounded-full"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pb-1">
              {isMe ? (
                <>
                  {onEditProfile && (
                    <button
                      type="button"
                      onClick={onEditProfile}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#071124]/65 hover:bg-[#071124]/85 border border-[#D4AF37]/50 text-[#F3E5AB] text-xs font-bold backdrop-blur-xs transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar Perfil</span>
                    </button>
                  )}
                  {resignableOffices.length > 0 && onResignOffice && !confirmResign && (
                    <button
                      type="button"
                      onClick={() => setConfirmResign(true)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#241026]/80 hover:bg-[#36173a] border border-purple-400/45 text-purple-200 text-xs font-bold backdrop-blur-xs transition-colors"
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
                      className="w-9 h-9 rounded-full bg-[#071124]/65 hover:bg-[#071124]/85 border border-[#D4AF37]/45 text-[#F3E5AB] flex items-center justify-center backdrop-blur-xs transition-colors"
                    >
                      <Mail className="w-4 h-4" />
                    </button>
                  )}
                  {onToggleFollow && (
                    <button
                      type="button"
                      onClick={() => onToggleFollow(citizen.userId)}
                      className={`px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        isFollowing
                          ? 'bg-[#071124]/65 border border-[#D4AF37]/45 text-[#F3E5AB] hover:bg-rose-500/25 hover:text-rose-200 hover:border-rose-400/50 backdrop-blur-xs'
                          : 'bg-[#D4AF37] text-[#071124] hover:bg-[#E8C966]'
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

          {/* Confirmação de renúncia (dono) */}
          {isMe && confirmResign && resignableOffices.length > 0 && onResignOffice && (
            <div className="p-3 rounded-2xl bg-[#071124]/85 border border-[#D4AF37]/40 space-y-2 text-xs backdrop-blur-xs">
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

          {/* Nome com Prefixo Parlamentar + @usuario */}
          <div className="space-y-2.5">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight drop-shadow-xs">
                  {formattedDisplayName}
                </h2>
                {citizen.verified && (
                  <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0 drop-shadow-xs" aria-label="Perfil verificado" />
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
              <div className="text-xs text-blue-100/90 mt-0.5 drop-shadow-xs font-mono-num">
                @{citizen.handle || citizen.userId.slice(0, 8)}
              </div>
            </div>

            {/* Hierarquia Visual de 4 Categorias: Casa Real → Nobreza → Cargos Políticos → Partido */}
            <div className="flex flex-wrap items-center gap-2">
              {sortedBadges.map((cargo) => (
                <span
                  key={cargo}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${getProfileTitleBadgeClass(
                    cargo,
                    isRoyalHouseMember
                  )}`}
                >
                  {cargo}
                </span>
              ))}
              {!isUnaffiliatedParty(citizen.party) ? (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border backdrop-blur-xs"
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
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border bg-slate-800/75 border-slate-500/40 text-slate-300 backdrop-blur-xs">
                  Sem Partido
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CORPO LIMPO: Prisão (se houver), Biografia/Lema, Endereço Oficial e 4 Abas */}
      <div className="px-4 sm:px-6 py-4 sm:py-5 space-y-4">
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
                <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed whitespace-pre-line">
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

        {/* 4 Abas Horizontais: Publicações | Documentos | Carteirinhas & Diplomas | Família */}
        <div
          className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-hide p-1 rounded-2xl bg-[#172554]/85 border border-white/10"
          role="tablist"
          aria-label="Seções do Perfil"
        >
          {[
            { id: 'posts' as const, label: `Publicações (${userPosts.length})`, icon: MessageSquare },
            { id: 'docs' as const, label: `Documentos (${linkedDocsCount})`, icon: FileCheck2 },
            { id: 'diplomas' as const, label: 'Carteirinhas & Diplomas', icon: GraduationCap },
            { id: 'family' as const, label: `Família (${familyGroups.total})`, icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            const active = sectionTab === t.id;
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
        {sectionTab === 'posts' && (
          <div className="space-y-2.5">
            {userPosts.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#172554]/55 border border-white/10 text-center text-xs text-slate-300">
                Nenhuma publicação realizada por este perfil ainda.
              </div>
            ) : (
              userPosts.slice(0, 20).map((post) => (
                <article
                  key={post.id}
                  className="p-4 rounded-2xl bg-[#172554]/75 border border-white/10 space-y-2"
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
                      className="w-full h-auto max-h-[520px] object-contain rounded-xl bg-[#121F46]/50 border border-white/10"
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

        {/* ABA 2: DOCUMENTOS */}
        {sectionTab === 'docs' && (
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

        {/* ABA 3: CARTEIRINHAS & DIPLOMAS */}
        {sectionTab === 'diplomas' && (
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

        {/* ABA 4: FAMÍLIA */}
        {sectionTab === 'family' && (
          <div className="space-y-4">
            {familyGroups.total === 0 ? (
              <div className="p-6 rounded-2xl bg-[#172554]/55 border border-white/10 text-center text-xs text-slate-300">
                Nenhum vínculo familiar registrado neste perfil ainda.
              </div>
            ) : (
              <>
                {familyGroups.hasSpouse && (
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#F3E5AB]">
                      Cônjuge
                    </h4>
                    {renderFamilyPersonCard(
                      `spouse_${citizen.spouseId || citizen.spouseName}`,
                      citizen.spouseName || familyGroups.spouseCit?.politicalName || 'Cônjuge',
                      'Cônjuge',
                      citizen.spouseId
                    )}
                  </div>
                )}

                {familyGroups.parents.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#F3E5AB]">
                      Filiação ({familyGroups.parents.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {familyGroups.parents.map((l) =>
                        renderFamilyPersonCard(l.id, l.targetName, 'Filiação', l.targetUserId)
                      )}
                    </div>
                  </div>
                )}

                {familyGroups.children.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#F3E5AB]">
                      Filhos(as) ({familyGroups.children.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {familyGroups.children.map((l) =>
                        renderFamilyPersonCard(l.id, l.targetName, 'Filho(a)', l.targetUserId)
                      )}
                    </div>
                  </div>
                )}

                {familyGroups.siblings.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#F3E5AB]">
                      Irmãos / Irmãs ({familyGroups.siblings.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {familyGroups.siblings.map((l) =>
                        renderFamilyPersonCard(l.id, l.targetName, 'Irmão/Irmã', l.targetUserId)
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {footerSlot}
      </div>
    </div>
  );
}
