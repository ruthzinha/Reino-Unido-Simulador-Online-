import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CrownSvg } from './UkSymbols';

export interface StorySlide {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  gradient: string;
  emoji: string;
  ctaLabel?: string;
  ctaAction?: () => void;
}

interface StoryViewerModalProps {
  stories: StorySlide[];
  initialIndex: number | null;
  onClose: () => void;
}

export function StoryViewerModal({ stories, initialIndex, onClose }: StoryViewerModalProps) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (initialIndex !== null) setIndex(initialIndex);
  }, [initialIndex]);

  useEffect(() => {
    if (initialIndex === null) return;
    const timer = setTimeout(() => {
      if (index < stories.length - 1) setIndex((i) => i + 1);
      else onClose();
    }, 6500);
    return () => clearTimeout(timer);
  }, [index, initialIndex, stories.length, onClose]);

  if (initialIndex === null || stories.length === 0) return null;
  const story = stories[Math.min(index, stories.length - 1)];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1A3B]/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`relative max-w-sm w-full h-[520px] rounded-3xl overflow-hidden bg-gradient-to-br ${story.gradient} border border-amber-300/35 shadow-2xl flex flex-col justify-between p-5 text-white`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Progress Bars */}
        <div className="space-y-3 relative z-10">
          <div className="flex gap-1.5">
            {stories.map((s, i) => (
              <div key={s.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-amber-300 transition-all duration-300 ${
                    i < index ? 'w-full' : i === index ? 'w-full' : 'w-0'
                  }`}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#121F46]/50 flex items-center justify-center text-sm shrink-0">
                {story.emoji}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate flex items-center gap-1">
                  {story.title}
                  <CrownSvg className="w-3 h-3 shrink-0" />
                </div>
                <div className="text-[10px] text-white/75 truncate">{story.subtitle}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-[#121F46]/50 hover:bg-[#121F46]/70 flex items-center justify-center"
              aria-label="Fechar destaque"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center Narrative */}
        <div className="relative z-10 space-y-3 text-center px-2">
          <div className="text-5xl select-none">{story.emoji}</div>
          <h3 className="font-display text-2xl font-bold leading-tight drop-shadow-sm">
            {story.title}
          </h3>
          <p className="text-sm text-white/90 leading-relaxed">{story.body}</p>
        </div>

        {/* Footer Controls */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="w-9 h-9 rounded-full bg-[#121F46]/50 disabled:opacity-30 flex items-center justify-center hover:bg-[#121F46]/70"
            aria-label="Destaque anterior"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {story.ctaLabel && story.ctaAction ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                story.ctaAction?.();
              }}
              className="px-5 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shadow-lg"
            >
              {story.ctaLabel}
            </button>
          ) : (
            <span className="text-[11px] text-white/70 font-mono-num">
              {index + 1} / {stories.length}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              if (index < stories.length - 1) setIndex((i) => i + 1);
              else onClose();
            }}
            className="w-9 h-9 rounded-full bg-[#121F46]/50 flex items-center justify-center hover:bg-[#121F46]/70"
            aria-label="Próximo destaque"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
