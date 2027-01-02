import React, { useMemo, useState } from 'react';
import { Building2, CheckCircle2, FileBadge2, XCircle } from 'lucide-react';
import { getSectorLabel } from '../data/ukData';
import {
  authorizeIncorporationCertificate,
  requestIncorporationCertificate,
} from '../services/worldService';
import type {
  Citizen,
  CompanySector,
  GameSnapshot,
  IncorporationCertificate,
  WorldState,
} from '../types/game';
import { getNotaryAuthority } from '../utils/birthCertificate';
import { isActiveBarLawyer } from '../utils/barAssociation';

interface NotaryCrnPanelProps {
  world: WorldState;
  me: Citizen;
  incorporationCertificates: IncorporationCertificate[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
  onNavigate?: (tab: 'home' | 'comms' | 'powers' | 'elections' | 'gazette' | 'more', sub?: string) => void;
  onGoToFoundCompany?: () => void;
}

const SECTOR_OPTIONS: { value: CompanySector; label: string }[] = [
  { value: 'real_estate', label: 'Habitação (Imobiliária)' },
  { value: 'media', label: 'Mídia e Comunicação (Jornal)' },
  { value: 'bank', label: 'Banco Comercial' },
  { value: 'brokerage', label: 'Corretora de Valores & Investimentos' },
  { value: 'law_firm', label: 'Área Jurídica (Escritório de Advocacia)' },
  { value: 'education', label: 'Educação Superior (Universidade)' },
  { value: 'polling', label: 'Instituto de Pesquisa' },
  { value: 'tech', label: 'Tecnologia & Serviços' },
];

export function NotaryCrnPanel({
  world,
  me,
  incorporationCertificates,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
  onNavigate,
  onGoToFoundCompany,
}: NotaryCrnPanelProps) {
  const [certSector, setCertSector] = useState<CompanySector>('real_estate');
  const [busy, setBusy] = useState(false);

  const myCerts = useMemo(
    () => incorporationCertificates.filter((c) => c.userId === me.userId),
    [incorporationCertificates, me.userId]
  );
  const myApprovedCerts = useMemo(
    () => myCerts.filter((c) => c.status === 'approved'),
    [myCerts]
  );
  const pendingCerts = useMemo(
    () => incorporationCertificates.filter((c) => c.status === 'pending'),
    [incorporationCertificates]
  );

  const notaryAuth = getNotaryAuthority(world, me);
  const isTradeMinister = world.cabinet?.trade?.userId === me.userId;
  const isPM = world.pmUserId === me.userId;
  const canApproveCrn =
    notaryAuth.isStaff || isTradeMinister || isPM || isRoyalAdmin || Boolean(me.isRoyalty);
  const hasActiveBarLicense = isActiveBarLawyer(me, world);
  const lawFirmBlocked = certSector === 'law_firm' && !hasActiveBarLicense && !isRoyalAdmin;

  async function handleRequestCrn(e: React.FormEvent) {
    e.preventDefault();
    if (lawFirmBlocked) {
      onNotify('Apenas advogados com Carteira da Ordem ativa podem solicitar CRN para Escritório de Advocacia.');
      return;
    }
    setBusy(true);
    try {
      const next = await requestIncorporationCertificate(certSector, sessionToken);
      onSnapshot(next);
      onNotify('Solicitação de Certificado CRN enviada à Receita Real (£150)!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao solicitar Certificado CRN.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthorizeCrn(certId: string, decision: 'approve' | 'reject') {
    setBusy(true);
    try {
      const next = await authorizeIncorporationCertificate(certId, decision, sessionToken);
      onSnapshot(next);
      onNotify(
        decision === 'approve'
          ? 'Certificado CRN aprovado com sucesso!'
          : 'Certificado CRN recusado e taxa (£150) estornada.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao analisar Certificado CRN.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Solicitar CRN (£150) + Meus Certificados CRN */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form
          onSubmit={handleRequestCrn}
          className="rounded-2xl bg-[#182C61]/85 border border-[#d4af37]/35 p-5 space-y-3 shadow-md"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileBadge2 className="w-5 h-5 text-[#d4af37]" />
              <h3 className="font-display text-base font-bold text-white">
                Solicitar Certificado CRN
              </h3>
            </div>
            <span className="font-mono-num font-bold text-[#f3d479]">£150</span>
          </div>
          <p className="text-slate-300 leading-relaxed">
            O Certificado Oficial de Registro Empresarial (CRN) é obrigatório para fundar qualquer empresa no Reino Unido. Escolha o setor de atuação abaixo e acompanhe a análise.
          </p>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Setor de Atuação
            </label>
            <select
              value={certSector}
              onChange={(e) => setCertSector(e.target.value as CompanySector)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#182C61]/85 border border-[#d4af37]/35 text-white font-semibold"
            >
              {SECTOR_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          {lawFirmBlocked && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[11px] leading-relaxed">
              <strong>Restrição da Ordem dos Advogados:</strong> somente profissionais com <strong>Carteira da Ordem ativa</strong> (aprovados no Exame da Ordem e sem suspensão ou cassação) podem fundar Escritório de Advocacia.
            </div>
          )}
          <button
            type="submit"
            disabled={busy || lawFirmBlocked}
            className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#f5d77a] text-[#0f172a] font-bold disabled:opacity-50 transition-colors"
          >
            Solicitar Certificado CRN (£150)
          </button>
        </form>

        <div className="rounded-2xl bg-[#182C61]/85 border border-blue-400/25 p-5 space-y-3 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-white">
              Meus Certificados CRN ({myCerts.length})
            </h3>
            {myApprovedCerts.length > 0 && (onGoToFoundCompany || onNavigate) && (
              <button
                type="button"
                onClick={() => {
                  if (onGoToFoundCompany) onGoToFoundCompany();
                  else onNavigate?.('more', 'companies');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#f3d479] hover:underline"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Fundar Empresa →</span>
              </button>
            )}
          </div>
          {myCerts.length === 0 ? (
            <p className="text-slate-300">
              Você ainda não solicitou nenhum Certificado CRN.
            </p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {myCerts.map((cert) => (
                <div
                  key={cert.id}
                  className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono-num font-bold text-[#f5d77a]">{cert.crn}</div>
                    <div className="text-slate-300 truncate">{getSectorLabel(cert.sector)}</div>
                  </div>
                  {cert.status === 'approved' && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">
                      Aprovado
                    </span>
                  )}
                  {cert.status === 'used' && (
                    <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[10px] font-bold shrink-0">
                      Utilizado · {cert.companyName || 'Empresa'}
                    </span>
                  )}
                  {cert.status === 'pending' && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-bold shrink-0">
                      Pendente
                    </span>
                  )}
                  {cert.status === 'rejected' && (
                    <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold shrink-0">
                      Recusado
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Painel de Aprovação de CRNs Pendentes (Tabeliães, Secretário de Negócios, PM ou Admin) */}
      {canApproveCrn && (
        <div className="rounded-2xl bg-[#182C61]/85 border border-amber-400/45 p-5 space-y-3 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-[#f3d479]">
                Certificados CRN Pendentes de Aprovação ({pendingCerts.length})
              </h3>
              <p className="text-[11px] text-slate-300">
                Análise exclusiva de Tabeliães nomeados do Cartório, Secretário de Negócios &amp; Comércio, Primeiro-Ministro ou Admin.
              </p>
            </div>
          </div>
          {pendingCerts.length === 0 ? (
            <p className="text-slate-300">
              Nenhum Certificado CRN aguardando aprovação no momento.
            </p>
          ) : (
            <div className="space-y-2">
              {pendingCerts.map((cert) => (
                <div
                  key={cert.id}
                  className="p-3 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-white font-mono-num">
                      {cert.crn} — {cert.userName}
                    </div>
                    <div className="text-slate-400">
                      Setor: {getSectorLabel(cert.sector)} · {new Date(cert.createdAt).toLocaleDateString('pt-BR')}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAuthorizeCrn(cert.id, 'approve')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar CRN
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAuthorizeCrn(cert.id, 'reject')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Recusar (£150)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
