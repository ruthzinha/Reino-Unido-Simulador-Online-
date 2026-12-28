import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Edit3,
  FileCheck2,
  GraduationCap,
  Lock,
  Mail,
  MessageSquare,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { getNation, getParty, isUnaffiliatedParty } from '../data/ukData';
import type {
  AgoraPost,
  BarExam,
  Bill,
  Citizen,
  Company,
  GameSnapshot,
  IncorporationCertificate,
  NotaryDocument,
  WorldState,
} from '../types/game';
import { updateCitizenCover } from '../services/worldService';
import {
  formatRelativeTime,
  getCitizenActivityDetails,
  getPartyBadgeInlineStyle,
  getProfileTitleBadgeClass,
  getUniqueProfileBadges,
} from '../utils/citizenOffices';
import { getGenderLabel, getGenderedMaritalStatus } from '../utils/gender';
import { resizeCoverToDataUrl } from '../utils/imageUpload';
import { formatDateTimePtBR, getPrisonReasonText, isCitizenCurrentlyImprisoned } from '../utils/moderation';
import { getCitizenLinkedNotaryDocs } from '../utils/notaryDocumentMatcher';
import { ProfileDocumentsSection } from './ProfileDocumentsSection';
import { MentionText } from './MentionText';
import { CitizenAvatar, CrownSvg } from './UkSymbols';

type PublicProfileTab = 'posts' | 'docs' | 'diplomas';

interface PublicProfileModalProps {
  citizen: Citizen | null;
  me?: Citizen | null;
  citizens?: Citizen[];
  world: WorldState;
  bills: Bill[];
  posts?: AgoraPost[];
  companies?: Company[];
  notaryDocs?: NotaryDocument[];
  incorporationCertificates?: IncorporationCertificate[];
  barExams?: BarExam[];
  sessionToken?: string | null;
  onClose: () => void;
  onToggleFollow?: (targetId: string) => void;
  onEditProfile?: () => void;
  onOpenDirectMessage?: (target: Citizen) => void;
  onSnapshot?: (snap: GameSnapshot) => void;
  onNotify?: (msg: string) => void;
}

export function PublicProfileModal({
  citizen,
  me,
  citizens = [],
  world,
  bills: _bills,
  posts = [],
  companies = [],
  notaryDocs = [],
  incorporationCertificates = [],
  barExams = [],
  sessionToken = null,
  onClose,
  onToggleFollow,
  onEditProfile,
  onOpenDirectMessage,
  onSnapshot,
  onNotify,
}: PublicProfileModalProps) {
  const [sectionTab, setSectionTab] = useState<PublicProfileTab>('posts');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSectionTab('posts');
    setNowMs(Date.now());
  }, [citizen?.userId]);

  useEffect(() => {
    if (!citizen) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [citizen]);

  const userPosts = useMemo(
    () =>
      citizen
        ? posts
            .filter(
              (p) =>
                p.authorId === citizen.userId &&
                (!p.postAsType || p.postAsType === 'personal')
            )
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        : [],
    [posts, citizen]
  );

  const syncedDocsCount = useMemo(
    () =>
      citizen
        ? getCitizenLinkedNotaryDocs(citizen, notaryDocs, {
            citizens,
            fictionalPeople: world.fictionalPeople,
          }).length
        : 0,
    [citizen, notaryDocs, citizens, world.fictionalPeople]
  );

  if (!citizen) return null;

  const party = getParty(citizen.party);
  const nation = getNation(citizen.nation);
  const uniqueBadges = getUniqueProfileBadges(citizen, world);
  const isMe = me?.userId === citizen.userId;
  const isFollowing = Boolean(me?.followingIds?.includes(citizen.userId));

  const activity = getCitizenActivityDetails(citizen, nowMs, isMe);

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCover(true);
    try {
      const dataUrl = await resizeCoverToDataUrl(file, 800, 300, 0.82);
      const next = await updateCitizenCover(dataUrl, sessionToken);
      onSnapshot?.(next);
      onNotify?.('Capa do perfil atualizada e salva permanentemente!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao atualizar imagem de capa.');
    } finally {
      setUploadingCover(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1A3B]/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full max-h-[92vh] overflow-y-auto rounded-3xl bg-[#172554] border border-[#D4AF37]/40 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Full-bleed Upper Profile Header with Cover Image & Dark Gradient */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#172554] via-[#132B5E] to-[#2B0F22]">
          {citizen.coverUrl ? (
            <>
              <img
                src={citizen.coverUrl}
                alt={`Capa de ${citizen.politicalName}`}
                className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
              />
              <div
                className="absolute inset-0 bg-gradient-to-b from-[#071124]/55 via-[#071124]/70 to-[#071124]/92 pointer-events-none"
                aria-hidden="true"
              />
            </>
          ) : (
            <>
              <div
                className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(212,175,55,0.28),transparent_62%)] pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute inset-0 bg-gradient-to-b from-[#071124]/30 via-transparent to-[#071124]/65 pointer-events-none"
                aria-hidden="true"
              />
            </>
          )}

          {/* Top controls over cover */}
          <div className="relative z-10 flex items-center justify-end gap-2 px-4 pt-3">
            {isMe && (
              <>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => coverInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-full bg-[#071124]/65 hover:bg-[#071124]/85 border border-[#D4AF37]/45 text-[11px] font-bold text-[#F5D77A] flex items-center gap-1.5 backdrop-blur-xs transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{uploadingCover ? 'Enviando...' : 'Alterar Capa'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full bg-[#071124]/65 hover:bg-[#071124]/85 border border-white/25 text-white backdrop-blur-xs transition-colors"
              aria-label="Fechar perfil"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative z-10 px-4 sm:px-6 pt-3 pb-5 space-y-3.5">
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

              <div className="flex items-center gap-2 pb-1">
                {!isMe && onOpenDirectMessage && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDirectMessage(citizen);
                    }}
                    aria-label="Enviar mensagem direta"
                    title="Enviar mensagem direta (DM)"
                    className="w-9 h-9 rounded-full bg-[#071124]/65 hover:bg-[#071124]/85 border border-[#D4AF37]/45 text-[#F5D77A] flex items-center justify-center backdrop-blur-xs transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                  </button>
                )}
                {isMe && onEditProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditProfile();
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#071124]/60 hover:bg-[#071124]/80 border border-[#D4AF37]/50 text-xs font-bold text-[#F5D77A] flex items-center gap-1.5 backdrop-blur-xs transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar Perfil</span>
                  </button>
                )}
                {!isMe && onToggleFollow && (
                  <button
                    type="button"
                    onClick={() => onToggleFollow(citizen.userId)}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                      isFollowing
                        ? 'bg-[#071124]/65 border border-[#D4AF37]/45 text-[#F5D77A] hover:bg-rose-500/25 hover:text-rose-200 hover:border-rose-400/50 backdrop-blur-xs'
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
              </div>
            </div>

            {/* Name, handle & region */}
            <div className="space-y-2.5">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight drop-shadow-xs">
                    {citizen.politicalName}
                    {citizen.familySurname ? ` ${citizen.familySurname}` : ''}
                  </h2>
                  {citizen.verified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                  {(citizen.isRoyalty || citizen.isRoyalMember) && (
                    <CrownSvg className="w-4 h-4 shrink-0" />
                  )}
                  <span
                    className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold leading-tight ${activity.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activity.dotClass}`} />
                    {activity.label}
                  </span>
                </div>
                <div className="text-xs text-blue-100/90 mt-0.5 drop-shadow-xs">
                  @{citizen.handle || citizen.userId.slice(0, 8)} ·{' '}
                  {nation.name} ({citizen.constituency || nation.capital})
                </div>
              </div>

              {/* Badges/Tags de Títulos e Partido Lado a Lado */}
              <div className="flex flex-wrap items-center gap-2">
                {uniqueBadges.map((cargo) => (
                  <span
                    key={cargo}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${getProfileTitleBadgeClass(cargo)}`}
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
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border bg-slate-500/25 border-slate-400/40 text-slate-200 backdrop-blur-xs">
                    Sem Partido
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="px-4 sm:px-6 pt-4 pb-5 space-y-4">

          {isCitizenCurrentlyImprisoned(citizen) && (
            <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-400/45 flex items-start gap-2.5 text-xs text-rose-100">
              <Lock className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-rose-200">
                  Detido(a) · Penitenciária de Sua Majestade ({citizen.presoAte ? `soltura em ${formatDateTimePtBR(citizen.presoAte)}` : citizen.prisonUntilDay ? `até Dia ${citizen.prisonUntilDay}` : 'pena ativa'})
                </div>
                <div className="text-[11px] text-rose-100/85 mt-0.5">{getPrisonReasonText(citizen)}</div>
              </div>
            </div>
          )}

          {/* Dados Civis & Biografia Integrados no Corpo do Perfil */}
          <div className="p-4 rounded-2xl bg-[#172554]/75 border border-white/10 space-y-3">
            {(citizen.slogan || citizen.bio) && (
              <div className="text-xs text-slate-200 leading-relaxed space-y-1 pb-2 border-b border-white/10">
                {citizen.slogan && (
                  <div className="italic text-[#F5D77A]">“{citizen.slogan}”</div>
                )}
                <p className="whitespace-pre-line">
                  {citizen.bio?.trim() || 'Nenhuma biografia cadastrada ainda.'}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[#121F46]/45 border border-white/10 space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Registro Civil
                </div>
                <div className="font-mono-num font-bold text-white truncate">
                  {citizen.ukIdNumber || 'Aguardando emissão no Cartório'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#121F46]/45 border border-white/10 space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Estado Civil
                </div>
                <div className="font-bold text-white">
                  {getGenderedMaritalStatus(citizen.maritalStatus, citizen.gender, citizen.spouseName)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#121F46]/45 border border-white/10 space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Gênero
                </div>
                <div className="font-bold text-white">{getGenderLabel(citizen.gender)}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#121F46]/45 border border-white/10 space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Filiação Partidária
                </div>
                <div className="font-bold text-white truncate">
                  {isUnaffiliatedParty(citizen.party) ? 'Sem Partido' : party.name}
                </div>
              </div>
            </div>

            {(citizen.familyLinks || []).length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#F5D77A]">
                  Vínculos Familiares Registrados ({(citizen.familyLinks || []).length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(citizen.familyLinks || []).map((l) => (
                    <span
                      key={l.id}
                      className="px-2.5 py-1 rounded-lg bg-[#121F46]/50 border border-white/10 text-[11px] text-white"
                    >
                      <strong className="text-[#F5D77A]">
                        {l.relation === 'pai_mae'
                          ? 'Filiação'
                          : l.relation === 'filho'
                          ? 'Filho(a)'
                          : 'Irmão/Irmã'}
                        :
                      </strong>{' '}
                      {l.targetName}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Abas Principais do Perfil: Publicações isolada de Documentos e Diplomas */}
          <div
            className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-hide p-1 rounded-2xl bg-[#172554]/85 border border-white/10"
            role="tablist"
            aria-label="Seções do Perfil Social"
          >
            {[
              { id: 'posts' as const, label: `Publicações (${userPosts.length})`, icon: MessageSquare },
              { id: 'docs' as const, label: `Documentos / Cartório (${syncedDocsCount})`, icon: FileCheck2 },
              { id: 'diplomas' as const, label: 'Certificados & Diplomas', icon: GraduationCap },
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
                  className={`flex-1 py-2 px-3 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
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

          {/* ABA 0: PUBLICAÇÕES (Exclusiva — não vaza para Documentos ou Diplomas) */}
          {sectionTab === 'posts' && (
            <div className="space-y-2.5">
              {userPosts.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#172554]/55 border border-white/10 text-center text-xs text-slate-300">
                  Nenhuma publicação realizada por este perfil ainda.
                </div>
              ) : (
                userPosts.slice(0, 15).map((post) => (
                  <article
                    key={post.id}
                    className="p-4 rounded-2xl bg-[#172554]/75 border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="font-bold text-[#F5D77A]">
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

          {/* ABA 1: DOCUMENTOS / CARTÓRIO */}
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
              variant="modal"
              viewerUserId={me?.userId}
              sessionToken={sessionToken}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
            />
          )}

          {/* ABA 2: CERTIFICADOS & DIPLOMAS */}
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
              variant="modal"
              viewerUserId={me?.userId}
              sessionToken={sessionToken}
              onSnapshot={onSnapshot}
              onNotify={onNotify}
            />
          )}
        </div>
      </div>
    </div>
  );
}
