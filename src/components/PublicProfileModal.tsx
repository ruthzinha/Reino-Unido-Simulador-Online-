import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Calendar,
  Camera,
  Edit3,
  FileCheck2,
  Heart,
  Info,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  ScrollText,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getNation, getParty, isUnaffiliatedParty } from '../data/ukData';
import type {
  AgoraPost,
  Bill,
  Citizen,
  Company,
  GameSnapshot,
  IncorporationCertificate,
  NotaryDocument,
  WorldState,
} from '../types/game';
import { updateCitizenCover } from '../services/worldService';
import { formatRelativeTime, getCitizenOffices, getCitizenPresence } from '../utils/citizenOffices';
import {
  getGenderedCitizenNoun,
  getGenderedMaritalStatus,
  resolveFamilyRoleLabel,
} from '../utils/gender';
import { resizeImageToDataUrl } from '../utils/imageUpload';
import { ProfileDocumentsSection, type ProfileCredentialsTab } from './ProfileDocumentsSection';
import { CitizenAvatar, CrownSvg } from './UkSymbols';

type ProfileSectionTab = 'posts' | 'trajectory' | 'laws_docs' | 'about';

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
  bills,
  posts = [],
  companies = [],
  notaryDocs = [],
  incorporationCertificates = [],
  sessionToken = null,
  onClose,
  onToggleFollow,
  onEditProfile,
  onOpenDirectMessage,
  onSnapshot,
  onNotify,
}: PublicProfileModalProps) {
  const [sectionTab, setSectionTab] = useState<ProfileSectionTab>('posts');
  const [activeCredTab, setActiveCredTab] = useState<ProfileCredentialsTab>('docs');
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSectionTab('posts');
    setActiveCredTab('docs');
  }, [citizen?.userId]);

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

  const authoredBillsList = useMemo(
    () => (citizen ? bills.filter((b) => b.authorId === citizen.userId) : []),
    [bills, citizen]
  );

  if (!citizen) return null;

  const party = getParty(citizen.party);
  const nation = getNation(citizen.nation);
  const offices = getCitizenOffices(citizen, world);
  const isMe = me?.userId === citizen.userId;
  const isFollowing = Boolean(me?.followingIds?.includes(citizen.userId));
  const followersCount = citizens.filter((c) => c.followingIds?.includes(citizen.userId)).length;
  const familyLinks = citizen.familyLinks || [];

  const liveSpouseName = citizen.spouseId
    ? citizens.find((c) => c.userId === citizen.spouseId)?.politicalName || citizen.spouseName
    : citizen.spouseName;

  const presence = getCitizenPresence(citizen);
  const joinedLabel = citizen.createdAt
    ? new Date(citizen.createdAt).toLocaleDateString('pt-BR', {
        month: 'long',
        year: 'numeric',
      })
    : 'Registro ativo';

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCover(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 960, false, 0.78);
      const next = await updateCitizenCover(dataUrl, sessionToken);
      onSnapshot?.(next);
      onNotify?.('Capa do perfil atualizada com sucesso!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao atualizar imagem de capa.');
    } finally {
      setUploadingCover(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full max-h-[92vh] overflow-y-auto rounded-3xl bg-[#071124] border border-[#D4AF37]/40 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Horizontal Cover Image (X/Twitter style) */}
        <div className="relative h-36 sm:h-44 w-full overflow-hidden bg-gradient-to-br from-[#0B2358] via-[#0D1D3A] to-[#2B0F22]">
          {citizen.coverUrl ? (
            <img
              src={citizen.coverUrl}
              alt={`Capa de ${citizen.politicalName}`}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(212,175,55,0.28),transparent_62%)]"
              aria-hidden="true"
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#071124] via-transparent to-black/35"
            aria-hidden="true"
          />

          {/* Top controls over cover */}
          <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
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
                  className="px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/75 border border-[#D4AF37]/45 text-[11px] font-bold text-[#F5D77A] flex items-center gap-1.5 backdrop-blur-xs transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{uploadingCover ? 'Enviando...' : 'Alterar Capa'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white backdrop-blur-xs transition-colors"
              aria-label="Fechar perfil"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Profile Identity Header overlapping cover */}
        <div className="px-4 sm:px-6 pb-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 -mt-12 sm:-mt-14 relative z-10">
            <div className="rounded-full p-1 bg-[#071124] ring-2 ring-[#D4AF37]/70 shadow-xl">
              <CitizenAvatar
                avatarUrl={citizen.avatarUrl}
                avatar={citizen.avatar}
                name={citizen.politicalName}
                partyColor={party.color}
                sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                textClass="text-3xl sm:text-4xl"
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
                  className="w-9 h-9 rounded-full bg-[#0D1D3A] hover:bg-[#17305F] border border-[#D4AF37]/45 text-[#F5D77A] flex items-center justify-center transition-colors"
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
                  className="px-3.5 py-2 rounded-full bg-[#0D1D3A] hover:bg-[#17305F] border border-[#D4AF37]/45 text-xs font-bold text-white flex items-center gap-1.5 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Editar Perfil</span>
                </button>
              )}
              {!isMe && onToggleFollow && (
                <button
                  type="button"
                  onClick={() => onToggleFollow(citizen.userId)}
                  className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    isFollowing
                      ? 'bg-[#0D1D3A] border border-[#D4AF37]/45 text-[#F5D77A] hover:bg-rose-500/20 hover:text-rose-200 hover:border-rose-400/50'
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

          {/* Name, handle, office, bio, meta */}
          <div className="space-y-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                  {citizen.politicalName}
                  {citizen.familySurname ? ` ${citizen.familySurname}` : ''}
                </h2>
                {citizen.verified && <BadgeCheck className="w-5 h-5 text-sky-400 shrink-0" />}
                {(citizen.isRoyalty || citizen.isRoyalMember) && (
                  <CrownSvg className="w-4 h-4 shrink-0" />
                )}
                {presence === 'online' ? (
                  <span className="ml-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold">
                    Online
                  </span>
                ) : presence === 'offline' ? (
                  <span className="ml-1 px-2 py-0.5 rounded bg-slate-500/20 border border-slate-400/30 text-slate-300 text-[10px] font-semibold">
                    Offline
                  </span>
                ) : (
                  <span className="ml-1 px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/35 text-amber-300 text-[10px] font-bold">
                    Inativo
                  </span>
                )}
              </div>
              <div className="text-xs font-mono-num text-[#F5D77A]/90 mt-0.5">
                @{citizen.handle || citizen.userId.slice(0, 8)}
              </div>
            </div>

            <div className="text-xs font-semibold text-sky-200 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{offices[0] || getGenderedCitizenNoun(citizen.gender)}</span>
              {!isUnaffiliatedParty(citizen.party) && (
                <>
                  <span className="text-slate-500">·</span>
                  <span
                    className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                    style={{ backgroundColor: party.color }}
                  >
                    {party.shortName}
                  </span>
                </>
              )}
            </div>

            {(citizen.slogan || citizen.bio) && (
              <div className="text-xs sm:text-sm text-slate-200 leading-relaxed space-y-1">
                {citizen.slogan && (
                  <div className="italic text-[#F5D77A]">“{citizen.slogan}”</div>
                )}
                {citizen.bio && <p className="whitespace-pre-line">{citizen.bio}</p>}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 pt-0.5">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                {nation.name} · {nation.capital}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
                Desde {joinedLabel}
              </span>
            </div>

            {/* Public Counters: Publicações, Seguidores, Leis/Atos (Patrimônio é SEMPRE privado) */}
            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs">
              <span>
                <strong className="font-mono-num text-white">{userPosts.length}</strong>{' '}
                <span className="text-slate-400">Publicações</span>
              </span>
              <span>
                <strong className="font-mono-num text-white">{followersCount}</strong>{' '}
                <span className="text-slate-400">Seguidores</span>
              </span>
              <span>
                <strong className="font-mono-num text-white">{authoredBillsList.length}</strong>{' '}
                <span className="text-slate-400">Leis/Atos</span>
              </span>
            </div>
          </div>

          {citizen.imprisoned && (
            <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-400/45 flex items-start gap-2.5 text-xs text-rose-100">
              <Lock className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-rose-200">
                  Preso(a) · Sistema Penitenciário ({citizen.prisonUntilDay ? `até Dia ${citizen.prisonUntilDay}` : 'pena ativa'})
                </div>
                {citizen.prisonReason && (
                  <div className="text-[11px] text-rose-100/85 mt-0.5">{citizen.prisonReason}</div>
                )}
              </div>
            </div>
          )}

          {/* 4 X/Twitter Style Tabs */}
          <div
            className="grid grid-cols-4 border-b border-white/10"
            role="tablist"
            aria-label="Seções do Perfil Completo"
          >
            {[
              { id: 'posts' as const, label: 'Publicações', icon: MessageSquare },
              { id: 'trajectory' as const, label: 'Trajetória', icon: Award },
              { id: 'laws_docs' as const, label: 'Leis e Atos', icon: ScrollText },
              { id: 'about' as const, label: 'Sobre', icon: Info },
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
                  className={`py-2.5 px-1 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                    active
                      ? 'border-[#D4AF37] text-[#F5D77A]'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: PUBLICAÇÕES */}
          {sectionTab === 'posts' && (
            <div className="space-y-3">
              {userPosts.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#0D1D3A]/60 border border-white/10 text-center text-xs text-slate-400">
                  Nenhuma publicação pessoal registrada ainda na Rede Britânia.
                </div>
              ) : (
                userPosts.slice(0, 20).map((post) => (
                  <article
                    key={post.id}
                    className="p-4 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="font-bold text-[#F5D77A]">@{citizen.handle || citizen.userId.slice(0, 8)}</span>
                      <span>{formatRelativeTime(post.createdAt)}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-100 whitespace-pre-line leading-relaxed">
                      {post.content}
                    </p>
                    {post.imageUrl && (
                      <img
                        src={post.imageUrl}
                        alt=""
                        className="w-full max-h-64 object-cover rounded-xl border border-white/10"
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

          {/* TAB 2: TRAJETÓRIA */}
          {sectionTab === 'trajectory' && (
            <div className="space-y-3.5">
              <div className="p-4 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A] flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  <span>Cargos &amp; Títulos Atuais</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {offices.length > 0 ? (
                    offices.map((off) => (
                      <span
                        key={off}
                        className="px-2.5 py-1 rounded-lg bg-white/10 border border-[#D4AF37]/30 text-[11px] font-semibold text-white"
                      >
                        {off}
                      </span>
                    ))
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-white/5 text-[11px] text-slate-300">
                      {getGenderedCitizenNoun(citizen.gender)} do Reino Unido
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-2.5 text-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>Vínculos Familiares</span>
                </div>
                {familyLinks.length === 0 ? (
                  <p className="text-slate-400 text-[11px]">
                    Nenhum vínculo familiar averbado no Cartório Real.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {familyLinks.map((fl) => {
                      const roleLabel = resolveFamilyRoleLabel(
                        fl,
                        citizen,
                        citizens,
                        world.fictionalPeople || [],
                        notaryDocs
                      );
                      return (
                        <div
                          key={fl.id}
                          className="px-3 py-2 rounded-xl bg-black/25 border border-white/10 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="font-semibold text-white">
                            {roleLabel}: <span className="text-[#F5D77A]">{fl.targetName}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wide">
                            Vínculo {fl.type}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: LEIS E ATOS */}
          {sectionTab === 'laws_docs' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A] flex items-center gap-1.5">
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>Projetos de Lei Apresentados ({authoredBillsList.length})</span>
                </div>
                {authoredBillsList.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhum projeto de lei apresentado ainda.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {authoredBillsList.map((b) => (
                      <div
                        key={b.id}
                        className="p-3 rounded-xl bg-black/25 border border-white/10 text-xs space-y-1"
                      >
                        <div className="font-bold text-white">{b.title}</div>
                        <div className="text-[11px] text-slate-400 line-clamp-2">{b.summary}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A] flex items-center gap-1.5 mb-2">
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>Documentos &amp; Certidões</span>
                </div>
                <ProfileDocumentsSection
                  citizen={citizen}
                  citizens={citizens}
                  fictionalPeople={world.fictionalPeople}
                  companies={companies}
                  notaryDocs={notaryDocs}
                  incorporationCertificates={incorporationCertificates}
                  activeTab={activeCredTab}
                  onTabChange={setActiveCredTab}
                  variant="modal"
                />
              </div>
            </div>
          )}

          {/* TAB 4: SOBRE */}
          {sectionTab === 'about' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Registro Civil</span>
                <div className="font-mono-num font-bold text-white">
                  {citizen.ukIdNumber || 'Em emissão'}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Heart className="w-3 h-3 text-rose-300" /> Estado Civil
                </span>
                <div className="font-semibold text-white">
                  {getGenderedMaritalStatus(citizen.maritalStatus, citizen.gender, liveSpouseName)}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Nação &amp; Distrito</span>
                <div className="font-semibold text-white">
                  {nation.name} · {citizen.constituency || nation.capital}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Habilitação na Ordem</span>
                <div className="font-semibold text-white">
                  {citizen.approvedBar ? 'Advogado(a) Habilitado(a)' : 'Sem registro na Ordem'}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
