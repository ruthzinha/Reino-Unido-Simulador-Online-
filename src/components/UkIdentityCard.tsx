import React from 'react';
import { Award, Building2, CheckCircle2, ExternalLink, FileText, GraduationCap, MapPin, Maximize2, ShieldCheck, X } from 'lucide-react';
import { getNation, getParty, getSectorLabel, getUniversityDisciplineLabel } from '../data/ukData';
import type { Citizen, IncorporationCertificate, UniversityDiploma } from '../types/game';
import {
  formatUkIdNumber,
  getGenderLabel,
  getGenderedCitizenNoun,
  getGenderedMaritalStatus,
  getGenderedOfficeString,
  inflectGender,
} from '../utils/gender';
import { inferDiplomaDiscipline } from '../utils/universityHelpers';
import { CitizenAvatar, CrownSvg, UnionJackSvg } from './UkSymbols';
import { getCitizenPresence } from '../utils/citizenOffices';

interface UkIdentityCardProps {
  citizen: Citizen;
  onClick?: () => void;
}

export function UkIdentityCard({ citizen, onClick }: UkIdentityCardProps) {
  const nation = getNation(citizen.nation);
  const party = getParty(citizen.party);
  const idNumber = citizen.ukIdNumber || formatUkIdNumber(citizen.userId, citizen.createdAt);
  const regDate = citizen.createdAt
    ? new Date(citizen.createdAt).toLocaleDateString('pt-BR')
    : new Date().toLocaleDateString('pt-BR');
  const fullName = `${citizen.politicalName}${citizen.familySurname ? ` ${citizen.familySurname}` : ''}`;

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
      className={`rounded-2xl overflow-hidden border border-amber-300/40 bg-gradient-to-br from-[#081736] via-[#0F2757] to-[#4A1023] text-white shadow-lg ${
        onClick ? 'cursor-pointer hover:border-amber-300/75 transition-all group' : ''
      }`}
    >
      <div className="px-4 py-2.5 bg-black/30 border-b border-amber-300/25 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UnionJackSvg className="w-6 h-3.5" />
          <span className="text-[11px] font-bold tracking-wider uppercase text-amber-300">
            Documento de Identidade · Reino Unido
          </span>
        </div>
        <div className="flex items-center gap-2">
          {onClick && (
            <span className="text-[10px] text-amber-200/80 group-hover:text-amber-200 inline-flex items-center gap-1">
              <Maximize2 className="w-3 h-3" />
              Ampliar
            </span>
          )}
          <CrownSvg className="w-4 h-4 shrink-0" />
        </div>
      </div>

      <div className="p-4 space-y-3">
        <div className="flex items-start gap-3.5">
          <CitizenAvatar
            avatarUrl={citizen.avatarUrl}
            avatar={citizen.avatar}
            name={citizen.politicalName}
            partyColor={party.color}
            sizeClass="w-16 h-16"
            textClass="text-3xl"
            roundedClass="rounded-2xl"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-amber-200/80">
              {getGenderedCitizenNoun(citizen.gender)} · Registro Civil Oficial
            </div>
            <div className="font-display text-base sm:text-lg font-bold leading-tight truncate">
              {fullName}
            </div>
            <div className="font-mono-num text-xs text-amber-300 font-bold flex items-center gap-2">
              <span>Nº {idNumber}</span>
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
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px] bg-black/25 rounded-xl p-3 border border-white/10">
          <div>
            <div className="text-blue-200/70">Sobrenome de Família</div>
            <div className="font-semibold truncate">{citizen.familySurname || 'Não averbado'}</div>
          </div>
          <div>
            <div className="text-blue-200/70">Gênero</div>
            <div className="font-semibold">{getGenderLabel(citizen.gender)}</div>
          </div>
          <div>
            <div className="text-blue-200/70">Nacionalidade / Região</div>
            <div className="font-semibold flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 text-amber-300 shrink-0" />
              <span>{nation.name}</span>
            </div>
          </div>
          <div>
            <div className="text-blue-200/70">Nascimento / Registro</div>
            <div className="font-semibold font-mono-num">{regDate}</div>
          </div>
          <div className="col-span-2 pt-1 border-t border-white/10">
            <div className="text-blue-200/70">Estado Civil</div>
            <div className="font-semibold">
              {getGenderedMaritalStatus(citizen.maritalStatus, citizen.gender, citizen.spouseName)}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] text-amber-200/80 pt-1">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
            <span>Documento Válido em Todo o Reino Unido</span>
          </span>
          <span className="font-mono-num">{citizen.constituency || nation.capital}</span>
        </div>
      </div>
    </div>
  );
}

export interface CertificateMetadataItem {
  label: string;
  value: string;
}

interface CertificateModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  protocol: string;
  issuedAt: number;
  body: string;
  parties?: string;
  signer?: string;
  subtitle?: string;
  metadata?: CertificateMetadataItem[];
  citizenIdentity?: Citizen;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}

export function OfficialCertificateModal({
  open,
  onClose,
  title,
  protocol,
  issuedAt,
  body,
  parties,
  signer = 'Cartório Real & Registro Civil do Reino Unido',
  subtitle = 'Documento Oficial · Reino Unido',
  metadata,
  citizenIdentity,
  docUrl,
  pdfName,
  pdfDataUrl,
}: CertificateModalProps) {
  if (!open) return null;

  const party = citizenIdentity ? getParty(citizenIdentity.party) : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="max-w-xl w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-[#FDF8EC] text-slate-900 border-4 border-[#C89B3C] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#081736] text-white flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <CrownSvg className="w-5 h-5 shrink-0" />
            <span className="font-display text-sm font-bold tracking-wide truncate">{subtitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
            aria-label="Fechar documento"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-center">
          <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-[#7C5808]">
            <FileText className="w-4 h-4" />
            <span className="font-mono-num">{protocol}</span>
          </div>

          <h3 className="font-display text-2xl font-bold text-[#081736]">{title}</h3>

          {citizenIdentity && party && (
            <div className="flex flex-col items-center gap-2 py-1">
              <CitizenAvatar
                avatarUrl={citizenIdentity.avatarUrl}
                avatar={citizenIdentity.avatar}
                name={citizenIdentity.politicalName}
                partyColor={party.color}
                sizeClass="w-20 h-20"
                textClass="text-4xl"
                roundedClass="rounded-2xl"
              />
              <div className="text-xs font-bold text-[#081736]">
                {citizenIdentity.politicalName}
                {citizenIdentity.familySurname ? ` ${citizenIdentity.familySurname}` : ''}
              </div>
            </div>
          )}

          {parties && <div className="text-xs font-bold text-[#9E0B24]">{parties}</div>}

          {metadata && metadata.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left bg-white/85 p-3.5 rounded-2xl border border-[#E5CFA0]">
              {metadata.map((item) => (
                <div key={item.label} className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#7C5808]">
                    {item.label}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 break-words">
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs sm:text-sm leading-relaxed text-slate-700 bg-white/80 p-4 rounded-2xl border border-[#E5CFA0] text-left whitespace-pre-line">
            {body}
          </p>

          {(docUrl || pdfDataUrl) && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {docUrl && (
                <a
                  href={docUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#081736] text-white text-xs font-bold hover:bg-[#0F2757]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir Anexo Externo
                </a>
              )}
              {pdfDataUrl && (
                <a
                  href={pdfDataUrl}
                  download={pdfName || `${protocol}.pdf`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7C5808] text-white text-xs font-bold hover:bg-[#5E4205]"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Baixar PDF ({pdfName || 'Documento'})
                </a>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-[#E5CFA0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span>Emissão: {new Date(issuedAt).toLocaleString('pt-BR')}</span>
            <span className="font-semibold flex items-center gap-1 text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {signer}
            </span>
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300/20 pb-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          <Award className="w-4 h-4" />
          Diploma Oficial Britânico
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
          {diploma.issuedByName && <span>Chancela Docente: <strong>{diploma.issuedByName}</strong></span>}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
        <span className="text-emerald-300 font-semibold flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Concluído com Aprovação Oficial</span>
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
  onClose: () => void;
}

export function ExpandedDiplomaModal({ diploma, citizen, onClose }: ExpandedDiplomaModalProps) {
  if (!diploma) return null;
  const area = inferDiplomaDiscipline(diploma);
  const areaLabel = getUniversityDisciplineLabel(area);
  const fullName = `${citizen.politicalName}${citizen.familySurname ? ` ${citizen.familySurname}` : ''}`;
  const idNumber = citizen.ukIdNumber || formatUkIdNumber(citizen.userId, citizen.createdAt);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-gradient-to-br from-[#0A193A] via-[#102552] to-[#1A2F63] text-white border-4 border-[#C89B3C] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-black/35 border-b border-amber-300/30 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-5 h-5 text-amber-300" />
            <span className="font-display text-sm font-bold tracking-wide text-amber-200">
              Diploma Universitário Oficial · Reino Unido
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            aria-label="Fechar diploma"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-5 text-center">
          <div className="flex items-center justify-center gap-3">
            <UnionJackSvg className="w-7 h-4" />
            <CrownSvg className="w-6 h-6" />
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
              {diploma.universityName}
            </div>
            <div className="text-xs text-blue-200/85">
              Área de Conhecimento: <strong className="text-white">{areaLabel}</strong>
            </div>
          </div>

          <div className="py-4 px-5 rounded-2xl bg-black/25 border border-amber-300/30 space-y-3">
            <div className="text-xs text-blue-100/85">
              A Chancelaria Acadêmica certifica e confere o presente diploma de conclusão no curso de
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-amber-200 leading-tight">
              {diploma.courseTitle}
            </h3>
            <div className="text-sm text-blue-100 leading-relaxed pt-1">
              {getGenderedOfficeString(
                inflectGender(citizen.gender, 'Conferido ao graduando', 'Conferido à graduanda', 'Conferido a'),
                citizen.gender
              )}{' '}
              <strong className="text-white text-base block sm:inline mt-0.5 sm:mt-0">{fullName}</strong>
            </div>
            <div className="text-[11px] font-mono-num text-amber-200/85">
              Registro Civil: {idNumber} · Gênero: {getGenderLabel(citizen.gender)}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left bg-black/20 p-4 rounded-2xl border border-white/10 text-xs">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-blue-200/70">Data de Outorga</div>
              <div className="font-semibold font-mono-num mt-0.5">
                {new Date(diploma.graduatedAt).toLocaleDateString('pt-BR')}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-blue-200/70">Carga / Duração</div>
              <div className="font-semibold mt-0.5">
                {diploma.durationLabel || 'Formação Curricular Oficial'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-blue-200/70">Chancela Docente</div>
              <div className="font-semibold mt-0.5">
                {diploma.issuedByName || 'Conselho Acadêmico Real'}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-amber-300/20 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>Autêntico e Registrado no Ministério da Educação</span>
            </span>
            {diploma.verificationCode && (
              <span className="font-mono-num text-[11px] text-amber-200">
                Código: {diploma.verificationCode}
              </span>
            )}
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
      <div className="flex items-center justify-between gap-2 border-b border-amber-300/20 pb-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          <Building2 className="w-4 h-4 text-amber-400" />
          Companies House · Certificado de Incorporação
        </span>
        <span className="font-mono-num text-[11px] font-bold text-amber-300 px-2 py-0.5 rounded bg-black/40 border border-amber-400/30">
          {cert.crn}
        </span>
      </div>

      <div>
        <div className="text-xs text-blue-200">Setor Comercial Aprovado:</div>
        <div className="font-display text-base font-bold text-white">
          {getSectorLabel(cert.sector)}
        </div>
      </div>

      <div className="text-xs text-blue-100 flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-white/10">
        <span>Titular: <strong>{cert.userName || citizen?.politicalName}</strong></span>
        <span>Emissão: {new Date(cert.approvedAt || cert.createdAt).toLocaleDateString('pt-BR')}</span>
      </div>

      {cert.approvedBy && (
        <div className="text-[11px] text-amber-200/90 flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
          <span>Aprovado por: <strong>{cert.approvedBy}</strong> (Secretaria de Negócios & Habitação)</span>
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
          <span className="text-[10px] text-slate-300 font-mono-num">Registro Oficial UK</span>
        )}
      </div>
    </div>
  );
}
