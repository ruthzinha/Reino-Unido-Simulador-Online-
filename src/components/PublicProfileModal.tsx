import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Calendar,
  Camera,
  Edit3,
  FileCheck2,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Scale,
  ScrollText,
  User,
  UserCheck,
  UserPlus,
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
import { formatRelativeTime, getCitizenActivityDetails, getCitizenOffices } from '../utils/citizenOffices';
import { getGenderLabel, getGenderedCitizenNoun, getGenderedMaritalStatus } from '../utils/gender';
import { resizeImageToDataUrl } from '../utils/imageUpload';
import { formatDateTimePtBR, getPrisonReasonText, isCitizenCurrentlyImprisoned } from '../utils/moderation';
import { ProfileDocumentsSection } from './ProfileDocumentsSection';
import { CitizenAvatar, CrownSvg } from './UkSymbols';

type PublicProfileTab = 'resumo' | 'docs' | 'diplomas';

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
  const [sectionTab, setSectionTab] = useState<PublicProfileTab>('resumo');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSectionTab('resumo');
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

  const activity = getCitizenActivityDetails(citizen, nowMs, isMe);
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
                <span
                  className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold leading-tight ${activity.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activity.dotClass}`} />
                  {activity.label}
                </span>
              </div>
              <div className="text-xs font-mono-num text-[#F5D77A]/90 mt-0.5">
                @{citizen.handle || citizen.userId.slice(0, 8)}
              </div>
            </div>

            {(citizen.slogan || citizen.bio) && (
              <div className="text-xs sm:text-sm text-slate-200 leading-relaxed space-y-1">
                {citizen.slogan && (
                  <div className="italic text-[#F5D77A]">“{citizen.slogan}”</div>
                )}
                {citizen.bio && <p className="whitespace-pre-line">{citizen.bio}</p>}
              </div>
            )}

            {/* Etiquetas Compactas: Cargos Públicos, Títulos & Ordem dos Advogados */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {offices.length > 0 ? (
                offices.map((cargo) => (
                  <span
                    key={cargo}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
                      cargo.includes('Monarca') || cargo.includes('Casa Real')
                        ? 'bg-[#D4AF37]/20 border-[#F5D77A]/60 text-[#F5D77A]'
                        : 'bg-[#0D1D3A]/90 border-[#D4AF37]/45 text-[#F5D77A]'
                    }`}
                  >
                    {cargo.includes('Monarca') || cargo.includes('Casa Real') ? (
                      <CrownSvg className="w-3 h-3 shrink-0" />
                    ) : (
                      <Award className="w-3 h-3 text-[#D4AF37] shrink-0" />
                    )}
                    <span>{cargo}</span>
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#0D1D3A]/85 border border-white/15 text-[11px] font-semibold text-blue-100/90">
                  <Award className="w-3 h-3 text-[#D4AF37] shrink-0" />
                  <span>{getGenderedCitizenNoun(citizen.gender)}</span>
                </span>
              )}

              {citizen.royalTitle && citizen.royalTitle.trim() && citizen.royalTitle !== 'Nenhum' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-[#D4AF37]/45 text-[11px] font-bold text-amber-200">
                  <CrownSvg className="w-3 h-3 shrink-0" />
                  <span>Título: {citizen.royalTitle}</span>
                </span>
              )}

              {citizen.isRoyalMember && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-[#D4AF37]/45 text-[11px] font-bold text-amber-200">
                  <CrownSvg className="w-3 h-3 shrink-0" />
                  <span>Casa Real: {citizen.royalHouseRole || 'Membro da Família Real'}</span>
                </span>
              )}

              {citizen.approvedBar && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/45 text-[11px] font-bold text-emerald-200">
                  <Scale className="w-3 h-3 shrink-0" />
                  <span>Ordem dos Advogados · Suprema Corte</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 pt-0.5">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                {nation.name} · {citizen.constituency || nation.capital}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
                Desde {joinedLabel}
              </span>
            </div>

            {/* Social Counters: Publicações & Seguidores */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="px-3 py-1.5 rounded-xl bg-[#0D1D3A]/85 border border-[#D4AF37]/25 text-xs flex items-center gap-1.5">
                <strong className="font-mono-num text-[#F5D77A]">{userPosts.length}</strong>
                <span className="text-slate-300">Publicações</span>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-[#0D1D3A]/85 border border-[#D4AF37]/25 text-xs flex items-center gap-1.5">
                <strong className="font-mono-num text-[#F5D77A]">{followersCount}</strong>
                <span className="text-slate-300">Seguidores</span>
              </div>
            </div>
          </div>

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

          {/* 3 Abas Públicas do Perfil */}
          <div
            className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-hide p-1 rounded-2xl bg-[#0D1D3A]/85 border border-white/10"
            role="tablist"
            aria-label="Seções do Perfil Social"
          >
            {[
              { id: 'resumo' as const, label: 'Resumo', icon: User },
              { id: 'docs' as const, label: 'Documentos / Cartório', icon: FileCheck2 },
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
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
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

          {/* ABA 1: RESUMO */}
          {sectionTab === 'resumo' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A]">
                    Biografia &amp; Perfil Civil
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                    {citizen.bio?.trim() || 'Nenhuma biografia cadastrada ainda.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-white/10 text-xs">
                  <div className="p-3 rounded-xl bg-black/25 border border-white/10 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Registro Civil
                    </div>
                    <div className="font-mono-num font-bold text-white">
                      {citizen.ukIdNumber || 'Aguardando emissão no Cartório'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-black/25 border border-white/10 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Estado Civil
                    </div>
                    <div className="font-bold text-white">
                      {getGenderedMaritalStatus(citizen.maritalStatus, citizen.gender, citizen.spouseName)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-black/25 border border-white/10 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Filiação Partidária
                    </div>
                    <div className="font-bold text-white truncate">
                      {isUnaffiliatedParty(citizen.party) ? 'Sem Partido' : party.name}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-black/25 border border-white/10 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Gênero
                    </div>
                    <div className="font-bold text-white">{getGenderLabel(citizen.gender)}</div>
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
                          className="px-2.5 py-1 rounded-lg bg-black/30 border border-white/10 text-[11px] text-white"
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

              {authoredBillsList.length > 0 && (
                <div className="p-4 rounded-2xl bg-[#0D1D3A]/75 border border-white/10 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A] flex items-center gap-1.5">
                    <ScrollText className="w-3.5 h-3.5" />
                    <span>Projetos de Lei Apresentados ({authoredBillsList.length})</span>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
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
                </div>
              )}

              <div className="space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A] flex items-center gap-1.5 px-1">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Publicações Recentes ({userPosts.length})</span>
                </div>
                {userPosts.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-[#0D1D3A]/60 border border-white/10 text-center text-xs text-slate-400">
                    Nenhuma publicação pessoal registrada ainda na Rede Britânia.
                  </div>
                ) : (
                  userPosts.slice(0, 15).map((post) => (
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
                          className="w-full h-auto max-h-[520px] object-contain rounded-xl bg-black/30 border border-white/10"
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
            </div>
          )}

          {/* ABA 2: DOCUMENTOS / CARTÓRIO */}
          {sectionTab === 'docs' && (
            <ProfileDocumentsSection
              citizen={citizen}
              citizens={citizens}
              fictionalPeople={world.fictionalPeople}
              companies={companies}
              notaryDocs={notaryDocs}
              incorporationCertificates={incorporationCertificates}
              activeTab="docs"
              onTabChange={(nextTab) => setSectionTab(nextTab === 'diplomas' ? 'diplomas' : 'docs')}
              showTabsBar={false}
              variant="modal"
            />
          )}

          {/* ABA 3: CERTIFICADOS & DIPLOMAS */}
          {sectionTab === 'diplomas' && (
            <ProfileDocumentsSection
              citizen={citizen}
              citizens={citizens}
              fictionalPeople={world.fictionalPeople}
              companies={companies}
              notaryDocs={notaryDocs}
              incorporationCertificates={incorporationCertificates}
              activeTab="diplomas"
              onTabChange={(nextTab) => setSectionTab(nextTab === 'docs' ? 'docs' : 'diplomas')}
              showTabsBar={false}
              variant="modal"
            />
          )}
        </div>
      </div>
    </div>
  );
}
