import React from 'react';
import { ExternalLink } from 'lucide-react';

interface ChatMessageTextProps {
  text: string;
  variant?: 'dark' | 'gold';
}

const URL_REGEX = /(https?:\/\/[^\s<>"{}|\\^`[\]]+|www\.[^\s<>"{}|\\^`[\]]+)/gi;
const TRAILING_PUNCT_REGEX = /[.,);:!?]+$/;

function normalizeSafeUrl(raw: string): string | null {
  const candidate = raw.toLowerCase().startsWith('www.') ? `https://${raw}` : raw;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Renders plain text chat messages while automatically turning valid http/https
 * (and www.) URLs into highlighted clickable links that open in a new tab.
 * Uses pure React elements with strict protocol validation (no dangerouslySetInnerHTML).
 */
export function ChatMessageText({ text, variant = 'dark' }: ChatMessageTextProps) {
  if (!text) return null;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(URL_REGEX.source, 'gi');

  while ((match = regex.exec(text)) !== null) {
    const matchStart = match.index;
    const rawMatch = match[0];

    if (matchStart > lastIndex) {
      nodes.push(text.slice(lastIndex, matchStart));
    }

    const trailingMatch = rawMatch.match(TRAILING_PUNCT_REGEX);
    const trailing = trailingMatch ? trailingMatch[0] : '';
    const urlPart = trailing ? rawMatch.slice(0, -trailing.length) : rawMatch;
    const safeHref = normalizeSafeUrl(urlPart);

    if (safeHref) {
      const linkClass =
        variant === 'gold'
          ? 'inline-flex items-center gap-1 underline underline-offset-2 font-semibold text-[#071124] decoration-[#071124]/60 hover:decoration-[#071124] bg-[#121F46]/40 hover:bg-[#121F46]/40 px-1.5 py-0.5 rounded-md break-all transition-colors'
          : 'inline-flex items-center gap-1 underline underline-offset-2 font-semibold text-sky-300 hover:text-sky-200 decoration-sky-400/70 bg-sky-500/15 hover:bg-sky-500/25 px-1.5 py-0.5 rounded-md break-all transition-colors';

      nodes.push(
        <a
          key={`${matchStart}-${urlPart}`}
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={linkClass}
          title={safeHref}
        >
          <span>{urlPart}</span>
          <ExternalLink className="w-3 h-3 shrink-0 inline" />
        </a>
      );
      if (trailing) nodes.push(trailing);
    } else {
      nodes.push(rawMatch);
    }

    lastIndex = matchStart + rawMatch.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <span className="whitespace-pre-wrap break-words">{nodes}</span>;
}
