import type { Citizen } from '../types/game';

/**
 * Normaliza um handle/arroba removendo "@" inicial e espaços.
 */
export function normalizeCitizenHandle(citizen: Pick<Citizen, 'handle' | 'userId'>): string {
  const raw = (citizen.handle || citizen.userId.slice(0, 8) || '').trim();
  return raw.replace(/^@+/, '').toLowerCase();
}

/**
 * Extrai todos os handles mencionados (@usuario) em um texto.
 */
export function extractMentionHandles(text: string): string[] {
  if (!text) return [];
  const matches = new Set<string>();
  const regex = /(?:^|[\s([{"',;:!?.])@([a-zA-Z0-9._-]{2,32})/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    matches.add(m[1].toLowerCase());
  }
  return Array.from(matches);
}

/**
 * Localiza os cidadãos mencionados por @usuario em um texto, evitando auto-notificação e duplicatas.
 */
export function findMentionedCitizens(
  text: string,
  citizens: Citizen[],
  excludeUserId?: string
): Citizen[] {
  const handles = new Set(extractMentionHandles(text));
  if (handles.size === 0) return [];
  const seenIds = new Set<string>();
  const found: Citizen[] = [];
  for (const c of citizens) {
    if (!c?.userId || c.userId === excludeUserId || seenIds.has(c.userId)) continue;
    const h = normalizeCitizenHandle(c);
    if (h && handles.has(h)) {
      seenIds.add(c.userId);
      found.push(c);
    }
  }
  return found;
}

export interface ActiveMentionQuery {
  start: number;
  end: number;
  query: string;
}

/**
 * Detecta se o cursor está digitando uma menção "@..." ativa.
 */
export function getActiveMentionQuery(text: string, caretPos: number): ActiveMentionQuery | null {
  const safeCaret = Math.max(0, Math.min(text.length, caretPos));
  const before = text.slice(0, safeCaret);
  const match = before.match(/(?:^|[\s([{"'])@([a-zA-Z0-9._-]*)$/);
  if (!match) return null;
  const query = match[1] || '';
  const atIndex = before.lastIndexOf('@' + query);
  if (atIndex < 0) return null;
  return {
    start: atIndex,
    end: safeCaret,
    query: query.toLowerCase(),
  };
}

export function applyMentionSelection(
  text: string,
  active: ActiveMentionQuery,
  handle: string
): { nextText: string; nextCaret: number } {
  const cleanHandle = handle.replace(/^@+/, '');
  const insertion = `@${cleanHandle} `;
  const nextText = text.slice(0, active.start) + insertion + text.slice(active.end);
  return {
    nextText,
    nextCaret: active.start + insertion.length,
  };
}

export function filterMentionCandidates(
  citizens: Citizen[],
  query: string,
  limit = 6
): Citizen[] {
  const q = query.trim().toLowerCase();
  const scored: { cit: Citizen; score: number }[] = [];
  for (const c of citizens) {
    if (!c?.userId) continue;
    const handle = normalizeCitizenHandle(c);
    const name = (c.politicalName || '').toLowerCase();
    if (!q) {
      scored.push({ cit: c, score: c.popularity || 0 });
      continue;
    }
    if (handle.startsWith(q)) {
      scored.push({ cit: c, score: 1000 + (c.popularity || 0) });
    } else if (name.startsWith(q)) {
      scored.push({ cit: c, score: 800 + (c.popularity || 0) });
    } else if (handle.includes(q) || name.includes(q)) {
      scored.push({ cit: c, score: 500 + (c.popularity || 0) });
    }
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.cit);
}
