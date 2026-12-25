import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { PenLine, RotateCw, X } from 'lucide-react';
import { getNation } from '../data/ukData';
import type { BarExam, Citizen, NotaryDocument } from '../types/game';
import {
  buildBarMrzCode,
  getBarIssueTimestamp,
  getBarRegCode,
  getBarSequenceNumber,
  type CitizenBarStatus,
} from '../utils/barAssociation';
import {
  getCitizenLivePhotoUrl,
  getPassportBirthDateFromCertificate,
  resolveOfficialCitizenName,
} from '../utils/passport';

interface BarLicenseCardProps {
  citizen: Citizen;
  /** Lista completa de advogados inscritos (para cálculo sequencial estável do código inferior). */
  registeredLawyers?: Citizen[];
  /** Número sequencial explícito (1-based) se desejado. */
  sequenceIndex?: number;
  barStatus?: CitizenBarStatus;
  barExams?: BarExam[];
  notaryDocs?: NotaryDocument[];
  /** Mantido para compatibilidade com chamadas legadas; o layout segue sempre o padrão oficial. */
  roleTitle?: string;
  compact?: boolean;
  /** Desabilita abertura automática do modal ao clicar (usado internamente dentro do modal). */
  disableModal?: boolean;
  /** Controla o lado exibido quando usado diretamente. */
  side?: 'front' | 'back';
  className?: string;
  /** Permite ao Presidente da Ordem assinar diretamente a carteira quando ainda não assinada. */
  canSign?: boolean;
  onSign?: () => Promise<void> | void;
  signing?: boolean;
  showInlineSignButton?: boolean;
}

/**
 * Emblema dourado da balança da justiça encimada por coroa real.
 */
function BarScalesCrownEmblem({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="barGoldEmblemGrad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8E29A" />
          <stop offset="48%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#9A7214" />
        </linearGradient>
      </defs>
      {/* Coroa Real no topo */}
      <path
        d="M22 18L20 11L26.5 14L32 7L37.5 14L44 11L42 18H22Z"
        fill="url(#barGoldEmblemGrad)"
        stroke="#78530E"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="5.8" r="1.4" fill="#F8E29A" />
      <circle cx="19.6" cy="10.2" r="1.2" fill="#F8E29A" />
      <circle cx="44.4" cy="10.2" r="1.2" fill="#F8E29A" />
      <rect x="22" y="18.2" width="20" height="2.4" rx="1.2" fill="url(#barGoldEmblemGrad)" />
      {/* Haste central da balança */}
      <path
        d="M32 22V51"
        stroke="url(#barGoldEmblemGrad)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Barra horizontal ornamentada */}
      <path
        d="M11 27.5C18 25.2 26 24.5 32 24.5C38 24.5 46 25.2 53 27.5"
        stroke="url(#barGoldEmblemGrad)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="32" cy="24.5" r="2.6" fill="url(#barGoldEmblemGrad)" stroke="#78530E" strokeWidth="0.7" />
      {/* Prato esquerdo */}
      <path
        d="M14 27.5L8.5 40.5M14 27.5L19.5 40.5"
        stroke="#E9C96A"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M7.5 40.5C8.5 44.5 11 46 14 46C17 46 19.5 44.5 20.5 40.5H7.5Z"
        fill="url(#barGoldEmblemGrad)"
        stroke="#78530E"
        strokeWidth="0.8"
      />
      {/* Prato direito */}
      <path
        d="M50 27.5L44.5 40.5M50 27.5L55.5 40.5"
        stroke="#E9C96A"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M43.5 40.5C44.5 44.5 47 46 50 46C53 46 55.5 44.5 56.5 40.5H43.5Z"
        fill="url(#barGoldEmblemGrad)"
        stroke="#78530E"
        strokeWidth="0.8"
      />
      {/* Base */}
      <path
        d="M21 53.5H43C43 51.3 40.5 50 37.5 50H26.5C23.5 50 21 51.3 21 53.5Z"
        fill="url(#barGoldEmblemGrad)"
        stroke="#78530E"
        strokeWidth="0.8"
      />
      <rect x="18" y="54" width="28" height="3" rx="1.5" fill="url(#barGoldEmblemGrad)" />
    </svg>
  );
}

/**
 * Ícone vetorial limpo e simétrico da Coroa Britânica com Balança para marca d'água central.
 */
function BarCenterWatermarkSvg({ className = 'w-28 h-28' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      {/* Coroa Britânica simétrica */}
      <path
        d="M41 33L37 20L49 26L60 13L71 26L83 20L79 33H41Z"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <circle cx="60" cy="10.5" r="2.2" fill="#FFFFFF" />
      <circle cx="36.2" cy="18.5" r="1.8" fill="#FFFFFF" />
      <circle cx="83.8" cy="18.5" r="1.8" fill="#FFFFFF" />
      <rect x="40.5" y="34" width="39" height="4" rx="2" fill="#FFFFFF" />

      {/* Haste central e travessão da Balança */}
      <path d="M60 40V96" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M22 49C36 45 48 44 60 44C72 44 84 45 98 49" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="60" cy="44" r="3.4" fill="#FFFFFF" />

      {/* Prato esquerdo */}
      <path d="M27 48.5L17 73M27 48.5L37 73" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M15.5 73C17.5 80 22 83 27 83C32 83 36.5 80 38.5 73H15.5Z" stroke="#FFFFFF" strokeWidth="2.1" fill="#FFFFFF" fillOpacity="0.32" />

      {/* Prato direito */}
      <path d="M93 48.5L83 73M93 48.5L103 73" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M81.5 73C83.5 80 88 83 93 83C98 83 102.5 80 104.5 73H81.5Z" stroke="#FFFFFF" strokeWidth="2.1" fill="#FFFFFF" fillOpacity="0.32" />

      {/* Base simétrica */}
      <path d="M40 101H80C79 97.5 74.5 95.5 69 95.5H51C45.5 95.5 41 97.5 40 101Z" fill="#FFFFFF" />
      <rect x="35" y="102.5" width="50" height="4.5" rx="2.2" fill="#FFFFFF" />
    </svg>
  );
}

/**
 * Selo circular dourado em relevo abaixo da foto retrato.
 */
function BarGoldEmbossedSealSvg({ className = 'w-10 h-10' }: { className?: string }) {
  const teeth = 28;
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const angle = (Math.PI * i) / teeth;
    const r = i % 2 === 0 ? 29 : 25.8;
    const x = 32 + Math.cos(angle) * r;
    const y = 32 + Math.sin(angle) * r;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      aria-hidden="true"
      style={{ filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.45))' }}
    >
      <defs>
        <radialGradient id="barSealRadialGrad" cx="35%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#FBE8A6" />
          <stop offset="38%" stopColor="#DFBA52" />
          <stop offset="72%" stopColor="#B88E24" />
          <stop offset="100%" stopColor="#7C5A0E" />
        </radialGradient>
        <radialGradient id="barSealInnerGrad" cx="40%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#C9A227" />
          <stop offset="55%" stopColor="#E6C665" />
          <stop offset="100%" stopColor="#8E6712" />
        </radialGradient>
      </defs>
      <polygon
        points={pts.join(' ')}
        fill="url(#barSealRadialGrad)"
        stroke="#6B4A0A"
        strokeWidth="0.8"
      />
      <circle cx="32" cy="32" r="22.5" fill="url(#barSealInnerGrad)" stroke="#FFF0B8" strokeWidth="0.9" strokeOpacity="0.65" />
      <circle cx="32" cy="32" r="19" fill="none" stroke="#6B4A0A" strokeWidth="0.85" strokeDasharray="1.8 1.5" opacity="0.7" />
      <circle cx="32" cy="32" r="16.2" fill="url(#barSealRadialGrad)" stroke="#FFF0B8" strokeWidth="0.7" strokeOpacity="0.6" />
      <path d="M32 20L30.5 23H33.5L32 20Z" fill="#5D3E08" />
      <path d="M32 24V39" stroke="#5D3E08" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M23 27.5H41" stroke="#5D3E08" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M23 27.5L20.5 33.5H25.5L23 27.5Z" fill="#5D3E08" opacity="0.88" />
      <path d="M41 27.5L38.5 33.5H43.5L41 27.5Z" fill="#5D3E08" opacity="0.88" />
      <path d="M27.5 40.5H36.5" stroke="#5D3E08" strokeWidth="2" strokeLinecap="round" />
      <path d="M24 44.5C27 46 37 46 40 44.5" stroke="#5D3E08" strokeWidth="0.9" strokeLinecap="round" opacity="0.75" />
    </svg>
  );
}

/**
 * Risquinho caligráfico branco discreto gravado junto ao nome real do Presidente da Ordem.
 */
function BarCalligraphicPenStrokeSvg({ className = 'w-14 h-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 26"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6 19C14 8 23 4 27 8C30 11 19 18 25 18C32 18 41 10 47 11C51 12 48 18 55 16C63 14 74 9 86 11C96 13 106 11 114 9"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.95"
      />
      <path
        d="M14 22C42 19.5 76 18 110 17"
        stroke="#FFFFFF"
        strokeWidth="1.05"
        strokeLinecap="round"
        opacity="0.78"
      />
    </svg>
  );
}

/**
 * Bloco de assinatura do Presidente da Ordem:
 * - Se assinado: exibe o risquinho caligráfico branco + Nome e Sobrenome real do Presidente da Ordem.
 * - Se não assinado: exibe "Aguardando assinatura".
 */
function BarPresidentSignatureSlot({
  signedByName,
  enlarged = false,
}: {
  signedByName?: string;
  enlarged?: boolean;
}) {
  const cleanSigner = (signedByName || '').trim();
  return (
    <div className="flex flex-col items-start min-w-0">
      {cleanSigner ? (
        <div className="flex flex-col items-start pb-0.5 min-w-0">
          <BarCalligraphicPenStrokeSvg
            className={enlarged ? 'w-20 h-4.5 sm:w-24 sm:h-5' : 'w-14 h-3 sm:w-16 sm:h-3.5'}
          />
          <span
            className={`font-serif italic font-semibold text-white leading-tight truncate max-w-[175px] sm:max-w-[230px] ${
              enlarged ? 'text-[10.5px] sm:text-[13px]' : 'text-[8.5px] sm:text-[10px]'
            }`}
          >
            {cleanSigner}
          </span>
        </div>
      ) : (
        <span
          className={`italic text-white/70 leading-tight pb-1 whitespace-nowrap ${
            enlarged ? 'text-[9.5px] sm:text-[11px]' : 'text-[8px] sm:text-[9px]'
          }`}
        >
          Aguardando assinatura
        </span>
      )}
      <div className="w-full min-w-[122px] sm:min-w-[148px] border-t border-[#C9A227]/75 pt-0.5">
        <span
          className={`font-bold uppercase tracking-[0.1em] text-[#E6C56A] whitespace-nowrap block ${
            enlarged ? 'text-[7.5px] sm:text-[9px]' : 'text-[6.5px] sm:text-[7.5px]'
          }`}
        >
          PRESIDENTE DA ORDEM
        </span>
      </div>
    </div>
  );
}

/**
 * QR Code branco real gerado em SVG a partir do registro da Ordem.
 */
function BarWhiteQrCode({
  value,
  className = 'w-12 h-12',
}: {
  value: string;
  className?: string;
}) {
  const qrData = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      const size = qr.modules.size;
      const rects: string[] = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (qr.modules.get(r, c)) {
            rects.push(`M${c},${r}h1v1h-1z`);
          }
        }
      }
      return { size, path: rects.join('') };
    } catch {
      return null;
    }
  }, [value]);

  if (!qrData) return null;

  return (
    <div
      className={`${className} rounded-[4px] bg-white/10 p-[3px] border border-white/25 flex items-center justify-center shrink-0`}
      title={`Verificação QR: ${value}`}
    >
      <svg
        viewBox={`0 0 ${qrData.size} ${qrData.size}`}
        className="w-full h-full"
        shapeRendering="crispEdges"
        aria-label={`QR Code de verificação ${value}`}
      >
        <path d={qrData.path} fill="#FFFFFF" />
      </svg>
    </div>
  );
}

function getBarStatusVisual(barStatus?: CitizenBarStatus) {
  const statusKind =
    barStatus?.status === 'suspended' || barStatus?.status === 'revoked'
      ? barStatus.status
      : 'active';

  if (statusKind === 'revoked') {
    return {
      kind: 'revoked' as const,
      label: 'Cassado',
      dotColor: '#EF4444',
      textColor: '#FDA4AF',
      detail: 'Cassado pelo Tribunal de Ética',
    };
  }
  if (statusKind === 'suspended') {
    return {
      kind: 'suspended' as const,
      label: 'Suspenso',
      dotColor: '#F59E0B',
      textColor: '#FCD34D',
      detail: barStatus?.suspendedUntilAt
        ? `Suspenso até ${new Date(barStatus.suspendedUntilAt).toLocaleDateString('pt-BR')}`
        : 'Suspenso pelo Tribunal de Ética',
    };
  }
  return {
    kind: 'active' as const,
    label: 'Ativo / Habilitado',
    dotColor: '#10B981',
    textColor: '#6EE7B7',
    detail: 'Regular e plenamente habilitado perante as Cortes do Reino Unido',
  };
}

/**
 * Superfície visual fiel da Carteira da Ordem dos Advogados (Frente ou Verso).
 */
export function BarLicenseCardFace({
  citizen,
  registeredLawyers,
  sequenceIndex,
  barStatus,
  barExams,
  notaryDocs,
  side = 'front',
  enlarged = false,
}: {
  citizen: Citizen;
  registeredLawyers?: Citizen[];
  sequenceIndex?: number;
  barStatus?: CitizenBarStatus;
  barExams?: BarExam[];
  notaryDocs?: NotaryDocument[];
  side?: 'front' | 'back';
  enlarged?: boolean;
}) {
  const regCode = barStatus?.regCode || getBarRegCode(citizen);
  const nation = getNation(citizen.nation);
  const officialName = resolveOfficialCitizenName(citizen, notaryDocs);
  const displayNameUpper = officialName.fullDisplay.toUpperCase();
  const issueTimestamp = getBarIssueTimestamp(citizen, barExams);
  const issueDate = new Date(issueTimestamp).toLocaleDateString('pt-BR');
  const seqNumber = getBarSequenceNumber(citizen, registeredLawyers, sequenceIndex);
  const mrzCode = buildBarMrzCode(citizen, regCode, notaryDocs, seqNumber);
  const qrPayload = `${regCode}|${displayNameUpper}|${mrzCode}`;
  const livePhotoUrl = getCitizenLivePhotoUrl(citizen);
  const statusVisual = getBarStatusVisual(barStatus);
  const birthInfo = getPassportBirthDateFromCertificate(citizen, notaryDocs);

  const initials = officialName.fullDisplay
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[14px] text-white select-none shadow-[0_14px_34px_rgba(6,13,34,0.55)] ${
        enlarged ? 'sm:aspect-[1.586/1] min-h-[268px]' : 'min-h-[222px] sm:aspect-[1.586/1]'
      }`}
      style={{
        background:
          'linear-gradient(106deg, #0E2A5C 0%, #152B5C 38%, #3C1739 74%, #5C1124 100%)',
        border: '1.5px solid #C9A227',
      }}
    >
      {/* Marca d'água central limpa e simétrica: Coroa Britânica + Balança */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <BarCenterWatermarkSvg
          className={enlarged ? 'w-40 h-40 sm:w-44 sm:h-44 opacity-10' : 'w-28 h-28 sm:w-32 sm:h-32 opacity-10'}
        />
      </div>

      {/* Borda interna fina dourada */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[6px] rounded-[9px]"
        style={{ border: '1px solid #C9A227' }}
      />

      {side === 'front' ? (
        <div
          className={`relative z-10 h-full flex flex-col justify-between ${
            enlarged
              ? 'px-5 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-3.5'
              : 'px-3.5 pt-3 pb-2.5 sm:px-4 sm:pt-3.5 sm:pb-2.5'
          }`}
        >
          {/* Cabeçalho com emblema dourado da balança + coroa */}
          <div className="flex items-center gap-2.5 border-b border-[#C9A227]/55 pb-2">
            <BarScalesCrownEmblem
              className={enlarged ? 'w-11 h-11 sm:w-12 sm:h-12 shrink-0' : 'w-8 h-8 sm:w-9 sm:h-9 shrink-0'}
            />
            <div className="min-w-0 leading-tight">
              <div
                className={`font-bold uppercase tracking-[0.08em] text-white ${
                  enlarged ? 'text-[12px] sm:text-[15.5px]' : 'text-[10px] sm:text-[12px]'
                }`}
                style={{ fontFamily: "'Fraunces', Georgia, serif" }}
              >
                ORDEM DOS ADVOGADOS DO REINO UNIDO
              </div>
              <div
                className={`font-semibold uppercase tracking-[0.14em] text-[#E6C56A] mt-0.5 ${
                  enlarged ? 'text-[9px] sm:text-[11px]' : 'text-[7.5px] sm:text-[9px]'
                }`}
              >
                CARTEIRA DE IDENTIDADE PROFISSIONAL
              </div>
            </div>
          </div>

          {/* Corpo: Foto compacta 3x4 + selo logo abaixo à esquerda | Nome + grade 2x2 + assinatura + QR à direita */}
          <div
            className={`flex-1 flex items-stretch ${
              enlarged ? 'gap-4 sm:gap-5 pt-3 sm:pt-3.5 pb-1.5' : 'gap-3 pt-2.5 pb-1'
            }`}
          >
            {/* Coluna esquerda: Foto compacta (w-16 h-20) + selo circular dourado logo abaixo */}
            <div className="flex flex-col items-center justify-start gap-2 shrink-0">
              <div
                className={`relative rounded-[6px] overflow-hidden bg-[#0A1E44] shrink-0 shadow-[0_6px_14px_rgba(0,0,0,0.45)] ${
                  enlarged ? 'w-20 h-[104px] sm:w-24 sm:h-32' : 'w-16 h-20'
                }`}
                style={{ border: '1.5px solid #C9A227' }}
              >
                {livePhotoUrl ? (
                  <img
                    src={livePhotoUrl}
                    alt={`Foto de ${officialName.fullDisplay}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#173672] to-[#0B1E42] text-[#F5D77A] font-display font-bold text-lg sm:text-2xl">
                    {initials || 'UK'}
                  </div>
                )}
              </div>

              <BarGoldEmbossedSealSvg
                className={enlarged ? 'w-11 h-11 sm:w-12 sm:h-12' : 'w-9 h-9 sm:w-10 sm:h-10'}
              />
            </div>

            {/* Coluna direita */}
            <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
              <div className="space-y-2">
                {/* Nome em destaque com espaçamento abaixo da linha dourada */}
                <div className="min-w-0">
                  <div
                    className={`font-extrabold uppercase tracking-[0.04em] text-white leading-[1.12] break-words ${
                      enlarged ? 'text-[15px] sm:text-[20px]' : 'text-[12.5px] sm:text-[15px]'
                    }`}
                  >
                    {displayNameUpper}
                  </div>
                </div>

                {/* Grade 2x2 alinhada com folga à esquerda do QR Code */}
                <div
                  className={`grid grid-cols-2 ${
                    enlarged
                      ? 'gap-x-5 gap-y-2.5 pr-12 sm:pr-16'
                      : 'gap-x-3 sm:gap-x-5 gap-y-1.5 pr-8 sm:pr-14'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`font-bold uppercase tracking-[0.07em] text-[#E6C56A] ${
                        enlarged ? 'text-[8.5px] sm:text-[10px]' : 'text-[7px] sm:text-[8px]'
                      }`}
                    >
                      REGISTRO:
                    </div>
                    <div
                      className={`font-mono-num font-semibold text-white truncate mt-0.5 ${
                        enlarged ? 'text-[10.5px] sm:text-[13px]' : 'text-[8.5px] sm:text-[10.5px]'
                      }`}
                    >
                      {regCode}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div
                      className={`font-bold uppercase tracking-[0.07em] text-[#E6C56A] ${
                        enlarged ? 'text-[8.5px] sm:text-[10px]' : 'text-[7px] sm:text-[8px]'
                      }`}
                    >
                      EMISSÃO:
                    </div>
                    <div
                      className={`font-mono-num font-semibold text-white truncate mt-0.5 ${
                        enlarged ? 'text-[10.5px] sm:text-[13px]' : 'text-[8.5px] sm:text-[10.5px]'
                      }`}
                    >
                      {issueDate}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div
                      className={`font-bold uppercase tracking-[0.07em] text-[#E6C56A] ${
                        enlarged ? 'text-[8.5px] sm:text-[10px]' : 'text-[7px] sm:text-[8px]'
                      }`}
                    >
                      JURISDIÇÃO:
                    </div>
                    <div
                      className={`font-semibold text-white truncate mt-0.5 ${
                        enlarged ? 'text-[10.5px] sm:text-[13px]' : 'text-[8.5px] sm:text-[10.5px]'
                      }`}
                    >
                      Reino Unido
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div
                      className={`font-bold uppercase tracking-[0.07em] text-[#E6C56A] ${
                        enlarged ? 'text-[8.5px] sm:text-[10px]' : 'text-[7px] sm:text-[8px]'
                      }`}
                    >
                      SITUAÇÃO:
                    </div>
                    <div
                      className={`font-bold flex items-center gap-1 mt-0.5 min-w-0 ${
                        enlarged ? 'text-[10px] sm:text-[12.5px]' : 'text-[8px] sm:text-[10px]'
                      }`}
                      style={{ color: statusVisual.textColor }}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-block shrink-0 rounded-full"
                        style={{
                          width: enlarged ? 7 : 5.5,
                          height: enlarged ? 7 : 5.5,
                          backgroundColor: statusVisual.dotColor,
                        }}
                      />
                      <span className="truncate">{statusVisual.label}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Assinatura real do Presidente da Ordem + QR Code branco */}
              <div className="flex items-end justify-between gap-3 pt-1">
                <BarPresidentSignatureSlot
                  signedByName={citizen.barLicenseSignedBy}
                  enlarged={enlarged}
                />

                <BarWhiteQrCode
                  value={qrPayload}
                  className={enlarged ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-10 h-10 sm:w-11 sm:h-11'}
                />
              </div>
            </div>
          </div>

          {/* Linha de código monoespaçada na base */}
          <div
            className={`font-mono-num uppercase tracking-[0.07em] text-white/90 text-center border-t border-[#C9A227]/45 pt-1.5 overflow-hidden text-ellipsis whitespace-nowrap ${
              enlarged ? 'text-[9px] sm:text-[11.5px]' : 'text-[7.5px] sm:text-[9px]'
            }`}
          >
            {mrzCode}
          </div>
        </div>
      ) : (
        /* VERSO DA CARTEIRA PROFISSIONAL */
        <div
          className={`relative z-10 h-full flex flex-col justify-between ${
            enlarged ? 'px-5 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-3.5 gap-2.5' : 'px-3.5 pt-3 pb-2.5 gap-2'
          }`}
        >
          {/* Cabeçalho do Verso */}
          <div className="flex items-center justify-between gap-2 border-b border-[#C9A227]/55 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <BarScalesCrownEmblem className={enlarged ? 'w-8 h-8 sm:w-9 sm:h-9 shrink-0' : 'w-7 h-7 shrink-0'} />
              <div className="min-w-0 leading-tight">
                <div
                  className={`font-bold uppercase tracking-[0.09em] text-white truncate ${
                    enlarged ? 'text-[11px] sm:text-[14px]' : 'text-[9.5px] sm:text-[11px]'
                  }`}
                  style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                >
                  ORDEM DOS ADVOGADOS DO REINO UNIDO
                </div>
                <div
                  className={`font-semibold uppercase tracking-[0.14em] text-[#E6C56A] ${
                    enlarged ? 'text-[8.5px] sm:text-[10px]' : 'text-[7.5px]'
                  }`}
                >
                  VERSO OFICIAL · DADOS &amp; PRERROGATIVAS LEGAIS
                </div>
              </div>
            </div>
            <span className="font-mono-num text-[9px] sm:text-[11px] font-bold text-[#F5D77A] shrink-0">
              {regCode}
            </span>
          </div>

          {/* Dados civis do verso */}
          <div className={`grid grid-cols-1 sm:grid-cols-3 ${enlarged ? 'gap-2.5' : 'gap-1.5'}`}>
            <div className="px-2.5 py-1.5 rounded-lg bg-white/6 border border-[#C9A227]/30">
              <div className="text-[7.5px] sm:text-[8.5px] font-bold uppercase tracking-wider text-[#E6C56A]">
                Data de Nascimento
              </div>
              <div className="font-mono-num font-semibold text-white text-[10.5px] sm:text-[12.5px] mt-0.5">
                {birthInfo?.label || 'Não registrada'}
              </div>
            </div>
            <div className="px-2.5 py-1.5 rounded-lg bg-white/6 border border-[#C9A227]/30">
              <div className="text-[7.5px] sm:text-[8.5px] font-bold uppercase tracking-wider text-[#E6C56A]">
                Nação de Origem
              </div>
              <div className="font-semibold text-white text-[10.5px] sm:text-[12.5px] mt-0.5 truncate">
                {nation.name}
              </div>
            </div>
            <div className="px-2.5 py-1.5 rounded-lg bg-white/6 border border-[#C9A227]/30">
              <div className="text-[7.5px] sm:text-[8.5px] font-bold uppercase tracking-wider text-[#E6C56A]">
                Data de Expedição
              </div>
              <div className="font-mono-num font-semibold text-white text-[10.5px] sm:text-[12.5px] mt-0.5">
                {issueDate}
              </div>
            </div>
          </div>

          {/* Prerrogativas legais */}
          <div className="px-3 py-2 rounded-lg bg-[#091833]/45 border border-white/15 space-y-1">
            <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#F2D378]">
              Prerrogativas Legais no Reino Unido
            </div>
            <p className="text-[9.5px] sm:text-[11px] text-white/90 leading-snug">
              Portador(a) de fé pública profissional para exercer a advocacia de defesa e acusação
              perante a Suprema Corte e todas as Cortes da Inglaterra, Escócia, País de Gales e
              Irlanda do Norte, impetrar pedidos de Habeas Corpus, representar constituintes com
              inviolabilidade do sigilo profissional e fundar escritórios de advocacia registrados.
            </p>
            <div
              className="text-[9px] sm:text-[10px] font-semibold pt-0.5 flex items-center gap-1.5"
              style={{ color: statusVisual.textColor }}
            >
              <span
                aria-hidden="true"
                className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: statusVisual.dotColor }}
              />
              <span>
                {statusVisual.detail}
                {barStatus?.reason && statusVisual.kind !== 'active' ? ` — ${barStatus.reason}` : ''}
              </span>
            </div>
          </div>

          {/* Assinatura real + QR */}
          <div className="flex items-end justify-between gap-2 pt-0.5">
            <BarPresidentSignatureSlot
              signedByName={citizen.barLicenseSignedBy}
              enlarged={enlarged}
            />
            <BarWhiteQrCode value={qrPayload} className={enlarged ? 'w-11 h-11 sm:w-14 sm:h-14' : 'w-9 h-9'} />
          </div>

          {/* Linha de código monoespaçada */}
          <div
            className={`font-mono-num uppercase tracking-[0.07em] text-white/90 text-center border-t border-[#C9A227]/45 pt-1.5 overflow-hidden text-ellipsis whitespace-nowrap ${
              enlarged ? 'text-[9px] sm:text-[11.5px]' : 'text-[7.5px] sm:text-[9px]'
            }`}
          >
            {mrzCode}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Modal em tela cheia para visualizar a Carteira da Ordem ampliada com alternância Frente / Verso.
 */
export function ExpandedBarLicenseModal({
  open,
  onClose,
  citizen,
  registeredLawyers,
  sequenceIndex,
  barStatus,
  barExams,
  notaryDocs,
  canSign = false,
  onSign,
  signing = false,
}: {
  open: boolean;
  onClose: () => void;
  citizen: Citizen | null;
  registeredLawyers?: Citizen[];
  sequenceIndex?: number;
  barStatus?: CitizenBarStatus;
  barExams?: BarExam[];
  notaryDocs?: NotaryDocument[];
  canSign?: boolean;
  onSign?: () => Promise<void> | void;
  signing?: boolean;
}) {
  const [side, setSide] = useState<'front' | 'back'>('front');

  useEffect(() => {
    if (open) setSide('front');
  }, [open, citizen?.userId]);

  if (!open || !citizen) return null;

  const canSignThisCard = Boolean(canSign && !citizen.barLicenseSignedBy && onSign);

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#0B1430]/88 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Carteira de Identidade Profissional da Ordem dos Advogados do Reino Unido"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[660px] my-auto rounded-2xl bg-[#172554] border border-[#C9A227]/55 shadow-[0_28px_80px_rgba(0,0,0,0.65)] p-4 sm:p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#C9A227]/30 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <BarScalesCrownEmblem className="w-6 h-6 shrink-0" />
            <span className="text-xs sm:text-sm font-bold uppercase tracking-[0.1em] text-[#F2D378] truncate">
              Carteira Profissional · Ordem dos Advogados
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar carteira"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Alternador Frente / Verso + Assinatura Presidencial */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#121F46] border border-[#C9A227]/35"
            role="tablist"
            aria-label="Lado da Carteira Profissional"
          >
            <button
              type="button"
              role="tab"
              aria-selected={side === 'front'}
              onClick={() => setSide('front')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                side === 'front'
                  ? 'bg-[#D4AF37] text-[#101B3D]'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              Frente
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={side === 'back'}
              onClick={() => setSide('back')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                side === 'back'
                  ? 'bg-[#D4AF37] text-[#101B3D]'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              Verso
            </button>
          </div>

          <div className="flex items-center gap-2">
            {canSignThisCard && (
              <button
                type="button"
                disabled={signing}
                onClick={() => {
                  void onSign?.();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] disabled:opacity-50 text-[#101B3D] text-xs font-bold transition-colors whitespace-nowrap shadow-sm"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>{signing ? 'Assinando...' : 'Assinar Carteira'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSide((prev) => (prev === 'front' ? 'back' : 'front'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-semibold text-[#F2D378] transition-colors whitespace-nowrap"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Virar carteira</span>
            </button>
          </div>
        </div>

        {/* Carteira Ampliada */}
        <BarLicenseCardFace
          citizen={citizen}
          registeredLawyers={registeredLawyers}
          sequenceIndex={sequenceIndex}
          barStatus={barStatus}
          barExams={barExams}
          notaryDocs={notaryDocs}
          side={side}
          enlarged
        />
      </div>
    </div>
  );
}

/**
 * Credencial visual oficial da Ordem dos Advogados do Reino Unido.
 * Clicar abre o modal em tela cheia permitindo alternar entre Frente e Verso.
 */
export function BarLicenseCard({
  citizen,
  registeredLawyers,
  sequenceIndex,
  barStatus,
  barExams,
  notaryDocs,
  disableModal = false,
  side = 'front',
  className = '',
  canSign = false,
  onSign,
  signing = false,
  showInlineSignButton = true,
}: BarLicenseCardProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const canSignThisCard = Boolean(canSign && !citizen.barLicenseSignedBy && onSign);

  return (
    <>
      <div className="space-y-2">
        <div
          role={disableModal ? undefined : 'button'}
          tabIndex={disableModal ? undefined : 0}
          onClick={disableModal ? undefined : () => setModalOpen(true)}
          onKeyDown={
            disableModal
              ? undefined
              : (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setModalOpen(true);
                  }
                }
          }
          title={disableModal ? undefined : 'Toque para ampliar (Frente e Verso)'}
          className={`w-full ${
            disableModal
              ? ''
              : 'cursor-pointer transition-transform duration-150 hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-[14px]'
          } ${className}`}
        >
          <BarLicenseCardFace
            citizen={citizen}
            registeredLawyers={registeredLawyers}
            sequenceIndex={sequenceIndex}
            barStatus={barStatus}
            barExams={barExams}
            notaryDocs={notaryDocs}
            side={side}
          />
        </div>

        {showInlineSignButton && canSignThisCard && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={signing}
              onClick={() => {
                void onSign?.();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] disabled:opacity-50 text-[#101B3D] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>{signing ? 'Assinando...' : 'Assinar Carteira'}</span>
            </button>
          </div>
        )}
      </div>

      {!disableModal && (
        <ExpandedBarLicenseModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          citizen={citizen}
          registeredLawyers={registeredLawyers}
          sequenceIndex={sequenceIndex}
          barStatus={barStatus}
          barExams={barExams}
          notaryDocs={notaryDocs}
          canSign={canSign}
          onSign={onSign}
          signing={signing}
        />
      )}
    </>
  );
}
