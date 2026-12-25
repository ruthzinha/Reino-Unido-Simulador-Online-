import React, { useMemo } from 'react';
import { ExternalLink, FileCheck2, FileText, PenLine, X } from 'lucide-react';
import type { Citizen, FictionalPerson, NotaryDocument, WorldState } from '../types/game';
import { buildBirthCertificateViewData } from '../utils/birthCertificate';
import { RoyalCoatOfArmsSvg } from './UkSymbols';

interface BirthCertificateModalProps {
  open: boolean;
  onClose: () => void;
  doc: NotaryDocument | null;
  citizens?: Citizen[];
  fictionalPeople?: FictionalPerson[];
  notaryDocs?: NotaryDocument[];
  world?: WorldState | null;
  monarchName?: string;
  canNotarySign?: boolean;
  onNotarySign?: (docId: string) => Promise<void> | void;
  notarySigning?: boolean;
  canRoyalSign?: boolean;
  onRoyalSign?: (docId: string) => Promise<void> | void;
  royalSigning?: boolean;
}

/**
 * Fundo guilhochê azul-celeste sutil e borda geométrica em vermelho-carmesim e azul-marinho,
 * fiel ao papel de segurança vertical da Certidão de Nascimento oficial.
 */
function SecurityGuillocheBackdrop() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.22]"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern
          id="birth-cert-guilloche"
          width="48"
          height="48"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 24 Q12 8 24 24 T48 24 M0 0 Q12 16 24 0 T48 0 M0 48 Q12 32 24 48 T48 48"
            fill="none"
            stroke="#5D8BB8"
            strokeWidth="0.65"
          />
          <path
            d="M24 0 Q8 12 24 24 T24 48 M0 24 Q16 36 0 48 M48 24 Q32 36 48 48"
            fill="none"
            stroke="#7BA3CA"
            strokeWidth="0.55"
          />
          <circle cx="24" cy="24" r="10" fill="none" stroke="#6E99C2" strokeWidth="0.45" />
          <circle cx="24" cy="24" r="4" fill="none" stroke="#6E99C2" strokeWidth="0.4" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#birth-cert-guilloche)" />
    </svg>
  );
}

/**
 * Padrão geométrico entrelaçado em vermelho-carmesim e azul-marinho para a moldura oficial.
 */
const GEOMETRIC_SECURITY_FRAME_STYLE: React.CSSProperties = {
  backgroundColor: '#EDF4FB',
  backgroundImage: `
    repeating-linear-gradient(45deg, rgba(155, 35, 53, 0.88) 0px, rgba(155, 35, 53, 0.88) 2px, transparent 2px, transparent 7px, rgba(20, 47, 99, 0.92) 7px, rgba(20, 47, 99, 0.92) 9px, transparent 9px, transparent 14px),
    repeating-linear-gradient(-45deg, rgba(20, 47, 99, 0.88) 0px, rgba(20, 47, 99, 0.88) 2px, transparent 2px, transparent 7px, rgba(155, 35, 53, 0.86) 7px, rgba(155, 35, 53, 0.86) 9px, transparent 9px, transparent 14px)
  `,
};

export function BirthCertificateModal({
  open,
  onClose,
  doc,
  citizens = [],
  fictionalPeople = [],
  notaryDocs = [],
  world,
  monarchName,
  canNotarySign = false,
  onNotarySign,
  notarySigning = false,
  canRoyalSign = false,
  onRoyalSign,
  royalSigning = false,
}: BirthCertificateModalProps) {
  const view = useMemo(() => {
    if (!doc) return null;
    return buildBirthCertificateViewData({
      doc,
      citizens,
      fictionalPeople,
      notaryDocs,
      world,
      monarchName,
    });
  }, [doc, citizens, fictionalPeople, notaryDocs, world, monarchName]);

  if (!open || !doc || !view) return null;

  const showNotarySignBtn = Boolean(canNotarySign && view.notaryPending && onNotarySign);
  const showRoyalSignBtn = Boolean(canRoyalSign && !view.monarchSigned && onRoyalSign);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A1530]/82 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Certidão de Nascimento Oficial do Reino Unido"
      onClick={onClose}
    >
      <div
        className="max-w-[740px] w-full max-h-[94vh] overflow-y-auto rounded-2xl bg-[#EEF5FC] text-[#0E234B] border-2 border-[#142F63] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra superior de controle */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 bg-[#0F234B] text-white border-b-2 border-[#C5A059] flex flex-wrap items-center justify-between gap-2 sticky top-0 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <FileCheck2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#E8C966] shrink-0" />
            <span className="font-display text-xs sm:text-sm font-bold tracking-wide truncate">
              Registro Civil · Certidão de Nascimento
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {showNotarySignBtn && (
              <button
                type="button"
                disabled={notarySigning}
                onClick={() => {
                  void onNotarySign?.(doc.id);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E8C966] disabled:opacity-50 text-[#0B1A3A] text-[11px] font-bold transition-colors"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>{notarySigning ? 'Assinando...' : 'Assinar e Liberar pelo Cartório'}</span>
              </button>
            )}
            {showRoyalSignBtn && (
              <button
                type="button"
                disabled={royalSigning}
                onClick={() => {
                  void onRoyalSign?.(doc.id);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold transition-colors"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>{royalSigning ? 'Chancelando...' : 'Assinar & Selo Real'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors"
              aria-label="Fechar certidão"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Papel de Segurança Vertical (A4) */}
        <div className="p-2 sm:p-4 bg-[#E6EFF8]">
          {/* Moldura Geométrica Carmesim e Azul-Marinho */}
          <div
            className="p-[9px] sm:p-[13px] shadow-md border border-[#142F63]"
            style={GEOMETRIC_SECURITY_FRAME_STYLE}
          >
            {/* Folha interna azul-celeste clara */}
            <div
              className="relative border-[1.5px] border-[#142F63] px-3 py-4 sm:px-6 sm:py-5 overflow-hidden"
              style={{
                background:
                  'radial-gradient(circle at 50% 38%, #F8FBFF 0%, #EEF5FC 62%, #E1ECF8 100%)',
              }}
            >
              {/* Fundo Guilhochê Azul-Celeste */}
              <SecurityGuillocheBackdrop />

              {/* Filete fino interno de segurança */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[5px] sm:inset-[7px] border border-[#183461]/45"
              />

              {/* Marca d'água central do Brasão Real atrás dos campos */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.14]"
              >
                <RoyalCoatOfArmsSvg
                  variant="watermark"
                  className="w-60 h-60 sm:w-80 sm:h-80"
                />
              </div>

              {/* Conteúdo Oficial */}
              <div className="relative z-10 flex flex-col gap-3 sm:gap-3.5">
                {/* Cabeçalho: Brasão Real + Textos Institucionais (SEM assinatura no topo) */}
                <div className="flex flex-col items-center text-center space-y-1 pt-0.5">
                  <RoyalCoatOfArmsSvg
                    variant="color"
                    className="w-18 h-18 sm:w-22 sm:h-22 drop-shadow-2xs mb-0.5"
                  />
                  <div className="text-[11px] sm:text-[13.5px] font-extrabold uppercase tracking-[0.06em] text-[#0E234B] leading-tight">
                    REINO UNIDO DA GRÃ-BRETANHA E IRLANDA DO NORTE
                  </div>
                  <div className="text-[10px] sm:text-[12px] font-semibold uppercase tracking-[0.06em] text-[#17325C] leading-tight">
                    REGISTRO CIVIL DE PESSOAS NATURAIS
                  </div>
                  <div className="text-[10px] sm:text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#17325C] leading-tight">
                    {view.districtHeader}
                  </div>
                  <h2
                    className="pt-1 text-xl sm:text-[26px] font-bold uppercase tracking-[0.04em] text-[#0E234B] leading-none"
                    style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                  >
                    CERTIDÃO DE NASCIMENTO
                  </h2>
                </div>

                {/* Grade de Campos Organizados */}
                <div className="space-y-2 text-[#0D2144]">
                  {/* NOME */}
                  <div className="border border-[#183461] bg-[#F6FAFF]/72 px-3 py-1.5 sm:px-3.5 sm:py-2">
                    <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.06em] text-[#1C3A6B]">
                      NOME
                    </div>
                    <div
                      className="text-center text-base sm:text-[21px] font-bold uppercase tracking-[0.03em] text-[#0B1E42] leading-snug break-words py-0.5"
                      style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                    >
                      {view.childFullNameUpper}
                    </div>
                  </div>

                  {/* MATRÍCULA / NÚMERO DE REGISTRO */}
                  <div className="border border-[#183461] bg-[#F6FAFF]/72 px-3 py-1.5 sm:px-3.5 sm:py-2">
                    <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.06em] text-[#1C3A6B]">
                      MATRÍCULA / NÚMERO DE REGISTRO
                    </div>
                    <div className="text-center font-mono-num text-xs sm:text-[16.5px] font-bold tracking-[0.08em] text-[#0B1E42] py-0.5 break-words leading-snug">
                      {view.matriculaFormatted}
                    </div>
                  </div>

                  {/* DATA DE NASCIMENTO POR EXTENSO | DIA | MÊS (SEM ANO, HORA OU HOSPITAL) */}
                  <div className="grid grid-cols-[1fr_54px_54px] sm:grid-cols-[1fr_76px_76px] gap-2">
                    <div className="border border-[#183461] bg-[#F6FAFF]/72 px-3 py-1.5 sm:px-3.5 sm:py-2 min-w-0">
                      <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1C3A6B] truncate">
                        DATA DE NASCIMENTO POR EXTENSO
                      </div>
                      <div className="text-xs sm:text-[15px] font-semibold text-[#0B1E42] mt-0.5 leading-snug">
                        {view.birthInWords}
                      </div>
                    </div>
                    <div className="border border-[#183461] bg-[#F6FAFF]/72 px-2 py-1.5 sm:py-2 text-center">
                      <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1C3A6B]">
                        DIA
                      </div>
                      <div className="font-mono-num text-sm sm:text-[16px] font-bold text-[#0B1E42] mt-0.5">
                        {view.birthDay2}
                      </div>
                    </div>
                    <div className="border border-[#183461] bg-[#F6FAFF]/72 px-2 py-1.5 sm:py-2 text-center">
                      <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1C3A6B]">
                        MÊS
                      </div>
                      <div className="font-mono-num text-sm sm:text-[16px] font-bold text-[#0B1E42] mt-0.5">
                        {view.birthMonth2}
                      </div>
                    </div>
                  </div>

                  {/* NATURALIDADE | MUNICÍPIO DE REGISTRO | SEXO */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-4 border border-[#183461] bg-[#F6FAFF]/72 px-3 py-1.5 sm:px-3.5 sm:py-2 min-w-0">
                      <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1C3A6B]">
                        NATURALIDADE
                      </div>
                      <div className="text-xs sm:text-[14.5px] font-semibold text-[#0B1E42] mt-0.5 break-words">
                        {view.naturalidade}
                      </div>
                    </div>
                    <div className="sm:col-span-5 border border-[#183461] bg-[#F6FAFF]/72 px-3 py-1.5 sm:px-3.5 sm:py-2 min-w-0">
                      <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1C3A6B]">
                        MUNICÍPIO DE REGISTRO
                      </div>
                      <div className="text-xs sm:text-[14.5px] font-semibold text-[#0B1E42] mt-0.5 break-words">
                        {view.municipioRegistro}
                      </div>
                    </div>
                    <div className="sm:col-span-3 border border-[#183461] bg-[#F6FAFF]/72 px-3 py-1.5 sm:px-3.5 sm:py-2 min-w-0">
                      <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1C3A6B]">
                        SEXO
                      </div>
                      <div className="text-xs sm:text-[14.5px] font-bold uppercase text-[#0B1E42] mt-0.5">
                        {view.sexoUpper}
                      </div>
                    </div>
                  </div>

                  {/* FILIAÇÃO (Inclusivo para 2 genitores, SEM Avós ou Gêmeos) */}
                  <div className="border border-[#183461] bg-[#F6FAFF]/72 px-3 py-1.5 sm:px-3.5 sm:py-2">
                    <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.06em] text-[#1C3A6B]">
                      FILIAÇÃO
                    </div>
                    <div className="text-xs sm:text-[14.5px] font-semibold text-[#0B1E42] mt-0.5 leading-snug break-words">
                      {view.filiationParents.length === 0 ? (
                        <span>Registro Civil Originário da Coroa Britânica</span>
                      ) : view.filiationParents.length === 1 ? (
                        <span>
                          {view.filiationParents[0].label}: {view.filiationParents[0].fullName}
                        </span>
                      ) : (
                        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <span>
                            {view.filiationParents[0].label}: {view.filiationParents[0].fullName}
                          </span>
                          <span className="text-[#183461]/55 font-normal" aria-hidden="true">
                            |
                          </span>
                          <span>
                            {view.filiationParents[1].label}: {view.filiationParents[1].fullName}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* DATA DO REGISTRO POR EXTENSO (SEM ANO) | NÚMERO DA DECLARAÇÃO DE NASCIMENTO */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-7 border border-[#183461] bg-[#F6FAFF]/72 px-3 py-1.5 sm:px-3.5 sm:py-2 min-w-0">
                      <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1C3A6B]">
                        DATA DO REGISTRO POR EXTENSO
                      </div>
                      <div className="text-xs sm:text-[14.5px] font-semibold text-[#0B1E42] mt-0.5">
                        {view.registroPorExtenso}
                      </div>
                    </div>
                    <div className="sm:col-span-5 border border-[#183461] bg-[#F6FAFF]/72 px-3 py-1.5 sm:px-3.5 sm:py-2 min-w-0">
                      <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1C3A6B]">
                        NÚMERO DA DECLARAÇÃO DE NASCIMENTO
                      </div>
                      <div className="font-mono-num text-xs sm:text-[14.5px] font-bold text-[#0B1E42] mt-0.5">
                        {view.declaracaoNumero}
                      </div>
                    </div>
                  </div>

                  {/* AVERBAÇÕES / ANOTAÇÕES A ACRESCER */}
                  <div className="border border-[#183461] bg-[#F6FAFF]/72 px-3 py-2 sm:px-3.5 sm:py-2.5 min-h-[68px]">
                    <div className="text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.06em] text-[#1C3A6B]">
                      AVERBAÇÕES / ANOTAÇÕES A ACRESCER
                    </div>
                    <div className="text-xs sm:text-[14px] text-[#0B1E42] mt-1 leading-relaxed">
                      {view.averbacoes}
                    </div>
                  </div>
                </div>

                {/* Anexos opcionais (caso existam) */}
                {(doc.docUrl || doc.pdfDataUrl) && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                    {doc.docUrl && (
                      <a
                        href={doc.docUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142F63] text-white text-[11px] font-bold hover:bg-[#1C4085]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir Anexo Externo</span>
                      </a>
                    )}
                    {doc.pdfDataUrl && (
                      <a
                        href={doc.pdfDataUrl}
                        download={doc.pdfName || `${doc.protocol}.pdf`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8C2132] text-white text-[11px] font-bold hover:bg-[#701927]"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Baixar PDF ({doc.pdfName || 'Certidão'})</span>
                      </a>
                    )}
                  </div>
                )}

                {/* Rodapé das Duas Assinaturas */}
                <div className="pt-2 sm:pt-3 grid grid-cols-1 sm:grid-cols-2 gap-5 items-end">
                  {/* Canto Inferior Esquerdo: Assinatura do(a) Monarca (herda estrutura/lógica existente do jogo) */}
                  <div className="flex flex-col items-center text-center px-2">
                    {view.monarchSigned ? (
                      <div className="w-full max-w-[260px] space-y-1">
                        <div
                          className="text-2xl sm:text-[32px] font-bold text-[#0B224B] leading-tight pb-1 border-b border-[#183461]"
                          style={{ fontFamily: "'Dancing Script', Georgia, cursive" }}
                        >
                          {view.monarchSignatureText}
                        </div>
                        <div className="text-[9.5px] sm:text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[#0E234B] leading-tight pt-0.5">
                          ASSINATURA OFICIAL DA MONARCA &amp; SELO REAL
                        </div>
                        {view.royalSealCode && (
                          <div className="font-mono-num text-[8.5px] text-[#325180]">
                            {view.royalSealCode}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="w-full max-w-[260px] space-y-1">
                        <div className="border-b border-dashed border-[#9B2335]/65 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#9B2335]">
                          Aguardando Assinatura Real
                        </div>
                        <div className="text-[9.5px] sm:text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[#0E234B] leading-tight pt-0.5">
                          ASSINATURA OFICIAL DA MONARCA &amp; SELO REAL
                        </div>
                        <div className="text-[8.5px] text-[#325180]">
                          Espaço reservado à assinatura oficial da Monarca.
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Canto Inferior Direito: Assinatura Obrigatória do Responsável pelo Cartório */}
                  <div className="flex flex-col items-center text-center px-2">
                    <div className="w-full max-w-[290px] space-y-1">
                      <div className="text-[9.5px] sm:text-[10.5px] font-extrabold uppercase tracking-[0.04em] text-[#0E234B] leading-tight">
                        {view.cartorioNome}
                      </div>
                      <div className="text-[10px] sm:text-[11px] font-bold text-[#142F63]">
                        {view.notaryPending
                          ? 'Responsável pelo Cartório: Pendente de liberação'
                          : `Responsável pelo Cartório: ${view.notarySignerDisplay}`}
                      </div>

                      {view.notaryPending ? (
                        <div className="py-2 px-2 my-1 border border-dashed border-[#9B2335]/75 bg-[#FFF5F5]/75 rounded-xs text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-[0.04em] text-[#9B2335] leading-snug">
                          [AGUARDANDO ASSINATURA DO RESPONSÁVEL PELO CARTÓRIO]
                        </div>
                      ) : (
                        <div
                          className="text-2xl sm:text-[28px] font-bold text-[#0B224B] leading-tight pt-0.5 pb-1 border-b border-[#183461] truncate"
                          style={{ fontFamily: "'Dancing Script', Georgia, cursive" }}
                        >
                          {view.notarySignerDisplay}
                        </div>
                      )}

                      <div className="text-[9.5px] sm:text-[10.5px] font-medium text-[#183461] pt-0.5">
                        {view.cityDateLabel}
                      </div>
                      <div className="text-[8.5px] sm:text-[9.5px] text-[#284472] leading-snug">
                        {view.bookFolioText}
                      </div>
                      {!view.notaryPending && (
                        <div className="pt-1 flex justify-center">
                          <span className="inline-block border-[1.5px] border-[#142F63] px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.07em] text-[#142F63] bg-[#F6FAFF]/80">
                            REGISTRADO E CONFERIDO
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Aviso Legal na Base */}
          <div className="pt-2 text-center text-[7.5px] sm:text-[8.5px] font-semibold uppercase tracking-[0.05em] text-[#142F63]">
            QUALQUER ADULTERAÇÃO CONSTITUI CRIME PREVISTO EM LEI. ESTA CERTIDÃO TEM VALIDADE EM TODO O TERRITÓRIO NACIONAL.
          </div>
        </div>
      </div>
    </div>
  );
}
