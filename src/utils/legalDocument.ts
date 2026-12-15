import type { LegalArticle, LegalInciso, LegalParagraph } from '../types/game';

export function toRoman(num: number): string {
  const n = Math.max(1, Math.min(3999, Math.floor(num)));
  const table: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = n;
  let out = '';
  for (const [val, sym] of table) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function formatArticleLabel(indexZeroBased: number): string {
  const n = indexZeroBased + 1;
  return n <= 9 ? `Art. ${n}º` : `Art. ${n}.`;
}

export function formatParagraphLabel(indexZeroBased: number, isUnique?: boolean): string {
  if (isUnique) return 'Parágrafo único.';
  const n = indexZeroBased + 1;
  return n <= 9 ? `§ ${n}º` : `§ ${n}.`;
}

export function createEmptyInciso(seed = ''): LegalInciso {
  return {
    id: `inc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}${seed}`,
    text: '',
  };
}

export function createEmptyParagraph(isUnique = false): LegalParagraph {
  return {
    id: `par_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    isUnique,
    text: '',
    incisos: [],
  };
}

export function createEmptyArticle(): LegalArticle {
  return {
    id: `art_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    caput: '',
    incisos: [],
    paragraphs: [],
  };
}

export function sanitizeLegalArticles(raw: unknown): LegalArticle[] {
  if (!Array.isArray(raw)) return [];
  const cleanIncisos = (arr: unknown): LegalInciso[] => {
    if (!Array.isArray(arr)) return [];
    return arr
      .slice(0, 30)
      .map((item, idx): LegalInciso | null => {
        const obj = (item || {}) as Record<string, unknown>;
        const text = typeof obj.text === 'string' ? obj.text.trim().slice(0, 500) : '';
        if (!text) return null;
        return {
          id: typeof obj.id === 'string' && obj.id ? obj.id.slice(0, 48) : `inc_${idx}_${Date.now()}`,
          text,
        };
      })
      .filter((x): x is LegalInciso => x !== null);
  };

  return raw
    .slice(0, 40)
    .map((item, idx): LegalArticle | null => {
      const obj = (item || {}) as Record<string, unknown>;
      const caput = typeof obj.caput === 'string' ? obj.caput.trim().slice(0, 900) : '';
      const incisos = cleanIncisos(obj.incisos);
      const rawPars = Array.isArray(obj.paragraphs) ? obj.paragraphs : [];
      const paragraphs: LegalParagraph[] = rawPars
        .slice(0, 20)
        .map((p, pIdx): LegalParagraph | null => {
          const pObj = (p || {}) as Record<string, unknown>;
          const text = typeof pObj.text === 'string' ? pObj.text.trim().slice(0, 700) : '';
          const pIncisos = cleanIncisos(pObj.incisos);
          if (!text && pIncisos.length === 0) return null;
          return {
            id: typeof pObj.id === 'string' && pObj.id ? pObj.id.slice(0, 48) : `par_${idx}_${pIdx}`,
            isUnique: Boolean(pObj.isUnique),
            text,
            incisos: pIncisos,
          };
        })
        .filter((x): x is LegalParagraph => x !== null);

      if (!caput && incisos.length === 0 && paragraphs.length === 0) return null;
      return {
        id: typeof obj.id === 'string' && obj.id ? obj.id.slice(0, 48) : `art_${idx}_${Date.now()}`,
        caput: caput || 'Disposição regulamentar:',
        incisos,
        paragraphs,
      };
    })
    .filter((x): x is LegalArticle => x !== null);
}

export function formatLegalDocumentText(opts: {
  kind: 'bill' | 'decree' | 'royal_decree';
  number?: string;
  title: string;
  summary: string;
  articles: LegalArticle[];
  scopeLabel?: string;
}): string {
  const headerKind =
    opts.kind === 'royal_decree'
      ? 'DECRETO REAL DE SUA MAJESTADE'
      : opts.kind === 'decree'
      ? 'DECRETO EXECUTIVO'
      : 'PROJETO DE LEI';

  const lines: string[] = [];
  const head = [headerKind, opts.number ? `Nº ${opts.number}` : '', opts.scopeLabel ? `(${opts.scopeLabel})` : '']
    .filter(Boolean)
    .join(' · ');
  lines.push(head);
  lines.push((opts.title || 'Sem título').trim().toUpperCase());
  lines.push('');
  if (opts.summary.trim()) {
    lines.push(`EMENTA: ${opts.summary.trim()}`);
    lines.push('');
  }

  const validArticles = sanitizeLegalArticles(opts.articles);
  validArticles.forEach((art, aIdx) => {
    lines.push(`${formatArticleLabel(aIdx)} ${art.caput}`);
    art.incisos.forEach((inc, iIdx) => {
      const endChar = iIdx === art.incisos.length - 1 ? '.' : ';';
      lines.push(`  ${toRoman(iIdx + 1)} – ${inc.text}${inc.text.endsWith('.') || inc.text.endsWith(';') ? '' : endChar}`);
    });
    let regularCount = 0;
    art.paragraphs.forEach((par) => {
      const useUnique = Boolean(par.isUnique && art.paragraphs.length === 1) || Boolean(par.isUnique);
      const label = useUnique ? 'Parágrafo único.' : formatParagraphLabel(regularCount++);
      lines.push(`${label} ${par.text}`);
      par.incisos.forEach((pInc, piIdx) => {
        const endChar = piIdx === par.incisos.length - 1 ? '.' : ';';
        lines.push(`  ${toRoman(piIdx + 1)} – ${pInc.text}${pInc.text.endsWith('.') || pInc.text.endsWith(';') ? '' : endChar}`);
      });
    });
    lines.push('');
  });

  return lines.join('\n').trim();
}

export function buildVerificationCode(prefix: string, seed = ''): string {
  const cleanSeed = seed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
  const rand = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const ts = Date.now().toString(36).toUpperCase().slice(-4);
  return `${prefix}-${cleanSeed || 'UK'}${ts}-${rand}`.slice(0, 22);
}

export function formatBrazilianDateTime(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString('pt-BR');
  }
}
