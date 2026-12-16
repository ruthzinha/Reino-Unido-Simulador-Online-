import React, { useEffect, useState } from 'react';
import { Award, BadgeCheck, Edit3, Heart, Lock, MapPin, ScrollText, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { formatGBP, getNation, getParty, isUnaffiliatedParty } from '../data/ukData';
import type { Bill, Citizen, IncorporationCertificate, NotaryDocument, WorldState } from '../types/game';
import { getCitizenOffices } from '../utils/citizenOffices';
import {
  formatUkIdNumber,
  getGenderLabel,
  getGenderedCitizenNoun,
  getGenderedFamilyRole,
  getGenderedMaritalStatus,
} from '../utils/gender';
import { ProfileDocumentsSection, type ProfileCredentialsTab } from './ProfileDocumentsSection';
import { CitizenAvatar, CrownSvg } from './UkSymbols';
import { getCitizenPresence } from '../utils/citizenOffices';

interface PublicProfileModalProps {
  citizen: Citizen | null;
  me?: Citizen | null;
  citizens?: Citizen[];
  world: WorldState;
  bills: Bill[];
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
  notaryDocs = [],
  incorporationCertificates = [],
  onClose,
  onToggleFollow,
  onEditProfile,
}: PublicProfileModalProps) {
  const [activeCredTab, setActiveCredTab] = useState<ProfileCredentialsTab>('docs');

  useEffect(() => {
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

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-gradient-to-br from-[#0B1E45] via-[#132B5E] to-[#4A1025] border border-amber-300/30 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 sm:p-6 space-y-4">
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
                  <h3 className="font-display text-xl font-bold truncate">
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
                <div className="text-[11px] font-mono-num text-amber-200/85 truncate flex items-center gap-2">
                  <span>@{citizen.handle || citizen.userId.slice(0, 8)} · {citizen.ukIdNumber || formatUkIdNumber(citizen.userId, citizen.createdAt)}</span>
                  {(() => {
                    const p = getCitizenPresence(citizen);
                    if (p === 'online') {
                      return (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          Online
                        </span>
                      );
                    }
                    if (p === 'offline') {
                      return (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-300 text-[10px] font-semibold">
                          <span className="w-2 h-2 rounded-full bg-slate-400" />
                          Offline
                        </span>
                      );
                    }
                    return (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-300 text-[10px] font-bold">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        Inativo
                      </span>
                    );
                  })()}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-blue-100/85 mt-0.5">
                  {!isUnaffiliatedParty(citizen.party) ? (
                    <span
                      className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                      style={{ backgroundColor: party.color }}
                    >
                      {party.shortName}
                    </span>
                  ) : (
                    <span className="text-xs text-blue-200/80 font-medium">
                      Sem partido
                    </span>
                  )}
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-amber-300" />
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
          <div className="flex items-center justify-between gap-2 pt-1">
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

          {/* Cargos & Títulos Atuais */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              <span>Cargos & Títulos</span>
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

          {/* Registro Civil & Família */}
          <div className="p-3.5 rounded-2xl bg-black/25 border border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-blue-200/80 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-rose-300" />
                Estado Civil
              </span>
              <span className="font-semibold text-white">
                {getGenderedMaritalStatus(citizen.maritalStatus, citizen.gender, liveSpouseName)}
              </span>
            </div>
            {familyLinks.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="text-[11px] text-amber-200 flex items-center gap-1">
                  <Users className="w-3 h-3" /> Vínculos Familiares
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {familyLinks.map((fl) => {
                    const targetCitizen = citizens.find((c) => c.userId === fl.targetUserId);
                    const roleLabel = getGenderedFamilyRole(fl.relation, targetCitizen?.gender);
                    return (
                      <span key={fl.id} className="px-2 py-0.5 rounded bg-white/10 text-[10px]">
                        {roleLabel}: {fl.targetName} ({fl.type})
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {(citizen.slogan || citizen.bio) && (
            <div className="p-3.5 rounded-2xl bg-black/25 border border-white/10 space-y-1 text-xs">
              {citizen.slogan && (
                <div className="font-semibold text-amber-200 italic">“{citizen.slogan}”</div>
              )}
              {citizen.bio && <p className="text-blue-100/85 leading-relaxed">{citizen.bio}</p>}
            </div>
          )}

          {/* 3 Compact Stats */}
          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
              <div className="text-[10px] text-blue-200/75">Patrimônio</div>
              <div className="font-mono-num text-sm font-bold mt-0.5 truncate">
                {formatGBP(totalWealth)}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
              <div className="text-[10px] text-blue-200/75">Popularidade</div>
              <div className="font-mono-num text-sm font-bold mt-0.5">
                {citizen.popularity} pts
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
              <div className="text-[10px] text-blue-200/75 flex items-center gap-1">
                <ScrollText className="w-3 h-3" /> Projetos
              </div>
              <div className="font-mono-num text-sm font-bold mt-0.5">{authoredBills}</div>
            </div>
          </div>

          {/* Abas "Documentos" e "Certificados e Diplomas" diretamente no Perfil */}
          <div className="pt-2 border-t border-white/15">
            <ProfileDocumentsSection
              citizen={citizen}
              citizens={citizens}
              notaryDocs={notaryDocs}
              incorporationCertificates={incorporationCertificates}
              activeTab={activeCredTab}
              onTabChange={setActiveCredTab}
              variant="modal"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
