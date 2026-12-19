import React, { useEffect, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Edit3,
  FileCheck2,
  Heart,
  LayoutGrid,
  Lock,
  MapPin,
  ScrollText,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatGBP, getNation, getParty, isUnaffiliatedParty } from '../data/ukData';
import type {
  Bill,
  Citizen,
  Company,
  IncorporationCertificate,
  NotaryDocument,
  WorldState,
} from '../types/game';
import { getCitizenOffices, getCitizenPresence } from '../utils/citizenOffices';
import {
  getGenderedCitizenNoun,
  getGenderedMaritalStatus,
  resolveFamilyRoleLabel,
} from '../utils/gender';
import { ProfileDocumentsSection, type ProfileCredentialsTab } from './ProfileDocumentsSection';
import { CitizenAvatar, CrownSvg } from './UkSymbols';

type ProfileSectionTab = 'overview' | 'roles_family' | 'documents';

interface PublicProfileModalProps {
  citizen: Citizen | null;
  me?: Citizen | null;
  citizens?: Citizen[];
  world: WorldState;
  bills: Bill[];
  companies?: Company[];
  notaryDocs?: NotaryDocument[];
  incorporationCertificates?: IncorporationCertificate[];
  onClose: () => void;
  onToggleFollow?: (targetId: string) => void;
  onEditProfile?: () => void;
}

export function PublicProfileModal({
  citizen,
  me,
  citizens = [],
  world,
  bills,
  companies = [],
  notaryDocs = [],
  incorporationCertificates = [],
  onClose,
  onToggleFollow,
  onEditProfile,
}: PublicProfileModalProps) {
  const [sectionTab, setSectionTab] = useState<ProfileSectionTab>('overview');
  const [activeCredTab, setActiveCredTab] = useState<ProfileCredentialsTab>('docs');

  useEffect(() => {
    setSectionTab('overview');
    setActiveCredTab('docs');
  }, [citizen?.userId]);

  if (!citizen) return null;

  const party = getParty(citizen.party);
  const nation = getNation(citizen.nation);
  const offices = getCitizenOffices(citizen, world);
  const authoredBills = bills.filter((b) => b.authorId === citizen.userId).length;
  const totalWealth = (citizen.balanceGBP || 0) + (citizen.savingsGBP || 0);
  const isMe = me?.userId === citizen.userId;
  const isFollowing = Boolean(me?.followingIds?.includes(citizen.userId));
  const followersCount = citizens.filter((c) => c.followingIds?.includes(citizen.userId)).length;
  const followingCount = citizen.followingIds?.length || 0;
  const familyLinks = citizen.familyLinks || [];

  const liveSpouseName = citizen.spouseId
    ? citizens.find((c) => c.userId === citizen.spouseId)?.politicalName || citizen.spouseName
    : citizen.spouseName;

  const presence = getCitizenPresence(citizen);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-gradient-to-br from-[#0B1E45] via-[#132B5E] to-[#4A1025] border border-amber-300/30 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-6 space-y-4">
          {/* Cabeçalho Fixo do Perfil */}
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <CitizenAvatar
                  avatarUrl={citizen.avatarUrl}
                  avatar={citizen.avatar}
                  name={citizen.politicalName}
                  partyColor={party.color}
                  sizeClass="w-16 h-16"
                  textClass="text-3xl"
                  roundedClass="rounded-full"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-display text-lg sm:text-xl font-bold truncate">
                      {citizen.politicalName}
                      {citizen.familySurname ? ` ${citizen.familySurname}` : ''}
                    </h3>
                    {citizen.verified && (
                      <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />
                    )}
                    {(citizen.isRoyalty || citizen.isRoyalMember) && (
                      <CrownSvg className="w-4 h-4 shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] font-mono-num text-amber-200/85 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="truncate">
                      @{citizen.handle || citizen.userId.slice(0, 8)} · {citizen.ukIdNumber || 'Sem Registro Civil'}
                    </span>
                    {presence === 'online' ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold">
                        Online
                      </span>
                    ) : presence === 'offline' ? (
                      <span className="px-2 py-0.5 rounded bg-slate-500/20 border border-slate-400/30 text-slate-300 text-[10px] font-semibold">
                        Offline
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/35 text-amber-300 text-[10px] font-bold">
                        Inativo
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-blue-100/85 mt-1">
                    {!isUnaffiliatedParty(citizen.party) ? (
                      <span
                        className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                        style={{ backgroundColor: party.color }}
                      >
                        {party.shortName}
                      </span>
                    ) : (
                      <span className="text-xs text-blue-200/80 font-medium">Sem partido</span>
                    )}
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-amber-300 shrink-0" />
                      {nation.name} ({nation.capital})
                    </span>
                  </div>
                  {citizen.constituency && (
                    <div className="text-[11px] text-amber-200/80 mt-0.5 truncate">
                      Distrito: {citizen.constituency}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white shrink-0"
                aria-label="Fechar perfil"
              >
                <X className="w-4 h-4" />
              </button>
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

            {/* Seguidores & Ações */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-4 text-xs text-blue-100">
                <span>
                  <strong className="font-mono-num text-white">{followersCount}</strong>{' '}
                  <span className="text-blue-200/75">seguidores</span>
                </span>
                <span>
                  <strong className="font-mono-num text-white">{followingCount}</strong>{' '}
                  <span className="text-blue-200/75">seguindo</span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                {isMe && onEditProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditProfile();
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-white flex items-center gap-1.5 transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar Perfil
                  </button>
                )}
                {!isMe && onToggleFollow && (
                  <button
                    type="button"
                    onClick={() => onToggleFollow(citizen.userId)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors ${
                      isFollowing
                        ? 'bg-white/15 border border-amber-300/35 text-amber-200 hover:bg-rose-500/25'
                        : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    }`}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        Seguindo
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        Seguir
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 3 Abas Internas Organizadas */}
          <div
            className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/30 border border-white/15"
            role="tablist"
            aria-label="Seções do Perfil"
          >
            {[
              { id: 'overview' as const, label: 'Visão Geral', icon: LayoutGrid },
              { id: 'roles_family' as const, label: 'Cargos & Família', icon: Users },
              { id: 'documents' as const, label: 'Documentos & Acervo', icon: FileCheck2 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = sectionTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSectionTab(tab.id)}
                  className={`px-2 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-colors leading-tight text-center ${
                    active
                      ? 'bg-[#D4AF37] text-[#071124] shadow-xs'
                      : 'text-blue-100/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ABA 1: VISÃO GERAL */}
          {sectionTab === 'overview' && (
            <div className="space-y-3">
              {(citizen.slogan || citizen.bio) ? (
                <div className="p-4 rounded-2xl bg-black/25 border border-white/10 space-y-1.5 text-xs">
                  {citizen.slogan && (
                    <div className="font-semibold text-amber-200 italic text-sm">“{citizen.slogan}”</div>
                  )}
                  {citizen.bio && (
                    <p className="text-blue-100/90 leading-relaxed whitespace-pre-line">{citizen.bio}</p>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-black/20 border border-white/10 text-xs text-blue-200/75">
                  Nenhuma biografia ou lema oficial cadastrado até o momento.
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-black/25 border border-white/10 flex items-center justify-between gap-2 text-xs">
                <span className="text-blue-200/80 flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-300" />
                  Estado Civil
                </span>
                <span className="font-semibold text-white">
                  {getGenderedMaritalStatus(citizen.maritalStatus, citizen.gender, liveSpouseName)}
                </span>
              </div>

              {/* Cards de Estatísticas (Patrimônio visível apenas ao próprio titular) */}
              <div className={`grid ${isMe ? 'grid-cols-3' : 'grid-cols-2'} gap-2.5`}>
                {isMe && (
                  <div className="p-3.5 rounded-2xl bg-black/25 border border-white/10">
                    <div className="text-[10px] text-blue-200/75 uppercase tracking-wide">Patrimônio</div>
                    <div className="font-mono-num text-sm sm:text-base font-bold mt-1 text-amber-200 truncate">
                      {formatGBP(totalWealth)}
                    </div>
                  </div>
                )}
                <div className="p-3.5 rounded-2xl bg-black/25 border border-white/10">
                  <div className="text-[10px] text-blue-200/75 uppercase tracking-wide">Popularidade</div>
                  <div className="font-mono-num text-sm sm:text-base font-bold mt-1">
                    {citizen.popularity} pts
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-black/25 border border-white/10">
                  <div className="text-[10px] text-blue-200/75 uppercase tracking-wide flex items-center gap-1">
                    <ScrollText className="w-3 h-3" /> Projetos
                  </div>
                  <div className="font-mono-num text-sm sm:text-base font-bold mt-1">{authoredBills}</div>
                </div>
              </div>
            </div>
          )}

          {/* ABA 2: CARGOS & FAMÍLIA */}
          {sectionTab === 'roles_family' && (
            <div className="space-y-3.5">
              <div className="p-4 rounded-2xl bg-black/25 border border-white/10 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  <span>Cargos &amp; Títulos</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {offices.length > 0 ? (
                    offices.map((off) => (
                      <span
                        key={off}
                        className="px-2.5 py-1 rounded-lg bg-white/15 border border-white/15 text-[11px] font-semibold text-white"
                      >
                        {off}
                      </span>
                    ))
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] text-blue-100/80">
                      {getGenderedCitizenNoun(citizen.gender)} do Reino Unido
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-black/25 border border-white/10 space-y-2.5 text-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>Vínculos Familiares</span>
                </div>
                {familyLinks.length === 0 ? (
                  <p className="text-blue-200/75 text-[11px]">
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
                          className="px-3 py-2 rounded-xl bg-white/10 border border-white/10 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="font-semibold text-white">
                            {roleLabel}: <span className="text-amber-200">{fl.targetName}</span>
                          </div>
                          <span className="text-[10px] text-blue-200/85 uppercase tracking-wide">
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

          {/* ABA 3: DOCUMENTOS & ACERVO */}
          {sectionTab === 'documents' && (
            <div className="pt-1">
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
          )}
        </div>
      </div>
    </div>
  );
}
