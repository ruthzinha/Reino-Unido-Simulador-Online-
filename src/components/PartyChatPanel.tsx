import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Lock,
  MessageSquareLock,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { UKParty } from '../data/ukData';
import type { Citizen, PartyChatMessage } from '../types/game';
import {
  deletePartyChatMessage,
  PARTY_CHAT_TTL_MS,
  sendPartyChatMessage,
  subscribePartyChat,
} from '../services/partyChatService';
import { getLondonClockFormatted } from '../utils/electionCalendar';
import { CitizenAvatar } from './UkSymbols';

interface PartyChatPanelProps {
  party: UKParty;
  me: Citizen;
  isOfficer: boolean;
  myRoleLabel: string;
  onNotify: (msg: string) => void;
}

const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>"']+)/gi;

function renderTextWithGoldLinks(text: string): React.ReactNode[] {
  const parts = text.split(URL_SPLIT_REGEX);
  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#f5d77a] underline decoration-[#d4af37]/70 hover:text-amber-200 break-all font-medium"
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function formatExpiryLabel(expiresAtMs: number): string {
  const remainingMs = Math.max(0, expiresAtMs - Date.now());
  const remainingHours = Math.ceil(remainingMs / (60 * 60 * 1000));
  if (remainingHours >= 24) {
    const days = Math.ceil(remainingHours / 24);
    return `Expira em ${days}d`;
  }
  return `Expira em ${remainingHours}h`;
}

export function PartyChatPanel({
  party,
  me,
  isOfficer,
  myRoleLabel,
  onNotify,
}: PartyChatPanelProps) {
  const [messages, setMessages] = useState<PartyChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const isMember = me.party === party.code && party.code !== 'IND';

  useEffect(() => {
    if (!isMember) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribePartyChat(
        party.code,
        (next) => {
          setMessages(next);
          setLoading(false);
          setErrorMsg(null);
        },
        (err) => {
          setLoading(false);
          setErrorMsg(
            err.message ||
              'Não foi possível carregar o chat interno. Verifique sua filiação ao partido.'
          );
        }
      );
    } catch (err) {
      setLoading(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Chat interno indisponível fora da conexão Firebase.'
      );
    }

    return () => unsubscribe();
  }, [party.code, isMember]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  if (!isMember) {
    return (
      <div className="rounded-2xl border border-rose-400/35 bg-[#122354] p-6 text-center space-y-2 text-xs">
        <Lock className="w-7 h-7 text-rose-300 mx-auto" />
        <h3 className="font-display text-lg font-bold text-white">
          Acesso Restrito aos Filiados
        </h3>
        <p className="text-slate-300 max-w-md mx-auto">
          A Sede e o Chat Privado de {party.name} são exclusivos para cidadãos oficialmente filiados à legenda.
        </p>
      </div>
    );
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true);
    try {
      await sendPartyChatMessage(party.code, me, myRoleLabel, draft);
      setDraft('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(messageId: string) {
    try {
      await deletePartyChatMessage(party.code, messageId);
      setConfirmDeleteId(null);
      onNotify('Mensagem removida da sede do partido.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível apagar a mensagem.');
    }
  }

  const maxDays = Math.round(PARTY_CHAT_TTL_MS / (24 * 60 * 60 * 1000));

  return (
    <div className="rounded-2xl border border-[#d4af37]/35 bg-[#122354] overflow-hidden shadow-lg flex flex-col">
      {/* Cabeçalho Institucional da Sede */}
      <div className="px-5 py-4 bg-gradient-to-r from-[#182C61] via-[#122354] to-[#182C61] border-b border-[#d4af37]/25 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37] shrink-0">
            <MessageSquareLock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4af37]">
              Canal Privado · Somente Filiados ({party.code})
            </div>
            <h3 className="font-display text-lg font-bold text-white truncate">
              Sede / Chat do {party.shortName}
            </h3>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/35 text-[11px] font-semibold text-[#f5d77a]">
          <Clock className="w-3.5 h-3.5" />
          <span>Autodestruição em {maxDays} dias</span>
        </div>
      </div>

      {/* Aviso de sigilo e links */}
      <div className="px-5 py-2.5 bg-[#182C61]/85/80 border-b border-white/10 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
        <span>
          Mensagens visíveis apenas para filiados oficiais. Links (<span className="text-[#f5d77a]">https://</span>) são destacados automaticamente.
        </span>
        {isOfficer && (
          <span className="text-[#d4af37] font-semibold">
            Moderação da Mesa Diretora ativa
          </span>
        )}
      </div>

      {/* Área de mensagens */}
      <div className="p-4 sm:p-5 space-y-3 max-h-[440px] min-h-[260px] overflow-y-auto bg-[#122354]">
        {errorMsg ? (
          <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-100 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        ) : loading ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Carregando mensagens da sede do partido...
          </div>
        ) : messages.length === 0 ? (
          <div className="py-12 text-center space-y-1.5 text-xs text-slate-400">
            <MessageSquareLock className="w-8 h-8 text-[#d4af37]/40 mx-auto" />
            <div className="font-bold text-slate-200">
              Nenhuma conversa ativa nos últimos {maxDays} dias
            </div>
            <p>Envie a primeira mensagem estratégica para os filiados do {party.shortName}.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.authorId === me.userId;
            const canDelete = isMine || isOfficer;
            const isBoardMsg =
              msg.authorRoleLabel === 'Presidente' ||
              msg.authorRoleLabel === 'Vice-Presidente' ||
              msg.authorRoleLabel === 'Secretário-Geral';
            const londonTime = getLondonClockFormatted(new Date(msg.createdAtMs));

            return (
              <div
                key={msg.id}
                className={`p-3.5 rounded-2xl border space-y-2 text-xs ${
                  isMine
                    ? 'bg-[#182C61]/85 border-[#d4af37]/35 ml-0 sm:ml-10'
                    : 'bg-[#122354] border-white/10 mr-0 sm:mr-10'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CitizenAvatar
                      avatarUrl={msg.authorAvatarUrl}
                      avatar={msg.authorAvatar}
                      name={msg.authorName}
                      partyColor={party.color}
                      sizeClass="w-9 h-9"
                      textClass="text-sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-white truncate">
                          {msg.authorName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isBoardMsg
                              ? 'bg-[#d4af37]/20 text-[#f5d77a] border-[#d4af37]/40'
                              : 'bg-white/5 text-slate-300 border-white/15'
                          }`}
                        >
                          {msg.authorRoleLabel}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5 font-mono-num">
                        <span>Londres: {londonTime}</span>
                        <span>·</span>
                        <span className="text-amber-300/80">
                          {formatExpiryLabel(msg.expiresAtMs)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {canDelete && (
                    <div className="shrink-0">
                      {confirmDeleteId === msg.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(msg.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold"
                          >
                            Apagar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg bg-white/10 text-slate-200 text-[10px]"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(msg.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
                          title={isMine ? 'Apagar minha mensagem' : 'Remover mensagem (moderação)'}
                          aria-label="Apagar mensagem"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="text-slate-100 leading-relaxed whitespace-pre-wrap break-words pl-0.5">
                  {renderTextWithGoldLinks(msg.text)}
                </p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Caixa de envio */}
      <form
        onSubmit={handleSend}
        className="p-3.5 sm:p-4 bg-[#182C61]/85 border-t border-[#d4af37]/25 flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5"
      >
        <textarea
          rows={2}
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend(e);
            }
          }}
          placeholder={`Escreva para a sede do ${party.shortName} (links https:// viram clicáveis)...`}
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#122354] border border-white/15 focus:border-[#d4af37]/60 focus:outline-none text-xs text-white placeholder:text-slate-500 resize-none"
        />
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <span className="text-[10px] font-mono-num text-slate-400 sm:hidden">
            {draft.length}/1000
          </span>
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="px-4 py-2.5 rounded-xl bg-[#d4af37] hover:bg-amber-400 disabled:opacity-45 text-[#0b1120] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Enviando...' : 'Enviar'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
