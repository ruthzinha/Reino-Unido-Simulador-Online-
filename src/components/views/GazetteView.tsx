import React, { useMemo, useState } from 'react';
import { Crown, FileText, Landmark, Newspaper, ScrollText, Search, ShieldCheck, Users } from 'lucide-react';
import { OFFICIAL_JOURNAL_POWERS, UK_ASSETS } from '../../data/ukData';
import type { Citizen, GameSnapshot, GazetteEntry, WorldState } from '../../types/game';
import { publishGazette } from '../../services/worldService';
import { formatRelativeTime } from '../../utils/citizenOffices';
import { isCitizenCurrentlyImprisoned } from '../../utils/moderation';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { RoyalCoatOfArmsSvg } from '../UkSymbols';

export type GazetteFilterId = 'all' | 'atos_reais' | 'leis' | 'nomeacoes' | 'cidadania';

interface GazetteViewProps {
  world: WorldState;
  me: Citizen;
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
  { id: 'cidadania', label: 'Cidadania', icon: Users },
];

export function matchesGazetteFilter(entry: GazetteEntry, filter: GazetteFilterId): boolean {
  if (filter === 'all') return true;
  const text = `${entry.title || ''} ${entry.body || ''} ${entry.authorName || ''}`.toLowerCase();

  if (filter === 'atos_reais') {
    return (
      entry.type === 'royal_proclamation' ||
      entry.type === 'royal_assent' ||
      /(coroa|monarca|s\.m\.|proclamação real|ato real|casa real|sanção real|decreto real|selo real)/i.test(
        text
      )
    );
  }

  if (filter === 'leis') {
    if (/(renúnci|renunci|nota oficial de renúncia)/i.test(text)) {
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
    return /(nomea|posse|empossad|eleit[oa]|eleição interna|sabatina|gabinete|ministro|secretári[oa]|chanceler|tabeli[ãa]|juiz|primeiro-ministro|vice-primeiro-ministro|lorde presidente|vice-presidente|presidente d[ao]|mandato|comiss[aã]o eleitoral)/i.test(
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
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.body.toLowerCase().includes(q) ||
        entry.authorName.toLowerCase().includes(q)
      );
    });
  }, [gazette, filter, searchTerm]);

  const filterCounts = useMemo(() => {
    const counts: Record<GazetteFilterId, number> = {
      all: gazette.length,
      atos_reais: 0,
      leis: 0,
      nomeacoes: 0,
      cidadania: 0,
    };
    for (const g of gazette) {
      if (matchesGazetteFilter(g, 'atos_reais')) counts.atos_reais += 1;
      if (matchesGazetteFilter(g, 'leis')) counts.leis += 1;
      if (matchesGazetteFilter(g, 'nomeacoes')) counts.nomeacoes += 1;
      if (matchesGazetteFilter(g, 'cidadania')) counts.cidadania += 1;
    }
    return counts;
  }, [gazette]);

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
    <div className="space-y-5">
      {/* Banner Institucional da Gazeta Oficial */}
      <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#081736] via-[#10295B] to-[#3B1022] border border-amber-300/30 text-white shadow-lg">
        <img
          src={UK_ASSETS.westminster}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-15 mix-blend-luminosity"
        />
        <div className="relative p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-black/35 border border-amber-300/35 flex items-center justify-center shrink-0">
              <RoyalCoatOfArmsSvg className="w-9 h-9" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                Diário Oficial do Estado · The London Gazette
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight mt-0.5">
                Gazeta Oficial do Reino Unido
              </h1>
              <p className="text-xs sm:text-sm text-blue-100/85 mt-1 max-w-2xl">
                Registro público oficial de atos da Coroa, leis sancionadas, nomeações de Estado e registros civis de cidadania.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 bg-black/30 border border-white/15 rounded-2xl px-4 py-2.5">
            <FileText className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-blue-100/75">Publicações</div>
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
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 space-y-3 shadow-xs">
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
                        ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                        : 'bg-[var(--paper-2)] border-[var(--line)] text-[var(--ink-soft)] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                    <span
                      className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-md ${
                        active ? 'bg-slate-950/15 text-slate-950' : 'bg-black/25 text-blue-100/80'
                      }`}
                    >
                      {filterCounts[item.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[var(--ink-soft)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar atos, leis, nomeações ou cidadãos na Gazeta Oficial..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white placeholder:text-blue-100/45"
              />
            </div>
          </div>

          {/* Lista de Publicações */}
          <div className="space-y-3">
            {filteredEntries.length === 0 ? (
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-8 text-center space-y-2">
                <Newspaper className="w-8 h-8 text-amber-300/70 mx-auto" />
                <div className="font-display text-base font-bold text-white">
                  Nenhuma publicação encontrada nesta seção
                </div>
                <p className="text-xs text-[var(--ink-soft)]">
                  Tente selecionar o filtro "Todos" ou limpar a busca para ver os atos oficiais mais recentes.
                </p>
              </div>
            ) : (
              filteredEntries.map((g) => {
                const matched = OFFICIAL_JOURNAL_POWERS.find((oj) => oj.id === g.type);
                const badgeLabel =
                  g.type === 'royal_assent'
                    ? 'Sanção Real · Coroa Britânica'
                    : matched?.label || 'Gazeta Oficial do Reino Unido';
                return (
                  <article
                    key={g.id}
                    className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-4 sm:p-5 space-y-2.5 shadow-xs hover:border-amber-300/35 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-bold uppercase tracking-wide text-amber-300">
                          {badgeLabel}
                        </span>
                        <span className="text-[var(--ink-soft)]">· {g.authorName}</span>
                      </div>
                      <span className="font-mono-num text-[11px] text-[var(--ink-soft)] shrink-0">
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
        </div>

        {/* Painel de Publicação Oficial (somente autoridades autorizadas) */}
        <aside className="lg:col-span-4 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3.5 h-fit shadow-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0" />
            <h2 className="font-display text-lg font-bold text-white">Publicar na Gazeta Oficial</h2>
          </div>
          <p className="text-xs text-[var(--ink-soft)] leading-relaxed">
            Atos oficiais publicados pelas autoridades competentes dos Poderes do Reino Unido e Regiões Devolvidas.
          </p>

          {isImprisoned ? (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-100">
              Você está cumprindo pena no Sistema Penitenciário e não pode publicar atos oficiais.
            </div>
          ) : allowedJournalTypes.length === 0 ? (
            <div className="p-3.5 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] text-xs text-[var(--ink-soft)] space-y-2">
              <p className="text-white font-semibold">Acesso exclusivo de autoridades oficiais</p>
              <p>
                Apenas integrantes da Família Real, Primeiro-Ministro/Ministros, Parlamento Nacional, Parlamentos e Executivos Regionais, Suprema Corte ou Comissão Eleitoral podem publicar diretamente na Gazeta Oficial.
              </p>
            </div>
          ) : (
            <form onSubmit={handlePublishGazette} className="space-y-3">
              <label className="block">
                <span className="text-xs font-semibold text-[var(--ink-soft)]">Seção Oficial</span>
                <select
                  value={effectiveGazType}
                  onChange={(e) => setGazType(e.target.value as GazetteEntry['type'])}
                  className="mt-1 w-full min-h-[42px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white"
                >
                  {OFFICIAL_JOURNAL_POWERS.filter((oj) =>
                    allowedJournalTypes.includes(oj.id as GazetteEntry['type'])
                  ).map((oj) => (
                    <option key={oj.id} value={oj.id}>
                      {oj.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-[var(--ink-soft)]">Título / Ementa</span>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={gazTitle}
                  onChange={(e) => setGazTitle(e.target.value)}
                  placeholder="Ex: Nomeação Ministerial, Decreto ou Lei..."
                  className="mt-1 w-full min-h-[42px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-[var(--ink-soft)]">Texto Oficial</span>
                <textarea
                  rows={5}
                  required
                  maxLength={1000}
                  value={gazBody}
                  onChange={(e) => setGazBody(e.target.value)}
                  placeholder="Redija o teor oficial do ato para publicação na Gazeta..."
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] text-xs text-white"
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
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors disabled:opacity-50"
              >
                {busy ? 'Publicando...' : 'Publicar na Gazeta Oficial'}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
