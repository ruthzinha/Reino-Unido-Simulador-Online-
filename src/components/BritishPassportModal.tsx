import React from 'react';
import { Crown, FileCheck2, X } from 'lucide-react';
import type { Citizen, NotaryDocument } from '../types/game';
import {
  buildPassportMrzLines,
  formatMonarchRoyalSignature,
  formatPassportDateBr,
  getPassportBirthDateFromCertificate,
  getPassportBirthplaceLabel,
  getPassportCountryCode,
  getPassportNationalityLabel,
  getPassportNumber,
  getPassportSexCode,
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
  const passportNumber = getPassportNumber(doc, citizen);
  const { surname, givenNames, fullName } = splitPassportNames(citizen);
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
  const [mrzLine1, mrzLine2] = buildPassportMrzLines(citizen, doc, birthDateInfo);

  const photoUrl = citizen.avatarUrl?.trim() || '';
  const fallbackInitials = fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  // Escala automática da assinatura do titular para exibir o nome completo sem corte (...)
  const holderSigSizeClass =
    fullName.length > 28
      ? 'text-[10.5px] sm:text-[12px]'
      : fullName.length > 22
      ? 'text-[12px] sm:text-[13.5px]'
      : fullName.length > 16
      ? 'text-[13.5px] sm:text-[15px]'
      : 'text-base sm:text-[17px]';

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/85 backdrop-blur-sm p-2.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Documento Oficial • Passaporte Britânico"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[540px] my-auto rounded-2xl overflow-hidden border border-[#d4af37]/55 bg-[#091426] shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#0B172B] border-b border-[#d4af37]/40">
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
        <div className="p-3 sm:p-4 space-y-3 bg-[#0A1628]">
          {/* BLOCO SUPERIOR: CAPA AZUL-MARINHO */}
          <div
            className="relative rounded-xl p-2 shadow-[0_14px_30px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)]"
            style={{
              backgroundColor: '#0D1B2A',
              backgroundImage:
                'radial-gradient(ellipse at 30% 15%, rgba(44,76,120,0.38), transparent 62%), radial-gradient(ellipse at 75% 85%, rgba(8,18,32,0.85), transparent 65%), repeating-radial-gradient(circle at 0 0, rgba(255,255,255,0.015) 0, rgba(255,255,255,0.015) 1px, transparent 1px, transparent 3px)',
            }}
          >
            {/* Borda interna pontilhada simulando costura */}
            <div className="rounded-lg border border-dashed border-[#2B4666]/80 px-4 py-5 sm:py-6 flex flex-col items-center text-center gap-3.5 sm:gap-4">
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

          {/* BLOCO INFERIOR: PÁGINA DE DADOS BIOMÉTRICOS */}
          <div
            className="relative rounded-xl overflow-hidden border border-[#B9C8D4] shadow-[0_10px_24px_rgba(0,0,0,0.45)] text-[#0E1E33]"
            style={{
              backgroundColor: '#E6ECEF',
              backgroundImage:
                'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.65), transparent 55%), repeating-linear-gradient(125deg, rgba(22,55,95,0.035) 0px, rgba(22,55,95,0.035) 1px, transparent 1px, transparent 9px), repeating-linear-gradient(-125deg, rgba(22,55,95,0.025) 0px, rgba(22,55,95,0.025) 1px, transparent 1px, transparent 11px)',
            }}
          >
            {/* Marca d'água / carimbo de segurança do Brasão Real à direita (azul-acinzentado #7C96A8) */}
            <div
              className="pointer-events-none absolute -right-4 sm:right-0 top-[56%] -translate-y-1/2 flex items-center justify-end"
              style={{ opacity: 0.32 }}
              aria-hidden="true"
            >
              <RoyalCoatOfArmsSvg
                variant="watermark"
                className="w-44 h-44 sm:w-52 sm:h-52"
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
                <div className="relative bg-white p-1 rounded shadow-sm border border-[#B0BEC9]">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={fullName}
                      className="w-full aspect-[3/4] object-cover object-top rounded-[2px] bg-slate-200"
                    />
                  ) : (
                    <div className="w-full aspect-[3/4] rounded-[2px] bg-gradient-to-br from-[#1B3152] to-[#0D1B2A] flex items-center justify-center text-[#C8A962] font-display text-2xl font-bold">
                      {fallbackInitials || 'UK'}
                    </div>
                  )}

                  {/* Selo holográfico circular sutil e translúcido (anel duplo fino azul/prata) */}
                  <div
                    className="pointer-events-none absolute right-1 bottom-1 w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-[#7C96A8] flex items-center justify-center"
                    style={{
                      opacity: 0.45,
                      background:
                        'radial-gradient(circle at 35% 35%, rgba(186,210,228,0.22), rgba(124,150,168,0.12) 60%, transparent 100%)',
                    }}
                    aria-hidden="true"
                  >
                    <div className="w-[30px] h-[30px] sm:w-[34px] sm:h-[34px] rounded-full border border-[#CBD5E1]/90 flex items-center justify-center">
                      <RoyalCoatOfArmsSvg
                        variant="watermark"
                        className="w-5 h-5 sm:w-6 sm:h-6 opacity-85"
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
                            className="w-6 h-6 rounded-full border border-[#C8A962] bg-[#FBF4DF]/80 flex flex-col items-center justify-center shrink-0"
                            title={doc?.royalSealCode || 'Selo Dourado da Coroa'}
                          >
                            <Crown className="w-2.5 h-2.5 text-[#A98A42] fill-[#C8A962]/30" />
                            <span className="text-[4px] font-extrabold uppercase tracking-tight text-[#8A6D2D] leading-none">
                              COROA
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
                    <div className="h-6 flex items-center overflow-visible">
                      <span
                        className={`${holderSigSizeClass} font-bold text-[#0F213B] leading-none whitespace-nowrap`}
                        style={{ fontFamily: "'Dancing Script', cursive" }}
                      >
                        {fullName}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Zona MRZ */}
            <div className="relative z-10 bg-white border-t border-[#CBD5E1] px-3 sm:px-4 py-2 font-mono text-[10px] sm:text-[11px] font-semibold tracking-[0.06em] text-[#0B1220] leading-snug overflow-x-auto">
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
