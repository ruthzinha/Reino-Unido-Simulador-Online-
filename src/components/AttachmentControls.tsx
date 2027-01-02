import React, { useState } from 'react';
import { Download, ExternalLink, FileText, Link2, Paperclip, X } from 'lucide-react';
import { readPdfAsDataUrl, sanitizeExternalDocUrl } from '../utils/attachments';

interface AttachmentPickerProps {
  docUrl: string;
  pdfName: string;
  pdfDataUrl: string;
  onChangeDocUrl: (val: string) => void;
  onChangePdf: (pdfName: string, pdfDataUrl: string) => void;
  onError?: (msg: string) => void;
  compact?: boolean;
}

export function AttachmentPicker({
  docUrl,
  pdfName,
  pdfDataUrl,
  onChangeDocUrl,
  onChangePdf,
  onError,
  compact = false,
}: AttachmentPickerProps) {
  const [busyPdf, setBusyPdf] = useState(false);

  async function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyPdf(true);
    try {
      const res = await readPdfAsDataUrl(file);
      onChangePdf(res.pdfName, res.pdfDataUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao anexar PDF.';
      onError?.(msg);
    } finally {
      setBusyPdf(false);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--paper-2)]/70 p-2.5">
      <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-12'} gap-2 items-center`}>
        <div className={compact ? 'relative' : 'sm:col-span-7 relative'}>
          <Link2 className="w-3.5 h-3.5 text-amber-300/80 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="url"
            value={docUrl}
            onChange={(e) => onChangeDocUrl(e.target.value)}
            onBlur={() => {
              if (!docUrl.trim()) return;
              try {
                const normalized = sanitizeExternalDocUrl(docUrl);
                if (normalized !== docUrl) onChangeDocUrl(normalized);
              } catch (err) {
                onError?.(err instanceof Error ? err.message : 'Link inválido.');
              }
            }}
            placeholder="Link do documento (Google Docs, Drive, etc.)"
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px] text-white placeholder:text-[var(--ink-soft)]"
          />
        </div>

        <div className={compact ? 'flex items-center gap-2' : 'sm:col-span-5 flex items-center gap-2'}>
          <label className="flex-1 cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#012169] hover:bg-[#1E3779] text-white text-[11px] font-bold">
            <Paperclip className="w-3.5 h-3.5" />
            <span>{busyPdf ? 'Lendo PDF...' : pdfDataUrl ? 'Trocar PDF' : 'Anexar PDF (até 400KB)'}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleFilePick}
              className="hidden"
            />
          </label>
          {pdfDataUrl && (
            <button
              type="button"
              onClick={() => onChangePdf('', '')}
              className="p-1.5 rounded-lg border border-rose-400/40 text-rose-300 hover:bg-rose-500/20"
              title="Remover PDF"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {(pdfDataUrl || docUrl.trim()) && (
        <div className="flex flex-wrap gap-2 text-[11px]">
          {docUrl.trim() && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/35 text-sky-200 max-w-full truncate">
              <ExternalLink className="w-3 h-3 shrink-0" />
              <span className="truncate">{docUrl.trim()}</span>
            </span>
          )}
          {pdfDataUrl && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-emerald-200">
              <FileText className="w-3 h-3 shrink-0" />
              <span>{pdfName || 'documento.pdf'}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

interface AttachmentBadgesProps {
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}

export function AttachmentBadges({ docUrl, pdfName, pdfDataUrl }: AttachmentBadgesProps) {
  const [viewerOpen, setViewerOpen] = useState(false);

  const safeHref = (() => {
    if (!docUrl) return '';
    try {
      return sanitizeExternalDocUrl(docUrl);
    } catch {
      return '';
    }
  })();

  if (!safeHref && !pdfDataUrl) return null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {safeHref && (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-[11px] font-semibold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir Link do Documento</span>
          </a>
        )}
        {pdfDataUrl && (
          <>
            <button
              type="button"
              onClick={() => setViewerOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Visualizar PDF ({pdfName || 'Anexo'})</span>
            </button>
            <a
              href={pdfDataUrl}
              download={pdfName || 'documento-reino-unido.pdf'}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar PDF</span>
            </a>
          </>
        )}
      </div>

      {viewerOpen && pdfDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setViewerOpen(false)}
        >
          <div
            className="w-full max-w-4xl h-[86vh] rounded-2xl bg-[#182C61]/85 border border-amber-300/35 text-white flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-emerald-300 shrink-0" />
                <span className="font-bold text-xs sm:text-sm truncate">
                  {pdfName || 'Documento Oficial (PDF)'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={pdfDataUrl}
                  download={pdfName || 'documento-reino-unido.pdf'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setViewerOpen(false)}
                  className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center"
                  aria-label="Fechar visualizador"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[#182C61]/85">
              <iframe
                title={pdfName || 'Visualizador de PDF'}
                src={pdfDataUrl}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
