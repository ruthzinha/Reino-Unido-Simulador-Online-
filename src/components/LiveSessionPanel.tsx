import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Radio,
  Volume2,
  VolumeX,
  Users,
  Send,
  MessageSquare,
  Gavel,
  CheckCircle2,
  XCircle,
  Crown,
  Hand,
  Sparkles,
  Settings,
  Trash2,
} from 'lucide-react';
import type {
  Citizen,
  LivePlenarySession,
  PlenaryInstitutionId,
  PlenaryMessage,
  PlenaryQueueItem,
  PlenarySpeaker,
  WorldState,
} from '../types/game';
import { CitizenAvatar } from './UkSymbols';
import { getParty, isUnaffiliatedParty } from '../data/ukData';
import { getActiveBundleOrThrow } from '../services/firestoreSync';

interface LiveSessionPanelProps {
  institutionId: PlenaryInstitutionId;
  institutionName: string;
  me: Citizen;
  world: WorldState;
  citizens?: Citizen[];
  isRoyalAdmin: boolean;
  isPresident: boolean;
  isVicePresident: boolean;
  userRoleTitle: string;
  queueButtonLabel?: string;
  onNotify: (msg: string) => void;
}

const DEFAULT_TOPICS: Record<PlenaryInstitutionId, string> = {
  commons: 'Ordem do Dia: Debates de Proposições Legislativas e Pronunciamentos Parlamentares',
  lords: 'Revisão Constitucional: Apreciação de Projetos e Pronunciamentos dos Lordes',
  scotland: 'Ordem do Dia: Matérias Devolvidas e Debates do Parlamento Escocês',
  wales: 'Ordem do Dia: Matérias Devolvidas e Debates do Senedd',
  northern_ireland: 'Ordem do Dia: Matérias Devolvidas e Debates de Stormont',
  supreme_court: 'Pauta de Julgamentos: Sustentações Orais e Controle de Constitucionalidade',
  electoral_commission: 'Sessão Plenária Eleitoral: Julgamento de Recursos e Registro de Pleitos',
};

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface RtcSignalEntry {
  sdp: RTCSessionDescriptionInit;
  from: string;
  to: string;
  sessionEpoch: number;
  ts: number;
}

interface RtcSignalingDoc {
  offers?: Record<string, RtcSignalEntry>;
  answers?: Record<string, RtcSignalEntry>;
}

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 1200): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onStateChange);
      resolve();
    }, timeoutMs);
    const onStateChange = () => {
      if (pc.iceGatheringState === 'complete') {
        window.clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onStateChange);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onStateChange);
  });
}

export function LiveSessionPanel({
  institutionId,
  institutionName,
  me,
  citizens = [],
  isRoyalAdmin,
  isPresident,
  isVicePresident,
  userRoleTitle,
  queueButtonLabel,
  onNotify,
}: LiveSessionPanelProps) {
  const canModerate = isPresident || isVicePresident || isRoyalAdmin;
  const isJudicial = institutionId === 'supreme_court' || institutionId === 'electoral_commission';
  const effectiveQueueLabel =
    queueButtonLabel || (isJudicial ? 'Solicitar Sustentação Oral' : 'Pedir a Palavra');

  const [session, setSession] = useState<LivePlenarySession>(() => ({
    institutionId,
    title: `Plenário & Sessão ao Vivo · ${institutionName}`,
    isOpen: true,
    activeTopic: DEFAULT_TOPICS[institutionId],
    speakers: [],
    queue: [],
    messages: [],
    updatedAt: Date.now(),
  }));
  const sessionRef = useRef<LivePlenarySession>(session);
  sessionRef.current = session;

  const [chatInput, setChatInput] = useState('');
  const [editingTopic, setEditingTopic] = useState(false);
  const [topicDraft, setTopicDraft] = useState('');
  const [busy, setBusy] = useState(false);

  // Audio / WebRTC state
  const [speakerVolumeMap, setSpeakerVolumeMap] = useState<Record<string, boolean>>({});
  const [localMuted, setLocalMuted] = useState(false);
  const [audioOutputMuted, setAudioOutputMuted] = useState(false);
  const [localStreamReady, setLocalStreamReady] = useState(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  const remoteAnalysersRef = useRef<Map<string, AnalyserNode>>(new Map());
  const peersRef = useRef<
    Map<
      string,
      {
        pc: RTCPeerConnection;
        audioEl: HTMLAudioElement;
        epoch: number;
        handledOfferTs?: number;
        handledAnswerTs?: number;
      }
    >
  >(new Map());
  const rafIdRef = useRef<number | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const mySpeakerSlot = useMemo(
    () => session.speakers.find((s) => s.userId === me.userId),
    [session.speakers, me.userId]
  );

  const amInQueue = useMemo(
    () => session.queue.some((q) => q.userId === me.userId),
    [session.queue, me.userId]
  );

  // Sync Plenary session document in Firestore (`extras/plenary_${institutionId}`)
  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    try {
      const { firestoreMod, db } = getActiveBundleOrThrow();
      const docRef = firestoreMod.doc(db, 'extras', `plenary_${institutionId}`);
      unsubscribe = firestoreMod.onSnapshot(
        docRef,
        (snapDoc) => {
          if (snapDoc.exists()) {
            const data = snapDoc.data() as Partial<LivePlenarySession>;
            setSession((prev) => ({
              ...prev,
              ...data,
              institutionId,
              speakers: Array.isArray(data.speakers) ? data.speakers : [],
              queue: Array.isArray(data.queue) ? data.queue : [],
              messages: Array.isArray(data.messages) ? data.messages : [],
            }));
          }
        },
        (err) => {
          console.warn('[Plenary] Real-time session listener:', err);
        }
      );
    } catch {
      const localKey = `plenary_session_${institutionId}`;
      const saved = localStorage.getItem(localKey);
      if (saved) {
        try {
          setSession(JSON.parse(saved));
        } catch {
          // ignore
        }
      }
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [institutionId]);

  // Transactional persistence to Firestore
  const persistSession = useCallback(
    async (updater: (prev: LivePlenarySession) => LivePlenarySession) => {
      try {
        const { firestoreMod, db } = getActiveBundleOrThrow();
        const docRef = firestoreMod.doc(db, 'extras', `plenary_${institutionId}`);
        await firestoreMod.runTransaction(db, async (tx) => {
          const snapDoc = await tx.get(docRef);
          const base: LivePlenarySession = snapDoc.exists()
            ? {
                institutionId,
                title: `Plenário & Sessão ao Vivo · ${institutionName}`,
                isOpen: true,
                activeTopic: DEFAULT_TOPICS[institutionId],
                ...(snapDoc.data() as Partial<LivePlenarySession>),
                speakers: Array.isArray((snapDoc.data() as Partial<LivePlenarySession>)?.speakers)
                  ? (snapDoc.data() as Partial<LivePlenarySession>).speakers!
                  : [],
                queue: Array.isArray((snapDoc.data() as Partial<LivePlenarySession>)?.queue)
                  ? (snapDoc.data() as Partial<LivePlenarySession>).queue!
                  : [],
                messages: Array.isArray((snapDoc.data() as Partial<LivePlenarySession>)?.messages)
                  ? (snapDoc.data() as Partial<LivePlenarySession>).messages!
                  : [],
                updatedAt: Date.now(),
              }
            : sessionRef.current;

          const next = updater(base);
          setSession(next);
          tx.set(docRef, {
            ...next,
            updatedAt: firestoreMod.serverTimestamp(),
          });
        });
      } catch {
        const next = updater(sessionRef.current);
        setSession(next);
        localStorage.setItem(`plenary_session_${institutionId}`, JSON.stringify(next));
      }
    },
    [institutionId, institutionName]
  );

  // Capture local microphone stream when user is promoted to one of the 4 speaker slots
  useEffect(() => {
    if (!mySpeakerSlot) {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      localAnalyserRef.current = null;
      setLocalStreamReady(false);
      setLocalMuted(false);
      return;
    }

    let isCancelled = false;

    async function initMic() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          onNotify('Navegador sem suporte a captura de áudio direto.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });

        if (isCancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = stream;
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          audioContextRef.current = new AudioCtx();
        }
        const source = audioContextRef.current.createMediaStreamSource(stream);
        const analyser = audioContextRef.current.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        localAnalyserRef.current = analyser;
        setLocalStreamReady(true);
      } catch {
        onNotify('Permita acesso ao microfone para transmitir sua voz no Plenário.');
      }
    }

    initMic();

    return () => {
      isCancelled = true;
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      localAnalyserRef.current = null;
      setLocalStreamReady(false);
    };
  }, [mySpeakerSlot?.userId, mySpeakerSlot?.joinedAt, onNotify]);

  // Monitor audio levels (local + remote speakers) for golden glow border
  useEffect(() => {
    const dataArray = new Uint8Array(128);
    let lastUpdate = 0;

    const tick = (now: number) => {
      if (now - lastUpdate > 120) {
        lastUpdate = now;
        const nextMap: Record<string, boolean> = {};

        if (localAnalyserRef.current && mySpeakerSlot && !localMuted) {
          localAnalyserRef.current.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          nextMap[me.userId] = sum / dataArray.length > 16;
        }

        remoteAnalysersRef.current.forEach((analyser, uid) => {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          nextMap[uid] = sum / dataArray.length > 14;
        });

        setSpeakerVolumeMap(nextMap);
      }
      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, [me.userId, mySpeakerSlot, localMuted]);

  // Sync audio output mute across all remote <audio> elements
  useEffect(() => {
    peersRef.current.forEach(({ audioEl }) => {
      audioEl.muted = audioOutputMuted;
    });
  }, [audioOutputMuted]);

  // WebRTC Peer Connection management & Firestore signaling (`extras/plenary_rtc_${institutionId}`)
  useEffect(() => {
    const activeSpeakerIds = new Set(session.speakers.map((s) => s.userId));

    // Close peers that are no longer on stage
    peersRef.current.forEach((entry, remoteUid) => {
      if (!activeSpeakerIds.has(remoteUid)) {
        entry.pc.close();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
        peersRef.current.delete(remoteUid);
        remoteAnalysersRef.current.delete(remoteUid);
      }
    });

    if (session.speakers.length === 0) return;

    let bundle: ReturnType<typeof getActiveBundleOrThrow> | null = null;
    try {
      bundle = getActiveBundleOrThrow();
    } catch {
      return;
    }

    const { firestoreMod, db } = bundle;
    const rtcRef = firestoreMod.doc(db, 'extras', `plenary_rtc_${institutionId}`);
    const amSpeaker = Boolean(mySpeakerSlot);

    const getOrCreatePeer = (remoteUid: string, epoch: number) => {
      const existing = peersRef.current.get(remoteUid);
      if (existing && existing.epoch === epoch) {
        return existing;
      }
      if (existing) {
        existing.pc.close();
        existing.audioEl.srcObject = null;
        existing.audioEl.remove();
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', 'true');
      audioEl.muted = audioOutputMuted;

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0];
        if (!remoteStream) return;
        audioEl.srcObject = remoteStream;
        audioEl.play().catch(() => {});

        try {
          if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            audioContextRef.current = new AudioCtx();
          }
          const src = audioContextRef.current.createMediaStreamSource(remoteStream);
          const analyser = audioContextRef.current.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          remoteAnalysersRef.current.set(remoteUid, analyser);
        } catch {
          // ignore WebAudio analyzer restrictions
        }
      };

      if (amSpeaker && localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      const entry: {
        pc: RTCPeerConnection;
        audioEl: HTMLAudioElement;
        epoch: number;
        handledOfferTs?: number;
        handledAnswerTs?: number;
      } = { pc, audioEl, epoch };
      peersRef.current.set(remoteUid, entry);
      return entry;
    };

    // Initiate offers to active speakers where this client should be the offerer:
    // - If listener (not speaker): offer `recvonly` to every active speaker
    // - If speaker: offer to other speakers with higher userId (`me.userId < remoteUid`)
    const initiateOffers = async () => {
      if (amSpeaker && !localStreamReady) return;
      for (const spk of session.speakers) {
        if (spk.userId === me.userId) continue;
        const shouldOffer = !amSpeaker || me.userId < spk.userId;
        if (!shouldOffer) continue;

        const peer = getOrCreatePeer(spk.userId, spk.joinedAt);
        if (peer.pc.signalingState !== 'stable' || peer.pc.localDescription !== null) continue;

        try {
          if (!amSpeaker) {
            peer.pc.addTransceiver('audio', { direction: 'recvonly' });
          }
          const offer = await peer.pc.createOffer();
          await peer.pc.setLocalDescription(offer);
          await waitForIceGathering(peer.pc);

          const finalOffer = (peer.pc as RTCPeerConnection).localDescription || offer;
          if (finalOffer) {
            const pairKey = `${me.userId}__${spk.userId}`;
            await firestoreMod.setDoc(
              rtcRef,
              {
                offers: {
                  [pairKey]: {
                    sdp: {
                      type: finalOffer.type,
                      sdp: finalOffer.sdp,
                    },
                    from: me.userId,
                    to: spk.userId,
                    sessionEpoch: spk.joinedAt,
                    ts: Date.now(),
                  },
                },
                updatedAt: firestoreMod.serverTimestamp(),
              },
              { merge: true }
            );
          }
        } catch (err) {
          console.warn('[Plenary WebRTC] Offer error:', err);
        }
      }
    };

    initiateOffers();

    const unsubRtc = firestoreMod.onSnapshot(
      rtcRef,
      async (snapDoc) => {
        if (!snapDoc.exists()) return;
        const data = snapDoc.data() as RtcSignalingDoc;
        const offers = data.offers || {};
        const answers = data.answers || {};

        // 1) Handle incoming offers addressed to me (when I am a speaker)
        if (amSpeaker && localStreamReady) {
          for (const [pairKey, offerEntry] of Object.entries(offers)) {
            if (!offerEntry || offerEntry.to !== me.userId) continue;
            if (Date.now() - offerEntry.ts > 120_000) continue;

            const peer = getOrCreatePeer(offerEntry.from, offerEntry.sessionEpoch);
            if (peer.handledOfferTs && peer.handledOfferTs >= offerEntry.ts) continue;
            peer.handledOfferTs = offerEntry.ts;

            try {
              await peer.pc.setRemoteDescription(new RTCSessionDescription(offerEntry.sdp));
              const answer = await peer.pc.createAnswer();
              await peer.pc.setLocalDescription(answer);
              await waitForIceGathering(peer.pc);

              if (peer.pc.localDescription) {
                await firestoreMod.setDoc(
                  rtcRef,
                  {
                    answers: {
                      [pairKey]: {
                        sdp: {
                          type: peer.pc.localDescription.type,
                          sdp: peer.pc.localDescription.sdp,
                        },
                        from: me.userId,
                        to: offerEntry.from,
                        sessionEpoch: offerEntry.sessionEpoch,
                        ts: Date.now(),
                      },
                    },
                    updatedAt: firestoreMod.serverTimestamp(),
                  },
                  { merge: true }
                );
              }
            } catch (err) {
              console.warn('[Plenary WebRTC] Answer error:', err);
            }
          }
        }

        // 2) Handle incoming answers to my offers
        for (const [, answerEntry] of Object.entries(answers)) {
          if (!answerEntry || answerEntry.to !== me.userId) continue;
          if (Date.now() - answerEntry.ts > 120_000) continue;

          const peer = peersRef.current.get(answerEntry.from);
          if (!peer || (peer.handledAnswerTs && peer.handledAnswerTs >= answerEntry.ts)) continue;
          if (peer.pc.signalingState !== 'have-local-offer') continue;
          peer.handledAnswerTs = answerEntry.ts;

          try {
            await peer.pc.setRemoteDescription(new RTCSessionDescription(answerEntry.sdp));
          } catch (err) {
            console.warn('[Plenary WebRTC] Remote answer error:', err);
          }
        }
      },
      () => {}
    );

    return () => {
      unsubRtc();
    };
  }, [
    institutionId,
    me.userId,
    session.speakers,
    mySpeakerSlot,
    localStreamReady,
    audioOutputMuted,
  ]);

  // Cleanup all peer connections and AudioContext on unmount
  useEffect(() => {
    return () => {
      peersRef.current.forEach((entry) => {
        entry.pc.close();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      });
      peersRef.current.clear();
      remoteAnalysersRef.current.clear();
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Toggle local mic mute
  const handleToggleMute = async () => {
    if (!mySpeakerSlot) return;
    const nextMuted = !localMuted;
    setLocalMuted(nextMuted);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    await persistSession((prev) => ({
      ...prev,
      speakers: prev.speakers.map((s) =>
        s.userId === me.userId ? { ...s, isMuted: nextMuted } : s
      ),
    }));
    onNotify(nextMuted ? 'Seu microfone foi mutado.' : 'Microfone ativado no Palco de Voz!');
  };

  // Leave voice stage
  const handleLeaveStage = async () => {
    await persistSession((prev) => ({
      ...prev,
      speakers: prev.speakers.filter((s) => s.userId !== me.userId),
    }));
    onNotify('Você desceu do Palco de Voz.');
  };

  // Queue actions: "Pedir a Palavra" / "Solicitar Sustentação Oral"
  const handleToggleQueue = async () => {
    if (amInQueue) {
      await persistSession((prev) => ({
        ...prev,
        queue: prev.queue.filter((q) => q.userId !== me.userId),
      }));
      onNotify('Pedido de fala cancelado.');
    } else {
      const newItem: PlenaryQueueItem = {
        id: `q_${Date.now()}_${me.userId}`,
        userId: me.userId,
        name: me.politicalName,
        role: userRoleTitle,
        avatar: me.avatar,
        avatarUrl: me.avatarUrl,
        requestedAt: Date.now(),
      };
      await persistSession((prev) => {
        if (prev.queue.some((q) => q.userId === me.userId)) return prev;
        return {
          ...prev,
          queue: [...prev.queue, newItem],
        };
      });
      onNotify(`${effectiveQueueLabel}: Sua solicitação foi incluída na fila da Mesa Diretora!`);
    }
  };

  // Moderation: Grant speech ("Conceder Palavra")
  const handleGrantSpeech = async (queueItem: PlenaryQueueItem) => {
    if (!canModerate) return;
    let grantedSlot = 0;

    await persistSession((prev) => {
      const usedSlots = new Set(prev.speakers.map((s) => s.slot));
      for (let i = 1; i <= 4; i++) {
        if (!usedSlots.has(i)) {
          grantedSlot = i;
          break;
        }
      }
      if (!grantedSlot) return prev;
      if (prev.speakers.some((s) => s.userId === queueItem.userId)) {
        return {
          ...prev,
          queue: prev.queue.filter((q) => q.id !== queueItem.id),
        };
      }

      const newSpeaker: PlenarySpeaker = {
        slot: grantedSlot,
        userId: queueItem.userId,
        name: queueItem.name,
        role: queueItem.role,
        avatar: queueItem.avatar,
        avatarUrl: queueItem.avatarUrl,
        joinedAt: Date.now(),
        isMuted: false,
      };

      return {
        ...prev,
        speakers: [...prev.speakers, newSpeaker],
        queue: prev.queue.filter((q) => q.id !== queueItem.id),
      };
    });

    if (!grantedSlot) {
      onNotify('O Palco de Voz atingiu a capacidade máxima (4 oradores simultâneos). Encerre uma fala antes.');
    } else {
      onNotify(`Palavra concedida a ${queueItem.name} no Slot #${grantedSlot}!`);
    }
  };

  // Moderation: End speech ("Encerrar Fala")
  const handleEndSpeech = async (userId: string) => {
    if (!canModerate) return;
    const spk = session.speakers.find((s) => s.userId === userId);
    await persistSession((prev) => ({
      ...prev,
      speakers: prev.speakers.filter((s) => s.userId !== userId),
    }));
    onNotify(`Fala do orador ${spk?.name || ''} encerrada.`);
  };

  // Moderation: Remove from queue
  const handleRemoveFromQueue = async (queueId: string) => {
    if (!canModerate) return;
    await persistSession((prev) => ({
      ...prev,
      queue: prev.queue.filter((q) => q.id !== queueId),
    }));
    onNotify('Inscrição removida da fila pela Mesa.');
  };

  // Moderation: Toggle Session Open / Recess
  const handleToggleSessionStatus = async () => {
    if (!canModerate) return;
    const nextOpen = !session.isOpen;
    await persistSession((prev) => ({
      ...prev,
      isOpen: nextOpen,
    }));
    onNotify(nextOpen ? 'Sessão Plenária aberta oficialmente!' : 'Sessão Plenária suspensa em recesso.');
  };

  // Moderation: Save topic
  const handleSaveTopic = async () => {
    if (!canModerate || !topicDraft.trim()) return;
    await persistSession((prev) => ({
      ...prev,
      activeTopic: topicDraft.trim(),
    }));
    setEditingTopic(false);
    onNotify('Pauta da Sessão atualizada!');
  };

  // Send Chat Message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || busy) return;
    setBusy(true);
    const msg: PlenaryMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      authorId: me.userId,
      authorName: me.politicalName,
      authorRole: userRoleTitle,
      avatar: me.avatar,
      avatarUrl: me.avatarUrl,
      text: chatInput.trim(),
      createdAt: Date.now(),
    };

    try {
      await persistSession((prev) => ({
        ...prev,
        messages: [...(prev.messages || []).slice(-100), msg],
      }));
      setChatInput('');
      setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    } finally {
      setBusy(false);
    }
  };

  // Moderation: Clear Chat
  const handleClearChat = async () => {
    if (!canModerate) return;
    await persistSession((prev) => ({
      ...prev,
      messages: [],
    }));
    onNotify('Bancada de texto limpa pela Mesa.');
  };

  const slotsMap: Record<number, PlenarySpeaker | undefined> = {};
  for (const spk of session.speakers) {
    slotsMap[spk.slot] = spk;
  }

  return (
    <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5 shadow-xl text-slate-100">
      {/* Top Header & Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            {isJudicial ? <Gavel className="w-5 h-5" /> : <Radio className="w-5 h-5 animate-pulse" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base sm:text-lg font-bold text-white">
                Plenário & Sessão ao Vivo
              </h3>
              <span
                className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  session.isOpen
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    session.isOpen ? 'bg-emerald-400 animate-ping' : 'bg-slate-500'
                  }`}
                />
                {session.isOpen ? 'Sessão Aberta' : 'Em Recesso'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">{institutionName}</p>
          </div>
        </div>

        {/* Audio Output & Leadership Moderation Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAudioOutputMuted((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
              audioOutputMuted
                ? 'bg-slate-800 text-slate-400 border-slate-700'
                : 'bg-sky-500/15 text-sky-300 border-sky-400/40 hover:bg-sky-500/25'
            }`}
            title={audioOutputMuted ? 'Ativar áudio do Plenário' : 'Silenciar áudio recebido'}
          >
            {audioOutputMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{audioOutputMuted ? 'Som Mutado' : 'Ouvindo Plenário'}</span>
          </button>

          {canModerate && (
            <>
              <button
                type="button"
                onClick={handleToggleSessionStatus}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  session.isOpen
                    ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/40'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                }`}
              >
                {session.isOpen ? 'Suspender Sessão' : 'Abrir Sessão Plenária'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopicDraft(session.activeTopic || '');
                  setEditingTopic(!editingTopic);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Pauta</span>
              </button>
              <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center gap-1">
                <Crown className="w-3 h-3" />
                <span>Mesa Diretora</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Editable Topic / Pauta Banner */}
      {editingTopic && canModerate ? (
        <div className="p-3.5 rounded-xl bg-slate-900 border border-amber-400/30 space-y-2">
          <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Definir Pauta da Sessão
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={topicDraft}
              onChange={(e) => setTopicDraft(e.target.value)}
              placeholder="Ex: Julgamento da Ação Constitucional #12 ou Votação do Orçamento..."
              className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <button
              type="button"
              onClick={handleSaveTopic}
              className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold"
            >
              Salvar Pauta
            </button>
            <button
              type="button"
              onClick={() => setEditingTopic(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="text-xs text-slate-300 truncate">
              <strong className="text-amber-300">Pauta da Sessão:</strong>{' '}
              {session.activeTopic || 'Debates livres do plenário.'}
            </div>
          </div>
          <div className="text-[11px] font-mono-num text-slate-400 shrink-0">
            {session.speakers.length}/4 oradores no palco
          </div>
        </div>
      )}

      {/* PALCO DE VOZ (Até 4 Oradores Simultâneos) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Volume2 className="w-4 h-4 text-amber-400" />
            <span>Palco de Voz · Oradores Ativos (Máx. 4)</span>
          </div>
          <span className="text-[11px] text-slate-400 font-mono-num">
            WebRTC Áudio ao Vivo
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((slotNumber) => {
            const spk = slotsMap[slotNumber];
            const isMe = spk?.userId === me.userId;
            const isActivelySpeaking =
              Boolean(spk) && !spk?.isMuted && Boolean(speakerVolumeMap[spk!.userId]);

            if (!spk) {
              return (
                <div
                  key={slotNumber}
                  className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col justify-between min-h-[144px] text-center"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-num bg-slate-800/80 text-slate-400 border border-slate-700/60">
                      Slot #{slotNumber}
                    </span>
                    <span className="text-[10px] text-slate-500">Disponível</span>
                  </div>
                  <div className="flex flex-col items-center justify-center py-2">
                    <div className="w-10 h-10 rounded-full border border-dashed border-slate-700 flex items-center justify-center text-slate-600 mb-1">
                      <MicOff className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-semibold text-slate-400">Microfone Vago</div>
                    <div className="text-[10px] text-slate-500">Aguardando orador da fila</div>
                  </div>
                  <div className="text-[10px] text-slate-600 font-medium">Mesa Diretora concede</div>
                </div>
              );
            }

            const cit = citizens.find((c) => c.userId === spk.userId);
            const party = getParty(cit?.party || 'IND');
            const unaffiliated = isUnaffiliatedParty(cit?.party || 'IND');

            return (
              <div
                key={slotNumber}
                className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between min-h-[144px] relative ${
                  isActivelySpeaking
                    ? 'border-amber-400 bg-slate-900 shadow-[0_0_22px_rgba(245,158,11,0.35)] ring-2 ring-amber-400/60'
                    : 'border-slate-700/80 bg-slate-900/90 shadow-sm'
                }`}
              >
                {/* Header Slot badge & Audio Wave */}
                <div className="flex items-center justify-between gap-1">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-num bg-amber-500/20 text-amber-300 border border-amber-400/40">
                    {slotNumber}º Orador
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isActivelySpeaking ? (
                      <div className="flex items-center gap-0.5">
                        <span className="w-1 h-3 rounded-full bg-amber-400 animate-bounce" />
                        <span className="w-1 h-4 rounded-full bg-amber-300 animate-pulse" />
                        <span className="w-1 h-2 rounded-full bg-amber-400 animate-bounce" />
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-500">
                        {spk.isMuted ? 'Mutado' : 'Conectado'}
                      </span>
                    )}
                    {spk.isMuted ? (
                      <span className="p-1 rounded-md bg-rose-500/20 text-rose-300">
                        <MicOff className="w-3 h-3" />
                      </span>
                    ) : (
                      <span className="p-1 rounded-md bg-emerald-500/20 text-emerald-300">
                        <Mic className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>

                {/* Speaker Identity */}
                <div className="flex items-center gap-2.5 my-2 min-w-0">
                  <CitizenAvatar
                    avatarUrl={cit?.avatarUrl || spk.avatarUrl}
                    avatar={cit?.avatar || spk.avatar}
                    name={spk.name}
                    partyColor={unaffiliated ? '#64748B' : party.color}
                    sizeClass="w-10 h-10"
                    textClass="text-sm"
                    roundedClass="rounded-xl"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 truncate">
                      {spk.role}
                    </div>
                    <div className="text-xs font-bold text-white truncate">{spk.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {isMe ? '(Você)' : unaffiliated ? 'Sem partido' : party.shortName}
                    </div>
                  </div>
                </div>

                {/* Actions: Mute / Eject */}
                <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800">
                  {isMe ? (
                    <>
                      <button
                        type="button"
                        onClick={handleToggleMute}
                        className={`flex-1 py-1 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition-colors ${
                          localMuted
                            ? 'bg-rose-600 hover:bg-rose-500 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        {localMuted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                        <span>{localMuted ? 'Desmutar' : 'Mutar'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleLeaveStage}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300"
                        title="Descer do Palco"
                      >
                        Sair
                      </button>
                    </>
                  ) : canModerate ? (
                    <button
                      type="button"
                      onClick={() => handleEndSpeech(spk.userId)}
                      className="w-full py-1 rounded-lg text-[10px] font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 transition-colors"
                    >
                      Encerrar Fala
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-500 text-center w-full">
                      {spk.isMuted ? 'Microfone Mutado' : 'Em Pronunciamento'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2-COLUMNS: FILA DE FALA & BANCADA DE TEXTO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
        {/* COLUNA 1: FILA DE INSCRITOS */}
        <div className="lg:col-span-5 bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3.5 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-400" />
                <h4 className="font-display text-sm font-bold text-white">
                  Fila de Inscrições ({session.queue.length})
                </h4>
              </div>
              <span className="text-[11px] font-mono-num text-slate-400">
                Ordem cronológica
              </span>
            </div>

            {/* Main Action: Pedir a Palavra / Solicitar Sustentação Oral */}
            <div>
              {mySpeakerSlot ? (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Você está no Palco de Voz (Slot #{mySpeakerSlot.slot}).</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleLeaveStage}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold shrink-0"
                  >
                    Descer
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleQueue}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md ${
                    amInQueue
                      ? 'bg-rose-600/30 hover:bg-rose-600/40 text-rose-200 border border-rose-500/50'
                      : 'bg-sky-600 hover:bg-sky-500 text-white shadow-sky-900/40'
                  }`}
                >
                  <Hand className="w-4 h-4" />
                  <span>{amInQueue ? 'Cancelar Pedido de Fala' : effectiveQueueLabel}</span>
                </button>
              )}
            </div>

            {/* Queue List */}
            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
              {session.queue.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
                  Nenhum orador inscrito na fila neste momento.
                </div>
              ) : (
                session.queue.map((item, idx) => {
                  const cit = citizens.find((c) => c.userId === item.userId);
                  const isCurrent = item.userId === me.userId;
                  return (
                    <div
                      key={item.id}
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2.5 ${
                        isCurrent
                          ? 'border-sky-500/50 bg-sky-500/10'
                          : 'border-slate-800 bg-slate-900/90'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold font-mono-num text-slate-300 shrink-0">
                          {idx + 1}º
                        </div>
                        <CitizenAvatar
                          avatarUrl={cit?.avatarUrl || item.avatarUrl}
                          avatar={cit?.avatar || item.avatar}
                          name={item.name}
                          partyColor="#64748B"
                          sizeClass="w-7 h-7"
                          textClass="text-xs"
                          roundedClass="rounded-md"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                            {item.role}
                          </div>
                          <div className="font-bold text-white truncate">
                            {item.name} {isCurrent && '(Você)'}
                          </div>
                        </div>
                      </div>

                      {/* Moderation for this queued item */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {canModerate && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleGrantSpeech(item)}
                              className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold shadow-xs transition-colors"
                              title="Conceder Palavra"
                            >
                              Conceder Palavra
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveFromQueue(item.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-400"
                              title="Remover da Fila"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {!canModerate && isCurrent && (
                          <span className="text-[10px] text-sky-300 font-semibold">
                            Aguardando Mesa
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-800 flex items-center justify-between">
            <span>Mesa Diretora conduz a ordem dos oradores</span>
            <span>Máx 4 no palco</span>
          </div>
        </div>

        {/* COLUNA 2: BANCADA DE TEXTO (CHAT AO VIVO) */}
        <div className="lg:col-span-7 bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-amber-400" />
                <h4 className="font-display text-sm font-bold text-white">
                  Bancada de Texto & Manifestações
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono-num text-slate-400">
                  {session.messages.length} mensagens
                </span>
                {canModerate && session.messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearChat}
                    className="p-1 rounded text-slate-500 hover:text-rose-400"
                    title="Limpar Bancada de Texto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Messages Scroll Area */}
            <div className="space-y-2.5 max-h-[300px] min-h-[180px] overflow-y-auto pr-1">
              {session.messages.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Nenhuma manifestação registrada ainda. Cidadãos e parlamentares podem se manifestar abaixo.
                </div>
              ) : (
                session.messages.map((m) => {
                  const isAuthor = m.authorId === me.userId;
                  return (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                        isAuthor
                          ? 'bg-slate-900/90 border-slate-700/80 ml-4'
                          : 'bg-slate-950/60 border-slate-800/80 mr-4'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-bold text-amber-300/90 truncate">
                            {m.authorRole}
                          </span>
                          <span className="font-bold text-white truncate">{m.authorName}</span>
                          {isAuthor && (
                            <span className="text-[9px] text-slate-500 font-mono-num">(você)</span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono-num text-slate-500 shrink-0">
                          {new Date(m.createdAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-slate-200 text-xs leading-relaxed break-words">{m.text}</p>
                    </div>
                  );
                })
              )}
              <div ref={chatBottomRef} />
            </div>
          </div>

          {/* Chat Form */}
          <form onSubmit={handleSendMessage} className="flex gap-2 pt-2 border-t border-slate-800">
            <input
              type="text"
              value={chatInput}
              disabled={busy}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Manifestação no plenário (máx 400 caracteres)..."
              maxLength={400}
              className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={busy || !chatInput.trim()}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-50 flex items-center gap-1.5 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
