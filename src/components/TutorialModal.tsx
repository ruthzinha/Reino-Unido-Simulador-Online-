import React, { useState } from 'react';
import {
  BookOpen,
  Building2,
  Compass,
  GraduationCap,
  Landmark,
  LineChart,
  Radio,
  ScrollText,
  Sparkles,
  Vote,
  X,
} from 'lucide-react';
import { SOCIAL_NETWORK_NAME } from '../data/ukData';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

interface GuideSection {
  id: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  items: { heading: string; body: string }[];
  curiosity?: string;
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'start',
    shortTitle: 'Começar & Carreira',
    title: 'Como Começar & Carreira Política',
    subtitle: 'Registro de cidadão, popularidade, patrimônio e progressão no Reino Unido',
    icon: Compass,
    accent: 'from-[#0E2B66] to-[#081A40]',
    items: [
      {
        heading: 'Registro Civil & Nação de Origem',
        body: 'Ao entrar no simulador, seu cadastro é avaliado pela Coroa. Escolha sua nação (Inglaterra, Escócia, País de Gales ou Irlanda do Norte) e acompanhe seus documentos oficiais no Cartório Público Civil & Família.',
      },
      {
        heading: 'Pontos de Popularidade',
        body: 'Publicar na Rede Britânia, propor projetos de lei, concluir cursos universitários, participar de eleições e prestar serviços em empresas aumentam sua popularidade e visibilidade nos rankings nacionais.',
      },
      {
        heading: 'Patrimônio em Libras (£)',
        body: 'Seu patrimônio soma o saldo em conta corrente e suas aplicações/poupança no banco. Você pode crescer por meio de salários de cargos públicos, empresas privadas, dividendos e ações na Bolsa de Valores de Londres.',
      },
      {
        heading: 'Progressão Institucional',
        body: 'Todo cidadão começa Sem Partido. Você pode se filiar a um partido da União ou Regional, disputar eleições parlamentares, receber indicações para Ministérios, Órgãos de Estado ou, mediante Título de Nobreza, ocupar uma cadeira na Casa dos Lordes.',
      },
    ],
    curiosity:
      'No simulador, a Inglaterra é governada diretamente por Westminster, enquanto Escócia, País de Gales e Irlanda do Norte possuem autonomia devolvida própria.',
  },
  {
    id: 'elections',
    shortTitle: 'Eleições & Governo',
    title: 'Regras Eleitorais & Formação de Governo',
    subtitle: 'Maioria na Câmara dos Comuns, Convite Real para 10 Downing Street e coalizões',
    icon: Vote,
    accent: 'from-[#9E0B24] to-[#5B0615]',
    items: [
      {
        heading: 'Maioria Parlamentar & 10 Downing Street',
        body: 'Na União, o líder da maioria absoluta ou da coalizão majoritária na Câmara dos Comuns é indicado para formar o Governo. Em seguida, recebe o Convite Real formal da Monarca para assumir o cargo de Primeiro-Ministro em 10 Downing Street.',
      },
      {
        heading: 'Prazo de 48h para Negociação de Coalizão',
        body: 'Quando nenhum partido alcança maioria absoluta sozinho nos Comuns (Parlamento Suspenso), abre-se automaticamente um prazo de 48 horas (2 dias) para que o partido líder negocie alianças e feche uma proposta de coalizão na aba Eleições.',
      },
      {
        heading: 'Eleições Nacionais vs. Eleições Regionais',
        body: 'Partidos da União (Trabalhista, Conservador, Liberais Democratas, Reforma e Verdes) disputam eleições de Westminster. Já os partidos regionais (SNP, Partido Galês, DUP e Sinn Féin) disputam exclusivamente suas respectivas Casas Legislativas Regionais.',
      },
      {
        heading: 'Comissão Eleitoral & Casa dos Lordes',
        body: 'A Comissão Eleitoral publica o calendário, julga candidaturas (deferimento, indeferimento ou cassação) e homologa resultados em tempo real com mapa eleitoral. Pares com cadeira na Casa dos Lordes não concorrem a cargos eletivos no mesmo mandato.',
      },
    ],
    curiosity:
      'Mesmo na vida real britânica, o Primeiro-Ministro não é escolhido diretamente na cédula pelos eleitores — ele emerge da maioria parlamentar formada na Câmara dos Comuns.',
  },
  {
    id: 'powers',
    shortTitle: 'Funcionamento dos Poderes',
    title: 'Funcionamento dos Poderes',
    subtitle: 'Equilíbrio entre Coroa, Executivo, Parlamento bicameral, Regiões e Judiciário',
    icon: Landmark,
    accent: 'from-[#0F766E] to-[#084440]',
    items: [
      {
        heading: 'Executivo da União (10 Downing Street)',
        body: 'Chefiado pelo Primeiro-Ministro e seu Vice, nomeia as 5 Secretarias de Estado (Tesouro, Interior, Justiça, Educação e Negócios), expede decretos, conduz licitações e elabora o Orçamento Nacional.',
      },
      {
        heading: 'Câmara dos Comuns (Casa Baixa · 7 Cadeiras)',
        body: 'Casa eleita pelo povo, conduzida exclusivamente por sua Presidência e Vice-Presidência. Debate e vota projetos de lei, analisa o Orçamento, instaura Comitês Seletos (Select Committees / Inquéritos Parlamentares) e debate em plenário ao vivo.',
      },
      {
        heading: 'Casa dos Lordes (7 Cadeiras)',
        body: 'Casa revisora formada por portadores de Título de Nobreza concedido pela Coroa. Revisa projetos aprovados pelos Comuns e realiza sabatinas de indicações ao Judiciário, Banco Central e Tribunal de Contas.',
      },
      {
        heading: 'Parlamentos & Executivos Regionais',
        body: 'Escócia (Holyrood / Bute House), País de Gales (Senedd / Crown Buildings) e Irlanda do Norte (Stormont) têm Legislativo próprio (7 cadeiras) com Plenário ao Vivo e Executivo próprio com Gabinete de 6 Secretarias e Tesouro Regional exclusivo.',
      },
      {
        heading: 'Suprema Corte & Órgãos Independentes',
        body: 'A Suprema Corte julga ações, Habeas Corpus, cassação de mandatos e anulação de leis inconstitucionais. Trabalha em conjunto com Promotoria da Coroa, Polícia Metropolitana (Scotland Yard), Tribunal de Contas Nacional e Comissão Eleitoral.',
      },
    ],
    curiosity:
      'O princípio da separação de poderes impede que a Família Real vote no Parlamento ou nomeie Ministros de Downing Street — a Coroa exerce o papel constitucional de chefe de Estado e Sanção Real.',
  },
  {
    id: 'legislation',
    shortTitle: 'Leis & Gazeta Oficial',
    title: 'Processo Legislativo & Gazeta Oficial',
    subtitle: 'Da proposta de lei à Sanção Real e publicação no The London Gazette',
    icon: ScrollText,
    accent: 'from-[#3730A3] to-[#1E1B4B]',
    items: [
      {
        heading: '1. Protocolo & Votação nos Comuns',
        body: 'Qualquer parlamentar (ou o Governo) protocola um Projeto de Lei na aba Pauta & Leis da Câmara dos Comuns (ou no Parlamento Regional competente). O texto é debatido em plenário e votado nominalmente.',
      },
      {
        heading: '2. Revisão na Casa dos Lordes',
        body: 'Projetos nacionais aprovados nos Comuns seguem automaticamente para revisão e votação na Casa dos Lordes antes de serem enviados ao Palácio de Buckingham.',
      },
      {
        heading: '3. Sanção ou Veto Real',
        body: 'Com aprovação das duas Casas, o projeto aguarda a Sanção Real (Royal Assent) da Monarca — ou, em âmbito regional, a sanção do Primeiro-Ministro Regional ou da Coroa. Somente após sancionado torna-se lei vigente.',
      },
      {
        heading: '4. Publicação na Gazeta Oficial (The London Gazette)',
        body: 'Todo ato oficial de Estado — leis sancionadas, decretos, proclamações reais, acórdãos da Suprema Corte, decisões da Comissão Eleitoral e atas parlamentares — é registrado na Gazeta Oficial, separada da imprensa comum.',
      },
    ],
    curiosity:
      'A The London Gazette real existe desde 1665 e é o jornal oficial mais antigo ainda em publicação no Reino Unido.',
  },
  {
    id: 'economy',
    shortTitle: 'Economia & Banco (£)',
    title: 'Economia, Empresas & Banco (£)',
    subtitle: 'Tesouro, impostos, Banco da Inglaterra, empresas e Bolsa de Valores de Londres',
    icon: LineChart,
    accent: 'from-[#B45309] to-[#6E3204]',
    items: [
      {
        heading: 'Tesouro Nacional & Tesouros Regionais',
        body: 'O Tesouro de Sua Majestade gerencia a arrecadação da União, alíquotas de impostos, folha salarial dos servidores e repasses às estatais. Cada Executivo Regional possui seu próprio Tesouro Regional exclusivo.',
      },
      {
        heading: 'Banco da Inglaterra & Comitê Monetário',
        body: 'O Banco Central britânico administra a taxa básica de juros, títulos públicos e política monetária para equilibrar inflação, emprego e crescimento do PIB.',
      },
      {
        heading: 'Criação de Empresas & Licitações',
        body: 'Cidadãos podem fundar empresas em Imobiliária, Banco/Financeira, Escritório de Advocacia, Instituto de Pesquisas, Jornal/Mídia ou Universidade Privada. Após alvará, podem contratar jogadores e disputar licitações públicas.',
      },
      {
        heading: 'Bolsa de Valores de Londres (LSE)',
        body: 'Empresas autorizadas podem abrir capital na Bolsa de Londres. Jogadores compram e vendem ações por meio de bancos/corretoras e acompanham a evolução do índice oficial.',
      },
    ],
    curiosity:
      'Todos os valores do simulador usam a Libra Esterlina (£), com indicadores reais de juros, inflação, desemprego e PIB exibidos no painel inicial.',
  },
  {
    id: 'network',
    shortTitle: 'Rede Britânia',
    title: `Rede Britânia & Portais Institucionais`,
    subtitle: 'Imprensa independente, perfis oficiais verificados e comunicação cívica',
    icon: Radio,
    accent: 'from-[#1D4ED8] to-[#0B2A73]',
    items: [
      {
        heading: 'Praça Pública & Imprensa Livre',
        body: `A ${SOCIAL_NETWORK_NAME} reúne pronunciamentos políticos, notícias e debates em tempo real. Use a lupa no topo do aplicativo para pesquisar qualquer cidadão, instituição ou jornal.`,
      },
      {
        heading: 'Publicações em Nome de Jornais',
        body: 'Proprietários e jornalistas contratados de empresas de Mídia publicam reportagens e editoriais diretamente com a identidade visual e o selo do veículo de imprensa.',
      },
      {
        heading: 'Perfis Oficiais Verificados de Instituições',
        body: 'Quem ocupa chefia, presidência, vice-presidência ou assento oficial recebe automaticamente o perfil verificado da instituição em "Publicar como" — incluindo 10 Downing Street, Secretarias, Coroa Real, Parlamento da União, Parlamentos e Governos Regionais, Suprema Corte, Banco da Inglaterra, Promotoria, Polícia Metropolitana, Comissão Eleitoral, Tribunal de Contas, Ordem dos Advogados e Cartório.',
      },
      {
        heading: 'Bate-papo ao Vivo & Plenário',
        body: 'Além do feed, você pode participar das salas de bate-papo político e acompanhar sessões ao vivo com áudio diretamente dentro de cada Parlamento.',
      },
    ],
    curiosity:
      'Todas as publicações oficiais aparecem com selo azul verificado e podem ser filtradas diretamente na aba "Órgãos & Secretarias" do feed.',
  },
  {
    id: 'education',
    shortTitle: 'Universidades & Ordem',
    title: 'Universidades & Carreira Jurídica',
    subtitle: 'Formação acadêmica superior e habilitação na Ordem dos Advogados do Reino Unido',
    icon: GraduationCap,
    accent: 'from-[#6D28D9] to-[#3B1377]',
    items: [
      {
        heading: 'Universidades Públicas & Privadas',
        body: 'Matricule-se na Universidade de Oxford, Universidade de Cambridge, Escola de Economia de Londres (LSE), Universidade de Edimburgo ou em Universidades Privadas fundadas por jogadores.',
      },
      {
        heading: 'Diplomas & Desbloqueio de Carreiras',
        body: 'Formações em Direito, Economia, Finanças Públicas, Ciências Políticas, Administração e Comunicação rendem certificados oficiais e habilitam indicações técnicas para a Suprema Corte, Promotoria, Banco Central e Tribunal de Contas.',
      },
      {
        heading: 'Exame da Ordem dos Advogados',
        body: 'Na aba Justiça & Órgãos → Ordem dos Advogados, responda às questões constitucionais para obter sua Carteira Profissional de Advogado com número de registro oficial e situação regular.',
      },
      {
        heading: 'Atuação na Suprema Corte',
        body: 'Somente profissionais com registro ativo na Ordem dos Advogados podem atuar como advogado(a) de acusação ou defesa em processos e impetrar pedidos de Habeas Corpus.',
      },
    ],
    curiosity:
      'No Reino Unido real, a profissão jurídica tradicionalmente se divide entre Barristers (advogados de tribuna) e Solicitors (consultoria e preparação processual).',
  },
];

export function TutorialModal({ open, onClose }: TutorialModalProps) {
  const [activeId, setActiveId] = useState(GUIDE_SECTIONS[0].id);

  if (!open) return null;
  const active = GUIDE_SECTIONS.find((s) => s.id === activeId) || GUIDE_SECTIONS[0];
  const Icon = active.icon;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-w-3xl w-full rounded-3xl bg-[#0B1730] border border-[#D4AF37]/35 text-white shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-5 py-4 bg-[#122354] border-b border-[#D4AF37]/25 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold text-white leading-tight truncate">
                Guia Oficial do Simulador · Reino Unido
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Manual completo das regras, instituições e mecânicas políticas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors"
            aria-label="Fechar guia"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Section Tabs */}
        <div className="px-4 py-3 bg-[#09152B] border-b border-white/10 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {GUIDE_SECTIONS.map((sec) => {
            const TabIcon = sec.icon;
            const isSelected = sec.id === activeId;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveId(sec.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                  isSelected
                    ? 'bg-[#D4AF37] border-[#F5D77A] text-[#071124] font-bold shadow-xs'
                    : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{sec.shortTitle}</span>
              </button>
            );
          })}
        </div>

        {/* Section Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div className={`p-4 sm:p-5 rounded-2xl bg-gradient-to-br ${active.accent} border border-white/15 flex items-center gap-3.5`}>
            <div className="w-12 h-12 rounded-2xl bg-[#122354]/45 border border-white/15 flex items-center justify-center shrink-0">
              <Icon className="w-6 h-6 text-[#F5D77A]" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                {active.title}
              </div>
              <div className="text-xs text-white/85 mt-0.5">{active.subtitle}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {active.items.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-[#0D1E3E] border border-white/10 space-y-1.5"
              >
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/35 text-[#F5D77A] font-mono-num text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <h4 className="font-semibold text-sm text-white leading-snug">{item.heading}</h4>
                </div>
                <p className="text-xs text-slate-200/90 leading-relaxed pl-7">{item.body}</p>
              </div>
            ))}
          </div>

          {active.curiosity && (
            <div className="p-3.5 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-start gap-2.5 text-xs text-[#F5E6B3]">
              <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#F5D77A]">Curiosidade constitucional:</strong>{' '}
                {active.curiosity}
              </div>
            </div>
          )}

          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>
                Use o botão <strong className="text-white">+ Criar</strong> a qualquer momento para publicar, abrir empresa ou propor projeto de lei.
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                const idx = GUIDE_SECTIONS.findIndex((s) => s.id === activeId);
                const next = GUIDE_SECTIONS[(idx + 1) % GUIDE_SECTIONS.length];
                setActiveId(next.id);
              }}
              className="font-bold text-[#F5D77A] hover:underline whitespace-nowrap"
            >
              Próxima seção →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
