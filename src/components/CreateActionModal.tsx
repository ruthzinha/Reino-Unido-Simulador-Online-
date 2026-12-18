import React from 'react';
import {
  Building2,
  Compass,
  Feather,
  Gavel,
  GraduationCap,
  LineChart,
  Newspaper,
  ScrollText,
  Vote,
  X,
} from 'lucide-react';
import { SOCIAL_NETWORK_NAME } from '../data/ukData';
import type { Company } from '../types/game';

export type CreateActionTarget =
  | { tab: 'comms'; sub?: string }
  | { tab: 'powers'; sub?: string }
  | { tab: 'elections'; sub?: string }
  | { tab: 'gazette'; sub?: string }
  | { tab: 'more'; sub?: string };

interface CreateActionModalProps {
  open: boolean;
  myMediaCompanies: Company[];
  onClose: () => void;
  onSelect: (target: CreateActionTarget) => void;
}

export function CreateActionModal({
  open,
  myMediaCompanies,
  onClose,
  onSelect,
}: CreateActionModalProps) {
  if (!open) return null;

  const actions: {
    id: string;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    target: CreateActionTarget;
  }[] = [
    {
      id: 'post',
      label: `Postar na ${SOCIAL_NETWORK_NAME}`,
      subtitle: 'Texto, foto ou debate político',
      icon: Feather,
      target: { tab: 'comms', sub: 'compose' },
    },
    {
      id: 'journal',
      label: myMediaCompanies.length > 0 ? 'Publicar Matéria de Jornal' : 'Fundar Jornal / Imprensa',
      subtitle:
        myMediaCompanies.length > 0
          ? `Assinar como ${myMediaCompanies[0].name}`
          : 'Abra um jornal na aba Empresas',
      icon: Newspaper,
      target:
        myMediaCompanies.length > 0
          ? { tab: 'comms', sub: 'jornais' }
          : { tab: 'more', sub: 'companies' },
    },
    {
      id: 'bill',
      label: 'Propor Projeto de Lei',
      subtitle: 'Enviar matéria à Câmara dos Comuns',
      icon: ScrollText,
      target: { tab: 'powers', sub: 'commons' },
    },
    {
      id: 'company',
      label: 'Abrir Empresa ou Universidade',
      subtitle: 'Mídias, corretoras, faculdades e mais',
      icon: Building2,
      target: { tab: 'more', sub: 'companies' },
    },
    {
      id: 'universities',
      label: 'Universidades do Reino Unido',
      subtitle: 'Oxford, Cambridge, Edimburgo, LSE e Privadas',
      icon: GraduationCap,
      target: { tab: 'more', sub: 'education' },
    },
    {
      id: 'stock',
      label: 'Negociar na Bolsa de Londres',
      subtitle: 'Comprar ações, acompanhar índice',
      icon: LineChart,
      target: { tab: 'more', sub: 'stock_exchange' },
    },
    {
      id: 'case',
      label: 'Protocolar Ação / Habeas Corpus',
      subtitle: 'Suprema Corte ou Defesa Jurídica',
      icon: Gavel,
      target: { tab: 'powers', sub: 'judiciary' },
    },
    {
      id: 'maps',
      label: 'Apuração & Mapa Eleitoral',
      subtitle: 'Resultados da União, Escócia, Gales e I. do Norte',
      icon: Compass,
      target: { tab: 'elections', sub: 'map' },
    },
    {
      id: 'poll',
      label: 'Criar Pesquisa de Opinião',
      subtitle: 'Consulte os cidadãos do Reino Unido',
      icon: Vote,
      target: { tab: 'more', sub: 'polls' },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#0B1936] border border-[#D4AF37]/35 text-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#071124] border-b border-[#1E3560] flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-white">Criar no Reino Unido</h3>
            <p className="text-[11px] text-slate-400">
              Escolha o que você deseja publicar ou iniciar agora
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center"
            aria-label="Fechar menu criar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[75vh] overflow-y-auto">
          {actions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onClose();
                  onSelect(item.target);
                }}
                className="text-left p-3.5 rounded-2xl bg-gradient-to-br from-[#0F244D] to-[#081530] border border-[#D4AF37]/25 hover:border-[#D4AF37]/65 transition-all flex items-center gap-3 group"
              >
                <div className="w-10 h-10 rounded-xl bg-[#071124] border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-[#D4AF37]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-snug group-hover:text-[#E8C966] transition-colors">{item.label}</div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{item.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
