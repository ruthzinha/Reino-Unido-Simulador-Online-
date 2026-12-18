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
  Pencil,
  Check,
  X,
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
import { UK_MINISTRIES, REGIONAL_MINISTRIES, getNation, type DevolvedNationId } from '../data/ukData';
import { getActiveBundleOrThrow } from '../services/firestoreSync';
import { getCitizenOffices } from '../utils/citizenOffices';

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

interface PlenaryRoleBadge {
  label: string;
  badgeClass: string;
}

function sanitizePortugueseRole(raw: string): string {
  if (!raw) return 'Cidadão';
  let label = raw
    .replace(/\(Lord Speaker\)/gi, '')
    .replace(/Prime Minister/gi, 'Primeiro-Ministro')
    .replace(/Membro do Parlamento \(Deputado\)/gi, 'Deputado')
    .replace(/\bMPs\b/g, 'Deputados')
    .replace(/\bMP\b/g, 'Deputado')
    .replace(/Cidadão Observador/gi, 'Cidadão')
    .replace(/Cidadão \([^)]+\)/gi, 'Cidadão')
    .trim();
  if (!label || label.toLowerCase().includes('eleitor')) return 'Cidadão';
  return label;
}

function resolvePlenaryRoleBadge(
  userId: string,
  institutionId: PlenaryInstitutionId,
  world: WorldState,
  citizens: Citizen[],
  fallbackRole?: string
): PlenaryRoleBadge {
  const cit = citizens.find((c) => c.userId === userId);

  // 1. Leadership inside this institution (highest priority)
  if (institutionId === 'commons') {
    if (world.speakerCommonsUserId === userId) {
      return {
        label: 'Presidente da Câmara',
        badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/60',
      };
    }
    if (world.viceSpeakerCommonsUserId === userId) {
      return {
        label: 'Vice-Presidente',
        badgeClass: 'bg-sky-500/25 text-sky-200 border-sky-400/60',
      };
    }
  } else if (institutionId === 'lords') {
    if (world.lordSpeakerUserId === userId) {
      return {
        label: 'Lorde Presidente',
        badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/60',
      };
    }
    if (world.viceLordSpeakerUserId === userId) {
      return {
        label: 'Vice-Lorde Presidente',
        badgeClass: 'bg-sky-500/25 text-sky-200 border-sky-400/60',
      };
    }
  } else if (institutionId === 'supreme_court') {
    if (world.supremeCourtPresidentId === userId) {
      return {
        label: 'Presidente da Suprema Corte',
        badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/60',
      };
    }
    if (world.supremeCourtVicePresidentId === userId) {
      return {
        label: 'Vice-Presidente da Suprema Corte',
        badgeClass: 'bg-sky-500/25 text-sky-200 border-sky-400/60',
      };
    }
  } else if (institutionId === 'electoral_commission') {
    if (world.electoralCommissionPresidentId === userId) {
      return {
        label: 'Presidente da Comissão Eleitoral',
        badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/60',
      };
    }
    if (world.electoralCommissionVicePresidentId === userId) {
      return {
        label: 'Vice-Presidente',
        badgeClass: 'bg-sky-500/25 text-sky-200 border-sky-400/60',
      };
    }
  } else {
    const natState = world.nations?.[institutionId as DevolvedNationId];
    if (natState?.presidingOfficerId === userId) {
      return {
        label: 'Presidente da Casa',
        badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/60',
      };
    }
    if (natState?.vicePresidingOfficerId === userId) {
      return {
        label: 'Vice-Presidente',
        badgeClass: 'bg-sky-500/25 text-sky-200 border-sky-400/60',
      };
    }
  }

  // 2. Crown / National Executive
  if (cit?.isRoyalty) {
    return {
      label: 'Monarca · Coroa',
      badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/65',
    };
  }
  if (world.pmUserId === userId) {
    return {
      label: 'Primeiro-Ministro',
      badgeClass: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60',
    };
  }
  if (world.deputyPmUserId === userId) {
    return {
      label: 'Vice-Primeiro-Ministro',
      badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    };
  }
  if (world.cabinet) {
    const ministryShortLabels: Record<string, string> = {
      treasury: 'Chanceler do Erário',
      home: 'Ministro do Interior',
      justice: 'Ministro da Justiça',
      education: 'Ministro da Educação',
      trade: 'Ministro do Comércio',
    };
    for (const m of UK_MINISTRIES) {
      if (world.cabinet[m.id]?.userId === userId) {
        return {
          label: ministryShortLabels[m.id] || `Ministro`,
          badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
        };
      }
    }
  }

  // 3. Regional Executive (if devolved)
  for (const natId of ['scotland', 'wales', 'northern_ireland'] as DevolvedNationId[]) {
    const natState = world.nations?.[natId];
    const natName = getNation(natId).name;
    if (natState?.firstMinisterId === userId) {
      return {
        label: `Primeiro-Ministro (${natName})`,
        badgeClass: 'bg-teal-500/25 text-teal-200 border-teal-400/55',
      };
    }
    if (natState?.cabinet) {
      for (const rm of REGIONAL_MINISTRIES) {
        if (natState.cabinet[rm.id]?.userId === userId) {
          return {
            label: `Secretário Regional · ${rm.shortLabel}`,
            badgeClass: 'bg-teal-500/20 text-teal-200 border-teal-400/45',
          };
        }
      }
    }
  }

  // 4. Institutional seat holder
  if ((world.supremeCourt || []).some((s) => s.userId === userId)) {
    return {
      label: 'Juiz da Suprema Corte',
      badgeClass: 'bg-purple-500/25 text-purple-200 border-purple-400/60',
    };
  }
  if ((world.electoralCommission || []).some((s) => s.userId === userId)) {
    return {
      label: 'Conselheiro Eleitoral',
      badgeClass: 'bg-purple-500/25 text-purple-200 border-purple-400/60',
    };
  }
  if ((world.commonsSeats || []).some((s) => s.userId === userId)) {
    return {
      label: 'Deputado',
      badgeClass: 'bg-blue-500/25 text-blue-200 border-blue-400/55',
    };
  }
  if ((world.lordsSeats || []).some((s) => s.userId === userId)) {
    return {
      label: 'Lorde',
      badgeClass: 'bg-rose-500/25 text-rose-200 border-rose-400/55',
    };
  }
  if (
    institutionId === 'scotland' ||
    institutionId === 'wales' ||
    institutionId === 'northern_ireland'
  ) {
    if ((world.devolvedSeats?.[institutionId] || []).some((s) => s.userId === userId)) {
      return {
        label: 'Parlamentar Regional',
        badgeClass: 'bg-blue-500/25 text-blue-200 border-blue-400/55',
      };
    }
  }

  // 5. Any other office held by citizen
  if (cit) {
    const offices = getCitizenOffices(cit, world);
    const primary = offices.find((o) => !o.includes('Eleitor'));
    if (primary) {
      return {
        label: sanitizePortugueseRole(primary),
        badgeClass: 'bg-indigo-500/25 text-indigo-200 border-indigo-400/50',
      };
    }
    if (cit.approvedBar) {
      return {
        label: 'Advogado',
        badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45',
      };
    }
  }

  const sanitizedFallback = sanitizePortugueseRole(fallbackRole || '');
  if (sanitizedFallback && sanitizedFallback !== 'Cidadão') {
    return {
      label: sanitizedFallback,
      badgeClass: 'bg-indigo-500/25 text-indigo-200 border-indigo-400/50',
    };
  }

  return {
    label: 'Cidadão',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
  };
}

function getShortDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName.trim();
  const first = parts[0];
  const second = parts[1];
  const combined = `${first} ${second}`;
  return combined.length <= 16 ? combined : first;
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
  world,
  citizens = [],
  isRoyalAdmin,
  isPresident,
  isVicePresident,
  userRoleTitle,
  queueButtonLabel,
  onNotify,
}: LiveSessionPanelProps) {
  const canModerate = isPresident || isVicePresident || isRoyalAdmin;
  const canEditPlenaryName = isPresident || isVicePresident;
  const isJudicial = institutionId === 'supreme_court' || institutionId === 'electoral_commission';
  const effectiveQueueLabel =
    queueButtonLabel || (isJudicial ? 'Solicitar Sustentação Oral' : 'Pedir a Palavra');

  const [session, setSession] = useState<LivePlenarySession>(() => ({
    institutionId,
    title: `Plenário & Sessão ao Vivo · ${institutionName}`,
    customName: '',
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
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [showQueuePanel, setShowQueuePanel] = useState(false);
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

  const myCurrentBadge = useMemo(
    () => resolvePlenaryRoleBadge(me.userId, institutionId, world, citizens, userRoleTitle),
    [me.userId, institutionId, world, citizens, userRoleTitle]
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

  // Monitor audio levels (local + remote speakers) for glowing border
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

  useEffect(() => {
    peersRef.current.forEach(({ audioEl }) => {
      audioEl.muted = audioOutputMuted;
    });
  }, [audioOutputMuted]);

  // WebRTC Peer Connection management & Firestore signaling (`extras/plenary_rtc_${institutionId}`)
  useEffect(() => {
    const activeSpeakerIds = new Set(session.speakers.map((s) => s.userId));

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
          // ignore WebAudio restrictions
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

              const finalAnswer = (peer.pc as RTCPeerConnection).localDescription || answer;
              if (finalAnswer) {
                await firestoreMod.setDoc(
                  rtcRef,
                  {
                    answers: {
                      [pairKey]: {
                        sdp: {
                          type: finalAnswer.type,
                          sdp: finalAnswer.sdp,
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

  // Queue actions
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
        role: myCurrentBadge.label,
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
      if (canModerate) setShowQueuePanel(true);
      onNotify(`${effectiveQueueLabel}: Sua solicitação foi incluída na fila da Mesa Diretora!`);
    }
  };

  // Moderation: Grant speech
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
      onNotify('O Palco de Voz já está com 4 oradores simultâneos. Encerre uma fala antes.');
    } else {
      onNotify(`Palavra concedida a ${queueItem.name}!`);
    }
  };

  // Moderation: End speech
  const handleEndSpeech = async (userId: string) => {
    if (!canModerate) return;
    const spk = session.speakers.find((s) => s.userId === userId);
    await persistSession((prev) => ({
      ...prev,
      speakers: prev.speakers.filter((s) => s.userId !== userId),
    }));
    onNotify(`Fala de ${spk?.name || 'orador'} encerrada.`);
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

  // Chair only (Presidente / Vice-Presidente): Save custom plenary name (Homenagem)
  const handleSaveCustomName = async () => {
    if (!canEditPlenaryName) return;
    const trimmed = titleDraft.trim();
    await persistSession((prev) => ({
      ...prev,
      customName: trimmed,
    }));
    setEditingTitle(false);
    onNotify(
      trimmed
        ? `Nome do Plenário atualizado para "${trimmed}"!`
        : 'Nome padrão do Plenário restaurado.'
    );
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
      authorRole: myCurrentBadge.label,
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
    onNotify('Chat da sessão limpo pela Mesa.');
  };

  const slotsMap: Record<number, PlenarySpeaker | undefined> = {};
  for (const spk of session.speakers) {
    slotsMap[spk.slot] = spk;
  }

  const displayedTitle = session.customName?.trim() || 'Plenário & Sessão ao Vivo';

  return (
    <div className="bg-slate-950/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl text-slate-100">
      {/* TOP BAR (Intact structure: Title + Rename Pencil + Status + Audio + Session Controls) */}
      <div className="p-4 sm:p-5 pb-3.5 space-y-3 border-b border-slate-800/80">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              {isJudicial ? (
                <Gavel className="w-5 h-5" />
              ) : (
                <Radio className="w-5 h-5 animate-pulse" />
              )}
            </div>
            <div className="min-w-0">
              {editingTitle && canEditPlenaryName ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    placeholder={`Ex: Plenário Winston Churchill - ${institutionName}`}
                    maxLength={90}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-amber-400/60 text-xs sm:text-sm font-bold text-white min-w-[220px] sm:min-w-[300px] focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomName}
                    className="p-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950"
                    title="Salvar nome do plenário"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTitle(false)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                    title="Cancelar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
                    {displayedTitle}
                  </h3>
                  {canEditPlenaryName && (
                    <button
                      type="button"
                      onClick={() => {
                        setTitleDraft(session.customName || '');
                        setEditingTitle(true);
                      }}
                      className="p-1 rounded-md text-slate-400 hover:text-amber-300 hover:bg-slate-800/80 transition-colors"
                      title="Editar nome do Plenário (Homenagem)"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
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
              )}
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                {session.customName ? `Plenário & Sessão ao Vivo · ${institutionName}` : institutionName}
              </p>
            </div>
          </div>

          {/* Leadership Moderation Controls (Intact) */}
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
              {audioOutputMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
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

        {/* Pauta Banner */}
        {editingTopic && canModerate ? (
          <div className="p-3 rounded-xl bg-slate-900 border border-amber-400/30 space-y-2">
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
          <div className="px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div className="text-xs text-slate-300 truncate">
                <strong className="text-amber-300">Pauta:</strong>{' '}
                {session.activeTopic || 'Debates livres do plenário.'}
              </div>
            </div>
            <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
              {session.speakers.length}/4 voz
            </span>
          </div>
        )}
      </div>

      {/* 1. PALCO DE VOZ COMPACTO LADO A LADO (ESTILO AMINO — grid-cols-4) */}
      <div className="bg-slate-900/80 border-b border-slate-800 px-3 sm:px-5 py-3 space-y-2.5">
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {[1, 2, 3, 4].map((slotNumber) => {
            const spk = slotsMap[slotNumber];
            const isMe = spk?.userId === me.userId;
            const isActivelySpeaking =
              Boolean(spk) && !spk?.isMuted && Boolean(speakerVolumeMap[spk!.userId]);

            if (!spk) {
              return (
                <div
                  key={slotNumber}
                  className="py-2 px-1.5 rounded-xl bg-slate-950/50 border border-slate-800/80 flex flex-col items-center justify-center gap-1.5 min-w-0"
                >
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-dashed border-slate-700 bg-slate-900/70 flex items-center justify-center text-slate-600">
                    <MicOff className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 truncate max-w-full">
                    Vago
                  </span>
                </div>
              );
            }

            const cit = citizens.find((c) => c.userId === spk.userId);
            const shortName = getShortDisplayName(spk.name);

            return (
              <div
                key={slotNumber}
                className={`relative py-2 px-1.5 rounded-xl border transition-all flex flex-col items-center justify-center gap-1.5 min-w-0 ${
                  isActivelySpeaking
                    ? 'bg-slate-900 border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.35)] ring-1 ring-amber-400/70'
                    : 'bg-slate-950/80 border-slate-800'
                }`}
              >
                {/* Discreet close/eject button for self or Chair moderation */}
                {(isMe || canModerate) && (
                  <button
                    type="button"
                    onClick={() => (isMe ? handleLeaveStage() : handleEndSpeech(spk.userId))}
                    className="absolute top-1 right-1 w-4 h-4 rounded-full bg-slate-800/90 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center transition-colors z-10"
                    title={isMe ? 'Descer do Palco de Voz' : 'Encerrar Fala'}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}

                {/* Circular Avatar */}
                <button
                  type="button"
                  disabled={!isMe}
                  onClick={isMe ? handleToggleMute : undefined}
                  title={
                    isMe
                      ? localMuted
                        ? 'Clique para desmutar microfone'
                        : 'Clique para mutar microfone'
                      : spk.name
                  }
                  className={`relative rounded-full transition-transform ${
                    isMe ? 'cursor-pointer hover:scale-105' : 'cursor-default'
                  } ${
                    isActivelySpeaking
                      ? 'ring-2 ring-amber-400 shadow-[0_0_14px_rgba(245,158,11,0.65)]'
                      : 'ring-1 ring-slate-700'
                  }`}
                >
                  <CitizenAvatar
                    avatarUrl={cit?.avatarUrl || spk.avatarUrl}
                    avatar={cit?.avatar || spk.avatar}
                    name={spk.name}
                    partyColor={isActivelySpeaking ? '#F59E0B' : '#334155'}
                    sizeClass="w-11 h-11 sm:w-12 sm:h-12"
                    textClass="text-sm"
                    roundedClass="rounded-full"
                  />
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border border-slate-950 flex items-center justify-center ${
                      spk.isMuted
                        ? 'bg-rose-600 text-white'
                        : 'bg-emerald-500 text-slate-950'
                    }`}
                  >
                    {spk.isMuted ? (
                      <MicOff className="w-2.5 h-2.5" />
                    ) : (
                      <Mic className="w-2.5 h-2.5" />
                    )}
                  </span>
                </button>

                {/* Short Name Underneath */}
                <span
                  className={`text-[11px] font-bold truncate max-w-full px-1 ${
                    isActivelySpeaking ? 'text-amber-300' : 'text-slate-100'
                  }`}
                >
                  {shortName}
                </span>
              </div>
            );
          })}
        </div>

        {/* Slim Voice & Queue Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            {mySpeakerSlot ? (
              <>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors ${
                    localMuted
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  {localMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{localMuted ? 'Desmutar Microfone' : 'Microfone Ativo'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLeaveStage}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  Descer do Palco
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleToggleQueue}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors ${
                  amInQueue
                    ? 'bg-rose-600/25 hover:bg-rose-600/35 text-rose-200 border border-rose-500/45'
                    : 'bg-sky-600 hover:bg-sky-500 text-white shadow-xs'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span>{amInQueue ? 'Cancelar Pedido de Fala' : effectiveQueueLabel}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowQueuePanel((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 transition-colors ${
              session.queue.length > 0
                ? 'bg-amber-500/15 text-amber-200 border-amber-400/45 hover:bg-amber-500/25'
                : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Fila de Fala ({session.queue.length})</span>
          </button>
        </div>

        {/* Expandable Queue Panel (shown when opened or when Chair has queued items) */}
        {(showQueuePanel || (canModerate && session.queue.length > 0)) && (
          <div className="p-2.5 rounded-xl bg-slate-950/85 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span className="font-bold text-slate-200">
                Oradores na Fila ({session.queue.length})
              </span>
              <span>Mesa Diretora concede a palavra</span>
            </div>
            {session.queue.length === 0 ? (
              <div className="text-[11px] text-slate-500 text-center py-2">
                Nenhum inscrito na fila no momento.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {session.queue.map((item, idx) => {
                  const cit = citizens.find((c) => c.userId === item.userId);
                  const badge = resolvePlenaryRoleBadge(
                    item.userId,
                    institutionId,
                    world,
                    citizens,
                    item.role
                  );
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                    >
                      <span className="text-[10px] font-mono-num font-bold text-slate-400">
                        {idx + 1}º
                      </span>
                      <CitizenAvatar
                        avatarUrl={cit?.avatarUrl || item.avatarUrl}
                        avatar={cit?.avatar || item.avatar}
                        name={item.name}
                        partyColor="#64748B"
                        sizeClass="w-6 h-6"
                        textClass="text-[10px]"
                        roundedClass="rounded-full"
                      />
                      <span className="font-bold text-white">{getShortDisplayName(item.name)}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${badge.badgeClass}`}
                      >
                        {badge.label}
                      </span>
                      {canModerate && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleGrantSpeech(item)}
                            className="px-2 py-0.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-bold"
                          >
                            Conceder Palavra
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromQueue(item.id)}
                            className="text-slate-400 hover:text-rose-400"
                            title="Remover da Fila"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. CHAT DE TEXTO CONECTADO LOGO ABAIXO (ESTILO AMINO COM TAGS DE CARGO) */}
      <div className="flex flex-col bg-slate-950/60">
        {/* Chat Subheader */}
        <div className="px-4 py-2 border-b border-slate-800/80 flex items-center justify-between bg-slate-900/40">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-xs font-bold text-slate-200">
              Chat do Plenário
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono-num text-slate-400">
              {session.messages.length} mensagens
            </span>
            {canModerate && session.messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                className="p-1 rounded text-slate-500 hover:text-rose-400 transition-colors"
                title="Limpar Chat"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Messages Feed (Amino Style) */}
        <div className="p-4 space-y-3.5 max-h-[360px] min-h-[220px] overflow-y-auto">
          {session.messages.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Nenhuma mensagem no plenário ainda. Envie sua manifestação na barra abaixo.
            </div>
          ) : (
            session.messages.map((m) => {
              const cit = citizens.find((c) => c.userId === m.authorId);
              const roleBadge = resolvePlenaryRoleBadge(
                m.authorId,
                institutionId,
                world,
                citizens,
                m.authorRole
              );
              const isMeMsg = m.authorId === me.userId;

              return (
                <div key={m.id} className="flex items-start gap-2.5">
                  {/* Left: Circular Avatar */}
                  <CitizenAvatar
                    avatarUrl={cit?.avatarUrl || m.avatarUrl}
                    avatar={cit?.avatar || m.avatar}
                    name={m.authorName}
                    partyColor="#475569"
                    sizeClass="w-9 h-9"
                    textClass="text-xs"
                    roundedClass="rounded-full"
                  />

                  {/* Right: Name + Colored Role Tag + Speech Bubble */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="text-xs font-bold text-white truncate">
                        {m.authorName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border leading-tight ${roleBadge.badgeClass}`}
                      >
                        {roleBadge.label}
                      </span>
                      <span className="text-[10px] font-mono-num text-slate-500 ml-auto shrink-0">
                        {new Date(m.createdAt).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div
                      className={`inline-block max-w-full px-3.5 py-2 rounded-2xl rounded-tl-sm border text-xs leading-relaxed break-words ${
                        isMeMsg
                          ? 'bg-sky-950/60 border-sky-500/35 text-slate-100'
                          : 'bg-slate-900/95 border-slate-800 text-slate-200'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={chatBottomRef} />
        </div>

        {/* Fixed Footer Input Bar */}
        <form
          onSubmit={handleSendMessage}
          className="p-3 bg-slate-900/90 border-t border-slate-800 flex items-center gap-2"
        >
          <span
            className={`hidden sm:inline-flex px-2 py-1 rounded-lg text-[10px] font-bold border shrink-0 ${myCurrentBadge.badgeClass}`}
          >
            {myCurrentBadge.label}
          </span>
          <input
            type="text"
            value={chatInput}
            disabled={busy}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Escreva sua fala no plenário (máx. 400 caracteres)..."
            maxLength={400}
            className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={busy || !chatInput.trim()}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-50 flex items-center gap-1.5 transition-colors shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Enviar</span>
          </button>
        </form>
      </div>
    </div>
  );
}
