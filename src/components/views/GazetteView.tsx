import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  ClipboardList,
  Clock,
  Crown,
  FileText,
  Gavel,
  Landmark,
  Newspaper,
  ScrollText,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Vote,
} from 'lucide-react';
import { OFFICIAL_JOURNAL_POWERS } from '../../data/ukData';
import westminsterBg from '../../assets/images/uk_palace_westminster_1797039866374.jpg';
import type {
  Citizen,
  GameSnapshot,
  GazetteEntry,
  PlenaryInstitutionId,
  WorldState,
} from '../../types/game';
import { publishGazette } from '../../services/worldService';
import { formatRelativeTime } from '../../utils/citizenOffices';
import { isCitizenCurrentlyImprisoned } from '../../utils/moderation';
import {
  PLENARY_INSTITUTIONS,
  formatLondonDate,
  formatLondonTime,
  formatVoteChoiceLabel,
  getPlenaryInstitutionMeta,
  resolveMinutesInstitutionId,
} from '../../utils/plenaryHelpers';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { RoyalCoatOfArmsSvg } from '../UkSymbols';
import {
  formatConstitutionalInstrument,
  getGovernmentScopeLabel,
} from '../../utils/royalAppointments';

export type GazetteFilterId =
  | 'all'
  | 'atos_reais'
  | 'leis'
  | 'nomeacoes'
  | 'ordem_advogados'
  | 'comissao_eleitoral'
  | 'cidadania'
  | 'atas';

interface GazetteViewProps {
  world: WorldState;
  me: Citizen;
  citizens?: Citizen[];
  gazette: GazetteEntry[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

const GAZETTE_FILTERS: {
  id: GazetteFilterId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'all', label: 'Todos', icon: Newspaper },
  { id: 'atos_reais', label: 'Atos Reais', icon: Crown },
  { id: 'leis', label: 'Leis', icon: ScrollText },
  { id: 'nomeacoes', label: 'Nomeações', icon: Landmark },
  { id: 'ordem_advogados', label: 'Ordem dos Advogados', icon: Briefcase },
  { id: 'comissao_eleitoral', label: 'Comissão Eleitoral', icon: Vote },
  { id: 'cidadania', label: 'Cidadania', icon: Users },
  { id: 'atas', label: 'Atas', icon: ClipboardList },
];

function isBarAssociationGazetteItem(entry: GazetteEntry): boolean {
  if (entry.type === 'bar_association') return true;
  const text = `${entry.title || ''} ${entry.body || ''} ${entry.authorName || ''}`.toLowerCase();
  return /(edital do exame da ordem|resultado final do exame da ordem|exame da ordem|aprova[cç][aã]o na ordem dos advogados|carteira.*ordem dos advogados|tribunal de [ée]tica da ordem|nota institucional da ordem dos advogados|ordem dos advogados|presid[êe]ncia da ordem)/i.test(
    text
  );
}

function isElectoralCommissionGazetteItem(entry: GazetteEntry): boolean {
  if (entry.type === 'electoral_commission') return true;
  const text = `${entry.title || ''} ${entry.body || ''} ${entry.authorName || ''}`.toLowerCase();
  return /(comiss[aã]o eleitoral|calend[áa]rio eleitoral|convoca[cç][aã]o de elei[cç]|edital de elei[cç]|julgamento de candidatura|deferimento de candidatura|indeferimento de candidatura|resultado das urnas|resultado oficial da elei[cç]|representa[cç][aã]o eleitoral|prorroga[cç][aã]o.*elei[cç]|boletim eleitoral)/i.test(
    text
  );
}

export function matchesGazetteFilter(entry: GazetteEntry, filter: GazetteFilterId): boolean {
  if (filter === 'all') return true;
  const text = `${entry.title || ''} ${entry.body || ''} ${entry.authorName || ''}`.toLowerCase();

  if (filter === 'ordem_advogados') {
    return isBarAssociationGazetteItem(entry);
  }

  if (filter === 'comissao_eleitoral') {
    return isElectoralCommissionGazetteItem(entry);
  }

  if (filter === 'atos_reais') {
    if (entry.type === 'bar_association' || entry.type === 'electoral_commission') {
      return false;
    }
    return (
      entry.type === 'royal_proclamation' ||
      entry.type === 'royal_assent' ||
      /(coroa|monarca|s\.m\.|proclamação real|ato real|casa real|sanção real|decreto real|selo real)/i.test(
        text
      )
    );
  }

  if (filter === 'leis') {
    if (
      entry.type === 'bar_association' ||
      entry.type === 'electoral_commission' ||
      /(renúnci|renunci|nota oficial de renúncia)/i.test(text)
    ) {
      return false;
    }
    return (
      entry.type === 'act_of_parliament' ||
      entry.type === 'royal_assent' ||
      entry.type === 'regional_gazette' ||
      /\b(lei|leis|projeto|bill|orçamento|emenda|ato parlamentar|decreto legislativo|sancionad[oa]|aprovad[oa])\b/i.test(
        text
      )
    );
  }

  if (filter === 'nomeacoes') {
    if (entry.isMinisterialAppointment) return true;
    if (isElectoralCommissionGazetteItem(entry) || isBarAssociationGazetteItem(entry)) {
      return false;
    }
    return /(nomea|posse|empossad|eleit[oa]|eleição interna|sabatina|gabinete|ministro|secretári[oa]|chanceler|tabeli[ãa]|juiz|primeiro-ministro|vice-primeiro-ministro|lorde presidente|vice-presidente|presidente d[ao]|mandato|selos de ofício|whitehall|edimburgo|cardiff|belfast)/i.test(
      text
    );
  }

  if (filter === 'cidadania') {
    return /(cidadan|passaporte|cartório|certid[ãa]o|nascimento|casamento|divórcio|irmandade|sobrenome|filiaç[ãa]o|registro civil|nobreza|pariato|título|naturaliza|identidade)/i.test(
      text
    );
  }

  return true;
}

export function GazetteView({
  world,
  me,
  gazette,
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
}: GazetteViewProps) {
  const [filter, setFilter] = useState<GazetteFilterId>('all');
  const [appointmentGovFilter, setAppointmentGovFilter] = useState<'all' | 'uk' | 'scotland' | 'wales' | 'northern_ireland'>('all');
  const [selectedInstitution, setSelectedInstitution] = useState<PlenaryInstitutionId>('commons');
  const [searchTerm, setSearchTerm] = useState('');
  const [gazTitle, setGazTitle] = useState('');
  const [gazBody, setGazBody] = useState('');
  const [gazDocUrl, setGazDocUrl] = useState('');
  const [gazPdfName, setGazPdfName] = useState('');
  const [gazPdfDataUrl, setGazPdfDataUrl] = useState('');
  const [gazType, setGazType] = useState<GazetteEntry['type']>('royal_proclamation');
  const [busy, setBusy] = useState(false);

  const isImprisoned = isCitizenCurrentlyImprisoned(me);

  const allowedJournalTypes = useMemo(() => {
    const allowed: GazetteEntry['type'][] = [];
    if (isRoyalAdmin || me.isRoyalty || me.isRoyalMember) {
      allowed.push('royal_proclamation');
    }
    if (
      !isRoyalAdmin &&
      (world.pmUserId === me.userId ||
        world.deputyPmUserId === me.userId ||
        Object.values(world.cabinet || {}).some((c) => c.userId === me.userId))
    ) {
      allowed.push('downing_street');
    }
    if (
      !isRoyalAdmin &&
      (world.speakerCommonsUserId === me.userId ||
        world.lordSpeakerUserId === me.userId ||
        (world.commonsSeats || []).some((s) => s.userId === me.userId) ||
        (world.lordsSeats || []).some((s) => s.userId === me.userId))
    ) {
      allowed.push('act_of_parliament');
    }
    if (
      !isRoyalAdmin &&
      (Object.values(world.nations || {}).some((n) => n.firstMinisterId === me.userId) ||
        Object.values(world.devolvedSeats || {}).some((arr) =>
          arr.some((s) => s.userId === me.userId)
        ))
    ) {
      allowed.push('regional_gazette');
    }
    if (
      !isRoyalAdmin &&
      ((world.supremeCourt || []).some((s) => s.userId === me.userId) ||
        world.supremeCourtPresidentId === me.userId)
    ) {
      allowed.push('supreme_court');
    }
    if (
      isRoyalAdmin ||
      world.barPresidentId === me.userId ||
      world.barVicePresidentId === me.userId
    ) {
      allowed.push('bar_association');
    }
    if (
      (!isRoyalAdmin && (world.electoralCommission || []).some((s) => s.userId === me.userId)) ||
      (isRoyalAdmin && (world.electoralCommission || []).length === 0)
    ) {
      allowed.push('electoral_commission');
    }
    return allowed;
  }, [isRoyalAdmin, me.isRoyalMember, me.isRoyalty, me.userId, world]);

  const effectiveGazType = allowedJournalTypes.includes(gazType)
    ? gazType
    : allowedJournalTypes[0] || 'royal_proclamation';

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return gazette.filter((entry) => {
      if (!matchesGazetteFilter(entry, filter)) return false;
      if (filter === 'nomeacoes' && appointmentGovFilter !== 'all') {
        const rawScope = entry.appointmentScope || entry.nationScope;
        let inferred: 'uk' | 'scotland' | 'wales' | 'northern_ireland' = 'uk';
        if (rawScope === 'scotland' || rawScope === 'wales' || rawScope === 'northern_ireland') {
          inferred = rawScope;
        } else {
          const hay = `${entry.title || ''} ${entry.body || ''}`.toLowerCase();
          if (/edimburgo|escoc[êe]s|escócia|holyrood/.test(hay)) inferred = 'scotland';
          else if (/cardiff|gal[êe]s|país de gales|senedd/.test(hay)) inferred = 'wales';
          else if (/belfast|irlanda do norte|stormont/.test(hay)) inferred = 'northern_ireland';
        }
        if (inferred !== appointmentGovFilter) return false;
      }
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.body.toLowerCase().includes(q) ||
        entry.authorName.toLowerCase().includes(q)
      );
    });
  }, [gazette, filter, appointmentGovFilter, searchTerm]);

  const allSessionMinutes = useMemo(() => {
    return (world.sessionMinutes || [])
      .slice()
      .sort((a, b) => (b.closedAt || b.createdAt || 0) - (a.closedAt || a.createdAt || 0));
  }, [world.sessionMinutes]);

  const minutesCountByInstitution = useMemo(() => {
    const map: Record<PlenaryInstitutionId, number> = {
      commons: 0,
      lords: 0,
      scotland: 0,
      wales: 0,
      northern_ireland: 0,
      supreme_court: 0,
      electoral_commission: 0,
    };
    for (const m of allSessionMinutes) {
      const instId = resolveMinutesInstitutionId(m);
      if (instId) map[instId] = (map[instId] || 0) + 1;
    }
    return map;
  }, [allSessionMinutes]);

  const filteredMinutes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allSessionMinutes.filter((m) => {
      if (resolveMinutesInstitutionId(m) !== selectedInstitution) return false;
      if (!q) return true;
      const hay = [
        m.title,
        m.institutionName || m.houseLabel,
        m.presidedByName || m.presidingName,
        m.scheduledDate,
        ...(m.attendees || []),
        ...(m.agendaSummary || []),
        ...(m.deliberations || []).map((d) => `${d.itemNumber || ''} ${d.title} ${d.resultLabel}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allSessionMinutes, selectedInstitution, searchTerm]);

  const filterCounts = useMemo(() => {
    const counts: Record<GazetteFilterId, number> = {
      all: gazette.length,
      atos_reais: 0,
      leis: 0,
      nomeacoes: 0,
      ordem_advogados: 0,
      comissao_eleitoral: 0,
      cidadania: 0,
      atas: allSessionMinutes.length,
    };
    for (const g of gazette) {
      if (matchesGazetteFilter(g, 'atos_reais')) counts.atos_reais += 1;
      if (matchesGazetteFilter(g, 'leis')) counts.leis += 1;
      if (matchesGazetteFilter(g, 'nomeacoes')) counts.nomeacoes += 1;
      if (matchesGazetteFilter(g, 'ordem_advogados')) counts.ordem_advogados += 1;
      if (matchesGazetteFilter(g, 'comissao_eleitoral')) counts.comissao_eleitoral += 1;
      if (matchesGazetteFilter(g, 'cidadania')) counts.cidadania += 1;
    }
    return counts;
  }, [gazette, allSessionMinutes.length]);

  async function handlePublishGazette(e: React.FormEvent) {
    e.preventDefault();
    if (!gazTitle.trim() || !gazBody.trim()) return;
    setBusy(true);
    try {
      const next = await publishGazette(effectiveGazType, gazTitle.trim(), gazBody.trim(), sessionToken, {
        docUrl: gazDocUrl.trim() || undefined,
        pdfName: gazPdfName || undefined,
        pdfDataUrl: gazPdfDataUrl || undefined,
      });
      onSnapshot(next);
      setGazTitle('');
      setGazBody('');
      setGazDocUrl('');
      setGazPdfName('');
      setGazPdfDataUrl('');
      onNotify('Ato oficial publicado na Gazeta Oficial do Reino Unido!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar na Gazeta Oficial.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      {/* Plano de fundo nítido de Londres (Palácio de Westminster / Big Ben) sem sobreposição azul opaca */}
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <img
          src={westminsterBg}
          alt=""
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B192C]/15 via-transparent to-[#0B192C]/30" />
      </div>

      <div className="relative z-10 space-y-5">
      {/* Banner Institucional da Gazeta Oficial */}
      <section className="relative rounded-3xl overflow-hidden bg-[#0B192C]/72 backdrop-blur-md border border-[#D4AF37]/45 text-white shadow-xl">
        <div className="relative p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#0B192C]/75 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
              <RoyalCoatOfArmsSvg className="w-9 h-9" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                Diário Oficial do Estado · The London Gazette
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight mt-0.5">
                Gazeta Oficial do Reino Unido
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-2xl">
                Registro público oficial de atos da Coroa, leis sancionadas, nomeações de Estado e registros civis de cidadania.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 bg-[#0B192C]/75 border border-[#D4AF37]/35 rounded-2xl px-4 py-2.5">
            <FileText className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-300">Publicações</div>
              <div className="font-mono-num text-lg font-bold text-white leading-tight">
                {gazette.length}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Lista + Filtros (principal no mobile) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Barra de Filtros + Busca */}
          <div className="bg-[#0B192C]/75 backdrop-blur-md border border-[#D4AF37]/40 rounded-2xl p-4 space-y-3 shadow-lg">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {GAZETTE_FILTERS.map((item) => {
                const Icon = item.icon;
                const active = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D4AF37] text-[#0B192C] border-[#D4AF37] shadow-sm'
                        : 'bg-[#0B192C]/75 border-[#D4AF37]/30 text-slate-200 hover:border-[#D4AF37]/60 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                    <span
                      className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-md ${
                        active ? 'bg-[#0B192C]/15 text-[#0B192C]' : 'bg-[#0B192C]/80 text-slate-300 border border-[#D4AF37]/20'
                      }`}
                    >
                      {filterCounts[item.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            {filter === 'atas' && (
              <div className="pt-2 border-t border-[#D4AF37]/25 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                  Selecione a Instituição (Atas separadas por órgão)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PLENARY_INSTITUTIONS.map((inst) => {
                    const active = selectedInstitution === inst.id;
                    const count = minutesCountByInstitution[inst.id] || 0;
                    return (
                      <button
                        key={inst.id}
                        type="button"
                        onClick={() => setSelectedInstitution(inst.id)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-[#D4AF37] text-[#0B192C] border-[#D4AF37] shadow-sm'
                            : 'bg-[#0B192C]/75 text-slate-200 border-[#D4AF37]/30 hover:border-[#D4AF37]/60 hover:text-white'
                        }`}
                      >
                        {inst.mode === 'judicial' ? (
                          <Gavel className="w-3 h-3 shrink-0" />
                        ) : (
                          <Landmark className="w-3 h-3 shrink-0" />
                        )}
                        <span>{inst.shortLabel}</span>
                        <span
                          className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded ${
                            active ? 'bg-[#0B192C]/15 text-[#0B192C]' : 'bg-[#0B192C]/80 text-slate-300 border border-[#D4AF37]/20'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              {filter === 'nomeacoes' && (
                <div className="relative sm:w-64 shrink-0">
                  <select
                    aria-label="Filtrar nomeações por governo"
                    value={appointmentGovFilter}
                    onChange={(e) =>
                      setAppointmentGovFilter(
                        e.target.value as 'all' | 'uk' | 'scotland' | 'wales' | 'northern_ireland'
                      )
                    }
                    className="w-full min-h-[42px] appearance-none pl-3.5 pr-9 py-2 rounded-xl border border-[#D4AF37]/50 bg-[#0B192C]/85 text-xs font-semibold text-[#F5D77A] focus:outline-none focus:border-[#D4AF37] cursor-pointer"
                  >
                    <option value="all" className="bg-[#0B192C] text-slate-100">
                      Filtro: Todos os Governos
                    </option>
                    <option value="uk" className="bg-[#0B192C] text-slate-100">
                      Reino Unido (Westminster)
                    </option>
                    <option value="scotland" className="bg-[#0B192C] text-slate-100">
                      Escócia (Edimburgo)
                    </option>
                    <option value="wales" className="bg-[#0B192C] text-slate-100">
                      País de Gales (Cardiff)
                    </option>
                    <option value="northern_ireland" className="bg-[#0B192C] text-slate-100">
                      Irlanda do Norte (Belfast)
                    </option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#D4AF37] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              )}

              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#D4AF37]/75 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={
                    filter === 'atas'
                      ? `Buscar nas atas de ${getPlenaryInstitutionMeta(selectedInstitution).label}...`
                      : 'Buscar atos, leis, nomeações ou cidadãos na Gazeta Oficial...'
                  }
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-[#D4AF37]/30 bg-[#0B192C]/75 text-xs text-white placeholder:text-slate-300/60 focus:outline-none focus:border-[#D4AF37]/70"
                />
              </div>
            </div>
          </div>

          {/* Lista de Publicações ou Atas por Instituição */}
          {filter === 'atas' ? (
            <div className="space-y-3">
              {filteredMinutes.length === 0 ? (
                <div className="bg-[#0B192C]/75 backdrop-blur-md border border-[#D4AF37]/40 rounded-2xl p-8 text-center space-y-2 shadow-lg">
                  <ClipboardList className="w-8 h-8 text-[#D4AF37]/80 mx-auto" />
                  <div className="font-display text-base font-bold text-white">
                    Nenhuma ata registrada para {getPlenaryInstitutionMeta(selectedInstitution).label}
                  </div>
                  <p className="text-xs text-slate-200/85 max-w-md mx-auto">
                    As atas são geradas e publicadas automaticamente apenas quando uma sessão plenária desta instituição é encerrada com presença registrada e quórum mínimo atingido.
                  </p>
                </div>
              ) : (
                filteredMinutes.map((m) => {
                  const instMeta = getPlenaryInstitutionMeta(selectedInstitution);
                  const dateLabel =
                    m.scheduledDate || formatLondonDate(m.openedAt || m.createdAt);
                  const openTime =
                    m.openedTimeLondon ||
                    (m.openedAt ? formatLondonTime(m.openedAt) : null);
                  const closeTime =
                    m.closedTimeLondon ||
                    (m.closedAt ? formatLondonTime(m.closedAt) : null);
                  const presidingOfficer = m.presidedByName || m.presidingName;
                  const presidingRole = m.presidedByRole || 'Presidência da Sessão';
                  const attendanceItems = m.attendanceList || [];
                  const legacyAttendees = m.attendees || [];
                  const deliberations = m.deliberations || [];
                  const legacyAgenda = m.agendaSummary || [];

                  return (
                    <article
                      key={m.id}
                      className="bg-[#0B192C]/75 backdrop-blur-md border border-[#D4AF37]/40 rounded-2xl overflow-hidden shadow-lg"
                    >
                      {/* Cabeçalho Oficial */}
                      <div className="bg-[#0B192C]/85 px-4 sm:px-5 py-3.5 border-b border-[#D4AF37]/35 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold uppercase tracking-wider text-amber-300 inline-flex items-center gap-1.5">
                            {instMeta.mode === 'judicial' ? (
                              <Gavel className="w-3.5 h-3.5" />
                            ) : (
                              <Landmark className="w-3.5 h-3.5" />
                            )}
                            {m.institutionName || m.houseLabel || instMeta.label}
                          </span>
                          <span className="font-mono-num text-blue-100/85 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-300" />
                            {dateLabel}
                            {openTime && closeTime
                              ? ` · ${openTime}–${closeTime} (Londres)`
                              : m.scheduledTime
                              ? ` · ${m.scheduledTime}`
                              : ''}
                          </span>
                        </div>
                        <h2 className="font-display text-base sm:text-lg font-bold text-white leading-snug">
                          {m.title}
                        </h2>
                      </div>

                      <div className="p-4 sm:p-5 space-y-4">
                        {/* Presidência da Sessão */}
                        <div className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                            <div className="text-xs">
                              <span className="text-[var(--ink-soft)]">Presidência da Sessão: </span>
                              <strong className="text-white">{presidingOfficer}</strong>
                              <span className="text-amber-300 font-semibold"> · {presidingRole}</span>
                            </div>
                          </div>
                          {typeof m.totalActiveMembers === 'number' && typeof m.minQuorum === 'number' && (
                            <span className="font-mono-num text-[11px] font-bold text-emerald-300">
                              Quórum: {attendanceItems.length || legacyAttendees.length}/{m.totalActiveMembers} (mín. {m.minQuorum})
                            </span>
                          )}
                        </div>

                        {/* Lista de Presença */}
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>
                              Lista de Presença ({attendanceItems.length || legacyAttendees.length})
                            </span>
                          </div>
                          {attendanceItems.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {attendanceItems.map((a) => (
                                <span
                                  key={a.userId}
                                  className="px-2.5 py-1 rounded-lg bg-[var(--paper-2)] border border-[var(--line)] text-[11px] text-slate-200"
                                >
                                  <strong className="text-white">{a.name}</strong>
                                  <span className="text-[var(--ink-soft)]"> · {a.role}</span>
                                </span>
                              ))}
                            </div>
                          ) : legacyAttendees.length > 0 ? (
                            <p className="text-xs text-blue-100/85">
                              {legacyAttendees.join(', ')}
                            </p>
                          ) : (
                            <p className="text-xs text-[var(--ink-soft)]">Sem registro nominal.</p>
                          )}
                        </div>

                        {/* Deliberações */}
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                            <ClipboardList className="w-3.5 h-3.5" />
                            <span>Deliberações ({deliberations.length || legacyAgenda.length})</span>
                          </div>
                          {deliberations.length > 0 ? (
                            <div className="space-y-2">
                              {deliberations.map((d) => (
                                <div
                                  key={d.id}
                                  className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] space-y-2"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      {d.itemNumber && (
                                        <span className="font-mono-num text-[10px] font-bold text-amber-300 mr-1.5">
                                          {d.itemNumber}
                                        </span>
                                      )}
                                      <span className="text-xs font-bold text-white">{d.title}</span>
                                    </div>
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${
                                        d.approved
                                          ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                                          : 'bg-rose-500/15 border-rose-400/45 text-rose-300'
                                      }`}
                                    >
                                      {d.resultLabel}
                                    </span>
                                  </div>

                                  <div className="font-mono-num text-[11px] text-blue-100/85">
                                    {d.mode === 'judicial'
                                      ? `Deferir: ${d.yesOrGrantCount} · Indeferir: ${d.noOrDenyCount} · Abst./Imp.: ${d.abstainCount}`
                                      : `Sim: ${d.yesOrGrantCount} · Não: ${d.noOrDenyCount} · Abstenções: ${d.abstainCount}`}
                                  </div>

                                  {d.nominalVotes && d.nominalVotes.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/10">
                                      {d.nominalVotes.map((v) => (
                                        <span
                                          key={v.userId}
                                          className="px-2 py-0.5 rounded bg-[#122354]/45 border border-white/10 text-[10px] text-slate-200"
                                        >
                                          <strong className="text-white">{v.name}:</strong>{' '}
                                          {formatVoteChoiceLabel(v.choice, d.mode)}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : legacyAgenda.length > 0 ? (
                            <ul className="space-y-1 text-xs text-blue-100/85 list-disc pl-4">
                              {legacyAgenda.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-xs text-[var(--ink-soft)]">
                              Sessão realizada com quórum regimental, sem deliberações votadas na ordem do dia.
                            </p>
                          )}
                        </div>

                        <AttachmentBadges
                          docUrl={m.docUrl}
                          pdfName={m.pdfName}
                          pdfDataUrl={m.pdfDataUrl}
                        />
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          ) : (
          <div className="space-y-3">
            {filteredEntries.length === 0 ? (
              <div className="bg-[#0B192C]/75 backdrop-blur-md border border-[#D4AF37]/40 rounded-2xl p-8 text-center space-y-2 shadow-lg">
                <Newspaper className="w-8 h-8 text-[#D4AF37]/80 mx-auto" />
                <div className="font-display text-base font-bold text-white">
                  Nenhuma publicação encontrada nesta seção
                </div>
                <p className="text-xs text-slate-200/85">
                  Tente selecionar o filtro "Todos" ou limpar a busca para ver os atos oficiais mais recentes.
                </p>
              </div>
            ) : (
              filteredEntries.map((g) => {
                if (g.isMinisterialAppointment) {
                  const scopeMeta = getGovernmentScopeLabel(g.appointmentScope || g.nationScope || 'uk');
                  const instLabel = g.instrumentType
                    ? formatConstitutionalInstrument(g.instrumentType).label
                    : 'Entrega dos Selos de Ofício';
                  return (
                    <article
                      key={g.id}
                      className="rounded-2xl overflow-hidden border-2 border-[#D4AF37] bg-[#FAF8F5] text-[#0B192C] shadow-lg"
                    >
                      <div className="px-4 sm:px-5 py-2.5 bg-[#0B192C] border-b border-[#D4AF37] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <RoyalCoatOfArmsSvg className="w-6 h-6 shrink-0" />
                          <span className="font-bold uppercase tracking-[0.14em] text-[#F5D77A]">
                            Gazeta Real · Nomeações · {scopeMeta.short}
                          </span>
                        </div>
                        <span className="font-mono-num text-[#F5D77A]/90 shrink-0">
                          {g.createdAt ? new Date(g.createdAt).toLocaleDateString('pt-BR') : '—'}
                        </span>
                      </div>

                      <div className="p-4 sm:p-5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="font-display text-base sm:text-lg font-bold text-[#0B192C] leading-snug">
                            {g.title}
                          </h2>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#0B192C]/10 border border-[#D4AF37] text-[#6B4E0D] text-[10px] font-bold uppercase tracking-wider shrink-0">
                            {instLabel}
                          </span>
                        </div>

                        <p className="font-serif text-xs sm:text-sm text-[#1A2940] leading-relaxed whitespace-pre-line">
                          {g.body}
                        </p>

                        <div className="pt-2 border-t border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5C4B20]">
                          <span className="font-semibold">Chancelaria Real · {g.authorName}</span>
                          <span>{formatRelativeTime(g.createdAt)}</span>
                        </div>

                        <AttachmentBadges
                          docUrl={g.docUrl}
                          pdfName={g.pdfName}
                          pdfDataUrl={g.pdfDataUrl}
                        />
                      </div>
                    </article>
                  );
                }

                const matched = OFFICIAL_JOURNAL_POWERS.find((oj) => oj.id === g.type);
                const badgeLabel =
                  g.type === 'royal_assent'
                    ? 'Sanção Real · Coroa Britânica'
                    : g.type === 'bar_association' || isBarAssociationGazetteItem(g)
                    ? 'Gazeta Real · Ordem dos Advogados'
                    : g.type === 'electoral_commission' || isElectoralCommissionGazetteItem(g)
                    ? 'Gazeta Real · Comissão Eleitoral'
                    : matched?.label || 'Gazeta Oficial do Reino Unido';
                return (
                  <article
                    key={g.id}
                    className="bg-[#0B192C]/75 backdrop-blur-md border border-[#D4AF37]/35 rounded-2xl p-4 sm:p-5 space-y-2.5 shadow-lg hover:border-[#D4AF37]/65 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-bold uppercase tracking-wide text-[#D4AF37]">
                          {badgeLabel}
                        </span>
                        <span className="text-slate-300">· {g.authorName}</span>
                      </div>
                      <span className="font-mono-num text-[11px] text-slate-300 shrink-0">
                        {formatRelativeTime(g.createdAt)}
                        {g.createdAt ? ` · ${new Date(g.createdAt).toLocaleDateString('pt-BR')}` : ''}
                      </span>
                    </div>

                    <h2 className="font-display text-base sm:text-lg font-bold text-white leading-snug">
                      {g.title}
                    </h2>

                    <p className="text-xs sm:text-sm text-blue-100/85 leading-relaxed whitespace-pre-line">
                      {g.body}
                    </p>

                    <AttachmentBadges
                      docUrl={g.docUrl}
                      pdfName={g.pdfName}
                      pdfDataUrl={g.pdfDataUrl}
                    />
                  </article>
                );
              })
            )}
          </div>
          )}
        </div>

        {/* Painel de Publicação Oficial (somente autoridades autorizadas) */}
        <aside className="lg:col-span-4 bg-[#0B192C]/75 backdrop-blur-md border border-[#D4AF37]/40 rounded-2xl p-5 space-y-3.5 h-fit shadow-lg">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <h2 className="font-display text-lg font-bold text-white">Publicar na Gazeta Oficial</h2>
          </div>
          <p className="text-xs text-slate-200/85 leading-relaxed">
            Atos oficiais publicados pelas autoridades competentes dos Poderes do Reino Unido e Regiões Devolvidas.
          </p>

          {isImprisoned ? (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-100">
              Você está cumprindo pena no Sistema Penitenciário e não pode publicar atos oficiais.
            </div>
          ) : allowedJournalTypes.length === 0 ? (
            <div className="p-3.5 rounded-xl bg-[#0B192C]/70 border border-[#D4AF37]/25 text-xs text-slate-200/85 space-y-2">
              <p className="text-white font-semibold">Acesso exclusivo de autoridades oficiais</p>
              <p>
                Apenas integrantes da Família Real, Primeiro-Ministro/Ministros, Parlamento Nacional, Parlamentos e Executivos Regionais, Suprema Corte, Ordem dos Advogados ou Comissão Eleitoral podem publicar diretamente na Gazeta Oficial.
              </p>
            </div>
          ) : (
            <form onSubmit={handlePublishGazette} className="space-y-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-200">Seção Oficial</span>
                <select
                  value={effectiveGazType}
                  onChange={(e) => setGazType(e.target.value as GazetteEntry['type'])}
                  className="mt-1 w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4AF37]/30 bg-[#0B192C]/85 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                >
                  {OFFICIAL_JOURNAL_POWERS.filter((oj) =>
                    allowedJournalTypes.includes(oj.id as GazetteEntry['type'])
                  ).map((oj) => (
                    <option key={oj.id} value={oj.id} className="bg-[#0B192C] text-white">
                      {oj.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-200">Título / Ementa</span>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={gazTitle}
                  onChange={(e) => setGazTitle(e.target.value)}
                  placeholder="Ex: Nomeação Ministerial, Decreto ou Lei..."
                  className="mt-1 w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D4AF37]/30 bg-[#0B192C]/85 text-xs text-white placeholder:text-slate-300/60 focus:outline-none focus:border-[#D4AF37]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-200">Texto Oficial</span>
                <textarea
                  rows={5}
                  required
                  maxLength={1000}
                  value={gazBody}
                  onChange={(e) => setGazBody(e.target.value)}
                  placeholder="Redija o teor oficial do ato para publicação na Gazeta..."
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[#D4AF37]/30 bg-[#0B192C]/85 text-xs text-white placeholder:text-slate-300/60 focus:outline-none focus:border-[#D4AF37]"
                />
              </label>

              <AttachmentPicker
                compact
                docUrl={gazDocUrl}
                pdfName={gazPdfName}
                pdfDataUrl={gazPdfDataUrl}
                onChangeDocUrl={setGazDocUrl}
                onChangePdf={(name, data) => {
                  setGazPdfName(name);
                  setGazPdfDataUrl(data);
                }}
                onError={onNotify}
              />

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C255] text-[#0B192C] text-xs font-bold transition-colors disabled:opacity-50"
              >
                {busy ? 'Publicando...' : 'Publicar na Gazeta Oficial'}
              </button>
            </form>
          )}
        </aside>
      </div>
      </div>
    </div>
  );
}
