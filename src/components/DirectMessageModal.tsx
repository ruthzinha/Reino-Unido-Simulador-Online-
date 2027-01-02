import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Mail,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { getParty } from '../data/ukData';
import type { ChatMessage, Citizen, GameSnapshot } from '../types/game';
import { deleteChatMessage, sendChatMessage } from '../services/worldService';
import { formatRelativeTime } from '../utils/citizenOffices';
import { isCitizenCurrentlyImprisoned } from '../utils/moderation';
import { listDmThreadsForUser, makeDmChannelId } from '../utils/dmChannel';
import { CitizenAvatar, CrownSvg } from './UkSymbols';
import { ChatMessageText } from './ChatMessageText';

interface DirectMessageModalProps {
  open: boolean;
  initialPeer: Citizen | null;
  me: Citizen;
  citizens: Citizen[];
  chats: Record<string, ChatMessage[]>;
  sessionToken: string | null;
  onClose: () => void;
  onSnapshot: (snap: GameSnapshot) => void;
  onOpenProfile?: (citizen: Citizen) => void;
  onNotify: (msg: string) => void;
}

export function DirectMessageModal({
  open,
  initialPeer,
  me,
  citizens,
  chats,
  sessionToken,
  onClose,
  onSnapshot,
  onOpenProfile,
  onNotify,
}: DirectMessageModalProps) {
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(initialPeer?.userId || null);
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedPeerId(initialPeer?.userId || null);
      setSearchQuery('');
      setDraft('');
    }
  }, [open, initialPeer?.userId]);

  const threads = useMemo(
    () => listDmThreadsForUser(chats, me.userId, citizens),
    [chats, me.userId, citizens]
  );

  const selectedPeer = useMemo(() => {
    if (!selectedPeerId) return null;
    if (initialPeer?.userId === selectedPeerId) return initialPeer;
    return citizens.find((c) => c.userId === selectedPeerId) || null;
  }, [selectedPeerId, initialPeer, citizens]);

  const activeChannelId = useMemo(
    () => (selectedPeer ? makeDmChannelId(me.userId, selectedPeer.userId) : null),
    [me.userId, selectedPeer]
  );

  const activeMessages = useMemo(() => {
    if (!activeChannelId) return [];
    return [...(chats[activeChannelId] || [])]
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .slice(-50);
  }, [activeChannelId, chats]);

  useEffect(() => {
    if (open && selectedPeerId) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, selectedPeerId, activeMessages.length]);

  const searchCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return citizens
      .filter(
        (c) =>
          c.userId !== me.userId &&
          (c.politicalName.toLowerCase().includes(q) ||
            (c.handle || '').toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [searchQuery, citizens, me.userId]);

  if (!open) return null;

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeChannelId || !selectedPeer) return;
    setBusy(true);
    try {
      const next = await sendChatMessage(activeChannelId, text, sessionToken);
      onSnapshot(next);
      setDraft('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível enviar a mensagem.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteMessage(messageId: string) {
    if (!activeChannelId || deletingId) return;
    setDeletingId(messageId);
    try {
      const next = await deleteChatMessage(activeChannelId, messageId, sessionToken);
      onSnapshot(next);
      onNotify('Mensagem apagada permanentemente.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível apagar a mensagem.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl h-[82vh] max-h-[680px] rounded-3xl bg-[#122354] border border-[#D4AF37]/40 text-white shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#182C61]/85 border-b border-[#D4AF37]/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedPeer && (
              <button
                type="button"
                onClick={() => setSelectedPeerId(null)}
                className="sm:hidden p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white shrink-0"
                aria-label="Voltar às conversas"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="w-8 h-8 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-[#F5D77A]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-white leading-tight truncate">
                Mensagens Diretas
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Caixa postal privada 1-a-1 entre cidadãos e autoridades
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white shrink-0"
            aria-label="Fechar mensagens"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Split body: Inbox list + Active chat */}
        <div className="flex-1 flex min-h-0">
          {/* Left: Inbox & Search */}
          <div
            className={`w-full sm:w-72 border-r border-white/10 bg-[#122354] flex flex-col min-h-0 ${
              selectedPeer ? 'hidden sm:flex' : 'flex'
            }`}
          >
            <div className="p-3 border-b border-white/10">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Iniciar conversa (@usuario)..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 focus:border-[#D4AF37]/60 text-xs text-white placeholder:text-slate-400 outline-none"
                />
              </div>
              {searchQuery.trim() && (
                <div className="mt-2 space-y-1 max-h-44 overflow-y-auto">
                  {searchCandidates.length === 0 ? (
                    <p className="text-[11px] text-slate-400 px-2 py-1.5">
                      Nenhum cidadão encontrado.
                    </p>
                  ) : (
                    searchCandidates.map((cand) => (
                      <button
                        key={cand.userId}
                        type="button"
                        onClick={() => {
                          setSelectedPeerId(cand.userId);
                          setSearchQuery('');
                        }}
                        className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-left transition-colors"
                      >
                        <CitizenAvatar
                          avatarUrl={cand.avatarUrl}
                          avatar={cand.avatar}
                          name={cand.politicalName}
                          partyColor={getParty(cand.party).color}
                          sizeClass="w-8 h-8"
                          textClass="text-xs"
                          roundedClass="rounded-full"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {cand.politicalName}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono-num truncate">
                            @{cand.handle || cand.userId.slice(0, 8)}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/5">
              {threads.length === 0 ? (
                <div className="p-5 text-center space-y-1.5">
                  <Mail className="w-7 h-7 text-[#D4AF37]/40 mx-auto" />
                  <p className="text-xs font-semibold text-slate-300">
                    Nenhuma conversa iniciada
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Busque um jogador acima ou clique no ícone de envelope no Perfil Completo de qualquer cidadão.
                  </p>
                </div>
              ) : (
                threads.map((t) => {
                  const active = selectedPeerId === t.peerId;
                  const pName = t.peer?.politicalName || 'Cidadão';
                  return (
                    <button
                      key={t.channelId}
                      type="button"
                      onClick={() => setSelectedPeerId(t.peerId)}
                      className={`w-full px-3.5 py-3 flex items-center gap-2.5 text-left transition-colors ${
                        active
                          ? 'bg-[#D4AF37]/15 border-l-2 border-[#D4AF37]'
                          : 'hover:bg-white/5 border-l-2 border-transparent'
                      }`}
                    >
                      <CitizenAvatar
                        avatarUrl={t.peer?.avatarUrl}
                        avatar={t.peer?.avatar}
                        name={pName}
                        partyColor={getParty(t.peer?.party || 'IND').color}
                        sizeClass="w-10 h-10"
                        textClass="text-sm"
                        roundedClass="rounded-full"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-white truncate flex items-center gap-1">
                            {pName}
                            {t.peer?.verified && (
                              <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            )}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatRelativeTime(t.lastMessage.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300/85 truncate mt-0.5">
                          {t.lastMessage.authorId === me.userId ? 'Você: ' : ''}
                          {t.lastMessage.text}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Active Conversation */}
          <div
            className={`flex-1 flex flex-col min-h-0 bg-[#122354] ${
              selectedPeer ? 'flex' : 'hidden sm:flex'
            }`}
          >
            {!selectedPeer ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-[#182C61]/85 border border-[#D4AF37]/40 flex items-center justify-center">
                  <Mail className="w-6 h-6 text-[#D4AF37]" />
                </div>
                <h4 className="font-display text-lg font-bold text-white">
                  Suas Mensagens Diretas
                </h4>
                <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                  Selecione uma conversa à esquerda ou pesquise um cidadão para trocar mensagens privadas com sigilo.
                </p>
              </div>
            ) : (
              <>
                <div className="px-4 py-3 border-b border-white/10 bg-[#122354] flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenProfile?.(selectedPeer)}
                    className="flex items-center gap-2.5 text-left min-w-0 hover:opacity-90 transition-opacity"
                  >
                    <CitizenAvatar
                      avatarUrl={selectedPeer.avatarUrl}
                      avatar={selectedPeer.avatar}
                      name={selectedPeer.politicalName}
                      partyColor={getParty(selectedPeer.party).color}
                      sizeClass="w-9 h-9"
                      textClass="text-sm"
                      roundedClass="rounded-full"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-bold text-white truncate">
                          {selectedPeer.politicalName}
                        </span>
                        {selectedPeer.verified && (
                          <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        )}
                        {(selectedPeer.isRoyalty || selectedPeer.isRoyalMember) && (
                          <CrownSvg className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </div>
                      <div className="text-[10px] text-[#F5D77A]/85 font-mono-num truncate">
                        @{selectedPeer.handle || selectedPeer.userId.slice(0, 8)}
                      </div>
                    </div>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                  {activeMessages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-center text-xs text-slate-400">
                      Diga olá para iniciar sua conversa privada com{' '}
                      <strong className="text-white ml-1">{selectedPeer.politicalName}</strong>.
                    </div>
                  ) : (
                    activeMessages.map((msg) => {
                      const isMine = msg.authorId === me.userId;
                      const canDelete = isMine || Boolean(me.isRoyalty);
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                              isMine
                                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89225] text-[#071124] font-medium rounded-br-sm'
                                : 'bg-[#182C61]/85 border border-[#D4AF37]/40 text-slate-100 rounded-bl-sm'
                            }`}
                          >
                            <ChatMessageText text={msg.text} variant={isMine ? 'gold' : 'dark'} />
                          </div>
                          <div className={`flex items-center gap-1.5 mt-1 px-1 ${isMine ? 'flex-row-reverse' : ''}`}>
                            <span className="text-[10px] text-slate-400">
                              {formatRelativeTime(msg.createdAt)}
                            </span>
                            {canDelete && (
                              <button
                                type="button"
                                disabled={deletingId === msg.id}
                                onClick={() => handleDeleteMessage(msg.id)}
                                className="p-0.5 rounded text-slate-500 hover:text-rose-400 disabled:opacity-40 transition-colors"
                                title="Apagar mensagem"
                                aria-label="Apagar mensagem"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={endRef} />
                </div>

                {isCitizenCurrentlyImprisoned(me) ? (
                  <div className="p-3 border-t border-rose-500/40 bg-rose-950/60 text-xs text-rose-100 text-center shrink-0">
                    Você está detido(a) na Penitenciária de Sua Majestade e não possui acesso a chat até a soltura.
                  </div>
                ) : (
                  <form
                    onSubmit={handleSend}
                    className="p-3 border-t border-white/10 bg-[#122354] flex items-center gap-2 shrink-0"
                  >
                    <input
                      type="text"
                      maxLength={1000}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={`Mensagem ou link para ${selectedPeer.politicalName}...`}
                      className="flex-1 px-3.5 py-2.5 rounded-full bg-[#122354] border border-white/15 focus:border-[#D4AF37]/60 text-xs text-white placeholder:text-slate-400 outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !draft.trim()}
                      className="px-4 py-2.5 rounded-full bg-[#D4AF37] hover:bg-[#E8C966] disabled:opacity-45 text-[#071124] text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Enviar</span>
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
