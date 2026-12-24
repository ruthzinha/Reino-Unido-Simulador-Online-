import React from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  MapPin,
  Maximize2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { getNation, getParty, getSectorLabel, getUniversityDisciplineLabel } from '../data/ukData';
import type {
  Citizen,
  Company,
  IncorporationCertificate,
  NotaryDocument,
  UniversityDiploma,
} from '../types/game';
import {
  getGenderLabel,
  getGenderedCitizenNoun,
  getGenderedMaritalStatus,
  getGenderedOfficeString,
  inflectGender,
} from '../utils/gender';
import { inferDiplomaDiscipline } from '../utils/universityHelpers';
import {
  CitizenAvatar,
  CrimsonWaxSealSvg,
  CrownSvg,
  NavyAcademicSealSvg,
  RoyalCoatOfArmsSvg,
  UnionJackSvg,
  UniversityCrestSvg,
} from './UkSymbols';
import { getCitizenActivityDetails } from '../utils/citizenOffices';

interface UkIdentityCardProps {
  citizen: Citizen;
  crownNumber?: string;
  signatureStatus?: NotaryDocument['signatureStatus'];
  royalSignedBy?: string;
  royalSealCode?: string;
  issuedAt?: number;
  isSelf?: boolean;
  showStatusBadge?: boolean;
  compact?: boolean;
  enlarged?: boolean;
  onClick?: () => void;
}

export function UkIdentityCard({
  citizen,
  crownNumber,
  signatureStatus = 'pending_royal',
  royalSignedBy,
  royalSealCode,
  issuedAt,
  isSelf = false,
  showStatusBadge = false,
  compact = false,
  enlarged = false,
  onClick,
}: UkIdentityCardProps) {
  const nation = getNation(citizen.nation);
  const party = getParty(citizen.party);
  const idNumber = crownNumber || citizen.ukIdNumber || 'Aguardando Chancelaria';
  const isSigned = signatureStatus === 'signed';
  const fullName = `${citizen.politicalName}${citizen.familySurname ? ` ${citizen.familySurname}` : ''}`;
  const constituencyLabel = `${citizen.constituency || nation.capital} (${nation.name})`;
  const electoralStatusLabel =
    citizen.gender === 'feminino'
      ? 'Habilitada para Votar e Concorrer a Cargos Eletivos'
      : citizen.gender === 'masculino'
      ? 'Habilitado para Votar e Concorrer a Cargos Eletivos'
      : 'Habilitado(a) para Votar e Concorrer a Cargos Eletivos';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`relative w-full overflow-hidden rounded-2xl border-2 border-[#D4AF37]/60 bg-gradient-to-br from-[#071A40] via-[#012169] to-[#4D0F18] text-white shadow-[0_14px_38px_rgba(0,0,0,0.55)] select-none ${
        enlarged ? 'max-w-[780px] mx-auto sm:aspect-[1.6/1]' : compact ? '' : 'sm:min-h-[250px]'
      } flex flex-col justify-between ${
        onClick ? 'cursor-pointer hover:border-[#F2D388] transition-all group' : ''
      }`}
    >
      {/* Subtle Union Jack Watermark */}
      <div className="pointer-events-none absolute -right-12 -bottom-10 w-[72%] opacity-[0.075] rotate-[-8deg]">
        <UnionJackSvg className="w-full h-auto" />
      </div>
      {/* Metallic Gold Inner Hairline */}
      <div className="pointer-events-none absolute inset-[5px] rounded-xl border border-[#F2D388]/25" />
      {/* Crimson Accent Stripe */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-[#9E1B24] via-[#C8102E] to-[#9E1B24]" />

      {/* Top Official Header */}
      <div
        className={`relative z-10 flex items-center justify-between gap-2 bg-[#040E24]/75 border-b border-[#D4AF37]/40 ${
          compact ? 'px-3.5 py-2 pl-4' : enlarged ? 'px-5 sm:px-6 py-3 pl-6' : 'px-4 py-2.5 pl-5'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <RoyalCoatOfArmsSvg
            className={`${compact ? 'w-7 h-7' : enlarged ? 'w-11 h-11' : 'w-9 h-9'} shrink-0 drop-shadow`}
          />
          <div className="min-w-0">
            <span
              className={`font-display font-bold uppercase tracking-wider text-[#F2D388] block truncate ${
                compact ? 'text-[10px] sm:text-[11px]' : enlarged ? 'text-xs sm:text-sm' : 'text-[11px] sm:text-xs'
              }`}
            >
              Reino Unido · Identidade &amp; Registro Eleitoral
            </span>
            <span
              className={`uppercase tracking-[0.16em] text-amber-100/75 block truncate ${
                compact ? 'text-[8px]' : 'text-[9px] sm:text-[10px]'
              }`}
            >
              Chancelaria da Coroa · Documento Oficial Unificado
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onClick && !enlarged && (
            <span className="text-[10px] text-[#F2D388]/90 group-hover:text-white inline-flex items-center gap-1 font-semibold">
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">Ampliar</span>
            </span>
          )}
          <div className="rounded overflow-hidden border border-[#D4AF37]/45 shadow-sm">
            <UnionJackSvg className={compact ? 'w-6 h-3.5' : 'w-7 h-4'} />
          </div>
        </div>
      </div>

      {/* Horizontal Card Body */}
      <div
        className={`relative z-10 flex-1 flex flex-col sm:flex-row items-stretch gap-3.5 ${
          compact ? 'p-3.5 pl-4' : enlarged ? 'p-5 sm:p-6 pl-6 gap-5' : 'p-4 pl-5'
        }`}
      >
        {/* Left: Official Photo */}
        <div className="flex sm:flex-col items-center sm:items-center justify-start gap-3 shrink-0 sm:w-[112px]">
          <div className="relative p-1 rounded-xl bg-gradient-to-br from-[#F2D388] via-[#D4AF37] to-[#9E1B24] shadow-md">
            <CitizenAvatar
              avatarUrl={citizen.avatarUrl}
              avatar={citizen.avatar}
              name={citizen.politicalName}
              partyColor={party.color}
              sizeClass={compact ? 'w-16 h-16 sm:w-20 sm:h-20' : enlarged ? 'w-24 h-28 sm:w-28 sm:h-32' : 'w-20 h-24 sm:w-24 sm:h-28'}
              textClass={enlarged ? 'text-4xl' : 'text-3xl'}
              roundedClass="rounded-lg"
            />
          </div>
          <div className="text-left sm:text-center min-w-0">
            <div className="text-[9px] uppercase tracking-widest text-[#F2D388]/80 font-bold">
              Nº Registro Oficial
            </div>
            <div
              className={`font-mono-num font-extrabold text-[#F2D388] tracking-tight break-all ${
                compact ? 'text-[10px]' : enlarged ? 'text-xs' : 'text-[10px]'
              }`}
            >
              {idNumber}
            </div>
            {showStatusBadge && (() => {
              const activity = getCitizenActivityDetails(citizen, Date.now(), isSelf);
              return (
                <span
                  className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9px] font-bold leading-tight ${activity.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activity.dotClass}`} />
                  {activity.label}
                </span>
              );
            })()}
          </div>
        </div>

        {/* Right: Identification & Electoral Data Grid (NO date of birth) */}
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-[#D4AF37]/25 pb-1.5">
              <div className="min-w-0">
                <div className="text-[9px] uppercase tracking-widest text-amber-200/75 font-semibold">
                  Nome Completo · {getGenderedCitizenNoun(citizen.gender)}
                </div>
                <div
                  className={`font-display font-bold text-white leading-tight truncate ${
                    compact ? 'text-base' : enlarged ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl'
                  }`}
                >
                  {fullName}
                </div>
              </div>
              {isSigned ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[9px] font-bold uppercase tracking-wider text-emerald-200 shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  Chancela Real
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-[#D4AF37]/50 text-[9px] font-bold uppercase tracking-wider text-[#F2D388] shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  Aguardando Selo Real
                </span>
              )}
            </div>

            <div
              className={`grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 ${
                compact ? 'text-[10px]' : enlarged ? 'text-xs' : 'text-[11px]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[9px] uppercase tracking-wider text-blue-200/70">Sobrenome</div>
                <div className="font-semibold text-white truncate">
                  {citizen.familySurname || 'Não averbado'}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] uppercase tracking-wider text-blue-200/70">Gênero</div>
                <div className="font-semibold text-white truncate">{getGenderLabel(citizen.gender)}</div>
              </div>
              <div className="col-span-2 sm:col-span-1 min-w-0">
                <div className="text-[9px] uppercase tracking-wider text-blue-200/70">Estado Civil</div>
                <div className="font-semibold text-white truncate">
                  {getGenderedMaritalStatus(citizen.maritalStatus, citizen.gender, citizen.spouseName)}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1 min-w-0">
                <div className="text-[9px] uppercase tracking-wider text-blue-200/70">
                  Nacionalidade / Região
                </div>
                <div className="font-semibold text-white flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-[#F2D388] shrink-0" />
                  <span className="truncate">{nation.name}</span>
                </div>
              </div>
              <div className="col-span-2 min-w-0">
                <div className="text-[9px] uppercase tracking-wider text-blue-200/70">
                  Circunscrição / Distrito Eleitoral
                </div>
                <div className="font-semibold text-[#F2D388] truncate">{constituencyLabel}</div>
              </div>
            </div>
          </div>

          {/* Electoral Eligibility Status Strip */}
          <div
            className={`px-2.5 py-1.5 rounded-lg bg-[#9E1B24]/30 border border-[#D4AF37]/40 flex items-center justify-between gap-2 ${
              compact ? 'text-[9.5px]' : enlarged ? 'text-[11px]' : 'text-[10px]'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span className="font-bold text-amber-50 truncate">{electoralStatusLabel}</span>
            </div>
            {royalSealCode && (
              <span className="hidden sm:inline font-mono-num text-[9px] text-[#F2D388]/85 shrink-0">
                {royalSealCode}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Footer: Official Holder Signature + Chancelaria da Coroa Seal */}
      <div
        className={`relative z-10 bg-[#040E24]/70 border-t border-[#D4AF37]/35 flex flex-wrap items-center justify-between gap-3 ${
          compact ? 'px-3.5 py-2 pl-4' : enlarged ? 'px-5 sm:px-6 py-3 pl-6' : 'px-4 py-2.5 pl-5'
        }`}
      >
        <div className="min-w-[160px] flex-1">
          <div className="text-[8px] uppercase tracking-[0.16em] text-amber-200/70 font-bold mb-0.5">
            Assinatura Oficial do Titular
          </div>
          <div className="border-b border-[#D4AF37]/50 pb-0.5">
            <span
              className={`italic text-[#F2D388] font-semibold tracking-wide block truncate ${
                compact ? 'text-xs' : enlarged ? 'text-base' : 'text-sm'
              }`}
              style={{ fontFamily: "'Fraunces', Georgia, serif" }}
            >
              {fullName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="text-right">
            <div className="text-[8px] uppercase tracking-[0.14em] text-[#F2D388] font-bold">
              Chancelaria da Coroa
            </div>
            <div className="text-[9px] text-amber-100/75 font-mono-num">
              {isSigned
                ? royalSignedBy || 'Selo Real Validado'
                : issuedAt
                ? `Emitido em ${new Date(issuedAt).toLocaleDateString('pt-BR')}`
                : 'Aguardando Chancela Real'}
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#9E1B24] to-[#590B12] border border-[#F2D388]/80 flex items-center justify-center shadow-inner shrink-0">
            <CrownSvg className="w-4 h-4 text-[#F2D388]" />
          </div>
        </div>
      </div>
    </div>
  );
}

interface ExpandedUkIdentityCardModalProps {
  open: boolean;
  onClose: () => void;
  citizen: Citizen | null;
  doc?: NotaryDocument | null;
}

export function ExpandedUkIdentityCardModal({
  open,
  onClose,
  citizen,
  doc,
}: ExpandedUkIdentityCardModalProps) {
  if (!open || !citizen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Documento Oficial de Identidade e Registro Eleitoral"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[820px] space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#F2D388] shrink-0" />
            <span className="font-display text-sm sm:text-base font-bold text-[#F2D388] truncate">
              Cartão Oficial Unificado · Identidade e Registro Eleitoral
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#0b1120] border border-[#D4AF37]/50 text-[#F2D388] hover:bg-[#132248] flex items-center justify-center shrink-0"
            aria-label="Fechar documento"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <UkIdentityCard
          citizen={citizen}
          crownNumber={doc?.crownNumber}
          signatureStatus={doc?.signatureStatus || 'pending_royal'}
          royalSignedBy={doc?.royalSignedBy}
          royalSealCode={doc?.royalSealCode}
          issuedAt={doc?.createdAt}
          enlarged
        />

        <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] text-amber-100/75">
          <span className="font-mono-num">
            Protocolo Cartório Real: {doc?.protocol || '—'} · Emolumento:{' '}
            {typeof doc?.feePaidGBP === 'number' ? `£${doc.feePaidGBP.toFixed(2)}` : 'Registrado'}
          </span>
          <span>
            {doc?.signatureStatus === 'signed'
              ? `Assinado por ${doc.royalSignedBy || 'Monarca do Reino Unido'}`
              : 'Válido para votação e candidatura · Aguardando Chancela Real'}
          </span>
        </div>
      </div>
    </div>
  );
}

export interface CertificateMetadataItem {
  label: string;
  value: string;
  fullWidth?: boolean;
}

interface CertificateModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  protocol: string;
  crownNumber?: string;
  issuedAt: number;
  body: string;
  parties?: string;
  signer?: string;
  subtitle?: string;
  variant?: 'civil' | 'academic' | 'bar' | 'commercial';
  universityName?: string;
  universityLogoUrl?: string;
  courseTitle?: string;
  graduateName?: string;
  rectorName?: string;
  metadata?: CertificateMetadataItem[];
  citizenIdentity?: Citizen;
  signatureStatus?: NotaryDocument['signatureStatus'];
  royalSignedBy?: string;
  royalSignedAt?: number;
  royalSealCode?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}

function AcademicParchmentCorners() {
  const cornerPath = 'M2 34 C2 16, 16 2, 34 2 M2 24 C8 22, 22 8, 24 2 M7 17 C12 16, 16 12, 17 7';
  const diamond = 'M8 8 L13 3 L18 8 L13 13 Z';
  return (
    <>
      <svg viewBox="0 0 38 38" className="pointer-events-none absolute top-1 left-1 w-9 h-9 sm:w-11 sm:h-11 text-[#B8903D]" fill="none">
        <path d={cornerPath} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d={diamond} fill="#C5A059" fillOpacity="0.8" stroke="#8C6D2F" strokeWidth="0.9" />
      </svg>
      <svg viewBox="0 0 38 38" className="pointer-events-none absolute top-1 right-1 w-9 h-9 sm:w-11 sm:h-11 text-[#B8903D] -scale-x-100" fill="none">
        <path d={cornerPath} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d={diamond} fill="#C5A059" fillOpacity="0.8" stroke="#8C6D2F" strokeWidth="0.9" />
      </svg>
      <svg viewBox="0 0 38 38" className="pointer-events-none absolute bottom-1 left-1 w-9 h-9 sm:w-11 sm:h-11 text-[#B8903D] -scale-y-100" fill="none">
        <path d={cornerPath} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d={diamond} fill="#C5A059" fillOpacity="0.8" stroke="#8C6D2F" strokeWidth="0.9" />
      </svg>
      <svg viewBox="0 0 38 38" className="pointer-events-none absolute bottom-1 right-1 w-9 h-9 sm:w-11 sm:h-11 text-[#B8903D] -scale-x-100 -scale-y-100" fill="none">
        <path d={cornerPath} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d={diamond} fill="#C5A059" fillOpacity="0.8" stroke="#8C6D2F" strokeWidth="0.9" />
      </svg>
    </>
  );
}

function AcademicGoldRibbon({ text }: { text: string }) {
  return (
    <div
      className="inline-flex items-center justify-center px-5 py-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] text-[#2F2105] shadow-xs"
      style={{
        background: 'linear-gradient(90deg, #B8903D 0%, #E7CB82 50%, #B8903D 100%)',
        clipPath: 'polygon(8px 0%, calc(100% - 8px) 0%, 100% 50%, calc(100% - 8px) 100%, 8px 100%, 0% 50%)',
      }}
    >
      {text}
    </div>
  );
}

function buildCivilTableRows(metadata: CertificateMetadataItem[]) {
  const rows: Array<[CertificateMetadataItem, CertificateMetadataItem | null]> = [];
  let i = 0;
  while (i < metadata.length) {
    const cur = metadata[i];
    if (cur.fullWidth) {
      rows.push([cur, null]);
      i += 1;
      continue;
    }
    const next = metadata[i + 1];
    if (next && !next.fullWidth) {
      rows.push([cur, next]);
      i += 2;
    } else {
      rows.push([cur, null]);
      i += 1;
    }
  }
  return rows;
}

export function OfficialCertificateModal({
  open,
  onClose,
  title,
  protocol,
  crownNumber,
  issuedAt,
  body,
  parties,
  signer = 'Cartório Real · Registro Civil do Reino Unido',
  subtitle = 'Governo de Sua Majestade · Chancelaria da Coroa',
  variant = 'civil',
  universityName,
  universityLogoUrl,
  courseTitle,
  graduateName,
  rectorName,
  metadata,
  citizenIdentity,
  signatureStatus,
  royalSignedBy,
  royalSignedAt,
  royalSealCode,
  docUrl,
  pdfName,
  pdfDataUrl,
}: CertificateModalProps) {
  if (!open) return null;

  const isAcademic = variant === 'academic';
  const isCivil = variant === 'civil';
  const party = citizenIdentity ? getParty(citizenIdentity.party) : null;
  const isRoyalSigned = signatureStatus === 'signed';
  const cleanTitle = title.replace(/^certid[aã]o de nascimento:\s*/i, 'Certidão de Nascimento');
  const displayProtocol = protocol || 'CH-2026-00001';
  const displayRegistry = crownNumber || (isAcademic ? `EDU-${new Date(issuedAt).getFullYear()}-${displayProtocol.slice(-5)}` : `RU-${displayProtocol}`);
  const issueDateLong = new Date(issuedAt).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  if (isAcademic) {
    const resolvedUniName = universityName || 'Universidade Oficial do Reino Unido';
    const resolvedCourse = courseTitle || title.replace(/^certificado acad[eê]mico:\s*/i, '');
    const resolvedGradName =
      graduateName ||
      parties ||
      (citizenIdentity
        ? `${citizenIdentity.politicalName}${citizenIdentity.familySurname ? ` ${citizenIdentity.familySurname}` : ''}`
        : 'Titular');
    const resolvedRector =
      rectorName && !/^reitoria\s*·/i.test(rectorName)
        ? rectorName
        : 'Reitoria Acadêmica';

    return (
      <div
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
        onClick={onClose}
      >
        <div
          className="max-w-2xl w-full max-h-[92vh] overflow-y-auto rounded-2xl bg-[#FBF7EC] text-[#111827] border-2 border-[#112240] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Mobile-safe Top Header */}
          <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 bg-[#112240] text-[#FBF7EC] border-b-2 border-[#C5A059] flex items-center justify-between gap-2 sticky top-0 z-20">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 text-[#E5C068] shrink-0" />
              <span className="font-display text-[11px] sm:text-sm font-bold tracking-wide leading-snug break-words">
                Departamento de Educação · Certificado Acadêmico
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              aria-label="Fechar certificado"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Ornamental Navy & Gold Parchment Sheet (Model B) */}
          <div className="p-3 sm:p-5 bg-[#F4EEDB]">
            <div
              className="relative p-[6px] sm:p-[8px] rounded-lg"
              style={{
                background:
                  'repeating-linear-gradient(45deg, #112240 0px, #112240 6px, #1E3A6D 6px, #1E3A6D 9px, #C5A059 9px, #C5A059 10.5px)',
              }}
            >
              <div className="relative bg-[#FBF7EC] border-2 border-[#C5A059] px-4 py-6 sm:px-8 sm:py-8 overflow-hidden shadow-inner">
                <AcademicParchmentCorners />

                {/* Subtle inner hairline frame */}
                <div className="pointer-events-none absolute inset-2 sm:inset-2.5 border border-[#C5A059]/65" />

                {/* Centered University Crest Watermark */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.055]">
                  <UniversityCrestSvg
                    className="w-60 h-60 sm:w-72 sm:h-72"
                    universityName={resolvedUniName}
                    logoUrl={universityLogoUrl}
                  />
                </div>

                <div className="relative z-10 space-y-5 text-center">
                  {/* Top Crest & Institution Header */}
                  <div className="flex flex-col items-center gap-1.5">
                    <UniversityCrestSvg
                      className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-xs"
                      universityName={resolvedUniName}
                      logoUrl={universityLogoUrl}
                    />
                    <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[#112240] mt-1">
                      Departamento de Educação · Reino Unido
                    </div>
                    <div
                      className="text-base sm:text-xl font-extrabold uppercase tracking-[0.08em] text-[#112240] leading-tight"
                      style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                    >
                      {resolvedUniName}
                    </div>
                    <div className="text-[11px] sm:text-xs font-serif text-[#374151]">
                      Chancelaria Acadêmica &amp; Arquivo de Registros
                    </div>
                  </div>

                  {/* Classic Serif Title & Registry */}
                  <div className="space-y-1.5">
                    <h3
                      className="text-2xl sm:text-4xl font-bold uppercase tracking-[0.04em] text-[#0F172A] leading-tight"
                      style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                    >
                      Certificado Acadêmico
                    </h3>
                    <div className="text-[10px] sm:text-[11px] font-medium text-[#1F2937] font-mono-num">
                      Registro Acadêmico: <strong>{displayRegistry}</strong>
                      <span className="mx-2 text-[#C5A059]">|</span>
                      Protocolo: <strong>{displayProtocol}</strong>
                    </div>
                    <div className="mx-auto max-w-sm flex items-center gap-2 pt-1">
                      <span className="flex-1 h-[1px] bg-[#C5A059]" />
                      <span className="w-1.5 h-1.5 rotate-45 bg-[#C5A059]" />
                      <span className="flex-1 h-[1px] bg-[#C5A059]" />
                    </div>
                  </div>

                  {/* Formal Centered Certification Text */}
                  <div
                    className="space-y-2.5 px-1 sm:px-4 text-[#111827]"
                    style={{ fontFamily: "'Source Serif 4', Georgia, serif" }}
                  >
                    <p className="text-xs sm:text-sm text-[#374151]">
                      Certificamos para os devidos fins que
                    </p>
                    <div
                      className="text-2xl sm:text-3xl font-bold text-[#0F172A] leading-tight break-words"
                      style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                    >
                      {resolvedGradName}
                    </div>
                    <p className="text-xs sm:text-sm text-[#374151]">
                      concluiu com êxito todos os requisitos curriculares e acadêmicos do programa de
                    </p>
                    <div
                      className="text-xl sm:text-2xl font-bold text-[#112240] leading-snug break-words"
                      style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                    >
                      {resolvedCourse}
                    </div>
                    <p className="text-[11px] sm:text-xs leading-relaxed text-[#1F2937] max-w-lg mx-auto pt-1">
                      outorgando-lhe o presente grau e título acadêmico, com todos os direitos, privilégios
                      e honras a ele pertinentes, devidamente averbado nos assentos educacionais e
                      registros oficiais do Reino Unido da Grã-Bretanha e Irlanda do Norte.
                    </p>
                  </div>

                  {/* Framed Academic Details Box */}
                  <div className="mx-auto max-w-lg border border-[#C5A059] bg-[#FDF9F0]/90 px-4 py-3.5 sm:px-5 sm:py-4 text-left space-y-1.5 text-[11px] sm:text-xs text-[#111827] shadow-2xs">
                    <div>
                      <strong className="text-[#112240]">Curso / Formação:</strong>{' '}
                      <span>{resolvedCourse}</span>
                    </div>
                    <div>
                      <strong className="text-[#112240]">Instituição de Ensino:</strong>{' '}
                      <span>{resolvedUniName}</span>
                    </div>
                    <div>
                      <strong className="text-[#112240]">Data de Conclusão e Emissão:</strong>{' '}
                      <span>{issueDateLong}</span>
                    </div>
                    <div>
                      <strong className="text-[#112240]">Chancela de Registro:</strong>{' '}
                      <span className="font-mono-num">
                        DfE-RU-{new Date(issuedAt).getFullYear()}-{displayProtocol.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase()} · Livro de Registros Acadêmicos
                      </span>
                    </div>
                  </div>

                  {/* Footer: Academic Seal (Left) + Rector Block (Right) — NO Monarch Signature */}
                  <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-6 items-end">
                    <div className="flex flex-col items-center gap-1.5">
                      <NavyAcademicSealSvg
                        className="w-24 h-24 sm:w-28 sm:h-28 drop-shadow-sm"
                        universityName={resolvedUniName}
                        logoUrl={universityLogoUrl}
                      />
                      <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#112240]">
                        Departamento de Educação · Registro Oficial
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5 text-center">
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#112240] leading-tight">
                        Reitoria da {resolvedUniName}
                      </div>
                      <div className="w-full max-w-[230px] pt-2 pb-1 border-b border-[#112240]/60">
                        <span
                          className="block text-xl sm:text-2xl italic font-semibold text-[#112240] leading-none"
                          style={{ fontFamily: "'Fraunces', 'Georgia', serif" }}
                        >
                          {resolvedRector}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#374151]">
                        {resolvedRector} · Reitor(a) da Universidade
                      </div>
                      <div className="pt-1">
                        <AcademicGoldRibbon text="REGISTRO EDUCACIONAL VALIDADO" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // MODELO A — CERTIDÕES CIVIS / ATOS DO CARTÓRIO / DOCUMENTOS OFICIAIS (100% EM PORTUGUÊS)
  const isBar = variant === 'bar';
  const isCommercial = variant === 'commercial';
  const borderBg = isCivil
    ? 'repeating-linear-gradient(45deg, #F3DDD9 0px, #F3DDD9 3px, #C87B78 3px, #C87B78 4.5px, #E6B5B0 4.5px, #E6B5B0 7px, #B54C4E 7px, #B54C4E 8px)'
    : 'repeating-linear-gradient(45deg, #112240 0px, #112240 6px, #1E3A6D 6px, #1E3A6D 9px, #C5A059 9px, #C5A059 10.5px)';
  const outerBorderColor = isCivil ? 'border-[#9E2A2B]/65' : 'border-[#112240]';
  const headerBarBg = isCivil ? 'bg-[#6F1D1B] border-[#C5A059]' : 'bg-[#112240] border-[#C5A059]';
  const sectionHeaderText = isBar
    ? 'ORDEM DOS ADVOGADOS · REINO UNIDO'
    : isCommercial
    ? 'REGISTRO COMERCIAL DO REINO UNIDO'
    : 'REGISTRO CIVIL DO REINO UNIDO · CARTÓRIO REAL';
  const headerOrgLine = isBar
    ? 'CONSELHO GERAL DA ORDEM DOS ADVOGADOS · REINO UNIDO'
    : isCommercial
    ? 'SECRETARIA DE NEGÓCIOS & REGISTRO COMERCIAL · REINO UNIDO'
    : 'GOVERNO DE SUA MAJESTADE · CHANCELARIA DA COROA';
  const headerSubLine = isBar
    ? 'Habilitação Jurídica & Arquivo Forense'
    : isCommercial
    ? 'Cadastro Nacional de Sociedades & Arquivo Comercial'
    : 'Chancelaria Civil & Arquivo da Coroa';

  const tableRows = metadata && metadata.length > 0 ? buildCivilTableRows(metadata) : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`max-w-2xl w-full max-h-[92vh] overflow-y-auto rounded-2xl bg-[#FBF7EC] text-[#111827] border-2 ${outerBorderColor} shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile-safe Top Header */}
        <div
          className={`px-3.5 sm:px-5 py-2.5 sm:py-3 ${headerBarBg} text-[#FBF7EC] border-b-2 flex items-center justify-between gap-2 sticky top-0 z-20`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CrownSvg className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span className="font-display text-[11px] sm:text-sm font-bold tracking-wide leading-snug break-words">
              {subtitle}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
            aria-label="Fechar documento"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ornamental Parchment Document (Model A) */}
        <div className="p-3 sm:p-5 bg-[#F4EEDB]">
          <div className="relative p-[8px] sm:p-[12px] rounded-md" style={{ background: borderBg }}>
            <div className="relative bg-[#FBF7EC] border-2 border-[#C5A059] px-4 py-6 sm:px-8 sm:py-7 overflow-hidden shadow-inner">
              {/* Thin inner decorative gold border */}
              <div className="pointer-events-none absolute inset-1.5 sm:inset-2 border border-[#B54C4E]/30" />

              {/* Centered Subtle Royal Coat of Arms Watermark */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06]">
                <RoyalCoatOfArmsSvg className="w-64 h-64 sm:w-72 sm:h-72" />
              </div>

              <div className="relative z-10 space-y-4 sm:space-y-5 text-center">
                {/* Centered Royal Coat of Arms & Official Portuguese Header */}
                <div className="flex flex-col items-center gap-1">
                  <RoyalCoatOfArmsSvg className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-xs" />
                  <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#111827] mt-1 leading-snug">
                    {headerOrgLine}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.08em] text-[#111827]">
                    Reino Unido da Grã-Bretanha e Irlanda do Norte
                  </div>
                  <div className="text-[11px] sm:text-xs font-serif text-[#374151]">
                    {headerSubLine}
                  </div>
                </div>

                {/* Title & Protocol */}
                <div className="space-y-1.5">
                  <h3
                    className="text-xl sm:text-3xl font-bold uppercase tracking-[0.03em] text-[#0F172A] leading-tight break-words"
                    style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                  >
                    {cleanTitle}
                  </h3>
                  <div className="text-[10px] sm:text-[11px] font-medium text-[#1F2937] font-mono-num flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
                    <span>
                      Protocolo Oficial: <strong>{displayProtocol}</strong>
                    </span>
                    <span className="text-[#C5A059]">|</span>
                    <span>
                      Nº Registro: <strong>{displayRegistry}</strong>
                    </span>
                  </div>
                </div>

                {/* Optional Photo Identity strictly for personal travel passport */}
                {citizenIdentity && party && (!isCivil || /passaporte/i.test(cleanTitle)) && (
                  <div className="flex flex-col items-center gap-1.5 py-1">
                    <CitizenAvatar
                      avatarUrl={citizenIdentity.avatarUrl}
                      avatar={citizenIdentity.avatar}
                      name={citizenIdentity.politicalName}
                      partyColor={party.color}
                      sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                      textClass="text-3xl"
                      roundedClass="rounded-xl"
                    />
                    <div className="text-xs font-bold text-[#111827]">
                      {citizenIdentity.politicalName}
                      {citizenIdentity.familySurname ? ` ${citizenIdentity.familySurname}` : ''}
                    </div>
                  </div>
                )}

                {/* Section Rule Header */}
                <div className="flex items-center gap-2 sm:gap-3 pt-1">
                  <span className="flex-1 h-[3px] border-t border-b border-[#C5A059]/80" />
                  <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#111827] shrink-0">
                    {sectionHeaderText}
                  </span>
                  <span className="flex-1 h-[3px] border-t border-b border-[#C5A059]/80" />
                </div>

                {/* Clean Thin-Bordered 2-Column Data Table (NO Side Numbers) */}
                {tableRows.length > 0 && (
                  <div className="border border-[#A99573] bg-[#FDFBF5]/85 text-left overflow-hidden">
                    {tableRows.map(([left, right], idx) => (
                      <div
                        key={`${left.label}-${idx}`}
                        className={`grid grid-cols-1 ${
                          right ? 'sm:grid-cols-2' : ''
                        } ${idx > 0 ? 'border-t border-[#A99573]/80' : ''}`}
                      >
                        <div className="px-3 py-2 sm:px-3.5 sm:py-2.5 min-w-0">
                          <div className="text-[10px] font-semibold text-[#4B5563]">
                            {left.label}:
                          </div>
                          <div className="text-xs sm:text-[13px] font-bold text-[#0F172A] break-words mt-0.5 leading-snug">
                            {left.value}
                          </div>
                        </div>
                        {right && (
                          <div className="px-3 py-2 sm:px-3.5 sm:py-2.5 min-w-0 border-t sm:border-t-0 sm:border-l border-[#A99573]/80">
                            <div className="text-[10px] font-semibold text-[#4B5563]">
                              {right.label}:
                            </div>
                            <div className="text-xs sm:text-[13px] font-bold text-[#0F172A] break-words mt-0.5 leading-snug">
                              {right.value}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {parties && tableRows.length === 0 && (
                  <div className="text-xs font-bold uppercase tracking-wide text-[#9E2A2B]">
                    Partes: {parties}
                  </div>
                )}

                {/* Formal Attestation Paragraph */}
                <p
                  className="text-xs sm:text-[13px] leading-relaxed text-[#111827] max-w-xl mx-auto whitespace-pre-line px-1"
                  style={{ fontFamily: "'Source Serif 4', Georgia, serif" }}
                >
                  {body}
                </p>

                {/* External / PDF Attachments */}
                {(docUrl || pdfDataUrl) && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {docUrl && (
                      <a
                        href={docUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#112240] text-white text-xs font-bold hover:bg-[#1C3664]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Abrir Anexo Externo
                      </a>
                    )}
                    {pdfDataUrl && (
                      <a
                        href={pdfDataUrl}
                        download={pdfName || `${displayProtocol}.pdf`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#8C6D2F] text-white text-xs font-bold hover:bg-[#705521]"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Baixar PDF ({pdfName || 'Documento'})
                      </a>
                    )}
                  </div>
                )}

                {/* Footer: Wax Seal (Left) + Monarch Signature Box (Right) */}
                <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-5 items-end">
                  <div className="flex flex-col items-center gap-1">
                    <CrimsonWaxSealSvg className="w-24 h-24 sm:w-28 sm:h-28 drop-shadow-sm" />
                    <span className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-[#111827]">
                      {isBar
                        ? 'Ordem dos Advogados · Reino Unido'
                        : isCommercial
                        ? 'Registro Comercial · Reino Unido'
                        : 'Cartório Real · Reino Unido'}
                    </span>
                  </div>

                  {isCivil ? (
                    <div className="flex flex-col items-center">
                      <div className="relative w-full max-w-[260px] border border-[#C5A059] bg-[#FDF9F0]/90 px-4 py-3 text-center space-y-1.5">
                        <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-[#111827] leading-tight">
                          Assinatura Oficial da Monarca &amp; Selo Real
                        </div>

                        {isRoyalSigned ? (
                          <>
                            <CrownSvg className="w-6 h-6 mx-auto opacity-85" />
                            <div
                              className="text-xl sm:text-2xl italic font-semibold text-[#0F172A] leading-tight"
                              style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                            >
                              {royalSignedBy || 'Monarca do Reino Unido'}
                            </div>
                            <div className="border-t border-[#9CA3AF] pt-1 text-[9px] text-[#374151]">
                              {royalSignedBy || 'Sua Majestade'} · Família Real do Reino Unido
                            </div>
                            {royalSealCode && (
                              <div className="text-[9px] font-mono-num text-[#6B4F14]">
                                {royalSealCode}
                                {royalSignedAt ? ` · ${new Date(royalSignedAt).toLocaleDateString('pt-BR')}` : ''}
                              </div>
                            )}
                            <div className="pt-1 -mb-5">
                              <AcademicGoldRibbon text="SELO REAL · VALIDADO" />
                            </div>
                          </>
                        ) : (
                          <div className="py-4 space-y-2">
                            <div className="border-b border-dashed border-[#9E2A2B]/55 w-4/5 mx-auto h-5" />
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9E2A2B]">
                              Aguardando Assinatura Real
                            </div>
                            <div className="text-[9px] text-[#4B5563] leading-snug">
                              Espaço reservado à assinatura oficial da Monarca.
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center">
                      <div className="relative w-full max-w-[260px] border border-[#C5A059] bg-[#FDF9F0]/90 px-4 py-3 text-center space-y-1.5">
                        <div className="text-[9px] font-extrabold uppercase tracking-[0.09em] text-[#112240]">
                          {isBar ? 'Chancela da Ordem' : 'Chancela Comercial'}
                        </div>
                        <div className="border-b border-[#112240]/50 pt-2 pb-1">
                          <span
                            className="text-lg italic font-semibold text-[#112240]"
                            style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                          >
                            {signer}
                          </span>
                        </div>
                        <div className="text-[9px] text-[#374151] font-mono-num">
                          Emitido em {issueDateLong}
                        </div>
                        <div className="pt-1 -mb-5">
                          <AcademicGoldRibbon text="REGISTRO OFICIAL VALIDADO" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BritishDiplomaCard({
  diploma,
  citizen,
  onClick,
}: {
  diploma: UniversityDiploma;
  citizen: Citizen;
  onClick?: () => void;
}) {
  const area = inferDiplomaDiscipline(diploma);
  const areaLabel = getUniversityDisciplineLabel(area);
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`p-4 rounded-2xl bg-gradient-to-br from-[#0D1E44] via-[#132959] to-[#1A2F63] border border-amber-300/45 text-white space-y-2 shadow-sm ${
        onClick ? 'cursor-pointer hover:border-amber-300/80 transition-all group' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300/25 pb-2">
        <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          <UniversityCrestSvg className="w-7 h-7 shrink-0" universityName={diploma.universityName} />
          <span>Certificado Acadêmico</span>
        </span>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-bold">
            {areaLabel}
          </span>
          <span className="font-mono-num text-[10px] text-amber-200/85">
            {new Date(diploma.graduatedAt).toLocaleDateString('pt-BR')}
          </span>
        </div>
      </div>
      <div className="font-display text-base font-bold">{diploma.courseTitle}</div>
      <div className="text-xs text-blue-100">
        {diploma.universityName} ·{' '}
        {getGenderedOfficeString(
          inflectGender(citizen.gender, 'Conferido ao graduando', 'Conferido à graduanda', 'Conferido a'),
          citizen.gender
        )}{' '}
        <strong>
          {citizen.politicalName}
          {citizen.familySurname ? ` ${citizen.familySurname}` : ''}
        </strong>
      </div>
      {(diploma.durationLabel || diploma.issuedByName) && (
        <div className="text-[11px] text-blue-200/90 flex flex-wrap gap-x-3 gap-y-1">
          {diploma.durationLabel && <span>Carga / Prazo: {diploma.durationLabel}</span>}
          {diploma.issuedByName && (
            <span>
              Reitoria / Docente: <strong>{diploma.issuedByName}</strong>
            </span>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-300/15 text-[11px]">
        <span className="text-emerald-300 font-semibold flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Departamento de Educação · Validado</span>
        </span>
        <div className="flex items-center gap-2">
          {diploma.verificationCode && (
            <span className="font-mono-num text-[10px] text-amber-200/80">
              Registro: {diploma.verificationCode}
            </span>
          )}
          {onClick && (
            <span className="text-[10px] text-amber-200/80 group-hover:text-amber-200 inline-flex items-center gap-1">
              <Maximize2 className="w-3 h-3" />
              Ampliar
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

interface ExpandedDiplomaModalProps {
  diploma: UniversityDiploma | null;
  citizen: Citizen;
  companies?: Company[];
  onClose: () => void;
}

export function ExpandedDiplomaModal({
  diploma,
  citizen,
  companies = [],
  onClose,
}: ExpandedDiplomaModalProps) {
  if (!diploma) return null;
  const fullName = `${citizen.politicalName}${citizen.familySurname ? ` ${citizen.familySurname}` : ''}`;
  const matchedUni = companies.find(
    (c) =>
      c.id === diploma.universityId ||
      c.name.trim().toLowerCase() === diploma.universityName.trim().toLowerCase()
  );
  const logoUrl = matchedUni?.logoUrl;
  const rectorFromUni = matchedUni?.presidentName?.trim();
  const rectorFromDiploma =
    diploma.issuedByName && !/^reitoria\s*·/i.test(diploma.issuedByName)
      ? diploma.issuedByName.trim()
      : '';
  const resolvedRector = rectorFromDiploma || rectorFromUni || 'Reitoria Acadêmica';
  const registryCode =
    diploma.verificationCode ||
    `EDU-${new Date(diploma.graduatedAt).getFullYear()}-${diploma.id.slice(-5).toUpperCase()}`;
  const protocolCode = `CHC-EDU-${diploma.id.replace(/[^A-Z0-9]/gi, '').slice(-5).toUpperCase()}`;
  const issueDateLong = new Date(diploma.graduatedAt).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full max-h-[92vh] overflow-y-auto rounded-2xl bg-[#FBF7EC] text-[#111827] border-2 border-[#112240] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile-safe Header */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 bg-[#112240] text-[#FBF7EC] border-b-2 border-[#C5A059] flex items-center justify-between gap-2 sticky top-0 z-20">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 text-[#E5C068] shrink-0" />
            <span className="font-display text-[11px] sm:text-sm font-bold tracking-wide leading-snug break-words">
              {diploma.universityName} · Certificado Acadêmico
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
            aria-label="Fechar diploma"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ornamental Navy & Gold Parchment (Model B) */}
        <div className="p-3 sm:p-5 bg-[#F4EEDB]">
          <div
            className="relative p-[6px] sm:p-[8px] rounded-lg"
            style={{
              background:
                'repeating-linear-gradient(45deg, #112240 0px, #112240 6px, #1E3A6D 6px, #1E3A6D 9px, #C5A059 9px, #C5A059 10.5px)',
            }}
          >
            <div className="relative bg-[#FBF7EC] border-2 border-[#C5A059] px-4 py-6 sm:px-8 sm:py-8 overflow-hidden shadow-inner">
              <AcademicParchmentCorners />

              {/* Subtle inner gold hairline */}
              <div className="pointer-events-none absolute inset-2 sm:inset-2.5 border border-[#C5A059]/65" />

              {/* Subtle Centered University Crest Watermark */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.055]">
                <UniversityCrestSvg
                  className="w-60 h-60 sm:w-72 sm:h-72"
                  universityName={diploma.universityName}
                  logoUrl={logoUrl}
                />
              </div>

              <div className="relative z-10 space-y-5 text-center">
                {/* Centered Dynamic University Crest + Header */}
                <div className="flex flex-col items-center gap-1.5">
                  <UniversityCrestSvg
                    className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-xs"
                    universityName={diploma.universityName}
                    logoUrl={logoUrl}
                  />
                  <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[#112240] mt-1">
                    Departamento de Educação · Reino Unido
                  </div>
                  <div
                    className="text-base sm:text-xl font-extrabold uppercase tracking-[0.08em] text-[#112240] leading-tight"
                    style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                  >
                    {diploma.universityName}
                  </div>
                  <div className="text-[11px] sm:text-xs font-serif text-[#374151]">
                    Chancelaria Acadêmica &amp; Arquivo de Registros
                  </div>
                </div>

                {/* Title & Academic Registry */}
                <div className="space-y-1.5">
                  <h3
                    className="text-2xl sm:text-4xl font-bold uppercase tracking-[0.04em] text-[#0F172A] leading-tight"
                    style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                  >
                    Certificado Acadêmico
                  </h3>
                  <div className="text-[10px] sm:text-[11px] font-medium text-[#1F2937] font-mono-num">
                    Registro Acadêmico: <strong>{registryCode}</strong>
                    <span className="mx-2 text-[#C5A059]">|</span>
                    Protocolo: <strong>{protocolCode}</strong>
                  </div>
                  <div className="mx-auto max-w-sm flex items-center gap-2 pt-1">
                    <span className="flex-1 h-[1px] bg-[#C5A059]" />
                    <span className="w-1.5 h-1.5 rotate-45 bg-[#C5A059]" />
                    <span className="flex-1 h-[1px] bg-[#C5A059]" />
                  </div>
                </div>

                {/* Formal Centered Certification Body */}
                <div
                  className="space-y-2.5 px-1 sm:px-4 text-[#111827]"
                  style={{ fontFamily: "'Source Serif 4', Georgia, serif" }}
                >
                  <p className="text-xs sm:text-sm text-[#374151]">
                    Certificamos para os devidos fins que
                  </p>
                  <div
                    className="text-2xl sm:text-3xl font-bold text-[#0F172A] leading-tight break-words"
                    style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                  >
                    {fullName}
                  </div>
                  <p className="text-xs sm:text-sm text-[#374151]">
                    concluiu com êxito todos os requisitos curriculares e acadêmicos do programa de
                  </p>
                  <div
                    className="text-xl sm:text-2xl font-bold text-[#112240] leading-snug break-words"
                    style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                  >
                    {diploma.courseTitle}
                  </div>
                  <p className="text-[11px] sm:text-xs leading-relaxed text-[#1F2937] max-w-lg mx-auto pt-1">
                    outorgando-lhe o presente grau e título acadêmico, com todos os direitos, privilégios
                    e honras a ele pertinentes, devidamente averbado nos assentos educacionais e
                    registros oficiais do Reino Unido da Grã-Bretanha e Irlanda do Norte.
                  </p>
                </div>

                {/* Framed Academic Details Box */}
                <div className="mx-auto max-w-lg border border-[#C5A059] bg-[#FDF9F0]/90 px-4 py-3.5 sm:px-5 sm:py-4 text-left space-y-1.5 text-[11px] sm:text-xs text-[#111827] shadow-2xs">
                  <div>
                    <strong className="text-[#112240]">Curso / Formação:</strong>{' '}
                    <span>{diploma.courseTitle}</span>
                  </div>
                  <div>
                    <strong className="text-[#112240]">Instituição de Ensino:</strong>{' '}
                    <span>{diploma.universityName}</span>
                  </div>
                  <div>
                    <strong className="text-[#112240]">Data de Conclusão e Emissão:</strong>{' '}
                    <span>{issueDateLong}</span>
                  </div>
                  <div>
                    <strong className="text-[#112240]">Chancela de Registro:</strong>{' '}
                    <span className="font-mono-num">
                      DfE-RU-{new Date(diploma.graduatedAt).getFullYear()}-{registryCode.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase()} · Livro de Registros Acadêmicos
                    </span>
                  </div>
                </div>

                {/* Footer: Academic Navy/Gold Seal (Left) + Rector Block (Right) — NO Monarch Signature */}
                <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-6 items-end">
                  <div className="flex flex-col items-center gap-1.5">
                    <NavyAcademicSealSvg
                      className="w-24 h-24 sm:w-28 sm:h-28 drop-shadow-sm"
                      universityName={diploma.universityName}
                      logoUrl={logoUrl}
                    />
                    <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#112240]">
                      Departamento de Educação · Registro Oficial
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1.5 text-center">
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#112240] leading-tight">
                      Reitoria da {diploma.universityName}
                    </div>
                    <div className="w-full max-w-[230px] pt-2 pb-1 border-b border-[#112240]/60">
                      <span
                        className="block text-xl sm:text-2xl italic font-semibold text-[#112240] leading-none"
                        style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                      >
                        {resolvedRector}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#374151]">
                      {resolvedRector} · Reitor(a) da Universidade
                    </div>
                    <div className="pt-1">
                      <AcademicGoldRibbon text="REGISTRO EDUCACIONAL VALIDADO" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CompaniesHouseCertificateCard({
  cert,
  citizen,
  onClick,
}: {
  cert: IncorporationCertificate;
  citizen?: Citizen;
  onClick?: () => void;
}) {
  const isUsed = cert.status === 'used';
  const isApproved = cert.status === 'approved';
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`p-4 rounded-2xl bg-gradient-to-br from-[#0A2540] via-[#0D3B66] to-[#14213D] border border-amber-400/40 text-white space-y-2.5 shadow-md ${
        onClick ? 'cursor-pointer hover:border-amber-300/80 transition-all group' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-amber-300/25 pb-2">
        <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
          <span>Junta Comercial do Reino Unido · Certificado Oficial</span>
        </span>
        <span className="font-mono-num text-[11px] font-bold text-amber-300 px-2 py-0.5 rounded bg-black/40 border border-amber-400/30">
          {cert.crn}
        </span>
      </div>

      <div>
        <div className="text-xs text-blue-200">Certificado Oficial de Registro Empresarial · Setor:</div>
        <div className="font-display text-base font-bold text-white">
          {getSectorLabel(cert.sector)}
        </div>
        {cert.legalType && (
          <div className="mt-1 inline-block px-2 py-0.5 rounded bg-amber-400/15 border border-amber-300/35 text-[10px] font-bold text-amber-200">
            {cert.legalType === 'sa'
              ? 'Sociedade Anônima (Capital Aberto)'
              : 'Sociedade Limitada (Capital Fechado)'}
          </div>
        )}
      </div>

      <div className="text-xs text-blue-100 flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-white/10">
        <span>
          Titular: <strong>{cert.userName || citizen?.politicalName}</strong>
        </span>
        <span>Emissão: {new Date(cert.approvedAt || cert.createdAt).toLocaleDateString('pt-BR')}</span>
      </div>

      {cert.approvedBy && (
        <div className="text-[11px] text-amber-200/90 flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
          <span>
            Aprovado por: <strong>{cert.approvedBy}</strong> (Junta Comercial · Negócios &amp; Habitação)
          </span>
        </div>
      )}

      <div className="pt-1 flex items-center justify-between gap-2">
        {isUsed ? (
          <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/40 text-[10px] font-bold text-blue-200 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-blue-300" />
            Empresa Ativa: {cert.companyName || 'Incorporada'}
          </span>
        ) : isApproved ? (
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-300 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            Habilitado para Fundação de Empresa
          </span>
        ) : (
          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-300">
            Em Análise Ministerial
          </span>
        )}
        {onClick ? (
          <span className="text-[10px] text-amber-200/80 group-hover:text-amber-200 inline-flex items-center gap-1">
            <Maximize2 className="w-3 h-3" />
            Ampliar
          </span>
        ) : (
          <span className="text-[10px] text-slate-300 font-mono-num">Registro Oficial RU</span>
        )}
      </div>
    </div>
  );
}
