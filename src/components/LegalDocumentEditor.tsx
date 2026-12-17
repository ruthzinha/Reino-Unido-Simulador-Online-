import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  FileCheck2,
  ListPlus,
  Plus,
  ScrollText,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { ElectronicSignature, LegalArticle, RoyalSealStamp } from '../types/game';
import {
  createEmptyArticle,
  createEmptyInciso,
  createEmptyParagraph,
  formatArticleLabel,
  formatBrazilianDateTime,
  formatLegalDocumentText,
  formatParagraphLabel,
  toRoman,
} from '../utils/legalDocument';
import { RoyalBritishSealSvg, RoyalCoatOfArmsSvg, RoyalSealBadge } from './UkSymbols';

interface LegalDocumentEditorProps {
  kind: 'bill' | 'decree' | 'royal_decree';
  title: string;
  onChangeTitle: (value: string) => void;
  summary: string;
  onChangeSummary: (value: string) => void;
  articles: LegalArticle[];
  onChangeArticles: (next: LegalArticle[]) => void;
  scopeLabel?: string;
  titlePlaceholder?: string;
  summaryPlaceholder?: string;
  summaryLabel?: string;
}

export function LegalDocumentEditor({
  kind,
  title,
  onChangeTitle,
  summary,
  onChangeSummary,
  articles,
  onChangeArticles,
  scopeLabel,
  titlePlaceholder = 'Título do ato normativo',
  summaryPlaceholder = 'Ementa oficial (síntese do objeto da norma)...',
  summaryLabel = 'Ementa / Disposição Inicial',
}: LegalDocumentEditorProps) {
  const [showPreview, setShowPreview] = useState(true);

  const previewText = useMemo(
    () =>
      formatLegalDocumentText({
        kind,
        title,
        summary,
        articles,
        scopeLabel,
      }),
    [kind, title, summary, articles, scopeLabel]
  );

  function addArticle() {
    onChangeArticles([...articles, createEmptyArticle()]);
  }

  function removeArticle(artId: string) {
    onChangeArticles(articles.filter((a) => a.id !== artId));
  }

  function moveArticle(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= articles.length) return;
    const copy = [...articles];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChangeArticles(copy);
  }

  function updateArticleCaput(artId: string, caput: string) {
    onChangeArticles(articles.map((a) => (a.id === artId ? { ...a, caput } : a)));
  }

  function addArticleInciso(artId: string) {
    onChangeArticles(
      articles.map((a) =>
        a.id === artId ? { ...a, incisos: [...a.incisos, createEmptyInciso()] } : a
      )
    );
  }

  function updateArticleInciso(artId: string, incId: string, text: string) {
    onChangeArticles(
      articles.map((a) =>
        a.id === artId
          ? { ...a, incisos: a.incisos.map((i) => (i.id === incId ? { ...i, text } : i)) }
          : a
      )
    );
  }

  function removeArticleInciso(artId: string, incId: string) {
    onChangeArticles(
      articles.map((a) =>
        a.id === artId ? { ...a, incisos: a.incisos.filter((i) => i.id !== incId) } : a
      )
    );
  }

  function addParagraph(artId: string, isUnique = false) {
    onChangeArticles(
      articles.map((a) =>
        a.id === artId
          ? { ...a, paragraphs: [...a.paragraphs, createEmptyParagraph(isUnique)] }
          : a
      )
    );
  }

  function updateParagraph(artId: string, parId: string, patch: { text?: string; isUnique?: boolean }) {
    onChangeArticles(
      articles.map((a) =>
        a.id === artId
          ? {
              ...a,
              paragraphs: a.paragraphs.map((p) => (p.id === parId ? { ...p, ...patch } : p)),
            }
          : a
      )
    );
  }

  function removeParagraph(artId: string, parId: string) {
    onChangeArticles(
      articles.map((a) =>
        a.id === artId
          ? { ...a, paragraphs: a.paragraphs.filter((p) => p.id !== parId) }
          : a
      )
    );
  }

  function addParagraphInciso(artId: string, parId: string) {
    onChangeArticles(
      articles.map((a) =>
        a.id === artId
          ? {
              ...a,
              paragraphs: a.paragraphs.map((p) =>
                p.id === parId ? { ...p, incisos: [...p.incisos, createEmptyInciso()] } : p
              ),
            }
          : a
      )
    );
  }

  function updateParagraphInciso(artId: string, parId: string, incId: string, text: string) {
    onChangeArticles(
      articles.map((a) =>
        a.id === artId
          ? {
              ...a,
              paragraphs: a.paragraphs.map((p) =>
                p.id === parId
                  ? {
                      ...p,
                      incisos: p.incisos.map((i) => (i.id === incId ? { ...i, text } : i)),
                    }
                  : p
              ),
            }
          : a
      )
    );
  }

  function removeParagraphInciso(artId: string, parId: string, incId: string) {
    onChangeArticles(
      articles.map((a) =>
        a.id === artId
          ? {
              ...a,
              paragraphs: a.paragraphs.map((p) =>
                p.id === parId
                  ? { ...p, incisos: p.incisos.filter((i) => i.id !== incId) }
                  : p
              ),
            }
          : a
      )
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--paper)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
          <ScrollText className="w-4 h-4" />
          <span>Editor Legislativo & Executivo Estruturado</span>
        </div>
        <button
          type="button"
          onClick={() => setShowPreview((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px] font-semibold text-amber-200 hover:border-amber-400/50"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{showPreview ? 'Ocultar Prévia' : 'Visualizar Documento'}</span>
        </button>
      </div>

      {/* Título e Ementa */}
      <div className="space-y-2">
        <label className="block">
          <span className="text-[11px] font-semibold text-[var(--ink-soft)]">Título</span>
          <input
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder={titlePlaceholder}
            className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
          />
        </label>
        <label className="block">
          <span className="text-[11px] font-semibold text-[var(--ink-soft)]">{summaryLabel}</span>
          <textarea
            rows={2}
            required
            maxLength={600}
            value={summary}
            onChange={(e) => onChangeSummary(e.target.value)}
            placeholder={summaryPlaceholder}
            className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
          />
        </label>
      </div>

      {/* Artigos, Parágrafos e Incisos Dinâmicos */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            Artigos, Parágrafos & Incisos ({articles.length})
          </span>
          <button
            type="button"
            onClick={addArticle}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar {formatArticleLabel(articles.length)}</span>
          </button>
        </div>

        {articles.length === 0 ? (
          <div className="p-3 rounded-xl border border-dashed border-[var(--line)] text-[11px] text-[var(--ink-soft)]">
            Clique em <strong>Adicionar Art. 1º</strong> para estruturar o texto em artigos, parágrafos (§ 1º / Parágrafo único) e incisos (I, II, III...).
          </div>
        ) : (
          <div className="space-y-2.5">
            {articles.map((art, aIdx) => {
              let regularParIndex = 0;
              return (
                <div
                  key={art.id}
                  className="p-3 rounded-xl border border-[var(--line)] bg-[var(--card)] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[11px]">
                      {formatArticleLabel(aIdx)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={aIdx === 0}
                        onClick={() => moveArticle(aIdx, -1)}
                        className="p-1 rounded border border-[var(--line)] text-[var(--ink-soft)] disabled:opacity-35"
                        title="Mover artigo para cima"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={aIdx === articles.length - 1}
                        onClick={() => moveArticle(aIdx, 1)}
                        className="p-1 rounded border border-[var(--line)] text-[var(--ink-soft)] disabled:opacity-35"
                        title="Mover artigo para baixo"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeArticle(art.id)}
                        className="p-1 rounded border border-rose-500/35 text-rose-300 hover:bg-rose-500/15"
                        title="Remover artigo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={art.caput}
                    onChange={(e) => updateArticleCaput(art.id, e.target.value)}
                    placeholder={`Redação do caput do ${formatArticleLabel(aIdx)}...`}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-xs"
                  />

                  {/* Incisos diretos do Artigo */}
                  {art.incisos.length > 0 && (
                    <div className="pl-3 border-l-2 border-sky-500/40 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                        Incisos do {formatArticleLabel(aIdx)}
                      </div>
                      {art.incisos.map((inc, iIdx) => (
                        <div key={inc.id} className="flex items-center gap-1.5">
                          <span className="w-8 text-right font-mono-num text-[11px] font-bold text-sky-300 shrink-0">
                            {toRoman(iIdx + 1)} –
                          </span>
                          <input
                            type="text"
                            value={inc.text}
                            onChange={(e) => updateArticleInciso(art.id, inc.id, e.target.value)}
                            placeholder={`Texto do inciso ${toRoman(iIdx + 1)}...`}
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => removeArticleInciso(art.id, inc.id)}
                            className="p-1 text-rose-300 hover:text-rose-200"
                            title="Remover inciso"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Parágrafos do Artigo */}
                  {art.paragraphs.length > 0 && (
                    <div className="pl-3 border-l-2 border-amber-400/45 space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Parágrafos do {formatArticleLabel(aIdx)}
                      </div>
                      {art.paragraphs.map((par) => {
                        const label = par.isUnique
                          ? 'Parágrafo único.'
                          : formatParagraphLabel(regularParIndex++);
                        return (
                          <div
                            key={par.id}
                            className="p-2.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-amber-200">{label}</span>
                              <div className="flex items-center gap-2">
                                <label className="inline-flex items-center gap-1 text-[10px] text-[var(--ink-soft)] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(par.isUnique)}
                                    onChange={(e) =>
                                      updateParagraph(art.id, par.id, { isUnique: e.target.checked })
                                    }
                                  />
                                  <span>Parágrafo único</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => addParagraphInciso(art.id, par.id)}
                                  className="px-2 py-0.5 rounded bg-sky-600/30 border border-sky-400/35 text-sky-200 text-[10px] font-bold"
                                >
                                  + Inciso
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeParagraph(art.id, par.id)}
                                  className="p-1 text-rose-300"
                                  title="Remover parágrafo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <textarea
                              rows={2}
                              value={par.text}
                              onChange={(e) =>
                                updateParagraph(art.id, par.id, { text: e.target.value })
                              }
                              placeholder={`Texto do ${label}`}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs"
                            />
                            {par.incisos.length > 0 && (
                              <div className="pl-3 border-l border-sky-400/40 space-y-1">
                                {par.incisos.map((pInc, piIdx) => (
                                  <div key={pInc.id} className="flex items-center gap-1.5">
                                    <span className="w-7 text-right font-mono-num text-[10px] font-bold text-sky-300 shrink-0">
                                      {toRoman(piIdx + 1)} –
                                    </span>
                                    <input
                                      type="text"
                                      value={pInc.text}
                                      onChange={(e) =>
                                        updateParagraphInciso(art.id, par.id, pInc.id, e.target.value)
                                      }
                                      placeholder={`Inciso ${toRoman(piIdx + 1)} do parágrafo...`}
                                      className="flex-1 px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => removeParagraphInciso(art.id, par.id, pInc.id)}
                                      className="p-0.5 text-rose-300"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Botões de inserção dentro do Artigo */}
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => addArticleInciso(art.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600/25 border border-sky-400/35 text-sky-200 text-[11px] font-semibold"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      <span>+ Inciso ({toRoman(art.incisos.length + 1)})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => addParagraph(art.id, false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/35 text-amber-200 text-[11px] font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Parágrafo (§)</span>
                    </button>
                    {art.paragraphs.length === 0 && (
                      <button
                        type="button"
                        onClick={() => addParagraph(art.id, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-100 text-[11px] font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Parágrafo único</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pré-visualização do Documento Formatado */}
      {showPreview && (title.trim() || summary.trim() || articles.length > 0) && (
        <div className="p-3.5 rounded-xl bg-[#071226] border border-amber-400/30 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Documento Oficial Formatado (Prévia)</span>
          </div>
          <pre className="whitespace-pre-wrap font-serif text-xs leading-relaxed text-slate-100">
            {previewText}
          </pre>
        </div>
      )}
    </div>
  );
}

interface LegalDocumentViewProps {
  articles?: LegalArticle[];
  formattedText?: string;
  electronicSignature?: ElectronicSignature;
  royalSeal?: RoyalSealStamp;
  compact?: boolean;
}

export function LegalDocumentView({
  articles,
  formattedText,
  electronicSignature,
  royalSeal,
  compact = false,
}: LegalDocumentViewProps) {
  const hasArticles = Boolean(articles && articles.length > 0);
  const [expanded, setExpanded] = useState(!compact);

  if (!hasArticles && !formattedText && !electronicSignature && !royalSeal) {
    return null;
  }

  return (
    <div className="space-y-3 pt-1">
      {/* Official Royal Coat of Arms Document Header */}
      <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gradient-to-r from-[#0B1C3D] via-[#132B59] to-[#0B1C3D] border border-amber-400/40">
        <div className="flex items-center gap-3 min-w-0">
          <RoyalCoatOfArmsSvg className="w-11 h-11 shrink-0 drop-shadow" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              Reino Unido · Documento Oficial do Estado
            </div>
            <div className="text-xs font-serif italic text-white truncate">
              {royalSeal
                ? 'Dieu et mon droit · Sancionado e Validado pelo Selo Real'
                : 'Dieu et mon droit · Aguardando Selo Real da Coroa para Validação'}
            </div>
          </div>
        </div>
        {royalSeal ? (
          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[9px] font-bold uppercase shrink-0">
            Selo Real
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[9px] font-bold uppercase shrink-0">
            Em Tramitação
          </span>
        )}
      </div>
      {(hasArticles || formattedText) && (
        <div className="rounded-xl border border-amber-400/25 bg-[#071329]/90 overflow-hidden">
          <div className="px-3 py-2 bg-[#0B1C3D] border-b border-amber-400/20 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <ScrollText className="w-3.5 h-3.5" />
              <span>Texto Normativo Estruturado ({articles?.length || 0} artigo(s))</span>
            </span>
            {compact && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="text-[10px] font-bold text-amber-200 hover:underline"
              >
                {expanded ? 'Recolher texto' : 'Ler artigos na íntegra'}
              </button>
            )}
          </div>
          {expanded && (
            <div className="p-3 space-y-2.5 text-xs font-serif leading-relaxed text-slate-100">
              {hasArticles ? (
                articles!.map((art, aIdx) => {
                  let regularPar = 0;
                  return (
                    <div key={art.id} className="space-y-1">
                      <p>
                        <strong className="text-amber-300 font-sans">{formatArticleLabel(aIdx)}</strong>{' '}
                        {art.caput}
                      </p>
                      {art.incisos.map((inc, iIdx) => (
                        <p key={inc.id} className="pl-4 text-slate-200">
                          <strong className="font-sans text-sky-300">{toRoman(iIdx + 1)} –</strong>{' '}
                          {inc.text}
                        </p>
                      ))}
                      {art.paragraphs.map((par) => {
                        const label = par.isUnique
                          ? 'Parágrafo único.'
                          : formatParagraphLabel(regularPar++);
                        return (
                          <div key={par.id} className="pl-2 space-y-1">
                            <p className="text-slate-200">
                              <strong className="font-sans text-amber-200">{label}</strong>{' '}
                              {par.text}
                            </p>
                            {par.incisos.map((pInc, piIdx) => (
                              <p key={pInc.id} className="pl-5 text-slate-300">
                                <strong className="font-sans text-sky-300">
                                  {toRoman(piIdx + 1)} –
                                </strong>{' '}
                                {pInc.text}
                              </p>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  );
                })
              ) : (
                <pre className="whitespace-pre-wrap font-serif text-xs">{formattedText}</pre>
              )}
            </div>
          )}
        </div>
      )}

      {(electronicSignature || royalSeal) && (
        <div
          className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 ${
            royalSeal
              ? 'border-amber-400/55 bg-gradient-to-r from-[#1A1305] via-[#0B1730] to-[#1D1506]'
              : 'border-emerald-400/40 bg-emerald-950/25'
          }`}
        >
          {electronicSignature && (
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Assinatura Eletrônica Oficial</span>
              </div>
              <div className="text-xs font-bold text-white truncate">
                {electronicSignature.signerName}
              </div>
              <div className="text-[11px] text-amber-200 font-semibold">
                {electronicSignature.signerRole}
              </div>
              <div className="text-[10px] text-slate-300 font-mono-num">
                Data/Hora: {formatBrazilianDateTime(electronicSignature.signedAt)} · Autenticação:{' '}
                <strong className="text-amber-300">{electronicSignature.verificationCode}</strong>
              </div>
            </div>
          )}

          {royalSeal && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-400/60 bg-gradient-to-br from-amber-500/20 via-yellow-500/10 to-amber-600/20 shadow-[0_0_16px_rgba(245,158,11,0.18)] w-full">
              <div className="flex items-center gap-2.5">
                <div className="relative flex items-center justify-center p-2 rounded-xl bg-amber-500/30 border border-amber-400/50 shrink-0">
                  <RoyalCoatOfArmsSvg className="w-12 h-12 shrink-0 drop-shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
                </div>
                <div className="text-[10px] space-y-0.5">
                  <div className="font-bold uppercase tracking-wider text-amber-300">
                    Selo Real Dourado · {royalSeal.titleLabel}
                  </div>
                  <div className="font-bold text-amber-100">{royalSeal.monarchName}</div>
                  <div className="text-amber-200/85 font-mono-num">
                    {formatBrazilianDateTime(royalSeal.stampedAt)}
                  </div>
                  <div className="text-amber-300 font-mono-num">
                    Carimbo: {royalSeal.sealCode}
                  </div>
                </div>
              </div>
              <div className="text-center sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-amber-400/30 w-full sm:w-auto">
                <div className="font-serif italic text-base sm:text-lg font-bold text-amber-200 tracking-wider drop-shadow">
                  Elizabeth II, Regina
                </div>
                <div className="text-[9px] uppercase tracking-widest text-amber-300/80 font-sans">
                  Assinatura Oficial & Sanção da Rainha
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
