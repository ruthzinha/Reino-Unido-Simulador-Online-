import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Mic, MicOff, PhoneOff, Radio, Volume2 } from 'lucide-react';
import type { LivePlenarySession, PlenaryInstitutionId, PlenarySpeaker } from '../types/game';
import { getActiveBundleOrThrow } from '../services/firestoreSync';

/**
 * STUN + TURN servers configured for Brave Shields, Safari (iOS), Chrome and 4G/5G NAT traversal.
 */
const PLENARY_ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
  iceCandidatePoolSize: 4,
  iceTransportPolicy: 'all',
};

const SIGNAL_TTL_MS = 120_000;
const PRESENCE_TTL_MS = 110_000;
const PRESENCE_HEARTBEAT_MS = 45_000;
const ICE_BATCH_FLUSH_MS = 120;
const ICE_GATHER_WAIT_MS = 1600;
const CONNECT_WATCHDOG_MS = 10_000;
const DISCONNECTED_GRACE_MS = 1500;
const MAX_ICE_RESTART_ATTEMPTS = 2;

export type VoiceConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
export type MicErrorKind = 'permission' | 'unsupported' | 'device' | null;

export interface RemoteAudioStreamEntry {
  userId: string;
  stream: MediaStream;
}

export interface ActiveVoiceSession {
  institutionId: PlenaryInstitutionId;
  institutionName: string;
  speakers: PlenarySpeaker[];
  mySpeakerSlot: PlenarySpeaker | undefined;
  isOpen: boolean;
}

interface RtcPresenceEntry {
  userId: string;
  isSpeaker: boolean;
  micReadyAt?: number;
  joinedAt: number;
  lastSeen: number;
}

interface RtcSignalEntry {
  sdp: RTCSessionDescriptionInit;
  from: string;
  to: string;
  epoch: number;
  ts: number;
}

interface RtcCandidateBatch {
  from: string;
  to: string;
  epoch: number;
  candidates: RTCIceCandidateInit[];
  ts: number;
}

interface RtcSignalingDoc {
  presence?: Record<string, RtcPresenceEntry>;
  offers?: Record<string, RtcSignalEntry>;
  answers?: Record<string, RtcSignalEntry>;
  candidates?: Record<string, RtcCandidateBatch>;
  reconnectRequests?: Record<string, number>;
  updatedAt?: unknown;
}

interface PeerRecord {
  remoteUid: string;
  pc: RTCPeerConnection;
  epoch: number;
  role: 'offerer' | 'answerer';
  makingOffer: boolean;
  handledOfferTs: number;
  handledAnswerTs: number;
  handledReconnectTs: number;
  pendingIceCandidates: RTCIceCandidateInit[];
  addedCandidateKeys: Set<string>;
  outgoingIceBuffer: RTCIceCandidateInit[];
  iceFlushTimer: number | null;
  iceGatherTimer: number | null;
  disconnectTimer: number | null;
  connectWatchdogTimer: number | null;
  iceRestartAttempts: number;
  forcedError: boolean;
  iceSeq: number;
  localTrackAttached: boolean;
  connectionState: RTCPeerConnectionState;
}

let globalAudioCtx: AudioContext | null = null;
let globalWarmupPlayed = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getOrCreateGlobalAudioContext(): AudioContext | null {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return null;
  if (!globalAudioCtx || globalAudioCtx.state === 'closed') {
    globalAudioCtx = new AudioCtx();
    globalWarmupPlayed = false;
  }
  return globalAudioCtx;
}

async function resumeGlobalAudioContext(): Promise<AudioContext | null> {
  try {
    const ctx = getOrCreateGlobalAudioContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (!globalWarmupPlayed) {
      globalWarmupPlayed = true;
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // Ignore silent warmup errors
      }
    }
    return ctx;
  } catch {
    return null;
  }
}

function suspendGlobalAudioContext(): void {
  try {
    if (globalAudioCtx && globalAudioCtx.state === 'running') {
      globalAudioCtx.suspend().catch(() => {});
    }
  } catch {
    // ignore
  }
}

function getCandidateKey(c: RTCIceCandidateInit): string {
  return `${c.candidate || ''}|${c.sdpMid ?? ''}|${c.sdpMLineIndex ?? ''}`;
}

function isValidIceCandidate(c: RTCIceCandidateInit | null | undefined): c is RTCIceCandidateInit {
  if (!c || typeof c.candidate !== 'string') return false;
  const trimmed = c.candidate.trim();
  if (!trimmed || !trimmed.startsWith('candidate:')) return false;
  return trimmed.split(/\s+/).length >= 6;
}

function preferOpusOnTransceiver(pc: RTCPeerConnection): void {
  try {
    const caps =
      (typeof RTCRtpReceiver !== 'undefined' && RTCRtpReceiver.getCapabilities?.('audio')) ||
      (typeof RTCRtpSender !== 'undefined' && RTCRtpSender.getCapabilities?.('audio'));
    if (!caps || !Array.isArray(caps.codecs) || caps.codecs.length === 0) return;
    const opusCodecs = caps.codecs.filter((c) => c.mimeType.toLowerCase() === 'audio/opus');
    if (opusCodecs.length === 0) return;
    const otherCodecs = caps.codecs.filter((c) => c.mimeType.toLowerCase() !== 'audio/opus');
    const ordered = [...opusCodecs, ...otherCodecs];
    pc.getTransceivers().forEach((transceiver) => {
      const kind = transceiver.receiver?.track?.kind || transceiver.sender?.track?.kind;
      if (kind === 'audio' && typeof transceiver.setCodecPreferences === 'function') {
        try {
          transceiver.setCodecPreferences(ordered);
        } catch {
          // ignore on older WebKit builds
        }
      }
    });
  } catch {
    // ignore
  }
}

// Native WebRTC Opus negotiation is used directly (no manual SDP munging)
// for full Safari (iOS/iPadOS), Chrome, and Brave compatibility.

function safeDisconnectNode(node: AudioNode | null | undefined): void {
  if (!node) return;
  try {
    node.disconnect();
  } catch {
    // ignore
  }
}

function getStablePairEpoch(
  amSpeaker: boolean,
  myJoinedAt: number | undefined,
  remoteJoinedAt: number | undefined
): number {
  const base = amSpeaker
    ? Math.max(myJoinedAt || 0, remoteJoinedAt || 0)
    : remoteJoinedAt || 0;
  return base > 0 ? base : 1;
}

export interface VoiceContextValue {
  activeSession: ActiveVoiceSession | null;
  mountedInstitutionId: PlenaryInstitutionId | null;
  localMuted: boolean;
  audioOutputMuted: boolean;
  localStreamReady: boolean;
  localMicError: string | null;
  localMicErrorKind: MicErrorKind;
  remoteStreams: RemoteAudioStreamEntry[];
  speakerVolumeMap: Record<string, boolean>;
  connectionStatus: VoiceConnectionStatus;
  connectedPeerCount: number;
  audioBlocked: boolean;
  roomListeners: string[];
  setLocalMuted: (muted: boolean) => void;
  setAudioOutputMuted: (muted: boolean) => void;
  unlockRoomAudio: (forceUnmute?: boolean) => Promise<void>;
  acquireLocalMicrophone: () => Promise<MediaStream | null>;
  stopLocalMicrophone: () => void;
  retryVoiceConnections: () => void;
  syncSessionRoom: (params: {
    institutionId: PlenaryInstitutionId;
    institutionName: string;
    speakers: PlenarySpeaker[];
    mySpeakerSlot: PlenarySpeaker | undefined;
    isOpen: boolean;
  }) => void;
  detachPanelView: (institutionId: PlenaryInstitutionId) => void;
  leaveStageAndEndSession: () => Promise<void>;
  toggleMuteFromFloatingBar: () => Promise<void>;
}

const VoiceContext = createContext<VoiceContextValue | null>(null);

interface VoiceProviderProps {
  myUserId: string;
  livePlenarySessions?: Partial<Record<PlenaryInstitutionId, LivePlenarySession>>;
  onNotify: (msg: string) => void;
  children: React.ReactNode;
}

export function VoiceProvider({
  myUserId,
  livePlenarySessions,
  onNotify,
  children,
}: VoiceProviderProps) {
  const [activeSession, setActiveSession] = useState<ActiveVoiceSession | null>(null);
  const [mountedInstitutionId, setMountedInstitutionId] = useState<PlenaryInstitutionId | null>(null);

  const [localMuted, setLocalMutedState] = useState(false);
  const [audioOutputMuted, setAudioOutputMutedState] = useState(false);
  const [localStreamReady, setLocalStreamReady] = useState(false);
  const [localMicError, setLocalMicError] = useState<string | null>(null);
  const [localMicErrorKind, setLocalMicErrorKind] = useState<MicErrorKind>(null);
  const [micReadyAt, setMicReadyAt] = useState(0);
  const [remoteStreams, setRemoteStreams] = useState<RemoteAudioStreamEntry[]>([]);
  const [speakerVolumeMap, setSpeakerVolumeMap] = useState<Record<string, boolean>>({});
  const [connectionStatus, setConnectionStatus] = useState<VoiceConnectionStatus>('idle');
  const [connectedPeerCount, setConnectedPeerCount] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [roomListeners, setRoomListeners] = useState<string[]>([]);
  const [reconnectTrigger, setReconnectTrigger] = useState(0);

  const localStreamRef = useRef<MediaStream | null>(null);
  const localSourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  const remoteSourceNodesRef = useRef<Map<string, MediaStreamAudioSourceNode>>(new Map());
  const remoteAnalysersRef = useRef<Map<string, AnalyserNode>>(new Map());
  const audioHostRef = useRef<HTMLDivElement | null>(null);
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const peersRef = useRef<Map<string, PeerRecord>>(new Map());
  const remoteStreamsMapRef = useRef<Map<string, MediaStream>>(new Map());

  const localMutedRef = useRef(localMuted);
  localMutedRef.current = localMuted;
  const audioOutputMutedRef = useRef(audioOutputMuted);
  audioOutputMutedRef.current = audioOutputMuted;
  const activeSessionRef = useRef(activeSession);
  activeSessionRef.current = activeSession;
  const micReadyAtRef = useRef(micReadyAt);
  micReadyAtRef.current = micReadyAt;
  const localStreamReadyRef = useRef(localStreamReady);
  localStreamReadyRef.current = localStreamReady;
  const localMicErrorRef = useRef(localMicError);
  localMicErrorRef.current = localMicError;
  const mountedInstRef = useRef(mountedInstitutionId);
  mountedInstRef.current = mountedInstitutionId;
  const prevAmSpeakerRef = useRef<boolean>(false);
  const lastHandledReconnectRef = useRef<number>(0);
  const micRequestInFlightRef = useRef<Promise<MediaStream | null> | null>(null);

  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const setLocalMuted = useCallback((muted: boolean) => {
    setLocalMutedState(muted);
    localMutedRef.current = muted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
  }, []);

  const setAudioOutputMuted = useCallback((muted: boolean) => {
    setAudioOutputMutedState(muted);
    audioOutputMutedRef.current = muted;
    audioElementsRef.current.forEach((el) => {
      el.muted = muted;
      if (!muted && remoteStreamsMapRef.current.size > 0) {
        el.play()
          .then(() => setAudioBlocked(false))
          .catch((err: unknown) => {
            if ((err as { name?: string })?.name === 'NotAllowedError') {
              setAudioBlocked(true);
            }
          });
      }
    });
  }, []);

  const syncRemoteStreamsState = useCallback(() => {
    const entries: RemoteAudioStreamEntry[] = [];
    remoteStreamsMapRef.current.forEach((stream, userId) => {
      entries.push({ userId, stream });
    });
    setRemoteStreams(entries);
  }, []);

  const recomputeConnectionStatus = useCallback(() => {
    const activePeers = Array.from(peersRef.current.values());
    const curSession = activeSessionRef.current;
    const amOnStage = Boolean(curSession?.mySpeakerSlot);
    const otherSpeakersCount = curSession
      ? curSession.speakers.filter((s) => s.userId !== myUserId).length
      : 0;

    if (activePeers.length === 0) {
      setConnectedPeerCount(0);
      if (amOnStage && localStreamRef.current) {
        // Alone on stage with mic active -> show green "Voz Conectada"
        // If another speaker is already on stage, stay 'connecting' until peer starts
        setConnectionStatus(otherSpeakersCount === 0 ? 'connected' : 'connecting');
      } else if (!amOnStage && curSession?.isOpen && otherSpeakersCount > 0) {
        setConnectionStatus('connecting');
      } else {
        setConnectionStatus('idle');
      }
      return;
    }

    let connected = 0;
    let connecting = 0;
    let reconnecting = 0;
    let failed = 0;
    for (const p of activePeers) {
      const s = p.pc.connectionState;
      const ice = p.pc.iceConnectionState;
      if (s === 'connected' || ice === 'connected' || ice === 'completed') {
        connected++;
      } else if (p.forcedError || s === 'failed' || ice === 'failed') {
        failed++;
      } else if (ice === 'disconnected' || p.iceRestartAttempts > 0) {
        reconnecting++;
      } else {
        connecting++;
      }
    }
    setConnectedPeerCount(connected);
    if (connected > 0) setConnectionStatus('connected');
    else if (failed > 0 && connecting === 0 && reconnecting === 0) setConnectionStatus('error');
    else if (reconnecting > 0) setConnectionStatus('reconnecting');
    else if (connecting > 0) setConnectionStatus('connecting');
    else if (failed > 0) setConnectionStatus('error');
    else setConnectionStatus('idle');
  }, [myUserId]);

  const stopLocalMicrophone = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      localStreamRef.current = null;
    }
    safeDisconnectNode(localSourceNodeRef.current);
    safeDisconnectNode(localAnalyserRef.current);
    localSourceNodeRef.current = null;
    localAnalyserRef.current = null;
    setLocalStreamReady(false);
    setLocalMicError(null);
    setLocalMicErrorKind(null);
    setMicReadyAt(0);
    setLocalMutedState(false);
  }, []);

  const clearPeerTimers = useCallback((peer: PeerRecord) => {
    if (peer.iceFlushTimer !== null) {
      window.clearTimeout(peer.iceFlushTimer);
      peer.iceFlushTimer = null;
    }
    if (peer.iceGatherTimer !== null) {
      window.clearTimeout(peer.iceGatherTimer);
      peer.iceGatherTimer = null;
    }
    if (peer.disconnectTimer !== null) {
      window.clearTimeout(peer.disconnectTimer);
      peer.disconnectTimer = null;
    }
    if (peer.connectWatchdogTimer !== null) {
      window.clearTimeout(peer.connectWatchdogTimer);
      peer.connectWatchdogTimer = null;
    }
  }, []);

  const ensureImperativeAudioElement = useCallback(
    (remoteUid: string, stream: MediaStream): HTMLAudioElement => {
      let audioEl = audioElementsRef.current.get(remoteUid);
      if (!audioEl) {
        audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        audioEl.controls = false;
        audioEl.preload = 'auto';
        audioEl.setAttribute('autoplay', 'true');
        audioEl.setAttribute('playsinline', 'true');
        audioEl.setAttribute('webkit-playsinline', 'true');
        audioEl.setAttribute('x-webkit-airplay', 'allow');
        audioEl.setAttribute('data-plenary-remote-uid', remoteUid);
        if (audioHostRef.current) {
          audioHostRef.current.appendChild(audioEl);
        } else if (typeof document !== 'undefined' && document.body) {
          audioEl.style.position = 'fixed';
          audioEl.style.width = '1px';
          audioEl.style.height = '1px';
          audioEl.style.opacity = '0';
          audioEl.style.pointerEvents = 'none';
          document.body.appendChild(audioEl);
        }
        audioElementsRef.current.set(remoteUid, audioEl);
      } else {
        audioEl.autoplay = true;
        audioEl.controls = false;
        audioEl.setAttribute('autoplay', 'true');
        audioEl.setAttribute('playsinline', 'true');
        audioEl.setAttribute('webkit-playsinline', 'true');
      }
      if (audioEl.srcObject !== stream) {
        audioEl.srcObject = stream;
      }
      audioEl.muted = audioOutputMutedRef.current;
      audioEl.volume = 1;
      try {
        const playPromise = audioEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => setAudioBlocked(false))
            .catch((err: unknown) => {
              if ((err as { name?: string })?.name === 'NotAllowedError') {
                setAudioBlocked(true);
              }
            });
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'NotAllowedError') {
          setAudioBlocked(true);
        }
      }
      return audioEl;
    },
    []
  );

  const closePeer = useCallback(
    (remoteUid: string) => {
      const existing = peersRef.current.get(remoteUid);
      if (existing) {
        clearPeerTimers(existing);
        try {
          existing.pc.onicecandidate = null;
          existing.pc.onicegatheringstatechange = null;
          existing.pc.ontrack = null;
          existing.pc.onconnectionstatechange = null;
          existing.pc.oniceconnectionstatechange = null;
          existing.pc.close();
        } catch {
          // ignore
        }
        peersRef.current.delete(remoteUid);
      }
      safeDisconnectNode(remoteSourceNodesRef.current.get(remoteUid));
      safeDisconnectNode(remoteAnalysersRef.current.get(remoteUid));
      remoteSourceNodesRef.current.delete(remoteUid);
      remoteAnalysersRef.current.delete(remoteUid);
      const audioEl = audioElementsRef.current.get(remoteUid);
      if (audioEl) {
        try {
          audioEl.pause();
          audioEl.srcObject = null;
          audioEl.remove();
        } catch {
          // ignore
        }
        audioElementsRef.current.delete(remoteUid);
      }
      const remoteStream = remoteStreamsMapRef.current.get(remoteUid);
      if (remoteStream) {
        remoteStream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        remoteStreamsMapRef.current.delete(remoteUid);
        syncRemoteStreamsState();
      }
      recomputeConnectionStatus();
    },
    [clearPeerTimers, syncRemoteStreamsState, recomputeConnectionStatus]
  );

  const teardownAllConnections = useCallback(() => {
    Array.from(peersRef.current.keys()).forEach((uid) => closePeer(uid));
    audioElementsRef.current.forEach((audioEl) => {
      try {
        audioEl.pause();
        audioEl.srcObject = null;
        audioEl.remove();
      } catch {
        // ignore
      }
    });
    audioElementsRef.current.clear();
    remoteStreamsMapRef.current.forEach((stream) => {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    });
    remoteStreamsMapRef.current.clear();
    syncRemoteStreamsState();
    setRoomListeners([]);
    setConnectionStatus('idle');
    setConnectedPeerCount(0);
    setAudioBlocked(false);
    stopLocalMicrophone();
    suspendGlobalAudioContext();
  }, [closePeer, syncRemoteStreamsState, stopLocalMicrophone]);

  const attachRemoteAnalyser = useCallback((remoteUid: string, stream: MediaStream) => {
    try {
      const ctx = getOrCreateGlobalAudioContext();
      if (!ctx) return;
      safeDisconnectNode(remoteSourceNodesRef.current.get(remoteUid));
      safeDisconnectNode(remoteAnalysersRef.current.get(remoteUid));
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      remoteSourceNodesRef.current.set(remoteUid, src);
      remoteAnalysersRef.current.set(remoteUid, analyser);
    } catch {
      // ignore
    }
  }, []);

  const attachLocalAnalyser = useCallback((stream: MediaStream) => {
    try {
      const ctx = getOrCreateGlobalAudioContext();
      if (!ctx) return;
      safeDisconnectNode(localSourceNodeRef.current);
      safeDisconnectNode(localAnalyserRef.current);
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      localSourceNodeRef.current = src;
      localAnalyserRef.current = analyser;
    } catch {
      // ignore
    }
  }, []);

  const unlockRoomAudio = useCallback(async (forceUnmute = false): Promise<void> => {
    await resumeGlobalAudioContext();
    if (forceUnmute) {
      audioOutputMutedRef.current = false;
      setAudioOutputMutedState(false);
    }
    let anyBlocked = false;
    const playPromises: Promise<void>[] = [];
    audioElementsRef.current.forEach((el, uid) => {
      const stream = remoteStreamsMapRef.current.get(uid);
      if (stream && el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.setAttribute('autoplay', 'true');
      el.setAttribute('playsinline', 'true');
      el.setAttribute('webkit-playsinline', 'true');
      el.muted = forceUnmute ? false : audioOutputMutedRef.current;
      el.volume = 1;
      try {
        const p = el.play().catch((err: unknown) => {
          if ((err as { name?: string })?.name === 'NotAllowedError') {
            anyBlocked = true;
            setAudioBlocked(true);
          }
        });
        playPromises.push(p as Promise<void>);
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'NotAllowedError') {
          anyBlocked = true;
          setAudioBlocked(true);
        }
      }
    });
    if (playPromises.length === 0) {
      setAudioBlocked(false);
    } else {
      await Promise.all(playPromises);
      if (!anyBlocked) setAudioBlocked(false);
    }
  }, []);

  const acquireLocalMicrophone = useCallback(async (): Promise<MediaStream | null> => {
    if (
      localStreamRef.current &&
      localStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live')
    ) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !localMutedRef.current;
      });
      setLocalStreamReady(true);
      localStreamReadyRef.current = true;
      setLocalMicError(null);
      localMicErrorRef.current = null;
      setLocalMicErrorKind(null);
      recomputeConnectionStatus();
      return localStreamRef.current;
    }

    // Prevent parallel getUserMedia calls — Safari/WebKit locks audio hardware if called concurrently
    if (micRequestInFlightRef.current) {
      return micRequestInFlightRef.current;
    }

    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const msg =
        typeof window !== 'undefined' && !window.isSecureContext
          ? 'O microfone ao vivo exige conexão segura (HTTPS).'
          : 'Este navegador não suporta captura de microfone ao vivo.';
      setLocalMicError(msg);
      localMicErrorRef.current = msg;
      setLocalMicErrorKind('unsupported');
      onNotifyRef.current(msg);
      return null;
    }

    const requestPromise = (async (): Promise<MediaStream | null> => {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
        } catch (constraintErr: unknown) {
          const cName = (constraintErr as { name?: string })?.name;
          if (cName === 'OverconstrainedError' || cName === 'TypeError') {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          } else {
            throw constraintErr;
          }
        }
        stream.getAudioTracks().forEach((t) => {
          t.enabled = !localMutedRef.current;
        });
        localStreamRef.current = stream;
        attachLocalAnalyser(stream);
        setMicReadyAt(Date.now());
        setLocalStreamReady(true);
        localStreamReadyRef.current = true;
        setLocalMicError(null);
        localMicErrorRef.current = null;
        setLocalMicErrorKind(null);

        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          peersRef.current.forEach((peer) => {
            const senders = peer.pc.getSenders();
            const audioSender = senders.find(
              (s) =>
                s.track?.kind === 'audio' ||
                (!s.track && peer.pc.getTransceivers().some((t) => t.sender === s))
            );
            if (audioSender) {
              audioSender.replaceTrack(audioTrack).catch(() => {});
              peer.localTrackAttached = true;
            } else {
              try {
                peer.pc.addTrack(audioTrack, stream);
                peer.localTrackAttached = true;
              } catch {
                // ignore if closed
              }
            }
            preferOpusOnTransceiver(peer.pc);
          });
        }
        recomputeConnectionStatus();
        return stream;
      } catch (err: unknown) {
        const name = (err as { name?: string })?.name;
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
          setLocalMicErrorKind('permission');
          const msg =
            'Acesso ao microfone negado. No iPhone/iPad, libere em Ajustes > Safari > Microfone (ou no ícone de cadeado da barra de endereço) e tente novamente.';
          setLocalMicError(msg);
          localMicErrorRef.current = msg;
          setLocalStreamReady(false);
          localStreamReadyRef.current = false;
          onNotifyRef.current(msg);
        } else if (name === 'AbortError') {
          setLocalMicErrorKind('device');
          const msg =
            'A captura do microfone foi interrompida pelo sistema (AbortError). Feche outros apps de áudio/ligação e tente novamente.';
          setLocalMicError(msg);
          localMicErrorRef.current = msg;
          setLocalStreamReady(false);
          localStreamReadyRef.current = false;
          onNotifyRef.current(msg);
        } else {
          setLocalMicErrorKind('device');
          const msg =
            name === 'NotFoundError'
              ? 'Nenhum microfone foi encontrado neste dispositivo.'
              : 'Não foi possível acessar o microfone deste dispositivo.';
          setLocalMicError(msg);
          localMicErrorRef.current = msg;
          setLocalStreamReady(false);
          localStreamReadyRef.current = false;
          onNotifyRef.current(msg);
        }
        recomputeConnectionStatus();
        return null;
      } finally {
        micRequestInFlightRef.current = null;
      }
    })();

    micRequestInFlightRef.current = requestPromise;
    return requestPromise;
  }, [attachLocalAnalyser, recomputeConnectionStatus]);

  const syncSessionRoom = useCallback(
    (params: {
      institutionId: PlenaryInstitutionId;
      institutionName: string;
      speakers: PlenarySpeaker[];
      mySpeakerSlot: PlenarySpeaker | undefined;
      isOpen: boolean;
    }) => {
      setMountedInstitutionId(params.institutionId);
      mountedInstRef.current = params.institutionId;

      const prev = activeSessionRef.current;

      // If this session is closed/suspended:
      if (!params.isOpen) {
        if (prev && prev.institutionId === params.institutionId) {
          teardownAllConnections();
          setActiveSession(null);
        }
        return;
      }

      // If user is currently on stage in a DIFFERENT institution and only browsing this one passively,
      // keep their active stage voice alive without tearing it down!
      if (
        prev &&
        prev.institutionId !== params.institutionId &&
        prev.mySpeakerSlot &&
        !params.mySpeakerSlot
      ) {
        return;
      }

      // Update activeSession while avoiding redundant identical re-renders
      setActiveSession((prevState) => {
        const nextSpeakersSig = params.speakers
          .map((s) => `${s.userId}:${s.joinedAt || 0}:${s.isMuted ? 1 : 0}`)
          .join('|');
        const prevSpeakersSig = prevState
          ? prevState.speakers
              .map((s) => `${s.userId}:${s.joinedAt || 0}:${s.isMuted ? 1 : 0}`)
              .join('|')
          : '';
        if (
          prevState &&
          prevState.institutionId === params.institutionId &&
          prevState.institutionName === params.institutionName &&
          prevState.isOpen === params.isOpen &&
          prevState.mySpeakerSlot?.userId === params.mySpeakerSlot?.userId &&
          prevState.mySpeakerSlot?.joinedAt === params.mySpeakerSlot?.joinedAt &&
          prevState.mySpeakerSlot?.isMuted === params.mySpeakerSlot?.isMuted &&
          prevSpeakersSig === nextSpeakersSig
        ) {
          return prevState;
        }
        return {
          institutionId: params.institutionId,
          institutionName: params.institutionName,
          speakers: params.speakers,
          mySpeakerSlot: params.mySpeakerSlot,
          isOpen: params.isOpen,
        };
      });
    },
    [teardownAllConnections]
  );

  const detachPanelView = useCallback(
    (institutionId: PlenaryInstitutionId) => {
      if (mountedInstRef.current === institutionId) {
        setMountedInstitutionId(null);
        mountedInstRef.current = null;
      }
      const cur = activeSessionRef.current;
      // ZERO extra reads: if user is NOT on stage, tear down the passive signaling listener when leaving the tab!
      // If user IS on stage (mySpeakerSlot), KEEP localStream, peerConnections & listener ALIVE across tabs!
      if (cur && cur.institutionId === institutionId && !cur.mySpeakerSlot) {
        teardownAllConnections();
        setActiveSession(null);
      }
    },
    [teardownAllConnections]
  );

  // Sync activeSession from the ALREADY-SUBSCRIBED global `extras` snapshot while navigating outside the plenary tab
  // (Zero extra Firestore reads!)
  useEffect(() => {
    const cur = activeSessionRef.current;
    if (!cur || !livePlenarySessions) return;
    // Only need background sync when the plenary panel is unmounted
    if (mountedInstRef.current === cur.institutionId) return;

    const liveDoc = livePlenarySessions[cur.institutionId];
    if (!liveDoc) return;

    if (!liveDoc.isOpen) {
      teardownAllConnections();
      setActiveSession(null);
      onNotifyRef.current(
        `A sessão de ${cur.institutionName} foi encerrada/suspensa. Seu microfone foi desconectado.`
      );
      return;
    }

    const speakers = Array.isArray(liveDoc.speakers) ? liveDoc.speakers : [];
    const mySlot = speakers.find((s) => s.userId === myUserId);
    if (!mySlot && cur.mySpeakerSlot) {
      // Removed from stage by moderator while browsing another tab
      teardownAllConnections();
      setActiveSession(null);
      onNotifyRef.current(`Sua fala em ${cur.institutionName} foi encerrada pela Mesa.`);
      return;
    }

    setActiveSession((prev) => {
      if (!prev || prev.institutionId !== cur.institutionId) return prev;
      return {
        ...prev,
        speakers,
        mySpeakerSlot: mySlot,
        isOpen: liveDoc.isOpen,
      };
    });
  }, [livePlenarySessions, myUserId, teardownAllConnections]);

  // If user is no longer on stage (e.g., kicked or left), ensure local mic is stopped
  useEffect(() => {
    if (!activeSession?.mySpeakerSlot) {
      stopLocalMicrophone();
    }
  }, [activeSession?.mySpeakerSlot?.userId, activeSession?.mySpeakerSlot?.joinedAt, stopLocalMicrophone]);

  // Clean up everything on logout / empty userId
  useEffect(() => {
    if (!myUserId) {
      teardownAllConnections();
      setActiveSession(null);
    }
  }, [myUserId, teardownAllConnections]);

  // Monitor audio levels for glowing avatar border
  useEffect(() => {
    if (!activeSession?.isOpen) return;
    const dataArray = new Uint8Array(128);
    let lastUpdate = 0;
    let rafId = 0;

    const tick = (now: number) => {
      if (now - lastUpdate > 120) {
        lastUpdate = now;
        const nextMap: Record<string, boolean> = {};
        if (
          localAnalyserRef.current &&
          activeSessionRef.current?.mySpeakerSlot &&
          !localMutedRef.current
        ) {
          localAnalyserRef.current.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          nextMap[myUserId] = sum / dataArray.length > 15;
        }
        remoteAnalysersRef.current.forEach((analyser, uid) => {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          nextMap[uid] = sum / dataArray.length > 13;
        });
        setSpeakerVolumeMap(nextMap);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeSession?.isOpen, myUserId]);

  const activeInstitutionId = activeSession?.isOpen ? activeSession.institutionId : null;
  const activeMySpeakerSlot = activeSession?.mySpeakerSlot;
  const activeMyUserId = activeMySpeakerSlot?.userId || '';
  const activeMyJoinedAt = activeMySpeakerSlot?.joinedAt || 0;
  const amSpeakerNow = Boolean(activeMySpeakerSlot);
  const speakersKey = activeSession?.isOpen
    ? activeSession.speakers
        .map((s) => `${s.userId}:${s.joinedAt || 0}`)
        .sort()
        .join('|')
    : '';

  // Keep status accurate when solo speaker mic state or speakers list changes
  useEffect(() => {
    if (!activeInstitutionId) return;
    recomputeConnectionStatus();
  }, [activeInstitutionId, amSpeakerNow, speakersKey, localStreamReady, recomputeConnectionStatus]);

  // Presence heartbeat on Firestore — ONLY active when user is inside an open session or on stage!
  useEffect(() => {
    if (!activeInstitutionId || !myUserId) return;

    let bundle: ReturnType<typeof getActiveBundleOrThrow> | null = null;
    try {
      bundle = getActiveBundleOrThrow();
    } catch {
      return;
    }

    const { firestoreMod, db } = bundle;
    const rtcRef = firestoreMod.doc(db, 'extras', `plenary_rtc_${activeInstitutionId}`);
    const joinedAt = Date.now();
    const isSpeaker = amSpeakerNow;

    const writePresence = () => {
      firestoreMod
        .setDoc(
          rtcRef,
          {
            presence: {
              [myUserId]: {
                userId: myUserId,
                isSpeaker,
                ...(micReadyAtRef.current ? { micReadyAt: micReadyAtRef.current } : {}),
                joinedAt: activeMyJoinedAt || joinedAt,
                lastSeen: Date.now(),
              },
            },
            updatedAt: firestoreMod.serverTimestamp(),
          },
          { merge: true }
        )
        .catch(() => {});
    };

    const removePresence = () => {
      firestoreMod
        .setDoc(
          rtcRef,
          {
            presence: {
              [myUserId]: firestoreMod.deleteField(),
            },
            updatedAt: firestoreMod.serverTimestamp(),
          },
          { merge: true }
        )
        .catch(() => {});
    };

    writePresence();
    const hb = window.setInterval(writePresence, PRESENCE_HEARTBEAT_MS);
    window.addEventListener('pagehide', removePresence);
    window.addEventListener('beforeunload', removePresence);

    return () => {
      window.clearInterval(hb);
      window.removeEventListener('pagehide', removePresence);
      window.removeEventListener('beforeunload', removePresence);
      removePresence();
    };
  }, [activeInstitutionId, myUserId, amSpeakerNow, activeMyJoinedAt]);

  // Core WebRTC Signaling Engine — ONLY attached when user is in an active session!
  useEffect(() => {
    if (!activeInstitutionId || !myUserId) return;

    let bundle: ReturnType<typeof getActiveBundleOrThrow> | null = null;
    try {
      bundle = getActiveBundleOrThrow();
    } catch {
      return;
    }

    const { firestoreMod, db } = bundle;
    const rtcRef = firestoreMod.doc(db, 'extras', `plenary_rtc_${activeInstitutionId}`);
    const amSpeaker = amSpeakerNow;
    const currentSpeakers = activeSessionRef.current?.speakers || [];
    const activeSpeakerIds = new Set(currentSpeakers.map((s) => s.userId));
    let effectDisposed = false;

    if (prevAmSpeakerRef.current !== amSpeaker) {
      prevAmSpeakerRef.current = amSpeaker;
      Array.from(peersRef.current.keys()).forEach((remoteUid) => closePeer(remoteUid));
    }

    peersRef.current.forEach((_, remoteUid) => {
      if (remoteUid === myUserId) {
        closePeer(remoteUid);
        return;
      }
      if (!amSpeaker && !activeSpeakerIds.has(remoteUid)) {
        closePeer(remoteUid);
      }
    });

    const flushIceBuffer = (peer: PeerRecord) => {
      peer.iceFlushTimer = null;
      if (peer.outgoingIceBuffer.length === 0) return;
      const batch = peer.outgoingIceBuffer.splice(0, 20);
      peer.iceSeq += 1;
      const candKey = `${myUserId}__${peer.remoteUid}__${peer.epoch}_${peer.iceSeq}`;

      firestoreMod
        .setDoc(
          rtcRef,
          {
            candidates: {
              [candKey]: {
                from: myUserId,
                to: peer.remoteUid,
                epoch: peer.epoch,
                candidates: batch,
                ts: Date.now(),
              },
            },
            updatedAt: firestoreMod.serverTimestamp(),
          },
          { merge: true }
        )
        .catch(() => {});
    };

    const queueRemoteCandidates = async (peer: PeerRecord, incoming: RTCIceCandidateInit[]) => {
      for (const cand of incoming) {
        if (!isValidIceCandidate(cand)) continue;
        const key = getCandidateKey(cand);
        if (peer.addedCandidateKeys.has(key)) continue;
        peer.addedCandidateKeys.add(key);

        if (peer.pc.remoteDescription && peer.pc.remoteDescription.type) {
          try {
            await peer.pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // Safely ignore mDNS / unsupported candidates on Brave & Safari
          }
        } else {
          peer.pendingIceCandidates.push(cand);
        }
      }
    };

    const drainPendingCandidates = async (peer: PeerRecord) => {
      if (!peer.pc.remoteDescription || !peer.pc.remoteDescription.type) return;
      while (peer.pendingIceCandidates.length > 0) {
        const cand = peer.pendingIceCandidates.shift();
        if (!isValidIceCandidate(cand)) continue;
        try {
          await peer.pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // ignore
        }
      }
    };

    const attachLocalTracks = (pc: RTCPeerConnection, peer?: PeerRecord) => {
      if (!amSpeaker || !localStreamRef.current) return false;
      const audioTracks = localStreamRef.current.getAudioTracks();
      if (audioTracks.length === 0) return false;
      const audioTrack = audioTracks[0];
      const transceivers = pc.getTransceivers();
      const audioTransceiver = transceivers.find(
        (t) => t.sender?.track?.kind === 'audio' || t.receiver?.track?.kind === 'audio'
      );
      if (audioTransceiver) {
        audioTransceiver.sender.replaceTrack(audioTrack).catch(() => {});
        try {
          audioTransceiver.direction = 'sendrecv';
        } catch {
          // ignore
        }
      } else {
        audioTracks.forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }
      if (peer) peer.localTrackAttached = true;
      return true;
    };

    const isPeerConnected = (pc: RTCPeerConnection) =>
      pc.connectionState === 'connected' ||
      pc.iceConnectionState === 'connected' ||
      pc.iceConnectionState === 'completed';

    const requestOfferFromPeer = (remoteUid: string) => {
      const pairKey = `${remoteUid}__${myUserId}`;
      firestoreMod
        .setDoc(
          rtcRef,
          {
            reconnectRequests: {
              [pairKey]: Date.now(),
            },
            updatedAt: firestoreMod.serverTimestamp(),
          },
          { merge: true }
        )
        .catch(() => {});
    };

    const sendOfferTo = async (
      remoteUid: string,
      epoch: number,
      options?: { iceRestart?: boolean; forceRecreate?: boolean }
    ) => {
      if (effectDisposed) return;
      if (options?.forceRecreate) {
        closePeer(remoteUid);
      }
      const peer = getOrCreatePeer(remoteUid, epoch, 'offerer');
      const isIceRestart = Boolean(options?.iceRestart);

      if (peer.makingOffer) return;
      if (!isIceRestart && (peer.pc.signalingState !== 'stable' || peer.pc.localDescription !== null)) {
        return;
      }
      if (isIceRestart && peer.pc.signalingState === 'have-local-offer') {
        try {
          await peer.pc.setLocalDescription({ type: 'rollback' });
        } catch {
          // Fallback: ignore if browser doesn't support rollback
        }
      }

      peer.makingOffer = true;
      try {
        if (amSpeaker && !peer.localTrackAttached) {
          if (localStreamRef.current) {
            attachLocalTracks(peer.pc, peer);
          } else {
            peer.pc.addTransceiver('audio', { direction: 'sendrecv' });
          }
        }
        preferOpusOnTransceiver(peer.pc);
        const offer = await peer.pc.createOffer({
          offerToReceiveAudio: true,
          iceRestart: isIceRestart,
        });
        if (effectDisposed || peersRef.current.get(remoteUid) !== peer) return;
        await peer.pc.setLocalDescription(offer);
        if (effectDisposed || peersRef.current.get(remoteUid) !== peer) return;
        const pairKey = `${myUserId}__${remoteUid}`;
        const localDesc = peer.pc.localDescription || offer;
        await firestoreMod.setDoc(
          rtcRef,
          {
            offers: {
              [pairKey]: {
                sdp: { type: localDesc.type, sdp: localDesc.sdp },
                from: myUserId,
                to: remoteUid,
                epoch,
                ts: Date.now(),
              },
            },
            updatedAt: firestoreMod.serverTimestamp(),
          },
          { merge: true }
        );
        scheduleConnectWatchdog(peer);
      } catch (err) {
        console.warn('[Plenary WebRTC] Offer error:', err);
      } finally {
        peer.makingOffer = false;
      }
    };

    const triggerIceRestart = (peer: PeerRecord) => {
      if (effectDisposed || peersRef.current.get(peer.remoteUid) !== peer) return;
      if (isPeerConnected(peer.pc)) return;

      if (peer.iceRestartAttempts >= MAX_ICE_RESTART_ATTEMPTS) {
        peer.forcedError = true;
        clearPeerTimers(peer);
        recomputeConnectionStatus();
        return;
      }

      peer.iceRestartAttempts += 1;
      peer.forcedError = false;
      recomputeConnectionStatus();

      try {
        if (typeof peer.pc.restartIce === 'function') {
          peer.pc.restartIce();
        }
      } catch {
        // ignore
      }

      if (peer.role === 'offerer') {
        void sendOfferTo(peer.remoteUid, peer.epoch, { iceRestart: true });
      } else {
        // Ask the deterministic offerer to send a fresh ICE-restart offer
        requestOfferFromPeer(peer.remoteUid);
        scheduleConnectWatchdog(peer);
      }
    };

    const scheduleConnectWatchdog = (peer: PeerRecord) => {
      if (peer.connectWatchdogTimer !== null) {
        window.clearTimeout(peer.connectWatchdogTimer);
      }
      peer.connectWatchdogTimer = window.setTimeout(() => {
        peer.connectWatchdogTimer = null;
        if (effectDisposed || peersRef.current.get(peer.remoteUid) !== peer) return;
        if (isPeerConnected(peer.pc)) return;
        if (peer.iceRestartAttempts < 1) {
          triggerIceRestart(peer);
        } else {
          peer.forcedError = true;
          recomputeConnectionStatus();
        }
      }, CONNECT_WATCHDOG_MS);
    };

    const getOrCreatePeer = (
      remoteUid: string,
      epoch: number,
      role: 'offerer' | 'answerer'
    ): PeerRecord => {
      const existing = peersRef.current.get(remoteUid);
      if (existing && existing.epoch === epoch && existing.role === role) {
        if (amSpeaker && localStreamRef.current && !existing.localTrackAttached) {
          attachLocalTracks(existing.pc, existing);
        }
        return existing;
      }
      if (existing) closePeer(remoteUid);

      const pc = new RTCPeerConnection(PLENARY_ICE_SERVERS);
      const peer: PeerRecord = {
        remoteUid,
        pc,
        epoch,
        role,
        makingOffer: false,
        handledOfferTs: 0,
        handledAnswerTs: 0,
        handledReconnectTs: 0,
        pendingIceCandidates: [],
        addedCandidateKeys: new Set<string>(),
        outgoingIceBuffer: [],
        iceFlushTimer: null,
        iceGatherTimer: null,
        disconnectTimer: null,
        connectWatchdogTimer: null,
        iceRestartAttempts: 0,
        forcedError: false,
        iceSeq: 0,
        localTrackAttached: false,
        connectionState: pc.connectionState,
      };

      const flushNow = () => {
        if (peer.iceFlushTimer !== null) {
          window.clearTimeout(peer.iceFlushTimer);
          peer.iceFlushTimer = null;
        }
        if (peer.iceGatherTimer !== null) {
          window.clearTimeout(peer.iceGatherTimer);
          peer.iceGatherTimer = null;
        }
        flushIceBuffer(peer);
      };

      pc.onicecandidate = (ev) => {
        if (!ev.candidate) {
          flushNow();
          return;
        }
        const json = ev.candidate.toJSON();
        if (!isValidIceCandidate(json)) return;
        peer.outgoingIceBuffer.push(json);
        if (peer.iceFlushTimer === null) {
          peer.iceFlushTimer = window.setTimeout(() => flushIceBuffer(peer), ICE_BATCH_FLUSH_MS);
        }
      };

      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'gathering' && peer.iceGatherTimer === null) {
          peer.iceGatherTimer = window.setTimeout(() => {
            peer.iceGatherTimer = null;
            flushIceBuffer(peer);
          }, ICE_GATHER_WAIT_MS);
        } else if (pc.iceGatheringState === 'complete') {
          flushNow();
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0] || new MediaStream([ev.track]);
        if (!remoteStream) return;
        remoteStreamsMapRef.current.set(remoteUid, remoteStream);
        syncRemoteStreamsState();
        // Immediately bind and play on a real DOM <audio> element for iOS Safari / Chrome / Brave
        ensureImperativeAudioElement(remoteUid, remoteStream);
        attachRemoteAnalyser(remoteUid, remoteStream);
        recomputeConnectionStatus();
      };

      const handleStateTransition = () => {
        peer.connectionState = pc.connectionState;
        const conn = pc.connectionState;
        const ice = pc.iceConnectionState;

        if (conn === 'connected' || ice === 'connected' || ice === 'completed') {
          peer.iceRestartAttempts = 0;
          peer.forcedError = false;
          if (peer.disconnectTimer !== null) {
            window.clearTimeout(peer.disconnectTimer);
            peer.disconnectTimer = null;
          }
          if (peer.connectWatchdogTimer !== null) {
            window.clearTimeout(peer.connectWatchdogTimer);
            peer.connectWatchdogTimer = null;
          }
          recomputeConnectionStatus();
          return;
        }

        if (conn === 'failed' || ice === 'failed') {
          if (peer.disconnectTimer !== null) {
            window.clearTimeout(peer.disconnectTimer);
            peer.disconnectTimer = null;
          }
          triggerIceRestart(peer);
          return;
        }

        if (ice === 'disconnected' || conn === 'disconnected') {
          recomputeConnectionStatus();
          if (peer.disconnectTimer === null) {
            peer.disconnectTimer = window.setTimeout(() => {
              peer.disconnectTimer = null;
              if (effectDisposed || peersRef.current.get(remoteUid) !== peer) return;
              if (!isPeerConnected(peer.pc)) {
                triggerIceRestart(peer);
              }
            }, DISCONNECTED_GRACE_MS);
          }
          return;
        }

        recomputeConnectionStatus();
      };

      pc.onconnectionstatechange = handleStateTransition;
      pc.oniceconnectionstatechange = handleStateTransition;

      if (amSpeaker && localStreamRef.current) {
        attachLocalTracks(pc, peer);
      } else if (role === 'offerer' && !amSpeaker) {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }
      preferOpusOnTransceiver(pc);
      peersRef.current.set(remoteUid, peer);
      scheduleConnectWatchdog(peer);
      recomputeConnectionStatus();
      return peer;
    };

    const initiateOffers = async (forceRecreate = false) => {
      if (amSpeaker && !localStreamReadyRef.current && !localMicErrorRef.current) return;
      const liveSpeakers = activeSessionRef.current?.speakers || [];
      for (const spk of liveSpeakers) {
        if (spk.userId === myUserId) continue;
        // Deterministic offerer rule:
        // - Listener always offers to speaker (recvonly).
        // - Between two speakers, ONLY the lexicographically smaller userId creates the Offer.
        const shouldOffer = !amSpeaker || myUserId < spk.userId;
        if (!shouldOffer) continue;
        const pairEpoch = getStablePairEpoch(amSpeaker, activeMyJoinedAt, spk.joinedAt);
        await sendOfferTo(spk.userId, pairEpoch, { forceRecreate });
      }
    };

    const isManualRetry = reconnectTrigger > lastHandledReconnectRef.current;
    if (isManualRetry) {
      lastHandledReconnectRef.current = reconnectTrigger;
      const liveSpeakers = activeSessionRef.current?.speakers || [];
      for (const spk of liveSpeakers) {
        if (spk.userId === myUserId) continue;
        const shouldOffer = !amSpeaker || myUserId < spk.userId;
        if (!shouldOffer) {
          requestOfferFromPeer(spk.userId);
        }
      }
    }

    void initiateOffers(isManualRetry);

    const unsubRtc = firestoreMod.onSnapshot(
      rtcRef,
      async (snapDoc) => {
        if (effectDisposed || !snapDoc.exists()) return;
        const data = snapDoc.data() as RtcSignalingDoc;
        const now = Date.now();
        const presence = data.presence || {};
        const offers = data.offers || {};
        const answers = data.answers || {};
        const candidates = data.candidates || {};
        const reconnectRequests = data.reconnectRequests || {};
        const activeListeners: string[] = [];
        const stalePresenceCleanup: Record<string, unknown> = {};

        for (const [uid, entry] of Object.entries(presence)) {
          if (!entry) continue;
          if (now - entry.lastSeen > PRESENCE_TTL_MS) {
            if (uid === myUserId) continue;
            stalePresenceCleanup[uid] = firestoreMod.deleteField();
            continue;
          }
          if (uid !== myUserId && !entry.isSpeaker) {
            activeListeners.push(uid);
          }
        }
        setRoomListeners(activeListeners);

        const liveSpeakersList = activeSessionRef.current?.speakers || [];
        const liveSpeakerIds = new Set(liveSpeakersList.map((s) => s.userId));
        const freshOfferSenders = new Set<string>();
        for (const offerEntry of Object.values(offers)) {
          if (offerEntry && offerEntry.to === myUserId && now - offerEntry.ts <= SIGNAL_TTL_MS) {
            freshOfferSenders.add(offerEntry.from);
          }
        }

        if (amSpeaker) {
          const validRemoteIds = new Set([
            ...liveSpeakerIds,
            ...activeListeners,
            ...freshOfferSenders,
          ]);
          peersRef.current.forEach((_, remoteUid) => {
            if (!validRemoteIds.has(remoteUid)) closePeer(remoteUid);
          });
        }

        // Answer incoming Offers strictly respecting the deterministic Offerer rule
        if (amSpeaker) {
          for (const [pairKey, offerEntry] of Object.entries(offers)) {
            if (!offerEntry || offerEntry.to !== myUserId) continue;
            if (offerEntry.from === myUserId) continue;
            if (now - offerEntry.ts > SIGNAL_TTL_MS) continue;

            // If sender is also a speaker, only accept offers from the lexicographically smaller UID
            const senderIsSpeaker = liveSpeakerIds.has(offerEntry.from);
            if (senderIsSpeaker && myUserId < offerEntry.from) continue;

            const existingPeer = peersRef.current.get(offerEntry.from);
            if (
              existingPeer &&
              existingPeer.handledOfferTs >= offerEntry.ts &&
              existingPeer.epoch === offerEntry.epoch
            ) {
              continue;
            }
            const peer = getOrCreatePeer(offerEntry.from, offerEntry.epoch, 'answerer');
            peer.handledOfferTs = offerEntry.ts;
            peer.forcedError = false;
            try {
              if (peer.pc.signalingState !== 'stable') {
                await peer.pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
              }
              await peer.pc.setRemoteDescription(new RTCSessionDescription(offerEntry.sdp));
              attachLocalTracks(peer.pc, peer);
              preferOpusOnTransceiver(peer.pc);
              await drainPendingCandidates(peer);
              const answer = await peer.pc.createAnswer();
              if (effectDisposed || peersRef.current.get(offerEntry.from) !== peer) continue;
              await peer.pc.setLocalDescription(answer);
              const localDesc = peer.pc.localDescription || answer;
              await firestoreMod.setDoc(
                rtcRef,
                {
                  answers: {
                    [pairKey]: {
                      sdp: { type: localDesc.type, sdp: localDesc.sdp },
                      from: myUserId,
                      to: offerEntry.from,
                      epoch: offerEntry.epoch,
                      ts: Date.now(),
                    },
                  },
                  updatedAt: firestoreMod.serverTimestamp(),
                },
                { merge: true }
              );
              scheduleConnectWatchdog(peer);
            } catch (err) {
              console.warn('[Plenary WebRTC] Answer error:', err);
            }
          }
        }

        // Handle reconnect requests directed at us as the deterministic offerer
        for (const spk of liveSpeakersList) {
          if (spk.userId === myUserId) continue;
          const shouldOffer = !amSpeaker || myUserId < spk.userId;
          if (!shouldOffer) continue;
          const reqKey = `${myUserId}__${spk.userId}`;
          const reqTs = reconnectRequests[reqKey];
          if (!reqTs || now - reqTs > SIGNAL_TTL_MS) continue;
          const existingPeer = peersRef.current.get(spk.userId);
          if (existingPeer && existingPeer.handledReconnectTs >= reqTs) continue;
          const pairEpoch = getStablePairEpoch(amSpeaker, activeMyJoinedAt, spk.joinedAt);
          await sendOfferTo(spk.userId, pairEpoch, { iceRestart: true });
          const updatedPeer = peersRef.current.get(spk.userId);
          if (updatedPeer) updatedPeer.handledReconnectTs = reqTs;
        }

        // Handle Answers for our Offers
        for (const [, answerEntry] of Object.entries(answers)) {
          if (!answerEntry || answerEntry.to !== myUserId) continue;
          if (now - answerEntry.ts > SIGNAL_TTL_MS) continue;
          const peer = peersRef.current.get(answerEntry.from);
          if (!peer || peer.epoch !== answerEntry.epoch) continue;
          if (peer.handledAnswerTs >= answerEntry.ts) continue;
          if (peer.pc.signalingState !== 'have-local-offer') continue;
          peer.handledAnswerTs = answerEntry.ts;
          try {
            await peer.pc.setRemoteDescription(new RTCSessionDescription(answerEntry.sdp));
            await drainPendingCandidates(peer);
          } catch (err) {
            console.warn('[Plenary WebRTC] Answer SDP error:', err);
          }
        }

        // Handle incoming ICE candidates (queued until setRemoteDescription completes)
        for (const [, candBatch] of Object.entries(candidates)) {
          if (!candBatch || candBatch.to !== myUserId) continue;
          if (now - candBatch.ts > SIGNAL_TTL_MS) continue;
          if (!Array.isArray(candBatch.candidates) || candBatch.candidates.length === 0) continue;
          let peer = peersRef.current.get(candBatch.from);
          if (!peer) {
            if (amSpeaker) {
              const senderIsSpeaker = liveSpeakerIds.has(candBatch.from);
              if (senderIsSpeaker && myUserId < candBatch.from) continue;
              peer = getOrCreatePeer(candBatch.from, candBatch.epoch, 'answerer');
            } else {
              continue;
            }
          }
          if (peer.epoch !== candBatch.epoch) continue;
          await queueRemoteCandidates(peer, candBatch.candidates);
        }

        if (Object.keys(stalePresenceCleanup).length > 0 && Math.random() < 0.15) {
          firestoreMod
            .setDoc(
              rtcRef,
              { presence: stalePresenceCleanup, updatedAt: firestoreMod.serverTimestamp() },
              { merge: true }
            )
            .catch(() => {});
        }
      },
      (err) => {
        console.warn('[Plenary WebRTC] Signaling snapshot error:', err);
      }
    );

    return () => {
      effectDisposed = true;
      unsubRtc();
    };
  }, [
    activeInstitutionId,
    myUserId,
    amSpeakerNow,
    activeMyUserId,
    activeMyJoinedAt,
    speakersKey,
    localStreamReady,
    reconnectTrigger,
    closePeer,
    clearPeerTimers,
    ensureImperativeAudioElement,
    syncRemoteStreamsState,
    recomputeConnectionStatus,
    attachRemoteAnalyser,
  ]);

  // Attach late mic tracks cleanly
  useEffect(() => {
    if (!activeMySpeakerSlot || !localStreamReady || !localStreamRef.current) return;
    const audioTrack = localStreamRef.current.getAudioTracks()[0];
    if (!audioTrack) return;
    peersRef.current.forEach((peer) => {
      if (!peer.localTrackAttached) {
        const transceivers = peer.pc.getTransceivers();
        const audioTransceiver = transceivers.find(
          (t) => t.sender?.track?.kind === 'audio' || t.receiver?.track?.kind === 'audio'
        );
        if (audioTransceiver) {
          audioTransceiver.sender.replaceTrack(audioTrack).catch(() => {});
          try {
            audioTransceiver.direction = 'sendrecv';
          } catch {
            // ignore
          }
          peer.localTrackAttached = true;
        }
      }
    });
  }, [activeMySpeakerSlot, localStreamReady, micReadyAt]);

  const retryVoiceConnections = useCallback(() => {
    void unlockRoomAudio();
    Array.from(peersRef.current.keys()).forEach((uid) => closePeer(uid));
    if (activeSessionRef.current?.mySpeakerSlot) {
      void acquireLocalMicrophone();
    }
    setConnectionStatus('reconnecting');
    setReconnectTrigger((n) => n + 1);
  }, [unlockRoomAudio, closePeer, acquireLocalMicrophone]);

  const leaveStageAndEndSession = useCallback(async () => {
    const cur = activeSessionRef.current;
    const instId = cur?.institutionId;
    teardownAllConnections();
    setActiveSession(null);

    if (instId && myUserId) {
      try {
        const { firestoreMod, db } = getActiveBundleOrThrow();
        const docRef = firestoreMod.doc(db, 'extras', `plenary_${instId}`);
        await firestoreMod.runTransaction(db, async (tx) => {
          const snapDoc = await tx.get(docRef);
          if (!snapDoc.exists()) return;
          const data = snapDoc.data() as Partial<LivePlenarySession>;
          const nextSpeakers = (Array.isArray(data.speakers) ? data.speakers : []).filter(
            (s) => s.userId !== myUserId
          );
          tx.set(
            docRef,
            {
              ...data,
              speakers: nextSpeakers,
              updatedAt: firestoreMod.serverTimestamp(),
            },
            { merge: true }
          );
        });
      } catch {
        // ignore network hiccup
      }
      onNotifyRef.current('Você desceu do Palco de Voz.');
    }
  }, [teardownAllConnections, myUserId]);

  const toggleMuteFromFloatingBar = useCallback(async () => {
    const cur = activeSessionRef.current;
    if (!cur?.mySpeakerSlot) return;
    await unlockRoomAudio();

    let nextMuted = !localMutedRef.current;
    if (!localStreamRef.current) {
      const stream = await acquireLocalMicrophone();
      if (!stream) return;
      nextMuted = false;
    }
    setLocalMuted(nextMuted);

    try {
      const { firestoreMod, db } = getActiveBundleOrThrow();
      const docRef = firestoreMod.doc(db, 'extras', `plenary_${cur.institutionId}`);
      await firestoreMod.runTransaction(db, async (tx) => {
        const snapDoc = await tx.get(docRef);
        if (!snapDoc.exists()) return;
        const data = snapDoc.data() as Partial<LivePlenarySession>;
        const nextSpeakers = (Array.isArray(data.speakers) ? data.speakers : []).map((s) =>
          s.userId === myUserId ? { ...s, isMuted: nextMuted } : s
        );
        tx.set(
          docRef,
          {
            ...data,
            speakers: nextSpeakers,
            updatedAt: firestoreMod.serverTimestamp(),
          },
          { merge: true }
        );
      });
    } catch {
      // ignore
    }
    onNotifyRef.current(nextMuted ? 'Seu microfone foi mutado.' : 'Microfone ativado!');
  }, [unlockRoomAudio, acquireLocalMicrophone, setLocalMuted, myUserId]);

  // Final cleanup on app unmount
  useEffect(() => {
    return () => {
      teardownAllConnections();
    };
  }, [teardownAllConnections]);

  const value = useMemo<VoiceContextValue>(
    () => ({
      activeSession,
      mountedInstitutionId,
      localMuted,
      audioOutputMuted,
      localStreamReady,
      localMicError,
      localMicErrorKind,
      remoteStreams,
      speakerVolumeMap,
      connectionStatus,
      connectedPeerCount,
      audioBlocked,
      roomListeners,
      setLocalMuted,
      setAudioOutputMuted,
      unlockRoomAudio,
      acquireLocalMicrophone,
      stopLocalMicrophone,
      retryVoiceConnections,
      syncSessionRoom,
      detachPanelView,
      leaveStageAndEndSession,
      toggleMuteFromFloatingBar,
    }),
    [
      activeSession,
      mountedInstitutionId,
      localMuted,
      audioOutputMuted,
      localStreamReady,
      localMicError,
      localMicErrorKind,
      remoteStreams,
      speakerVolumeMap,
      connectionStatus,
      connectedPeerCount,
      audioBlocked,
      roomListeners,
      setLocalMuted,
      setAudioOutputMuted,
      unlockRoomAudio,
      acquireLocalMicrophone,
      stopLocalMicrophone,
      retryVoiceConnections,
      syncSessionRoom,
      detachPanelView,
      leaveStageAndEndSession,
      toggleMuteFromFloatingBar,
    ]
  );

  return (
    <VoiceContext.Provider value={value}>
      {/* Global persistent <audio> host — kept alive across ALL tab changes! */}
      <div
        ref={audioHostRef}
        className="fixed w-px h-px opacity-0 pointer-events-none overflow-hidden"
        aria-hidden="true"
      />

      {/* Global autoplay unlock button for iOS Safari / Brave Android */}
      {audioBlocked && activeSession?.isOpen && (
        <button
          type="button"
          onClick={async () => {
            await unlockRoomAudio(true);
            onNotifyRef.current('Som do Plenário ativado neste dispositivo!');
          }}
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 font-bold text-sm shadow-[0_10px_35px_rgba(245,158,11,0.55)] border-2 border-amber-200 flex items-center gap-2.5 transition-all whitespace-nowrap"
          title="Toque para ativar o áudio do Plenário"
        >
          <Volume2 className="w-5 h-5 shrink-0" />
          <span>Ativar Som do Plenário</span>
        </button>
      )}

      {children}
    </VoiceContext.Provider>
  );
}

export function useVoice(): VoiceContextValue {
  const ctx = useContext(VoiceContext);
  if (!ctx) {
    throw new Error('useVoice must be used inside <VoiceProvider>');
  }
  return ctx;
}

interface FloatingVoiceBarProps {
  onReturnToPlenary: (institutionId: PlenaryInstitutionId) => void;
}

export function FloatingVoiceBar({ onReturnToPlenary }: FloatingVoiceBarProps) {
  const {
    activeSession,
    mountedInstitutionId,
    localMuted,
    localStreamReady,
    toggleMuteFromFloatingBar,
    leaveStageAndEndSession,
  } = useVoice();

  // Only show when user is ON STAGE in an open session AND currently outside that plenary tab
  if (
    !activeSession ||
    !activeSession.isOpen ||
    !activeSession.mySpeakerSlot ||
    mountedInstitutionId === activeSession.institutionId
  ) {
    return null;
  }

  const isMuted = localMuted || !localStreamReady;

  return (
    <div className="sticky top-[60px] z-20 px-3 sm:px-6 pt-2 pointer-events-none">
      <div className="max-w-6xl mx-auto flex justify-center sm:justify-end">
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-full bg-[#172554]/95 backdrop-blur-md border border-[#D4AF37]/60 shadow-[0_8px_28px_rgba(0,0,0,0.45)] text-xs text-white">
          <button
            type="button"
            onClick={() => onReturnToPlenary(activeSession.institutionId)}
            className="inline-flex items-center gap-1.5 hover:text-[#F5D77A] transition-colors min-w-0"
            title="Voltar ao Plenário"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
            </span>
            <Radio className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span className="font-bold truncate max-w-[140px] sm:max-w-[200px]">
              {activeSession.institutionName}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void toggleMuteFromFloatingBar()}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors ${
              isMuted
                ? 'bg-rose-600/90 hover:bg-rose-500 text-white'
                : 'bg-emerald-600/90 hover:bg-emerald-500 text-white'
            }`}
            title={isMuted ? 'Ativar microfone' : 'Mutar microfone'}
          >
            {isMuted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
            <span className="hidden xs:inline">{isMuted ? 'Mutado' : 'No Ar'}</span>
          </button>

          <button
            type="button"
            onClick={() => void leaveStageAndEndSession()}
            className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-rose-700 text-slate-200 hover:text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
            title="Sair do Palco de Voz"
          >
            <PhoneOff className="w-3 h-3" />
            <span>Sair</span>
          </button>
        </div>
      </div>
    </div>
  );
}
