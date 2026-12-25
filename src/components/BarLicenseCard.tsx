import React from 'react';
import { Ban, CheckCircle2, Clock, Scale, ShieldCheck } from 'lucide-react';
import { getNation, getParty } from '../data/ukData';
import type { Citizen } from '../types/game';
import type { CitizenBarStatus } from '../utils/barAssociation';
import { inflectGender } from '../utils/gender';
import { CitizenAvatar } from './UkSymbols';

interface BarLicenseCardProps {
  citizen: Citizen;
  roleTitle?: string;
  compact?: boolean;
  barStatus?: CitizenBarStatus;
}

/**
 * Credencial visual oficial da Ordem dos Advogados do Reino Unido
 * (inspirada no padrão Bar Council / Solicitors Regulation Authority, 100% em português).
 */
export function BarLicenseCard({
  citizen,
  roleTitle = 'Advogado(a) Habilitado(a)',
  compact = false,
  barStatus,
}: BarLicenseCardProps) {
  const regCode = barStatus?.regCode || `ORDEM-UK-${citizen.ukIdNumber || citizen.userId.slice(0, 6).toUpperCase()}`;
  const party = getParty(citizen.party);
  const nation = getNation(citizen.nation);
  const issueTimestamp = citizen.updatedAt || citizen.createdAt;
  const issueDate = issueTimestamp
    ? new Date(issueTimestamp).toLocaleDateString('pt-BR')
    : new Date().toLocaleDateString('pt-BR');
  const genderedRole =
    roleTitle === 'Advogado(a) Habilitado(a)'
      ? inflectGender(citizen.gender, 'Advogado Habilitado', 'Advogada Habilitada', 'Profissional Habilitado')
      : roleTitle;

  const statusKind = barStatus?.status === 'suspended' || barStatus?.status === 'revoked' ? barStatus.status : 'active';
  const statusPill =
    statusKind === 'revoked'
      ? {
          label: 'Cassado',
          cls: 'bg-rose-500/20 border-rose-400/45 text-rose-300',
          Icon: Ban,
          footer: 'Cassado pelo Tribunal de Ética',
        }
      : statusKind === 'suspended'
      ? {
          label: 'Suspenso',
          cls: 'bg-amber-500/20 border-amber-400/45 text-amber-300',
          Icon: Clock,
          footer: barStatus?.suspendedUntilAt
            ? `Suspenso até ${new Date(barStatus.suspendedUntilAt).toLocaleDateString('pt-BR')}`
            : 'Suspenso pelo Tribunal de Ética',
        }
      : {
          label: 'Ativo / Habilitado',
          cls: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300',
          Icon: compact ? CheckCircle2 : ShieldCheck,
          footer: 'Regular · Habilitado',
        };
  const StatusIcon = statusPill.Icon;

  if (compact) {
    return (
      <div className="rounded-2xl overflow-hidden border border-[#D4AF37]/45 bg-gradient-to-br from-[#121F46] via-[#0F254B] to-[#121F46] shadow-sm">
        <div className="px-3.5 py-2 bg-[#061126] border-b border-[#D4AF37]/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Scale className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#F5D77A] truncate">
              Ordem dos Advogados do Reino Unido
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 whitespace-nowrap ${statusPill.cls}`}
          >
            <StatusIcon className="w-3 h-3" />
            {statusPill.label}
          </span>
        </div>

        <div className="p-3.5 flex items-center gap-3">
          <div className="p-0.5 rounded-xl bg-gradient-to-br from-[#F5D77A]/70 to-[#D4AF37]/25 shrink-0">
            <CitizenAvatar
              avatarUrl={citizen.avatarUrl}
              avatar={citizen.avatar}
              name={citizen.politicalName}
              partyColor={party.color}
              sizeClass="w-11 h-11"
              textClass="text-lg"
              roundedClass="rounded-[10px]"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[10px] font-bold text-[#F5D77A] truncate">{genderedRole}</div>
            <div className="text-sm font-bold text-white truncate">{citizen.politicalName}</div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-300 font-mono-num">
              <span>{regCode}</span>
              <span aria-hidden="true">·</span>
              <span>{nation.name}</span>
              <span aria-hidden="true">·</span>
              <span>Emissão: {issueDate}</span>
            </div>
            {statusKind !== 'active' && (
              <div className="text-[10px] text-amber-200/90 pt-0.5">
                {statusPill.footer}
                {barStatus?.reason ? ` · ${barStatus.reason}` : ''}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl overflow-hidden border-2 border-[#D4AF37]/55 bg-gradient-to-br from-[#121F46] via-[#102854] to-[#121F46] shadow-xl text-white">
      {/* Cabeçalho Institucional com Emblema */}
      <div className="px-4 py-3 bg-[#061024] border-b border-[#D4AF37]/40 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F5D77A] via-[#D4AF37] to-[#9A7214] p-[2px] shrink-0 shadow-md">
            <div className="w-full h-full rounded-full bg-[#121F46] flex items-center justify-center">
              <Scale className="w-5 h-5 text-[#F5D77A]" strokeWidth={1.9} />
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5D77A] leading-tight">
              Ordem dos Advogados do Reino Unido
            </div>
            <div className="font-display text-sm font-bold text-white leading-tight mt-0.5">
              Carteira Profissional de Advogado
            </div>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold shrink-0 whitespace-nowrap ${statusPill.cls}`}
        >
          <StatusIcon className="w-3.5 h-3.5" />
          {statusPill.label}
        </span>
      </div>

      {/* Corpo da Credencial */}
      <div className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-center sm:items-stretch">
        <div className="p-1 rounded-2xl bg-gradient-to-br from-[#F5D77A]/80 via-[#D4AF37]/40 to-[#9A7214]/40 shrink-0 shadow-md">
          <CitizenAvatar
            avatarUrl={citizen.avatarUrl}
            avatar={citizen.avatar}
            name={citizen.politicalName}
            partyColor={party.color}
            sizeClass="w-20 h-24 sm:w-22 sm:h-26"
            textClass="text-3xl"
            roundedClass="rounded-xl"
          />
        </div>

        <div className="flex-1 min-w-0 w-full space-y-3 text-center sm:text-left">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              Nome Completo do Titular
            </div>
            <div className="font-display text-lg font-bold text-white leading-snug break-words">
              {citizen.politicalName}
            </div>
            <div className="text-xs font-semibold text-[#F5D77A] mt-0.5">
              {genderedRole} · {nation.name}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-white/10 text-xs">
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                Nº de Registro na Ordem
              </div>
              <div className="font-mono-num font-bold text-[#F5D77A] text-xs mt-0.5">
                {regCode}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                Data de Emissão
              </div>
              <div className="font-mono-num font-bold text-white text-xs mt-0.5">
                {issueDate}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Rodapé Institucional */}
      <div className="px-4 py-2 bg-[#061024]/90 border-t border-[#D4AF37]/25 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
        <span>
          {statusKind === 'active'
            ? 'Válida perante a Suprema Corte e demais Cortes do Reino Unido'
            : 'Exercício advocatício bloqueado enquanto durar a sanção disciplinar'}
        </span>
        <span
          className={`font-mono-num font-semibold ${
            statusKind === 'revoked'
              ? 'text-rose-300'
              : statusKind === 'suspended'
              ? 'text-amber-300'
              : 'text-[#F5D77A]/90'
          }`}
        >
          Situação: {statusPill.footer}
        </span>
      </div>
    </div>
  );
}
