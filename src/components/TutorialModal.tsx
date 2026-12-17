import React, { useState } from 'react';
import { BookOpen, Building2, Crown, LineChart, Landmark, Radio, Vote, X } from 'lucide-react';
import { SOCIAL_NETWORK_NAME } from '../data/ukData';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

const TOPICS = [
  {
    id: 'social',
    title: SOCIAL_NETWORK_NAME,
    icon: Radio,
    color: 'from-[#1D4ED8] to-[#0B2A73]',
    text: [
      'A Rede Britânia é a praça política e social do Reino Unido. Siga parlamentares, ministros, jornalistas e outros cidadãos para montar seu feed.',
      'Em "Jornais", donos e jornalistas contratados de empresas de Mídia criam veículos com nome próprio e publicam matérias independentes.',
      'Cada Poder (Família Real, 1º-Ministro, Parlamento, Parlamentos Regionais, Suprema Corte e Comissão Eleitoral) publica seus atos na Gazeta Oficial do Reino Unido, separada da imprensa.',
    ],
  },
  {
    id: 'powers',
    title: 'Poderes, Orçamento & Regiões',
    icon: Landmark,
    color: 'from-[#0F766E] to-[#094743]',
    text: [
      'A Câmara dos Comuns aprova leis e o Orçamento do Governo por Mandato; a Câmara dos Lordes (cujos assentos exigem Título de Nobreza da Coroa) revisa antes da Sanção Real.',
      '10 Downing Street nomeia Secretários de Estado, publica Decretos, abre Licitações e envia o Orçamento, fiscalizado pelo Tribunal de Contas e Escritório Fiscal.',
      'A Inglaterra responde diretamente ao Governo da União (Westminster), enquanto Escócia, País de Gales e Irlanda do Norte possuem Parlamentos Regionais próprios na aba "Poderes".',
    ],
  },
  {
    id: 'market',
    title: 'Empresas, Universidades & Bolsa',
    icon: LineChart,
    color: 'from-[#B45309] to-[#78350F]',
    text: [
      'Funde empresas em Imobiliária, Bancos e Instituições Financeiras, Escritório de Advocacia, Pesquisas de Opinião, Jornais e Mídia ou Universidades Privadas. Todos os setores autorizados podem abrir ações na Bolsa de Valores de Londres.',
      'Donos podem contratar outros cidadãos para operar serviços reais da empresa (matérias, aulas universitárias, pareceres, pesquisas de opinião e auditorias).',
      'Em Universidades do Reino Unido, forme-se em Oxford, Cambridge, Escola de Economia de Londres, Edimburgo ou em Universidades Privadas. Já a Ordem dos Advogados do Reino Unido funciona na aba Judiciário para o Exame da Ordem e advocacia.',
    ],
  },
  {
    id: 'elections',
    title: 'Partidos, Comissão Eleitoral & Urna',
    icon: Vote,
    color: 'from-[#C8102E] to-[#7A091B]',
    text: [
      'Novos cidadãos iniciam Sem partido. Na aba Partidos você se filia, vota na Mesa Diretora (Presidente, Vice e Secretário-Geral) e forma alianças entre partidos da União e Regionais.',
      'A Comissão Eleitoral organiza o calendário e divulga a apuração em tempo real com gráfico e Mapa Eleitoral na aba Eleições. O partido com maioria nos Comuns forma o Governo em 10 Downing Street.',
      'Sem maioria absoluta nos Comuns, abre-se prazo de 2 dias para negociação de coalizão. Membros da Câmara dos Lordes não podem concorrer a cargos eletivos.',
    ],
  },
  {
    id: 'crown',
    title: 'Família Real, Registro Civil & Justiça',
    icon: Crown,
    color: 'from-[#6D28D9] to-[#3B1377]',
    text: [
      'A Família Real aprova cadastros, concede Títulos Nobres (que dão assento na Câmara dos Lordes durante o mandato), avança ciclos e sanciona ou veta leis.',
      'No Cartório Civil & Família, registre seu sobrenome, case-se (inclusive casamento igualitário), adote sobrenome do cônjuge ou registre filiação biológica, adotiva ou afetiva.',
      'Sentenças da Suprema Corte podem levar ao Sistema Penitenciário (bloqueando votos e publicações até o fim da pena ou concessão de Habeas Corpus).',
    ],
  },
];

export function TutorialModal({ open, onClose }: TutorialModalProps) {
  const [activeId, setActiveId] = useState(TOPICS[0].id);

  if (!open) return null;
  const active = TOPICS.find((t) => t.id === activeId) || TOPICS[0];
  const Icon = active.icon;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="max-w-xl w-full rounded-3xl bg-[var(--card)] border border-amber-300/30 text-white shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#081736] border-b border-[var(--line)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-amber-300" />
            <h3 className="font-display text-lg font-bold">Guia do Reino Unido</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            aria-label="Fechar guia"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 bg-[#0C1F46] border-b border-[var(--line)] flex gap-1.5 overflow-x-auto">
          {TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveId(t.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                t.id === activeId
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 text-blue-100 hover:bg-white/20'
              }`}
            >
              {t.title}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className={`p-4 rounded-2xl bg-gradient-to-br ${active.color} border border-white/15 flex items-center gap-3`}>
            <div className="w-11 h-11 rounded-xl bg-black/25 flex items-center justify-center shrink-0">
              <Icon className="w-6 h-6 text-amber-200" />
            </div>
            <div>
              <div className="font-display text-lg font-bold">{active.title}</div>
              <div className="text-[11px] text-white/80">Como funciona neste jogo multijogador</div>
            </div>
          </div>

          <div className="space-y-3">
            {active.text.map((p, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-2xl bg-[#0D214A] border border-[var(--line)] text-xs text-blue-50 leading-relaxed flex gap-3"
              >
                <span className="w-5 h-5 rounded-full bg-amber-400/20 text-amber-300 font-mono-num text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{p}</span>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center gap-2.5 text-[11px] text-emerald-100">
            <Building2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Dica: clique no botão <strong>+ Criar</strong> a qualquer momento para postar, abrir empresa ou propor lei.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
