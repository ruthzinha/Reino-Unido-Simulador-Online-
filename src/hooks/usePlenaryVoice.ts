import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlenaryInstitutionId, PlenarySpeaker } from '../types/game';
import { getActiveBundleOrThrow } from '../services/firestoreSync';

/**
 * STUN + TURN servers configured for Brave Shields, Safari (iOS), Chrome and 4G/5G NAT traversal.
 */
export const PLENARY_ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:google.com' },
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
};

const SIGNAL_TTL_MS = 120_000;
const PRESENCE_TTL_MS = 110_000;
const PRESENCE_HEARTBEAT_MS = 45_000;
const ICE_BATCH_FLUSH_MS = 140;

export type VoiceConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface RemoteAudioStreamEntry {
  userId: string;
  stream: MediaStream;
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
  pendingIceCandidates: RTCIceCandidateInit[];
  addedCandidateKeys: Set<string>;
  outgoingIceBuffer: RTCIceCandidateInit[];
  iceFlushTimer: number | null;
  iceSeq: number;
  localTrackAttached: boolean;
  connectionState: RTCPeerConnectionState;
}

interface UsePlenaryVoiceParams {
  institutionId: PlenaryInstitutionId;
  myUserId: string;
  speakers: PlenarySpeaker[];
  mySpeakerSlot: PlenarySpeaker | undefined;
  localMuted: boolean;
  audioOutputMuted: boolean;
  onNotify: (msg: string) => void;
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getCandidateKey(c: RTCIceCandidateInit): string {
  return `${c.candidate || ''}|${c.sdpMid ?? ''}|${c.sdpMLineIndex ?? ''}`;
}

export function usePlenaryVoice({
  institutionId,
  myUserId,
  speakers,
  mySpeakerSlot,
  localMuted,
  audioOutputMuted,
  onNotify,
}: UsePlenaryVoiceParams) {
  const [localStreamReady, setLocalStreamReady] = useState(false);
  const [localMicError, setLocalMicError] = useState<string | null>(null);
  const [micReadyAt, setMicReadyAt] = useState<number>(0);
  const [remoteStreams, setRemoteStreams] = useState<RemoteAudioStreamEntry[]>([]);
  const [speakerVolumeMap, setSpeakerVolumeMap] = useState<Record<string, boolean>>({});
  const [connectionStatus, setConnectionStatus] = useState<VoiceConnectionStatus>('idle');
  const [connectedPeerCount, setConnectedPeerCount] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [roomListeners, setRoomListeners] = useState<string[]>([]);

  const localStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  const remoteAnalysersRef = useRef<Map<string, AnalyserNode>>(new Map());
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const peersRef = useRef<Map<string, PeerRecord>>(new Map());
  const remoteStreamsMapRef = useRef<Map<string, MediaStream>>(new Map());
  const localMutedRef = useRef(localMuted);
  localMutedRef.current = localMuted;
  const audioOutputMutedRef = useRef(audioOutputMuted);
  audioOutputMutedRef.current = audioOutputMuted;
  const mySpeakerSlotRef = useRef(mySpeakerSlot);
  mySpeakerSlotRef.current = mySpeakerSlot;
  const speakersRef = useRef(speakers);
  speakersRef.current = speakers;
  const micReadyAtRef = useRef(micReadyAt);
  micReadyAtRef.current = micReadyAt;
  const hasUnlockedOnceRef = useRef(false);
  const prevAmSpeakerRef = useRef<boolean>(Boolean(mySpeakerSlot));
  const [speakerMicReadyMap, setSpeakerMicReadyMap] = useState<Record<string, number>>({});

  // Sync audio elements list when streams change
  const syncRemoteStreamsState = useCallback(() => {
    const entries: RemoteAudioStreamEntry[] = [];
    remoteStreamsMapRef.current.forEach((stream, userId) => {
      entries.push({ userId, stream });
    });
    setRemoteStreams(entries);
  }, []);

  // Recompute aggregate WebRTC connection state
  const recomputeConnectionStatus = useCallback(() => {
    const activePeers = Array.from(peersRef.current.values());
    if (activePeers.length === 0) {
      setConnectedPeerCount(0);
      setConnectionStatus(localStreamReady && mySpeakerSlotRef.current ? 'connecting' : 'idle');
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
      } else if (s === 'failed' || ice === 'failed') {
        failed++;
      } else if (ice === 'disconnected') {
        reconnecting++;
      } else {
        connecting++;
      }
    }

    setConnectedPeerCount(connected);
    if (connected > 0) {
      setConnectionStatus('connected');
    } else if (reconnecting > 0) {
      setConnectionStatus('reconnecting');
    } else if (connecting > 0) {
      setConnectionStatus('connecting');
    } else if (failed > 0) {
      setConnectionStatus('error');
    } else {
      setConnectionStatus('idle');
    }
  }, [localStreamReady]);

  // Register real mounted <audio autoPlay playsInline> DOM elements
  const registerAudioElement = useCallback((userId: string, el: HTMLAudioElement | null) => {
    if (el) {
      audioElementsRef.current.set(userId, el);
      const stream = remoteStreamsMapRef.current.get(userId);
      if (stream && el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.muted = audioOutputMutedRef.current;
      el.volume = 1;
      el.play()
        .then(() => {
          setAudioBlocked(false);
        })
        .catch((err: unknown) => {
          const name = (err as { name?: string })?.name;
          if (name === 'NotAllowedError') {
            setAudioBlocked(true);
          }
        });
    } else {
      audioElementsRef.current.delete(userId);
    }
  }, []);

  const handlePlaybackBlocked = useCallback(() => {
    setAudioBlocked(true);
  }, []);

  const handlePlaybackStarted = useCallback(() => {
    setAudioBlocked(false);
  }, []);

  const attachRemoteAnalyser = useCallback((remoteUid: string, stream: MediaStream) => {
    try {
      const AudioCtx = getAudioContextConstructor();
      if (!AudioCtx) return;
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new AudioCtx();
      }
      const ctx = audioContextRef.current;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      remoteAnalysersRef.current.set(remoteUid, analyser);
    } catch {
      // Ignore WebAudio restrictions until unlocked
    }
  }, []);

  const attachLocalAnalyser = useCallback((stream: MediaStream) => {
    try {
      const AudioCtx = getAudioContextConstructor();
      if (!AudioCtx) return;
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new AudioCtx();
      }
      const ctx = audioContextRef.current;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      localAnalyserRef.current = analyser;
    } catch {
      // Ignore WebAudio restrictions
    }
  }, []);

  /**
   * Unlocks audio playback directly inside a user gesture (Safari iOS, Chrome, Brave).
   * Calls AudioContext.resume() + plays a silent WebKit warm-up buffer + calls .play() on all <audio> elements.
   */
  const unlockRoomAudio = useCallback(() => {
    try {
      const AudioCtx = getAudioContextConstructor();
      if (AudioCtx) {
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          audioContextRef.current = new AudioCtx();
        }
        const ctx = audioContextRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        if (!hasUnlockedOnceRef.current) {
          hasUnlockedOnceRef.current = true;
          try {
            const buffer = ctx.createBuffer(1, 1, 22050);
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(ctx.destination);
            src.start(0);
          } catch {
            // ignore silent warmup failure
          }
        }
      }
    } catch {
      // ignore AudioContext error
    }

    let anyBlocked = false;
    const playPromises: Promise<void>[] = [];
    audioElementsRef.current.forEach((el, uid) => {
      const stream = remoteStreamsMapRef.current.get(uid);
      if (stream && el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.muted = audioOutputMutedRef.current;
      el.volume = 1;
      const p = el.play().catch((err: unknown) => {
        const name = (err as { name?: string })?.name;
        if (name === 'NotAllowedError') {
          anyBlocked = true;
          setAudioBlocked(true);
        }
      });
      playPromises.push(p as Promise<void>);
    });

    if (playPromises.length === 0) {
      setAudioBlocked(false);
    } else {
      Promise.all(playPromises).then(() => {
        if (!anyBlocked) setAudioBlocked(false);
      });
    }
  }, []);

  /**
   * Acquires microphone stream with Safari/Brave/Chrome friendly audio constraints.
   * Safe to call directly inside a click handler ("Subir ao Palco" / "Ativar Microfone").
   */
  const acquireLocalMicrophone = useCallback(async (): Promise<MediaStream | null> => {
    if (localStreamRef.current && localStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live')) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !localMutedRef.current;
      });
      setLocalStreamReady(true);
      setLocalMicError(null);
      return localStreamRef.current;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      const msg = 'Este navegador não suporta captura de microfone ao vivo.';
      setLocalMicError(msg);
      onNotify(msg);
      return null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      stream.getAudioTracks().forEach((t) => {
        t.enabled = !localMutedRef.current;
      });

      localStreamRef.current = stream;
      attachLocalAnalyser(stream);
      const now = Date.now();
      setMicReadyAt(now);
      setLocalStreamReady(true);
      setLocalMicError(null);

      // Immediately push real track into any already-open peer connections
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        peersRef.current.forEach((peer) => {
          const senders = peer.pc.getSenders();
          const audioSender = senders.find((s) => s.track?.kind === 'audio' || (!s.track && peer.pc.getTransceivers().some((t) => t.sender === s)));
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
        });
      }

      return stream;
    } catch (err: unknown) {
      const name = (err as { name?: string })?.name;
      const msg =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Permita acesso ao microfone no navegador para transmitir sua voz.'
          : 'Não foi possível acessar o microfone deste dispositivo.';
      setLocalMicError(msg);
      setLocalStreamReady(false);
      onNotify(msg);
      return null;
    }
  }, [attachLocalAnalyser, onNotify]);

  const stopLocalMicrophone = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    localAnalyserRef.current = null;
    setLocalStreamReady(false);
    setLocalMicError(null);
    setMicReadyAt(0);
  }, []);

  // Automatically acquire/release mic when speaker slot changes
  useEffect(() => {
    if (!mySpeakerSlot) {
      stopLocalMicrophone();
      return;
    }
    let cancelled = false;
    acquireLocalMicrophone().then((stream) => {
      if (cancelled && stream) {
        // Leave cleanup to unmount/leave effect
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mySpeakerSlot?.userId, mySpeakerSlot?.joinedAt, acquireLocalMicrophone, stopLocalMicrophone]);

  // Apply mute state to outgoing audio track(s)
  useEffect(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !localMuted;
      });
    }
  }, [localMuted, localStreamReady]);

  // Apply output mute state to all mounted <audio> elements
  useEffect(() => {
    audioElementsRef.current.forEach((el) => {
      el.muted = audioOutputMuted;
      if (!audioOutputMuted && remoteStreamsMapRef.current.size > 0) {
        el.play()
          .then(() => setAudioBlocked(false))
          .catch((err: unknown) => {
            if ((err as { name?: string })?.name === 'NotAllowedError') {
              setAudioBlocked(true);
            }
          });
      }
    });
  }, [audioOutputMuted]);

  // Monitor audio levels for glowing avatar border
  useEffect(() => {
    const dataArray = new Uint8Array(128);
    let lastUpdate = 0;
    let rafId = 0;

    const tick = (now: number) => {
      if (now - lastUpdate > 120) {
        lastUpdate = now;
        const nextMap: Record<string, boolean> = {};

        if (localAnalyserRef.current && mySpeakerSlotRef.current && !localMutedRef.current) {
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
  }, [myUserId]);

  // Helper to cleanly dispose one peer connection
  const closePeer = useCallback(
    (remoteUid: string) => {
      const existing = peersRef.current.get(remoteUid);
      if (existing) {
        if (existing.iceFlushTimer !== null) {
          window.clearTimeout(existing.iceFlushTimer);
          existing.iceFlushTimer = null;
        }
        try {
          existing.pc.onicecandidate = null;
          existing.pc.ontrack = null;
          existing.pc.onconnectionstatechange = null;
          existing.pc.oniceconnectionstatechange = null;
          existing.pc.close();
        } catch {
          // ignore
        }
        peersRef.current.delete(remoteUid);
      }
      remoteAnalysersRef.current.delete(remoteUid);
      if (remoteStreamsMapRef.current.has(remoteUid)) {
        remoteStreamsMapRef.current.delete(remoteUid);
        syncRemoteStreamsState();
      }
      recomputeConnectionStatus();
    },
    [syncRemoteStreamsState, recomputeConnectionStatus]
  );

  // Presence heartbeat on Firestore (`extras/plenary_rtc_${institutionId}`)
  useEffect(() => {
    let bundle: ReturnType<typeof getActiveBundleOrThrow> | null = null;
    try {
      bundle = getActiveBundleOrThrow();
    } catch {
      return;
    }

    const { firestoreMod, db } = bundle;
    const rtcRef = firestoreMod.doc(db, 'extras', `plenary_rtc_${institutionId}`);
    const joinedAt = Date.now();
    const isSpeaker = Boolean(mySpeakerSlot);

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
                joinedAt: mySpeakerSlot?.joinedAt || joinedAt,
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
  }, [institutionId, myUserId, Boolean(mySpeakerSlot), mySpeakerSlot?.joinedAt, micReadyAt]);

  // Core WebRTC Signaling Engine (bidirectional speakers + listeners, trickle ICE + safe queue)
  useEffect(() => {
    let bundle: ReturnType<typeof getActiveBundleOrThrow> | null = null;
    try {
      bundle = getActiveBundleOrThrow();
    } catch {
      return;
    }

    const { firestoreMod, db } = bundle;
    const rtcRef = firestoreMod.doc(db, 'extras', `plenary_rtc_${institutionId}`);
    const amSpeaker = Boolean(mySpeakerSlot);
    const activeSpeakerIds = new Set(speakers.map((s) => s.userId));

    // When switching between speaker <-> listener, reset peer connections cleanly
    if (prevAmSpeakerRef.current !== amSpeaker) {
      prevAmSpeakerRef.current = amSpeaker;
      Array.from(peersRef.current.keys()).forEach((remoteUid) => closePeer(remoteUid));
    }

    // Close peers that are no longer relevant (not a speaker and I'm not a speaker, or user left)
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
        if (!cand || !cand.candidate) continue;
        const key = getCandidateKey(cand);
        if (peer.addedCandidateKeys.has(key)) continue;
        peer.addedCandidateKeys.add(key);

        if (peer.pc.remoteDescription && peer.pc.remoteDescription.type) {
          try {
            await peer.pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch (err) {
            console.warn('[Plenary WebRTC] addIceCandidate warning:', err);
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
        if (!cand) continue;
        try {
          await peer.pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch (err) {
          console.warn('[Plenary WebRTC] queued addIceCandidate warning:', err);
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
          // ignore on browsers restricting direction mutation
        }
      } else {
        audioTracks.forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      if (peer) peer.localTrackAttached = true;
      return true;
    };

    const getOrCreatePeer = (remoteUid: string, epoch: number, role: 'offerer' | 'answerer'): PeerRecord => {
      const existing = peersRef.current.get(remoteUid);
      if (existing && existing.epoch === epoch && existing.role === role) {
        if (amSpeaker && localStreamReady && !existing.localTrackAttached) {
          attachLocalTracks(existing.pc, existing);
        }
        return existing;
      }
      if (existing) {
        closePeer(remoteUid);
      }

      const pc = new RTCPeerConnection(PLENARY_ICE_SERVERS);

      const peer: PeerRecord = {
        remoteUid,
        pc,
        epoch,
        role,
        makingOffer: false,
        handledOfferTs: 0,
        handledAnswerTs: 0,
        pendingIceCandidates: [],
        addedCandidateKeys: new Set<string>(),
        outgoingIceBuffer: [],
        iceFlushTimer: null,
        iceSeq: 0,
        localTrackAttached: false,
        connectionState: pc.connectionState,
      };

      pc.onicecandidate = (ev) => {
        if (!ev.candidate) {
          // End of gathering -> flush any remaining candidates immediately
          if (peer.iceFlushTimer !== null) {
            window.clearTimeout(peer.iceFlushTimer);
            peer.iceFlushTimer = null;
          }
          flushIceBuffer(peer);
          return;
        }
        const json = ev.candidate.toJSON();
        peer.outgoingIceBuffer.push(json);
        if (peer.iceFlushTimer === null) {
          peer.iceFlushTimer = window.setTimeout(() => flushIceBuffer(peer), ICE_BATCH_FLUSH_MS);
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0] || new MediaStream([ev.track]);
        if (!remoteStream) return;
        remoteStreamsMapRef.current.set(remoteUid, remoteStream);
        syncRemoteStreamsState();

        const audioEl = audioElementsRef.current.get(remoteUid);
        if (audioEl) {
          if (audioEl.srcObject !== remoteStream) {
            audioEl.srcObject = remoteStream;
          }
          audioEl.muted = audioOutputMutedRef.current;
          audioEl.volume = 1;
          audioEl
            .play()
            .then(() => setAudioBlocked(false))
            .catch((err: unknown) => {
              if ((err as { name?: string })?.name === 'NotAllowedError') {
                setAudioBlocked(true);
              }
            });
        }

        attachRemoteAnalyser(remoteUid, remoteStream);
        recomputeConnectionStatus();
      };

      pc.onconnectionstatechange = () => {
        peer.connectionState = pc.connectionState;
        recomputeConnectionStatus();
        if (pc.connectionState === 'failed' && peer.role === 'offerer') {
          try {
            pc.restartIce();
          } catch {
            // ignore
          }
        }
      };

      pc.oniceconnectionstatechange = () => {
        recomputeConnectionStatus();
        if (pc.iceConnectionState === 'failed' && peer.role === 'offerer') {
          try {
            pc.restartIce();
          } catch {
            // ignore
          }
        }
      };

      if (amSpeaker && localStreamRef.current) {
        attachLocalTracks(pc, peer);
      } else if (role === 'offerer' && !amSpeaker) {
        // Listener MUST add recvonly audio transceiver for Safari iOS & Chrome SDP negotiation
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }

      peersRef.current.set(remoteUid, peer);
      recomputeConnectionStatus();
      return peer;
    };

    const sendOfferTo = async (remoteUid: string, epoch: number) => {
      const peer = getOrCreatePeer(remoteUid, epoch, 'offerer');
      if (peer.makingOffer || peer.pc.signalingState !== 'stable' || peer.pc.localDescription !== null) {
        return;
      }
      peer.makingOffer = true;

      try {
        // Ensure audio transceiver exists for speakers even if mic was delayed
        if (amSpeaker && !peer.localTrackAttached) {
          if (localStreamRef.current) {
            attachLocalTracks(peer.pc, peer);
          } else {
            peer.pc.addTransceiver('audio', { direction: 'sendrecv' });
          }
        }

        const offer = await peer.pc.createOffer({
          offerToReceiveAudio: true,
        });
        await peer.pc.setLocalDescription(offer);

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
      } catch (err) {
        console.warn('[Plenary WebRTC] Offer error:', err);
      } finally {
        peer.makingOffer = false;
      }
    };

    // Initiate offers to active speakers:
    // - Listeners ALWAYS offer to active speakers (`recvonly`)
    // - Speakers offer to other speakers with a lexicographically greater userId (`sendrecv`)
    const initiateOffers = async () => {
      if (amSpeaker && !localStreamReady && !localMicError) {
        return; // Wait briefly for mic track before speaker creates offer
      }
      for (const spk of speakers) {
        if (spk.userId === myUserId) continue;
        const shouldOffer = !amSpeaker || myUserId < spk.userId;
        if (!shouldOffer) continue;
        const pairEpoch = amSpeaker
          ? Math.max(
              mySpeakerSlot?.joinedAt || 0,
              spk.joinedAt || 0,
              micReadyAtRef.current || 0,
              speakerMicReadyMap[spk.userId] || 0
            )
          : Math.max(spk.joinedAt || 0, speakerMicReadyMap[spk.userId] || 0);
        await sendOfferTo(spk.userId, pairEpoch || 1);
      }
    };

    initiateOffers();

    // Real-time signaling listener for presence, offers, answers & trickle ICE candidates
    const unsubRtc = firestoreMod.onSnapshot(
      rtcRef,
      async (snapDoc) => {
        if (!snapDoc.exists()) return;
        const data = snapDoc.data() as RtcSignalingDoc;
        const now = Date.now();

        // Update room presence listeners & speaker mic-ready epochs (exclude self)
        const presence = data.presence || {};
        const activeListeners: string[] = [];
        const nextSpeakerMicReady: Record<string, number> = {};
        const stalePresenceCleanup: Record<string, unknown> = {};
        for (const [uid, entry] of Object.entries(presence)) {
          if (!entry) continue;
          if (now - entry.lastSeen > PRESENCE_TTL_MS) {
            if (uid === myUserId) continue;
            stalePresenceCleanup[uid] = firestoreMod.deleteField();
            continue;
          }
          if (uid !== myUserId) {
            if (entry.isSpeaker) {
              if (entry.micReadyAt) nextSpeakerMicReady[uid] = entry.micReadyAt;
            } else {
              activeListeners.push(uid);
            }
          }
        }
        setRoomListeners(activeListeners);
        setSpeakerMicReadyMap((prev) => {
          const prevKeys = Object.keys(prev);
          const nextKeys = Object.keys(nextSpeakerMicReady);
          if (prevKeys.length !== nextKeys.length) return nextSpeakerMicReady;
          for (const k of nextKeys) {
            if (prev[k] !== nextSpeakerMicReady[k]) return nextSpeakerMicReady;
          }
          return prev;
        });

        // If a remote listener left presence, close peer connection if I'm a speaker
        if (amSpeaker) {
          const validRemoteIds = new Set([...activeSpeakerIds, ...activeListeners]);
          peersRef.current.forEach((_, remoteUid) => {
            if (!validRemoteIds.has(remoteUid)) {
              closePeer(remoteUid);
            }
          });
        }

        // Cleanup stale offers/candidates opportunistically (only delete entries > 120s old)
        const offers = data.offers || {};
        const answers = data.answers || {};
        const candidates = data.candidates || {};

        // 1. Handle incoming OFFERS directed to me (speakers answer offers from listeners and smaller-id speakers)
        if (amSpeaker) {
          for (const [pairKey, offerEntry] of Object.entries(offers)) {
            if (!offerEntry || offerEntry.to !== myUserId) continue;
            if (now - offerEntry.ts > SIGNAL_TTL_MS) continue;

            const existingPeer = peersRef.current.get(offerEntry.from);
            if (existingPeer && existingPeer.handledOfferTs >= offerEntry.ts && existingPeer.epoch === offerEntry.epoch) {
              continue;
            }

            const peer = getOrCreatePeer(offerEntry.from, offerEntry.epoch, 'answerer');
            peer.handledOfferTs = offerEntry.ts;

            try {
              if (peer.pc.signalingState !== 'stable') {
                await peer.pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
              }
              await peer.pc.setRemoteDescription(new RTCSessionDescription(offerEntry.sdp));

              // Ensure local microphone track is attached cleanly on answer (crucial for Safari iOS!)
              attachLocalTracks(peer.pc, peer);

              // Drain any ICE candidates that arrived before setRemoteDescription
              await drainPendingCandidates(peer);

              const answer = await peer.pc.createAnswer();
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
            } catch (err) {
              console.warn('[Plenary WebRTC] Answer error:', err);
            }
          }
        }

        // 2. Handle incoming ANSWERS directed to me
        for (const [, answerEntry] of Object.entries(answers)) {
          if (!answerEntry || answerEntry.to !== myUserId) continue;
          if (now - answerEntry.ts > SIGNAL_TTL_MS) continue;

          const peer = peersRef.current.get(answerEntry.from);
          if (!peer) continue;
          if (peer.epoch !== answerEntry.epoch) continue;
          if (peer.handledAnswerTs >= answerEntry.ts) continue;
          if (peer.pc.signalingState !== 'have-local-offer') continue;

          peer.handledAnswerTs = answerEntry.ts;
          try {
            await peer.pc.setRemoteDescription(new RTCSessionDescription(answerEntry.sdp));
            await drainPendingCandidates(peer);
          } catch (err) {
            console.warn('[Plenary WebRTC] setRemoteDescription(answer) error:', err);
          }
        }

        // 3. Handle incoming ICE CANDIDATES (buffered safely until remoteDescription is set)
        for (const [, candBatch] of Object.entries(candidates)) {
          if (!candBatch || candBatch.to !== myUserId) continue;
          if (now - candBatch.ts > SIGNAL_TTL_MS) continue;
          if (!Array.isArray(candBatch.candidates) || candBatch.candidates.length === 0) continue;

          let peer = peersRef.current.get(candBatch.from);
          if (!peer) {
            // Create answerer peer slot early if candidate beat offer snapshot
            if (amSpeaker) {
              peer = getOrCreatePeer(candBatch.from, candBatch.epoch, 'answerer');
            } else {
              continue;
            }
          }
          if (peer.epoch !== candBatch.epoch) continue;
          await queueRemoteCandidates(peer, candBatch.candidates);
        }

        // Prune dead presence entries rarely (no-op if empty)
        if (Object.keys(stalePresenceCleanup).length > 0 && Math.random() < 0.15) {
          firestoreMod
            .setDoc(rtcRef, { presence: stalePresenceCleanup, updatedAt: firestoreMod.serverTimestamp() }, { merge: true })
            .catch(() => {});
        }
      },
      (err) => {
        console.warn('[Plenary WebRTC] Signaling snapshot error:', err);
      }
    );

    return () => {
      unsubRtc();
    };
  }, [
    institutionId,
    myUserId,
    speakers,
    mySpeakerSlot?.userId,
    mySpeakerSlot?.joinedAt,
    localStreamReady,
    localMicError,
    micReadyAt,
    speakerMicReadyMap,
    closePeer,
    syncRemoteStreamsState,
    recomputeConnectionStatus,
    attachRemoteAnalyser,
  ]);

  // If a speaker's local mic finishes loading AFTER an existing answerer peer connection was established
  // and didn't have a track yet, renegotiate cleanly so listeners hear them immediately.
  useEffect(() => {
    if (!mySpeakerSlot || !localStreamReady || !localStreamRef.current) return;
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
  }, [mySpeakerSlot, localStreamReady, micReadyAt]);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      peersRef.current.forEach((entry) => {
        if (entry.iceFlushTimer !== null) window.clearTimeout(entry.iceFlushTimer);
        try {
          entry.pc.close();
        } catch {
          // ignore
        }
      });
      peersRef.current.clear();
      remoteStreamsMapRef.current.clear();
      remoteAnalysersRef.current.clear();
      audioElementsRef.current.clear();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Reconnect all active peer connections on manual retry
  const retryVoiceConnections = useCallback(() => {
    unlockRoomAudio();
    const ids = Array.from(peersRef.current.keys());
    ids.forEach((uid) => closePeer(uid));
    if (mySpeakerSlotRef.current) {
      acquireLocalMicrophone();
    }
    setMicReadyAt(Date.now());
  }, [unlockRoomAudio, closePeer, acquireLocalMicrophone]);

  return {
    localStreamReady,
    localMicError,
    remoteStreams,
    speakerVolumeMap,
    connectionStatus,
    connectedPeerCount,
    audioBlocked,
    roomListeners,
    registerAudioElement,
    handlePlaybackBlocked,
    handlePlaybackStarted,
    unlockRoomAudio,
    acquireLocalMicrophone,
    retryVoiceConnections,
  };
}
