import React from 'react';
import {
  Ban,
  BookOpen,
  Building2,
  Crown,
  GraduationCap,
  Home,
  Landmark,
  Users,
  X,
} from 'lucide-react';
import { GDP_COMPONENT_META, type GdpComponentKey } from '../utils/gdpCalculator';

interface GdpMethodologyModalProps {
  open: boolean;
  onClose: () => void;
  seriesStartedAt?: number;
  seriesCycle?: number;
}

const COMPONENT_ICONS: Record<GdpComponentKey, React.FC<{ className?: string }>> = {
  S: Users,
  L: Building2,
  B: Landmark,
  I: Home,
  E: GraduationCap,
};

const EXCLUSION_ITEMS = [
  'Transferências diretas entre jogadores, doações pessoais e aportes de capital.',
  'Auxílios governamentais, subsídios, bônus iniciais e repasses orçamentários.',
  'Prêmios pagos pela Loteria Real do Reino Unido (apenas salários ou taxas administrativas ligadas a ela entram em S ou L).',
  'Valor principal de empréstimos bancários (concessão ou amortização do principal) e aplicações/depósitos de poupança.',
];

export function GdpMethodologyModal({
  open,
  onClose,
  seriesStartedAt,
  seriesCycle = 1,
}: GdpMethodologyModalProps) {
  if (!open) return null;

  const formattedStart = seriesStartedAt
    ? new Date(seriesStartedAt).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : 'esta atualização';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gdp-methodology-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04091a]/82 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-2xl bg-[#0A1633] border border-[#D4AF37]/55 shadow-[0_24px_70px_rgba(0,0,0,0.75)] text-slate-100 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top institutional gold hairline */}
        <div className="h-1 w-full bg-gradient-to-r from-[#8a6a12] via-[#F2D378] to-[#8a6a12]" />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 border-b border-[#D4AF37]/25">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/12 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-[#F2C96B]" strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D4AF37]">
                Tesouro de Sua Majestade · Metodologia Oficial
              </div>
              <h2
                id="gdp-methodology-title"
                className="font-display text-lg sm:text-xl font-bold text-white mt-0.5"
              >
                Como o PIB é calculado?
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar explicação da metodologia do PIB"
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 sm:px-6 py-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Formula Banner */}
          <div className="rounded-xl bg-[#112046] border border-[#D4AF37]/40 px-4 py-4 text-center space-y-1.5">
            <div className="text-[11px] uppercase tracking-[0.18em] text-slate-300 font-semibold">
              Método do Valor Adicionado (£)
            </div>
            <div className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#F5D77A] font-mono-num">
              PIB = S + L + B + I + E
            </div>
            <p className="text-xs text-slate-300 max-w-lg mx-auto leading-relaxed">
              O Produto Interno Bruto mede apenas a riqueza nova efetivamente produzida no Reino Unido em Libras Esterlinas (£), substituindo qualquer soma simples de volume financeiro.
            </p>
          </div>

          {/* 5 Components */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F2C96B]">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Composição da Fórmula</span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {(['S', 'L', 'B', 'I', 'E'] as GdpComponentKey[]).map((key) => {
                const meta = GDP_COMPONENT_META[key];
                const Icon = COMPONENT_ICONS[key];
                return (
                  <div
                    key={key}
                    className="flex items-start gap-3 p-3 rounded-xl bg-[#0F1E42] border border-white/10"
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center font-display font-bold text-sm text-[#0A1633] shrink-0"
                      style={{ backgroundColor: meta.color }}
                    >
                      {key}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                        <Icon className="w-3.5 h-3.5 text-[#F2C96B] shrink-0" />
                        <span>{meta.label}</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed mt-0.5">
                        {meta.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mandatory Exclusions */}
          <div className="rounded-xl bg-[#1a1326]/90 border border-rose-400/35 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
              <Ban className="w-4 h-4 shrink-0" />
              <span>Exclusões Obrigatórias (Não entram no PIB)</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-200 leading-relaxed list-disc pl-5">
              {EXCLUSION_ITEMS.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          {/* Historical Series Note */}
          <div className="rounded-xl bg-[#0F1E42]/80 border border-[#D4AF37]/25 px-4 py-3 text-xs text-slate-300 leading-relaxed">
            <strong className="text-[#F5D77A]">Série Histórica:</strong> Esta nova apuração oficial pelo Valor Adicionado iniciou-se em{' '}
            <strong className="text-white">{formattedStart}</strong> (Mandato #{seriesCycle}). Os registros financeiros anteriores permanecem intactos no banco de dados e podem ser consultados como referência sem alterar o PIB oficial atual.
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 sm:px-6 py-3.5 border-t border-white/10 bg-[#08122b]">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#e3c258] text-[#0A1633] text-xs font-bold transition-colors"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
}
