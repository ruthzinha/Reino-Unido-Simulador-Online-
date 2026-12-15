import React from 'react';
import { Award, CheckCircle2, FileText, MapPin, ShieldCheck, X } from 'lucide-react';
import { getNation, getParty } from '../data/ukData';
import type { Citizen, UniversityDiploma } from '../types/game';
import {
  formatUkIdNumber,
  getGenderLabel,
  getGenderedCitizenNoun,
  getGenderedMaritalStatus,
  getGenderedOfficeString,
  inflectGender,
} from '../utils/gender';
import { CitizenAvatar, CrownSvg, UnionJackSvg } from './UkSymbols';

interface UkIdentityCardProps {
  citizen: Citizen;
}

export function UkIdentityCard({ citizen }: UkIdentityCardProps) {
  const nation = getNation(citizen.nation);
  const party = getParty(citizen.party);
  const idNumber = citizen.ukIdNumber || formatUkIdNumber(citizen.userId, citizen.createdAt);
  const regDate = citizen.createdAt
    ? new Date(citizen.createdAt).toLocaleDateString('pt-BR')
    : new Date().toLocaleDateString('pt-BR');
  const fullName = `${citizen.politicalName}${citizen.familySurname ? ` ${citizen.familySurname}` : ''}`;

  return (
    <div className="rounded-2xl overflow-hidden border border-amber-300/40 bg-gradient-to-br from-[#081736] via-[#0F2757] to-[#4A1023] text-white shadow-lg">
      <div className="px-4 py-2.5 bg-black/30 border-b border-amber-300/25 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UnionJackSvg className="w-6 h-3.5" />
          <span className="text-[11px] font-bold tracking-wider uppercase text-amber-300">
            Carteira de Identidade · Reino Unido
          </span>
        </div>
        <CrownSvg className="w-4 h-4 shrink-0" />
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
            <div className="font-mono-num text-xs text-amber-300 font-bold">
              Nº {idNumber}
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
            <div className="text-blue-200/70">Data de Registro</div>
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

interface CertificateModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  protocol: string;
  issuedAt: number;
  body: string;
  parties?: string;
  signer?: string;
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
}: CertificateModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="max-w-lg w-full rounded-3xl overflow-hidden bg-[#FDF8EC] text-slate-900 border-4 border-[#C89B3C] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#081736] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CrownSvg className="w-5 h-5" />
            <span className="font-display text-sm font-bold tracking-wide">Documento Oficial · Reino Unido</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            aria-label="Fechar certidão"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-center">
          <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-[#7C5808]">
            <FileText className="w-4 h-4" />
            <span>{protocol}</span>
          </div>
          <h3 className="font-display text-2xl font-bold text-[#081736]">{title}</h3>
          {parties && <div className="text-xs font-bold text-[#9E0B24]">{parties}</div>}
          <p className="text-xs sm:text-sm leading-relaxed text-slate-700 bg-white/80 p-4 rounded-2xl border border-[#E5CFA0]">
            {body}
          </p>
          <div className="pt-3 border-t border-[#E5CFA0] flex items-center justify-between text-[11px] text-slate-600">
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

export function BritishDiplomaCard({ diploma, citizen }: { diploma: UniversityDiploma; citizen: Citizen }) {
  return (
    <div className="p-4 rounded-2xl bg-gradient-to-br from-[#0D1E44] to-[#1A2F63] border border-amber-300/45 text-white space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          <Award className="w-4 h-4" />
          Certificado Acadêmico Britânico
        </span>
        <span className="font-mono-num text-[10px] text-amber-200/85">
          {new Date(diploma.graduatedAt).toLocaleDateString('pt-BR')}
        </span>
      </div>
      <div className="font-display text-base font-bold">{diploma.courseTitle}</div>
      <div className="text-xs text-blue-100">
        {diploma.universityName} · {getGenderedOfficeString(
          inflectGender(citizen.gender, 'Conferido ao graduando', 'Conferido à graduanda', 'Conferido a'),
          citizen.gender
        )}{' '}
        <strong>
          {citizen.politicalName}
          {citizen.familySurname ? ` ${citizen.familySurname}` : ''}
        </strong>
      </div>
      <div className="text-[11px] text-emerald-300 font-semibold flex items-center gap-1">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Concluído com Aprovação Oficial</span>
      </div>
    </div>
  );
}
