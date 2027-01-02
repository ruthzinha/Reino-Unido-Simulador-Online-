import React from 'react';
import { Crown, FileCheck2, X } from 'lucide-react';
import type { Citizen, NotaryDocument } from '../types/game';
import {
  buildPassportMrzLines,
  formatMonarchRoyalSignature,
  formatPassportDateBr,
  getCitizenLivePhotoUrl,
  getPassportBirthDateFromCertificate,
  getPassportBirthplaceLabel,
  getPassportCountryCode,
  getPassportNationalityLabel,
  getPassportNumber,
  getPassportSexCode,
  getPassportSignatureName,
  splitPassportNames,
} from '../utils/passport';
import { RoyalCoatOfArmsSvg } from './UkSymbols';

interface BritishPassportModalProps {
  open: boolean;
  onClose: () => void;
  citizen: Citizen | null;
  doc: NotaryDocument | null;
  notaryDocs?: NotaryDocument[];
  monarchName?: string | null;
  canSign?: boolean;
  signing?: boolean;
  onSign?: (docId: string) => void;
}

/**
 * Ícone retangular dourado do chip biométrico (padrão ePassport).
 */
function BiometricChipIcon({ className = 'w-7 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 22" className={className} fill="none" aria-hidden="true">
      <rect x="0.75" y="0.75" width="34.5" height="20.5" rx="2.5" stroke="#DFC068" strokeWidth="1.6" fill="rgba(223,192,104,0.12)" />
      <line x1="0.75" y1="11" x2="11.5" y2="11" stroke="#DFC068" strokeWidth="1.5" />
      <line x1="24.5" y1="11" x2="35.25" y2="11" stroke="#DFC068" strokeWidth="1.5" />
      <circle cx="18" cy="11" r="5.5" fill="#DFC068" stroke="#0D1B2A" strokeWidth="0.9" />
    </svg>
  );
}

export function BritishPassportModal({
  open,
  onClose,
  citizen,
  doc,
  notaryDocs,
  monarchName,
  canSign = false,
  signing = false,
  onSign,
}: BritishPassportModalProps) {
  if (!open || !citizen) return null;

  const countryCode = getPassportCountryCode(citizen.nation);
  const passportNumber = getPassportNumber(doc, citizen, notaryDocs);
  const { surname, givenNames, fullName } = splitPassportNames(citizen, notaryDocs);
  const nationality = getPassportNationalityLabel(citizen.gender);
  const sexCode = getPassportSexCode(citizen.gender);
  const birthDateInfo = getPassportBirthDateFromCertificate(citizen, notaryDocs);
  const birthplace = getPassportBirthplaceLabel(citizen);

  const issuedAtMs = doc?.createdAt || Date.now();
  const expiryDate = new Date(issuedAtMs);
  expiryDate.setFullYear(expiryDate.getFullYear() + 10);
  const issuedStr = formatPassportDateBr(issuedAtMs);
  const expiryStr = formatPassportDateBr(expiryDate.getTime());

  const isSigned = doc?.signatureStatus === 'signed';
  const monarchSignatureText = isSigned
    ? formatMonarchRoyalSignature(doc?.royalSignedBy || monarchName)
    : '';
  const [mrzLine1, mrzLine2] = buildPassportMrzLines(citizen, doc, birthDateInfo, notaryDocs);

  const photoUrl = getCitizenLivePhotoUrl(citizen);
  const fallbackInitials = fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  const signatureDisplayName = getPassportSignatureName(citizen, notaryDocs);
  const holderSigSizeClass =
    signatureDisplayName.length > 22
      ? 'text-[12px] sm:text-[13px]'
      : 'text-[14px] sm:text-[16px]';

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#122354]/85 backdrop-blur-sm p-2.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Documento Oficial • Passaporte Britânico"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[540px] my-auto rounded-2xl overflow-hidden border border-[#d4af37]/55 bg-[#182C61]/85 shadow-[0_24px_70px_rgba(16,27,61,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#182C61]/85 border-b border-[#d4af37]/40">
          <div className="flex items-center gap-2 min-w-0">
            <Crown className="w-4 h-4 text-[#E6C466] fill-[#E6C466]/30 shrink-0" />
            <span className="text-xs sm:text-sm font-bold tracking-[0.12em] uppercase text-[#F5E6B8] truncate">
              DOCUMENTO OFICIAL • PASSAPORTE
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar passaporte"
            className="w-7 h-7 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo com capa azul-marinho + página de dados biométricos */}
        <div className="p-3 sm:p-4 space-y-3 bg-[#122354]">
          {/* BLOCO SUPERIOR: CAPA AZUL-MARINHO */}
          <div
            className="relative rounded-xl p-2 border border-[#223A58]/70 shadow-inner"
            style={{
              backgroundColor: '#0D1B2A',
              boxShadow:
                '0 14px 30px rgba(0,0,0,0.55), inset 0 1px 6px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08)',
              backgroundImage:
                'radial-gradient(ellipse at 30% 15%, rgba(44,76,120,0.38), transparent 62%), radial-gradient(ellipse at 75% 85%, rgba(8,18,32,0.85), transparent 65%), repeating-radial-gradient(circle at 0 0, rgba(255,255,255,0.015) 0, rgba(255,255,255,0.015) 1px, transparent 1px, transparent 3px)',
            }}
          >
            {/* Borda interna pontilhada simulando costura */}
            <div className="rounded-lg border border-dashed border-[#2B4666]/85 shadow-inner px-4 py-5 sm:py-6 flex flex-col items-center text-center gap-3.5 sm:gap-4">
              <h2
                className="text-base sm:text-xl font-bold uppercase tracking-[0.14em]"
                style={{
                  fontFamily: "'Fraunces', Georgia, serif",
                  color: '#C8A962',
                  textShadow: '0 1px 1px rgba(0,0,0,0.65)',
                }}
              >
                PASSAPORTE BRITÂNICO
              </h2>

              <div className="my-0.5 flex items-center justify-center">
                <RoyalCoatOfArmsSvg
                  variant="gold"
                  className="w-28 h-28 sm:w-36 sm:h-36"
                  style={{
                    filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.6))',
                  }}
                />
              </div>

              <div className="space-y-2.5 flex flex-col items-center">
                <p
                  className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] leading-snug max-w-[290px]"
                  style={{
                    fontFamily: "'Fraunces', Georgia, serif",
                    color: '#C8A962',
                    textShadow: '0 1px 1px rgba(0,0,0,0.7)',
                  }}
                >
                  REINO UNIDO DA GRÃ-BRETANHA
                  <br />
                  E IRLANDA DO NORTE
                </p>
                <BiometricChipIcon className="w-8 h-5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]" />
              </div>
            </div>
          </div>

          {/* BLOCO INFERIOR: PÁGINA DE DADOS BIOMÉTRICOS (GUILHOCHÊ AZUL-ACINZENTADO) */}
          <div
            className="relative rounded-xl overflow-hidden border border-[#A8BAC5] shadow-inner text-[#0E1E33]"
            style={{
              background: 'linear-gradient(155deg, #DCE4E8 0%, #D5DFE4 52%, #CFD9DF 100%)',
              boxShadow:
                '0 12px 26px rgba(0,0,0,0.48), inset 0 2px 10px rgba(14,30,51,0.14), inset 0 0 0 1px rgba(255,255,255,0.45)',
            }}
          >
            {/* Padrão de ondas finas de segurança (Guilhochê) em #B6C5CE */}
            <svg
              className="pointer-events-none absolute inset-0 w-full h-full"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <pattern
                  id="passport-guilloche-waves"
                  width="72"
                  height="28"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M0 14 Q18 2 36 14 T72 14"
                    fill="none"
                    stroke="#B6C5CE"
                    strokeWidth="0.7"
                    opacity="0.75"
                  />
                  <path
                    d="M0 14 Q18 26 36 14 T72 14"
                    fill="none"
                    stroke="#B6C5CE"
                    strokeWidth="0.7"
                    opacity="0.75"
                  />
                  <path
                    d="M0 0 Q18 12 36 0 T72 0 M0 28 Q18 16 36 28 T72 28"
                    fill="none"
                    stroke="#B6C5CE"
                    strokeWidth="0.45"
                    opacity="0.55"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#passport-guilloche-waves)" />
            </svg>

            {/* Marca d'água / carimbo de segurança do Brasão Real inteiro dentro da página (azul-acinzentado #7C96A8) */}
            <div
              className="pointer-events-none absolute right-5 sm:right-7 top-[56%] -translate-y-1/2 flex items-center justify-center"
              style={{ opacity: 0.32 }}
              aria-hidden="true"
            >
              <RoyalCoatOfArmsSvg
                variant="watermark"
                className="w-36 h-36 sm:w-40 sm:h-40"
              />
            </div>

            {/* Topo da Página de Dados em uma única linha horizontal */}
            <div className="relative z-10 flex flex-nowrap items-start justify-between gap-2 px-3 sm:px-4 pt-3 pb-2 border-b border-[#0E1E33]/12">
              <div className="flex items-center shrink-0">
                <span className="text-[13px] sm:text-[17px] font-extrabold tracking-[0.06em] text-[#0D213B] leading-none whitespace-nowrap">
                  PASSAPORTE
                </span>
              </div>
              <div className="leading-tight shrink-0">
                <div className="text-[7.5px] sm:text-[8.5px] font-semibold text-[#475E75] whitespace-nowrap">
                  Tipo:
                </div>
                <div className="text-[10px] sm:text-[11px] font-bold text-[#0D213B] whitespace-nowrap">
                  P
                </div>
              </div>
              <div className="leading-tight shrink-0">
                <div className="text-[7.5px] sm:text-[8.5px] font-semibold text-[#475E75] whitespace-nowrap">
                  País:
                </div>
                <div className="text-[10px] sm:text-[11px] font-bold text-[#0D213B] whitespace-nowrap">
                  {countryCode}
                </div>
              </div>
              <div className="leading-tight text-right shrink-0">
                <div className="text-[7.5px] sm:text-[8.5px] font-semibold text-[#475E75] whitespace-nowrap">
                  Nº Passaporte:
                </div>
                <div className="text-[9px] sm:text-[10.5px] font-bold font-mono-num text-[#0D213B] whitespace-nowrap">
                  {passportNumber}
                </div>
              </div>
            </div>

            {/* Corpo em 2 Colunas: Foto à Esquerda + Dados à Direita */}
            <div className="relative z-10 grid grid-cols-12 gap-3 px-3.5 sm:px-4 py-3">
              {/* Coluna Foto Oficial */}
              <div className="col-span-4 flex flex-col justify-start">
                <div className="relative bg-white p-1 rounded shadow-sm border border-[#A5B7C2]">
                  {photoUrl ? (
                    <img
                      key={photoUrl}
                      src={photoUrl}
                      alt={fullName}
                      className="w-full aspect-[3/4] object-cover object-top rounded-[2px] bg-slate-200"
                    />
                  ) : (
                    <div className="w-full aspect-[3/4] rounded-[2px] bg-gradient-to-br from-[#1B3152] to-[#0D1B2A] flex items-center justify-center text-[#C8A962] font-display text-2xl font-bold">
                      {fallbackInitials || 'UK'}
                    </div>
                  )}

                  {/* Selo holográfico circular translúcido sobreposto ao canto inferior direito da foto */}
                  <div
                    className="pointer-events-none absolute -right-3 -bottom-3 w-11 h-11 rounded-full border border-[#7CAFC8]/85 flex items-center justify-center shadow-[0_2px_6px_rgba(14,30,51,0.18)] backdrop-blur-[1px]"
                    style={{
                      background:
                        'conic-gradient(from 25deg, rgba(120,175,210,0.35), rgba(255,255,255,0.28), rgba(168,196,220,0.32), rgba(200,169,98,0.18), rgba(120,175,210,0.35))',
                    }}
                    aria-hidden="true"
                  >
                    <div className="w-[36px] h-[36px] rounded-full border border-white/75 flex items-center justify-center">
                      <RoyalCoatOfArmsSvg
                        variant="watermark"
                        className="w-6 h-6 opacity-75"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Coluna Dados Biométricos */}
              <div className="col-span-8 grid grid-cols-2 gap-x-2.5 gap-y-1.5 text-left">
                <div className="col-span-2 leading-tight">
                  <div className="text-[8.5px] font-semibold text-[#475E75]">Sobrenome</div>
                  <div className="text-[11.5px] sm:text-xs font-extrabold uppercase tracking-wide text-[#0D213B] truncate">
                    {surname}
                  </div>
                </div>

                <div className="col-span-2 leading-tight">
                  <div className="text-[8.5px] font-semibold text-[#475E75]">Nome</div>
                  <div className="text-[11.5px] sm:text-xs font-extrabold uppercase tracking-wide text-[#0D213B] truncate">
                    {givenNames}
                  </div>
                </div>

                <div className="col-span-2 leading-tight">
                  <div className="text-[8.5px] font-semibold text-[#475E75]">Nacionalidade</div>
                  <div className="text-[10.5px] sm:text-[11px] font-extrabold uppercase text-[#0D213B]">
                    {nationality}
                  </div>
                </div>

                <div className="leading-tight">
                  <div className="text-[8.5px] font-semibold text-[#475E75]">Data de Nascimento</div>
                  <div
                    className={`text-[10.5px] sm:text-[11px] truncate ${
                      birthDateInfo
                        ? 'font-extrabold text-[#0D213B]'
                        : 'font-semibold italic text-[#64748B]'
                    }`}
                  >
                    {birthDateInfo ? birthDateInfo.label : 'Não registrada'}
                  </div>
                </div>
                <div className="leading-tight">
                  <div className="text-[8.5px] font-semibold text-[#475E75]">Sexo</div>
                  <div className="text-[10.5px] sm:text-[11px] font-extrabold uppercase text-[#0D213B]">
                    {sexCode}
                  </div>
                </div>

                <div className="col-span-2 leading-tight">
                  <div className="text-[8.5px] font-semibold text-[#475E75]">Naturalidade / Região</div>
                  <div className="text-[10.5px] sm:text-[11px] font-extrabold uppercase text-[#0D213B] truncate">
                    {birthplace}
                  </div>
                </div>

                <div className="leading-tight">
                  <div className="text-[8.5px] font-semibold text-[#475E75]">Data de Emissão</div>
                  <div className="text-[10.5px] sm:text-[11px] font-extrabold font-mono-num text-[#0D213B]">
                    {issuedStr}
                  </div>
                </div>
                <div className="leading-tight">
                  <div className="text-[8.5px] font-semibold text-[#475E75]">Validade</div>
                  <div className="text-[10.5px] sm:text-[11px] font-extrabold font-mono-num text-[#0D213B]">
                    {expiryStr}
                  </div>
                </div>

                <div className="col-span-2 leading-tight">
                  <div className="text-[8.5px] font-semibold text-[#475E75]">Autoridade</div>
                  <div className="text-[10.5px] sm:text-[11px] font-extrabold uppercase tracking-wide text-[#0D213B]">
                    CHANCELARIA DA COROA
                  </div>
                </div>

                {/* Assinatura da Monarca e Assinatura do Titular — alinhadas na horizontal sem cortar o nome */}
                <div className="col-span-2 grid grid-cols-2 gap-3 pt-1.5 mt-0.5 border-t border-[#0D213B]/15 items-end">
                  <div className="min-w-0 flex flex-col justify-end">
                    <div className="text-[8px] font-semibold text-[#475E75] mb-1 whitespace-nowrap">
                      Assinatura da Monarca
                    </div>
                    <div className="h-6 flex items-center gap-1.5">
                      {isSigned ? (
                        <>
                          <span
                            className="text-[17px] sm:text-[19px] font-bold text-[#0F213B] leading-none whitespace-nowrap"
                            style={{ fontFamily: "'Dancing Script', cursive" }}
                          >
                            {monarchSignatureText}
                          </span>
                          <span
                            className="w-7 h-7 rounded-full border border-[#C8A962] bg-gradient-to-br from-[#EFE3BF] via-[#E2CFA0] to-[#C8A962]/50 flex items-center justify-center shrink-0 shadow-[inset_0_1px_2px_rgba(255,255,255,0.6),0_1px_2px_rgba(14,30,51,0.18)]"
                            title={doc?.royalSealCode || 'Selo Oficial da Coroa Real'}
                          >
                            <span className="w-[22px] h-[22px] rounded-full border border-[#9E8040]/80 flex items-center justify-center">
                              <Crown className="w-3 h-3 text-[#7D6124] fill-[#C8A962]/65" />
                            </span>
                          </span>
                        </>
                      ) : (
                        <span className="text-[9px] italic text-amber-800/90 font-semibold leading-none whitespace-nowrap">
                          Aguardando chancela
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 flex flex-col justify-end">
                    <div className="text-[8px] font-semibold text-[#475E75] mb-1 whitespace-nowrap">
                      Assinatura do Titular
                    </div>
                    <div className="min-h-6 flex items-center w-full overflow-hidden">
                      <span
                        className={`${holderSigSizeClass} font-bold text-[#0F213B] leading-tight break-words max-w-full`}
                        style={{ fontFamily: "'Dancing Script', cursive" }}
                      >
                        {signatureDisplayName}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Zona MRZ em branco puro para contraste oficial */}
            <div className="relative z-10 bg-[#FFFFFF] border-t border-[#BCC9D1] px-3 sm:px-4 py-2 font-mono text-[10px] sm:text-[11px] font-semibold tracking-[0.06em] text-[#0B1220] leading-snug overflow-x-auto">
              <div className="whitespace-nowrap">{mrzLine1}</div>
              <div className="whitespace-nowrap">{mrzLine2}</div>
            </div>
          </div>

          {/* Botão de Chancela Real (apenas Monarca quando pendente) */}
          {canSign && !isSigned && doc?.id && onSign && (
            <button
              type="button"
              disabled={signing}
              onClick={() => onSign(doc.id)}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#C8A13E] via-[#E5C66D] to-[#C8A13E] hover:brightness-105 text-[#091426] text-xs font-extrabold flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-60"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>{signing ? 'Chancelando Passaporte...' : 'Assinar e Chancelar Passaporte'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
