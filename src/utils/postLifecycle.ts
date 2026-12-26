import type { JournalCategory } from '../types/game';

/** Limite oficial de caracteres para todos os modos de publicação. */
export const POST_MAX_LENGTH = 8000;

/** Tempo de vida das publicações: 14 dias exatos (336 horas). */
export const POST_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export function isPostExpired(
  post: { createdAt?: number } | null | undefined,
  now: number = Date.now()
): boolean {
  if (!post) return true;
  const ts = Number(post.createdAt || 0);
  if (!ts || !Number.isFinite(ts)) return false;
  return now - ts >= POST_TTL_MS;
}

export function filterActivePosts<T extends { createdAt?: number }>(
  posts: T[],
  now: number = Date.now()
): T[] {
  return (posts || []).filter((p) => !isPostExpired(p, now));
}

export function formatCompactRelativeTime(ts?: number, now: number = Date.now()): string {
  if (!ts) return 'agora';
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 45) return 'agora';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

export const JOURNAL_CATEGORIES: Array<{
  id: JournalCategory;
  label: string;
  badge: string;
  description: string;
  pillClass: string;
  activeClass: string;
}> = [
  {
    id: 'materia',
    label: 'Matéria',
    badge: 'MATÉRIA',
    description: 'Reportagem ou notícia apurada',
    pillClass: 'bg-[#D4AF37]/15 text-[#F5D77A] border-[#D4AF37]/40',
    activeClass: 'bg-[#D4AF37] text-[#071124] border-[#F5D77A]',
  },
  {
    id: 'opiniao',
    label: 'Opinião',
    badge: 'OPINIÃO',
    description: 'Editorial ou coluna assinada',
    pillClass: 'bg-sky-500/15 text-sky-200 border-sky-400/40',
    activeClass: 'bg-sky-400 text-[#071124] border-sky-200',
  },
  {
    id: 'urgente',
    label: 'Urgente',
    badge: 'URGENTE',
    description: 'Plantão ou notícia de última hora',
    pillClass: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
    activeClass: 'bg-rose-500 text-white border-rose-300',
  },
];

export function normalizeJournalCategory(value?: string | null): JournalCategory {
  if (value === 'opiniao' || value === 'urgente' || value === 'materia') {
    return value;
  }
  return 'materia';
}

export function getJournalCategoryMeta(category?: JournalCategory | string | null) {
  const norm = normalizeJournalCategory(category);
  return JOURNAL_CATEGORIES.find((c) => c.id === norm) || JOURNAL_CATEGORIES[0];
}
