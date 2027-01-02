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
  Wifi,
  RefreshCw,
  ShieldAlert,
  Lock,
  UserCheck,
  Vote,
  ClipboardList,
  Scale,
  ScrollText,
} from 'lucide-react';
import type {
  Bill,
  Citizen,
  CourtCase,
  Election,
  GameSnapshot,
  LegislativeHouseId,
  LivePlenarySession,
  PlenaryActiveVote,
  PlenaryAttendanceRecord,
  PlenaryDeliberationRecord,
  PlenaryInstitutionId,
  PlenaryMessage,
  PlenaryNominalVoteRecord,
  PlenaryQueueItem,
  PlenarySpeaker,
  PlenaryVoteChoice,
  SessionMinutes,
  WorldState,
} from '../types/game';
import { CitizenAvatar } from './UkSymbols';
import { UK_MINISTRIES, REGIONAL_MINISTRIES, getNation, type DevolvedNationId } from '../data/ukData';
import { getActiveBundleOrThrow } from '../services/firestoreSync';
import { fsFinalizePlenaryDeliberation, fsPublishPlenaryMinutes } from '../services/firestoreActions';
import { getCitizenOffices } from '../utils/citizenOffices';
import { isActiveBarLawyer } from '../utils/barAssociation';
import { isCitizenCurrentlyImprisoned } from '../utils/moderation';
import {
  computeDeliberationOutcome,
  computeMinQuorum,
  formatLondonDate,
  formatLondonTime,
  formatVoteChoiceLabel,
  getActiveInstitutionMembers,
  getEligibleBillsForHouse,
  getEligibleJudicialItems,
  isJudicialPlenary,
} from '../utils/plenaryHelpers';
import { useVoice } from '../contexts/VoiceContext';
import { ChatMessageText } from './ChatMessageText';

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

interface LiveSessionPanelProps {
  institutionId: PlenaryInstitutionId;
  institutionName: string;
  me: Citizen;
  world: WorldState;
  citizens?: Citizen[];
  bills?: Bill[];
  courtCases?: CourtCase[];
  elections?: Election[];
  isRoyalAdmin: boolean;
  isPresident: boolean;
  isVicePresident: boolean;
  userRoleTitle: string;
  queueButtonLabel?: string;
  onSnapshot?: (snap: GameSnapshot) => void;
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
        label: 'Presidente da Casa Baixa',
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
    if (isActiveBarLawyer(cit, world)) {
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

export function LiveSessionPanel({
  institutionId,
  institutionName,
  me,
  world,
  citizens = [],
  bills = [],
  courtCases = [],
  elections = [],
  isRoyalAdmin,
  isPresident,
  isVicePresident,
  userRoleTitle,
  queueButtonLabel,
  onSnapshot,
  onNotify,
}: LiveSessionPanelProps) {
  const canModerate = Boolean(isPresident || isVicePresident || isRoyalAdmin || me.isRoyalty);
  const canEditPlenaryName = canModerate;
  const isJudicial = isJudicialPlenary(institutionId);
  const plenaryMode: 'legislative' | 'judicial' = isJudicial ? 'judicial' : 'legislative';
  const effectiveQueueLabel =
    queueButtonLabel || (isJudicial ? 'Solicitar Sustentação Oral' : 'Pedir a Palavra');

  const [session, setSession] = useState<LivePlenarySession>(() => ({
    institutionId,
    title: `Plenário & Sessão ao Vivo · ${institutionName}`,
    customName: '',
    isOpen: false,
    activeTopic: DEFAULT_TOPICS[institutionId],
    attendance: [],
    activeVote: null,
    deliberations: [],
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
  const [showAttendanceList, setShowAttendanceList] = useState(false);
  const [busy, setBusy] = useState(false);
  const [voteBusy, setVoteBusy] = useState(false);

  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const activeMembers = useMemo(
    () => getActiveInstitutionMembers(institutionId, world, citizens),
    [institutionId, world, citizens]
  );
  const totalActiveMembers = activeMembers.length;
  const minQuorum = computeMinQuorum(totalActiveMembers);
  const attendanceList = useMemo(() => session.attendance || [], [session.attendance]);
  const quorumMet = attendanceList.length >= minQuorum && attendanceList.length > 0;
  const isActiveMember = useMemo(
    () =>
      activeMembers.some((m) => m.userId === me.userId) ||
      Boolean(isPresident || isVicePresident),
    [activeMembers, me.userId, isPresident, isVicePresident]
  );
  const hasRegisteredAttendance = useMemo(
    () => attendanceList.some((a) => a.userId === me.userId),
    [attendanceList, me.userId]
  );
  const eligibleBills = useMemo(
    () => getEligibleBillsForHouse(institutionId, bills),
    [institutionId, bills]
  );
  const eligibleJudicialItems = useMemo(
    () => getEligibleJudicialItems(institutionId, courtCases, elections),
    [institutionId, courtCases, elections]
  );
  const myActiveVoteRecord = useMemo(
    () => session.activeVote?.votes.find((v) => v.userId === me.userId) || null,
    [session.activeVote, me.userId]
  );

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

  const {
    activeSession: voiceActiveSession,
    localMuted,
    audioOutputMuted,
    localStreamReady,
    localMicError,
    localMicErrorKind,
    speakerVolumeMap,
    connectionStatus,
    connectedPeerCount,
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
  } = useVoice();

  const isThisRoomVoiceActive = voiceActiveSession?.institutionId === institutionId;
  const effectiveVolumeMap = isThisRoomVoiceActive ? speakerVolumeMap : {};
  const effectiveConnectionStatus = isThisRoomVoiceActive ? connectionStatus : 'idle';
  const effectiveConnectedPeerCount = isThisRoomVoiceActive ? connectedPeerCount : 0;
  const effectiveRoomListeners = isThisRoomVoiceActive ? roomListeners : [];
  const effectiveLocalStreamReady = isThisRoomVoiceActive ? localStreamReady : false;
  const effectiveLocalMicError = isThisRoomVoiceActive ? localMicError : null;
  const effectiveLocalMicErrorKind = isThisRoomVoiceActive ? localMicErrorKind : null;
  const effectiveLocalMuted = isThisRoomVoiceActive ? localMuted : false;

  // Keep global VoiceContext synchronized with this plenary without restarting mic/connections on return
  useEffect(() => {
    syncSessionRoom({
      institutionId,
      institutionName,
      speakers: session.speakers,
      mySpeakerSlot,
      isOpen: Boolean(session.isOpen),
    });
  }, [institutionId, institutionName, session.speakers, mySpeakerSlot, session.isOpen, syncSessionRoom]);

  // Detach panel view on unmount: keeps mic & single listener alive if user is on stage!
  useEffect(() => {
    return () => {
      detachPanelView(institutionId);
    };
  }, [institutionId, detachPanelView]);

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
              attendance: Array.isArray(data.attendance) ? data.attendance : [],
              activeVote: data.activeVote && typeof data.activeVote === 'object' ? data.activeVote : null,
              deliberations: Array.isArray(data.deliberations) ? data.deliberations : [],
              speakers: Array.isArray(data.speakers) ? data.speakers : [],
              queue: Array.isArray(data.queue) ? data.queue : [],
              messages: Array.isArray(data.messages) ? data.messages.slice(-50) : [],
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
          const parsed = JSON.parse(saved) as LivePlenarySession;
          setSession({
            ...parsed,
            attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
            activeVote: parsed.activeVote || null,
            deliberations: Array.isArray(parsed.deliberations) ? parsed.deliberations : [],
            messages: Array.isArray(parsed.messages) ? parsed.messages.slice(-50) : [],
          });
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
          const raw = snapDoc.exists() ? (snapDoc.data() as Partial<LivePlenarySession>) : null;
          const base: LivePlenarySession = raw
            ? {
                institutionId,
                title: `Plenário & Sessão ao Vivo · ${institutionName}`,
                isOpen: true,
                activeTopic: DEFAULT_TOPICS[institutionId],
                ...raw,
                attendance: Array.isArray(raw.attendance) ? raw.attendance : [],
                activeVote: raw.activeVote && typeof raw.activeVote === 'object' ? raw.activeVote : null,
                deliberations: Array.isArray(raw.deliberations) ? raw.deliberations : [],
                speakers: Array.isArray(raw.speakers) ? raw.speakers : [],
                queue: Array.isArray(raw.queue) ? raw.queue : [],
                messages: Array.isArray(raw.messages) ? raw.messages.slice(-50) : [],
                updatedAt: Date.now(),
              }
            : sessionRef.current;

          const next = updater(base);
          setSession(next);
          tx.set(docRef, {
            ...stripUndefinedDeep(next),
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

  // Reset local mute flag when leaving stage
  useEffect(() => {
    if (!mySpeakerSlot && isThisRoomVoiceActive) {
      setLocalMuted(false);
    }
  }, [mySpeakerSlot, isThisRoomVoiceActive, setLocalMuted]);

  // Toggle local mic mute (also unlocks audio & acquires mic directly inside user click for Safari iOS)
  const handleToggleMute = async () => {
    if (!mySpeakerSlot || !session.isOpen) return;
    await unlockRoomAudio();

    if (!effectiveLocalStreamReady) {
      const stream = await acquireLocalMicrophone();
      if (!stream) return;
      setLocalMuted(false);
      await persistSession((prev) => ({
        ...prev,
        speakers: prev.speakers.map((s) =>
          s.userId === me.userId ? { ...s, isMuted: false } : s
        ),
      }));
      onNotify('Microfone ativado no Palco de Voz!');
      return;
    }

    const nextMuted = !effectiveLocalMuted;
    setLocalMuted(nextMuted);
    await persistSession((prev) => ({
      ...prev,
      speakers: prev.speakers.map((s) =>
        s.userId === me.userId ? { ...s, isMuted: nextMuted } : s
      ),
    }));
    onNotify(nextMuted ? 'Seu microfone foi mutado.' : 'Microfone ativado no Palco de Voz!');
  };

  // Take an open slot directly on stage (Mesa Diretora / Chair) — unlocks audio & mic inside click gesture
  const handleTakeStage = async () => {
    if (!canModerate || mySpeakerSlot) return;
    await unlockRoomAudio();
    await acquireLocalMicrophone();

    let assignedSlot = 0;
    await persistSession((prev) => {
      if (prev.speakers.some((s) => s.userId === me.userId)) return prev;
      const usedSlots = new Set(prev.speakers.map((s) => s.slot));
      for (let i = 1; i <= 4; i++) {
        if (!usedSlots.has(i)) {
          assignedSlot = i;
          break;
        }
      }
      if (!assignedSlot) return prev;
      const newSpeaker: PlenarySpeaker = {
        slot: assignedSlot,
        userId: me.userId,
        name: me.politicalName,
        role: myCurrentBadge.label,
        avatar: me.avatar,
        avatarUrl: me.avatarUrl,
        joinedAt: Date.now(),
        isMuted: false,
      };
      return {
        ...prev,
        speakers: [...prev.speakers, newSpeaker],
        queue: prev.queue.filter((q) => q.userId !== me.userId),
      };
    });

    if (!assignedSlot) {
      onNotify('Os 4 slots de voz já estão ocupados.');
    } else {
      setLocalMuted(false);
      onNotify('Você subiu ao Palco de Voz! Microfone conectado.');
    }
  };

  // Leave voice stage: stop local tracks, close peers & remove speaker slot via VoiceContext
  const handleLeaveStage = async () => {
    if (isThisRoomVoiceActive) {
      await leaveStageAndEndSession();
      setSession((prev) => ({
        ...prev,
        speakers: prev.speakers.filter((s) => s.userId !== me.userId),
      }));
      return;
    }
    stopLocalMicrophone();
    await persistSession((prev) => ({
      ...prev,
      speakers: prev.speakers.filter((s) => s.userId !== me.userId),
    }));
    onNotify('Você desceu do Palco de Voz.');
  };

  // Queue actions
  const isMeImprisoned = isCitizenCurrentlyImprisoned(me);

  const handleToggleQueue = async () => {
    if (isMeImprisoned) {
      onNotify('Você está detido(a) na Penitenciária de Sua Majestade e não pode discursar.');
      return;
    }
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

  // Attendance Registration (active members only)
  const handleRegisterAttendance = async () => {
    if (!session.isOpen) return;
    if (isMeImprisoned) {
      onNotify('Você está detido(a) na Penitenciária de Sua Majestade e não pode registrar presença.');
      return;
    }
    if (!isActiveMember) {
      onNotify('Apenas membros ativos desta instituição podem registrar presença na sessão.');
      return;
    }
    if (hasRegisteredAttendance) return;

    const record: PlenaryAttendanceRecord = {
      userId: me.userId,
      name: me.politicalName,
      role: myCurrentBadge.label,
      party: me.party || '',
      registeredAt: Date.now(),
    };
    await persistSession((prev) => {
      const current = prev.attendance || [];
      if (current.some((a) => a.userId === me.userId)) return prev;
      return {
        ...prev,
        attendance: [...current, record],
      };
    });
    onNotify('Presença registrada com sucesso nesta sessão plenária!');
  };

  // Open Voting on an Agenda Item (strictly quorum-locked)
  const handleOpenVote = async (item: Omit<PlenaryActiveVote, 'id' | 'openedAt' | 'openedById' | 'openedByName' | 'votes'>) => {
    if (!canModerate || !session.isOpen) return;
    if (!quorumMet) {
      onNotify(
        `Quórum mínimo não atingido (${attendanceList.length}/${minQuorum}). Registrem presença para liberar a votação.`
      );
      return;
    }
    if (session.activeVote) {
      onNotify('Já existe uma votação aberta. Encerre-a antes de iniciar outra.');
      return;
    }
    const newVote: PlenaryActiveVote = {
      ...item,
      id: `vote_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      openedAt: Date.now(),
      openedById: me.userId,
      openedByName: me.politicalName,
      votes: [],
    };
    await persistSession((prev) => ({
      ...prev,
      activeTopic: item.itemNumber ? `${item.itemNumber} — ${item.title}` : item.title,
      activeVote: newVote,
    }));
    setEditingTopic(false);
    onNotify(
      item.mode === 'judicial'
        ? `Julgamento colegiado aberto: ${item.title}`
        : `Votação plenária aberta: ${item.title}`
    );
  };

  // Cast Nominal Vote (only members with registered attendance)
  const handleCastPlenaryVote = async (choice: PlenaryVoteChoice) => {
    if (!session.isOpen || !session.activeVote || voteBusy) return;
    if (isMeImprisoned) {
      onNotify('Você está detido(a) e não pode votar.');
      return;
    }
    if (!hasRegisteredAttendance) {
      onNotify('Apenas membros com presença registrada nesta sessão podem votar.');
      return;
    }
    setVoteBusy(true);
    try {
      const entry: PlenaryNominalVoteRecord = {
        userId: me.userId,
        name: me.politicalName,
        role: myCurrentBadge.label,
        party: me.party || '',
        choice,
        votedAt: Date.now(),
      };
      await persistSession((prev) => {
        if (!prev.activeVote) return prev;
        const filtered = (prev.activeVote.votes || []).filter((v) => v.userId !== me.userId);
        return {
          ...prev,
          activeVote: {
            ...prev.activeVote,
            votes: [...filtered, entry],
          },
        };
      });
      onNotify(`Voto registrado: ${formatVoteChoiceLabel(choice, session.activeVote.mode)}.`);
    } finally {
      setVoteBusy(false);
    }
  };

  // Close Voting & Sync Real Result to Bill / CourtCase / Election Candidate
  const handleCloseVote = async () => {
    if (!canModerate || !session.activeVote || voteBusy) return;
    const activeVote = session.activeVote;
    setVoteBusy(true);
    try {
      const outcome = computeDeliberationOutcome(activeVote);
      const deliberation: PlenaryDeliberationRecord = {
        id: `delib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemType: activeVote.itemType,
        ...(activeVote.itemId ? { itemId: activeVote.itemId } : {}),
        ...(activeVote.itemNumber ? { itemNumber: activeVote.itemNumber } : {}),
        title: activeVote.title,
        mode: activeVote.mode,
        yesOrGrantCount: outcome.yesOrGrantCount,
        noOrDenyCount: outcome.noOrDenyCount,
        abstainCount: outcome.abstainCount,
        resultLabel: outcome.resultLabel,
        approved: outcome.approved,
        nominalVotes: activeVote.votes || [],
        closedAt: Date.now(),
      };

      if (activeVote.itemType !== 'custom') {
        try {
          const nextSnap = await fsFinalizePlenaryDeliberation({
            institutionId,
            institutionName,
            activeVote,
            deliberation,
          });
          if (onSnapshot) onSnapshot(nextSnap);
        } catch (err) {
          onNotify(
            err instanceof Error
              ? `Votação encerrada no plenário, mas houve aviso ao atualizar o processo: ${err.message}`
              : 'Votação encerrada no plenário.'
          );
        }
      }

      await persistSession((prev) => ({
        ...prev,
        activeVote: null,
        deliberations: [...(prev.deliberations || []), deliberation],
      }));
      onNotify(`Votação encerrada! Resultado oficial: ${deliberation.resultLabel}.`);
    } finally {
      setVoteBusy(false);
    }
  };

  // Moderation: Open / Close Plenary Session (with automatic Ata publication if quorum met)
  const handleToggleSessionStatus = async () => {
    if (!canModerate) return;
    const nextOpen = !session.isOpen;
    if (nextOpen) {
      const openedAt = Date.now();
      await persistSession((prev) => ({
        ...prev,
        isOpen: true,
        openedAt,
        presidedById: me.userId,
        presidedByName: me.politicalName,
        presidedByRole: myCurrentBadge.label,
        attendance: [],
        activeVote: null,
        deliberations: [],
      }));
      onNotify('Sessão Plenária aberta oficialmente! Os membros já podem registrar presença.');
      return;
    }

    // Closing session
    if (isThisRoomVoiceActive) {
      stopLocalMicrophone();
    }

    const closedAt = Date.now();
    const currentSession = sessionRef.current;
    const finalAttendance = currentSession.attendance || [];
    const finalDeliberations = currentSession.deliberations || [];
    const openedAtMs = typeof currentSession.openedAt === 'number' && currentSession.openedAt > 0
      ? currentSession.openedAt
      : closedAt;
    const hadQuorum = finalAttendance.length > 0 && finalAttendance.length >= minQuorum;

    if (hadQuorum) {
      const houseMap: Record<PlenaryInstitutionId, LegislativeHouseId> = {
        commons: 'commons',
        lords: 'lords',
        scotland: 'scotland',
        wales: 'wales',
        northern_ireland: 'northern_ireland',
        supreme_court: 'commons',
        electoral_commission: 'commons',
      };
      const openedTimeLondon = formatLondonTime(openedAtMs);
      const closedTimeLondon = formatLondonTime(closedAt);
      const londonDate = formatLondonDate(openedAtMs);

      const minutesItem: SessionMinutes = {
        id: `ata_${institutionId}_${closedAt}_${Math.random().toString(36).slice(2, 6)}`,
        sessionId: `plenary_${institutionId}_${openedAtMs}`,
        house: houseMap[institutionId],
        houseLabel: institutionName,
        institutionId,
        institutionName,
        title: `Ata da Sessão Plenária — ${institutionName}`,
        scheduledDate: londonDate,
        scheduledTime: `${openedTimeLondon}–${closedTimeLondon} (Londres)`,
        openedAt: openedAtMs,
        closedAt,
        openedTimeLondon,
        closedTimeLondon,
        presidingName: currentSession.presidedByName || me.politicalName,
        presidedByName: currentSession.presidedByName || me.politicalName,
        presidedByRole: currentSession.presidedByRole || myCurrentBadge.label,
        totalActiveMembers,
        minQuorum,
        attendees: finalAttendance.map((a) => `${a.name} (${a.role})`),
        attendanceList: finalAttendance,
        agendaSummary: finalDeliberations.map(
          (d) =>
            `${d.itemNumber ? `${d.itemNumber} — ` : ''}${d.title}: ${d.resultLabel} (${d.yesOrGrantCount}/${d.noOrDenyCount}/${d.abstainCount})`
        ),
        deliberations: finalDeliberations,
        createdAt: closedAt,
      };

      try {
        const nextSnap = await fsPublishPlenaryMinutes(minutesItem);
        if (onSnapshot) onSnapshot(nextSnap);
        onNotify(`Sessão encerrada! Ata oficial de ${institutionName} publicada na Gazeta Real.`);
      } catch (err) {
        onNotify(
          err instanceof Error
            ? `Sessão encerrada, mas erro ao publicar Ata: ${err.message}`
            : 'Sessão encerrada.'
        );
      }
    } else {
      onNotify(
        `Sessão encerrada sem ata publicada (presenças: ${finalAttendance.length}/${minQuorum} necessários para quórum).`
      );
    }

    await persistSession((prev) => ({
      ...prev,
      isOpen: false,
      activeVote: null,
      attendance: [],
      deliberations: [],
      speakers: [],
      queue: [],
    }));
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
    if (isMeImprisoned) {
      onNotify('Você está detido(a) na Penitenciária de Sua Majestade e não tem acesso a chat.');
      return;
    }
    if (!chatInput.trim() || busy) return;
    setBusy(true);
    const msg: PlenaryMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      authorId: me.userId,
      authorName: me.politicalName,
      authorRole: myCurrentBadge.label,
      avatar: me.avatar,
      avatarUrl: me.avatarUrl,
      text: chatInput.trim().slice(0, 1000),
      createdAt: Date.now(),
    };

    try {
      await persistSession((prev) => ({
        ...prev,
        messages: [...(prev.messages || []), msg].slice(-50),
      }));
      setChatInput('');
      setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    } finally {
      setBusy(false);
    }
  };

  // Delete single message permanently (author, institutional leader/Mesa, or Global Admin)
  const handleDeleteMessage = async (msg: PlenaryMessage) => {
    const canDelete = msg.authorId === me.userId || canModerate;
    if (!canDelete) return;
    await persistSession((prev) => ({
      ...prev,
      messages: (prev.messages || []).filter((item) => item.id !== msg.id),
    }));
    try {
      const { firestoreMod, db } = getActiveBundleOrThrow();
      await firestoreMod.deleteDoc(firestoreMod.doc(db, 'mensagens', msg.id)).catch(() => {});
    } catch {
      // ignore if offline or not stored in mensagens collection
    }
    onNotify('Mensagem apagada permanentemente.');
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
    <div className="bg-[#122354]/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl text-slate-100">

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
                    className="px-2.5 py-1 rounded-lg bg-[#182C61]/85 border border-amber-400/60 text-xs sm:text-sm font-bold text-white min-w-[220px] sm:min-w-[300px] focus:outline-hidden"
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

          {/* Leadership Moderation Controls + Real WebRTC Audio Unlock (only when live) */}
          <div className="flex flex-wrap items-center gap-2">
            {session.isOpen && (
              <button
                type="button"
                onClick={async () => {
                  const nextMuted = !audioOutputMuted;
                  await unlockRoomAudio(!nextMuted);
                  setAudioOutputMuted(nextMuted);
                }}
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
            )}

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
                  {session.isOpen ? 'Encerrar Sessão' : 'Abrir Sessão Plenária'}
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

        {/* Pauta Banner & Dynamic Agenda Selector */}
        {editingTopic && canModerate ? (
          <div className="p-3.5 rounded-xl bg-[#182C61]/85 border border-amber-400/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {isJudicial ? <Scale className="w-3.5 h-3.5" /> : <ScrollText className="w-3.5 h-3.5" />}
                <span>
                  {isJudicial
                    ? 'Pauta da Justiça — Processos & Impugnações'
                    : 'Pauta Legislativa — Proposições da Casa'}
                </span>
              </div>
              {!quorumMet && session.isOpen && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-[10px] font-bold text-amber-200">
                  <Lock className="w-3 h-3" />
                  Votação bloqueada ({attendanceList.length}/{minQuorum})
                </span>
              )}
            </div>

            {/* Free-text topic editor */}
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={topicDraft}
                onChange={(e) => setTopicDraft(e.target.value)}
                placeholder={
                  isJudicial
                    ? 'Ex: Julgamento colegiado de revisão constitucional ou impugnação eleitoral...'
                    : 'Ex: Ordem do dia, projeto de lei, moção ou decreto em apreciação...'
                }
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-[#122354] border border-slate-700 text-xs text-white"
              />
              <button
                type="button"
                onClick={handleSaveTopic}
                className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold"
              >
                Salvar Pauta
              </button>
              {session.isOpen && topicDraft.trim() && (
                <button
                  type="button"
                  disabled={!quorumMet || Boolean(session.activeVote)}
                  onClick={() =>
                    handleOpenVote({
                      itemType: 'custom',
                      title: topicDraft.trim(),
                      mode: plenaryMode,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  title={
                    !quorumMet
                      ? `Quórum mínimo necessário: ${minQuorum} presentes`
                      : 'Abrir votação para esta pauta'
                  }
                >
                  {quorumMet ? <Vote className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>Abrir Votação</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditingTopic(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
              >
                Fechar
              </button>
            </div>

            {/* Real Registered Items List */}
            {!isJudicial ? (
              <div className="space-y-2 pt-1 border-t border-slate-800">
                <div className="text-[11px] font-bold text-slate-300">
                  Proposições aguardando apreciação ({eligibleBills.length})
                </div>
                {eligibleBills.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Nenhuma proposição legislativa aguardando deliberação nesta Casa no momento.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {eligibleBills.map((bill) => (
                      <div
                        key={bill.id}
                        className="p-2.5 rounded-xl bg-[#122354]/85 border border-slate-800 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-mono-num font-bold text-amber-300">
                              {bill.number}
                            </span>
                            <span className="font-bold text-white truncate">{bill.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {bill.summary}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!session.isOpen || !quorumMet || Boolean(session.activeVote)}
                          onClick={() =>
                            handleOpenVote({
                              itemType: 'bill',
                              itemId: bill.id,
                              itemNumber: bill.number,
                              title: bill.title,
                              summary: bill.summary,
                              mode: 'legislative',
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                          title={
                            !session.isOpen
                              ? 'Abra a sessão primeiro'
                              : !quorumMet
                              ? `Aguardando quórum mínimo (${attendanceList.length}/${minQuorum})`
                              : 'Abrir votação desta proposição'
                          }
                        >
                          {quorumMet && session.isOpen ? (
                            <Vote className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          <span>Abrir Votação</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2 pt-1 border-t border-slate-800">
                <div className="text-[11px] font-bold text-slate-300">
                  Processos e matérias sob competência do órgão ({eligibleJudicialItems.length})
                </div>
                {eligibleJudicialItems.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Nenhum processo, impugnação ou registro pendente de julgamento colegiado no momento.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {eligibleJudicialItems.map((item) => (
                      <div
                        key={item.key}
                        className="p-2.5 rounded-xl bg-[#122354]/85 border border-slate-800 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-mono-num font-bold text-amber-300">
                              {item.itemNumber}
                            </span>
                            <span className="text-[10px] text-sky-300 font-semibold">
                              · {item.categoryLabel}
                            </span>
                            <span className="font-bold text-white truncate">{item.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {item.summary}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!session.isOpen || !quorumMet || Boolean(session.activeVote)}
                          onClick={() =>
                            handleOpenVote({
                              itemType: item.itemType,
                              itemId: item.itemId,
                              electionId: item.electionId,
                              candidateUserId: item.candidateUserId,
                              itemNumber: item.itemNumber,
                              title: item.title,
                              summary: item.summary,
                              mode: 'judicial',
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                          title={
                            !session.isOpen
                              ? 'Abra a sessão primeiro'
                              : !quorumMet
                              ? `Aguardando quórum mínimo (${attendanceList.length}/${minQuorum})`
                              : 'Abrir julgamento colegiado'
                          }
                        >
                          {quorumMet && session.isOpen ? (
                            <Gavel className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          <span>Abrir Votação</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="px-3 py-2 rounded-xl bg-[#182C61]/85/60 border border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div className="text-xs text-slate-300 truncate">
                <strong className="text-amber-300">Pauta:</strong>{' '}
                {session.activeTopic || 'Debates livres do plenário.'}
              </div>
            </div>
            {session.isOpen && (
              <div className="flex items-center gap-2 shrink-0">
                {effectiveConnectionStatus === 'connected' && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-bold text-emerald-300"
                    title={`${effectiveConnectedPeerCount} conexão(ões) de voz ativa(s)`}
                  >
                    <Wifi className="w-3 h-3" />
                    <span>Voz Conectada</span>
                  </span>
                )}
                {(effectiveConnectionStatus === 'connecting' || effectiveConnectionStatus === 'reconnecting') &&
                  (session.speakers.length > 0 || mySpeakerSlot) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/35 text-[10px] font-bold text-sky-300">
                      <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                      <span>{effectiveConnectionStatus === 'reconnecting' ? 'Reconectando...' : 'Conectando Voz...'}</span>
                    </span>
                  )}
                {effectiveConnectionStatus === 'error' && (
                  <button
                    type="button"
                    onClick={retryVoiceConnections}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/45 text-[10px] font-bold text-rose-200 transition-colors"
                    title="Tentar reconectar áudio WebRTC"
                  >
                    <RefreshCw className="w-2.5 h-2.5" />
                    <span>Reconectar Voz</span>
                  </button>
                )}
                <span className="text-[11px] font-mono-num text-slate-400">
                  {session.speakers.length}/4 voz
                  {effectiveRoomListeners.length > 0 ? ` · ${effectiveRoomListeners.length} ouv.` : ''}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 1. PALCO DE VOZ — SOMENTE VISÍVEL QUANDO A SESSÃO ESTIVER ABERTA/AO VIVO */}
      {!session.isOpen ? (
        <div className="bg-[#182C61]/85/75 border-b border-slate-800 px-4 sm:px-6 py-6 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-800/90 border border-slate-700 flex items-center justify-center text-slate-400">
            <MicOff className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md">
            <h4 className="font-display text-sm sm:text-base font-bold text-slate-200">
              Sessão Suspensa / Em Recesso
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Os microfones, a fila de fala e o chat do plenário ficam ocultos e indisponíveis enquanto a sessão não estiver aberta.
            </p>
          </div>
          {canModerate && (
            <button
              type="button"
              onClick={handleToggleSessionStatus}
              className="mt-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm flex items-center gap-2 transition-colors"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Abrir Sessão Plenária</span>
            </button>
          )}
        </div>
      ) : (
      <>
      {/* 0. BARRA DE PRESENÇA, QUÓRUM & VOTAÇÃO EM PLENÁRIO */}
      <div className="bg-[#182C61]/85 border-b border-amber-400/20 px-3 sm:px-5 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#122354]/75 border border-slate-700 text-xs font-mono-num font-bold text-white">
              <Users className="w-3.5 h-3.5 text-amber-300" />
              Presentes: {attendanceList.length}/{totalActiveMembers || 0}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                quorumMet
                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/45 text-amber-200'
              }`}
            >
              {quorumMet ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {quorumMet
                ? `Quórum Atingido (mín. ${minQuorum})`
                : `Aguardando Quórum (mín. ${minQuorum})`}
            </span>
            <button
              type="button"
              onClick={() => setShowAttendanceList((v) => !v)}
              className="text-[11px] font-semibold text-blue-200 hover:text-amber-300 underline underline-offset-2 transition-colors"
            >
              {showAttendanceList ? 'Ocultar lista' : 'Ver lista de presença'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isActiveMember && !isMeImprisoned && (
              hasRegisteredAttendance ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold">
                  <UserCheck className="w-3.5 h-3.5" />
                  Presença Registrada
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleRegisterAttendance}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Registrar Presença</span>
                </button>
              )
            )}
          </div>
        </div>

        {showAttendanceList && (
          <div className="p-2.5 rounded-xl bg-[#122354]/75 border border-slate-800 space-y-1.5">
            <div className="text-[11px] font-bold text-amber-300">
              Membros presentes nesta sessão ({attendanceList.length})
            </div>
            {attendanceList.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Nenhum membro registrou presença ainda. Sem quórum mínimo, nenhuma votação pode ser aberta e nenhuma ata será publicada.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {attendanceList.map((a) => (
                  <span
                    key={a.userId}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#182C61]/85 border border-slate-700 text-[11px] text-slate-200"
                  >
                    <span className="font-bold text-white">{a.name}</span>
                    <span className="text-slate-400">· {a.role}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Active Voting Box */}
        {session.activeVote && (() => {
          const av = session.activeVote;
          const tally = computeDeliberationOutcome(av);
          const posLabel = av.mode === 'judicial' ? 'Deferir / Procedente' : 'Votar Sim (Aprovar)';
          const negLabel = av.mode === 'judicial' ? 'Indeferir / Improcedente' : 'Votar Não (Rejeitar)';
          const absLabel = av.mode === 'judicial' ? 'Abster-se / Impedido' : 'Abster-se';
          const posChoice: PlenaryVoteChoice = av.mode === 'judicial' ? 'grant' : 'yes';
          const negChoice: PlenaryVoteChoice = av.mode === 'judicial' ? 'deny' : 'no';

          return (
            <div className="p-3.5 sm:p-4 rounded-2xl bg-[#122354]/95 border border-amber-400/50 space-y-3 shadow-lg">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    {av.mode === 'judicial' ? (
                      <Gavel className="w-3.5 h-3.5" />
                    ) : (
                      <Vote className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {av.mode === 'judicial' ? 'Votação Colegiada em Curso' : 'Votação Plenária em Curso'}
                    </span>
                    {av.itemNumber && (
                      <span className="font-mono-num text-white">{av.itemNumber}</span>
                    )}
                  </div>
                  <h4 className="font-display text-sm sm:text-base font-bold text-white mt-0.5">
                    {av.title}
                  </h4>
                  {av.summary && (
                    <p className="text-[11px] text-slate-300 mt-0.5 line-clamp-2">{av.summary}</p>
                  )}
                </div>
                {canModerate && (
                  <button
                    type="button"
                    disabled={voteBusy}
                    onClick={handleCloseVote}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 disabled:opacity-50 transition-colors"
                  >
                    Encerrar Votação
                  </button>
                )}
              </div>

              {/* Live Scoreboard */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center">
                  <div className="text-[10px] font-semibold text-emerald-300">
                    {av.mode === 'judicial' ? 'Deferir' : 'Sim'}
                  </div>
                  <div className="font-mono-num text-lg font-bold text-white">
                    {tally.yesOrGrantCount}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-center">
                  <div className="text-[10px] font-semibold text-rose-300">
                    {av.mode === 'judicial' ? 'Indeferir' : 'Não'}
                  </div>
                  <div className="font-mono-num text-lg font-bold text-white">
                    {tally.noOrDenyCount}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-800/80 border border-slate-700 text-center">
                  <div className="text-[10px] font-semibold text-slate-300">
                    {av.mode === 'judicial' ? 'Abst./Imp.' : 'Abstenção'}
                  </div>
                  <div className="font-mono-num text-lg font-bold text-white">
                    {tally.abstainCount}
                  </div>
                </div>
              </div>

              {/* Voting Buttons (restricted to members with registered attendance) */}
              {hasRegisteredAttendance ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={voteBusy}
                    onClick={() => handleCastPlenaryVote(posChoice)}
                    className={`flex-1 min-w-[130px] px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      myActiveVoteRecord?.choice === posChoice
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 border-emerald-500/45'
                    }`}
                  >
                    {posLabel}
                  </button>
                  <button
                    type="button"
                    disabled={voteBusy}
                    onClick={() => handleCastPlenaryVote(negChoice)}
                    className={`flex-1 min-w-[130px] px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      myActiveVoteRecord?.choice === negChoice
                        ? 'bg-rose-500 text-white border-rose-300'
                        : 'bg-rose-600/20 hover:bg-rose-600/35 text-rose-200 border-rose-500/45'
                    }`}
                  >
                    {negLabel}
                  </button>
                  <button
                    type="button"
                    disabled={voteBusy}
                    onClick={() => handleCastPlenaryVote('abstain')}
                    className={`flex-1 min-w-[120px] px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      myActiveVoteRecord?.choice === 'abstain'
                        ? 'bg-slate-200 text-slate-950 border-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
                    }`}
                  >
                    {absLabel}
                  </button>
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/35 text-[11px] text-amber-200 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isActiveMember
                      ? 'Registre sua presença nesta sessão para liberar seu voto nominal.'
                      : 'Apenas membros ativos com presença registrada nesta sessão podem votar.'}
                  </span>
                </div>
              )}

              {av.votes.length > 0 && (
                <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-1.5 text-[10px]">
                  {av.votes.map((v) => (
                    <span
                      key={v.userId}
                      className="px-2 py-0.5 rounded bg-[#182C61]/85 border border-slate-700 text-slate-200"
                    >
                      <strong className="text-white">{getShortDisplayName(v.name)}:</strong>{' '}
                      {formatVoteChoiceLabel(v.choice, av.mode)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* Session Deliberations Completed So Far */}
        {(session.deliberations || []).length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Deliberações registradas nesta sessão ({session.deliberations!.length})</span>
            </div>
            <div className="space-y-1">
              {session.deliberations!.map((d) => (
                <div
                  key={d.id}
                  className="px-3 py-1.5 rounded-lg bg-[#122354]/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <span className="text-slate-100 font-semibold truncate">
                    {d.itemNumber ? `${d.itemNumber} — ` : ''}{d.title}
                  </span>
                  <span className="font-mono-num text-amber-200 shrink-0">
                    {d.resultLabel} ({d.yesOrGrantCount}/{d.noOrDenyCount}/{d.abstainCount})
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="bg-[#182C61]/85/80 border-b border-slate-800 px-3 sm:px-5 py-3 space-y-2.5">
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {[1, 2, 3, 4].map((slotNumber) => {
            const spk = slotsMap[slotNumber];
            const isMe = spk?.userId === me.userId;
            const isActivelySpeaking =
              Boolean(spk) && !spk?.isMuted && Boolean(effectiveVolumeMap[spk!.userId]);

            if (!spk) {
              return (
                <div
                  key={slotNumber}
                  className="py-2 px-1.5 rounded-xl bg-[#122354]/50 border border-slate-800/80 flex flex-col items-center justify-center gap-1.5 min-w-0"
                >
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-dashed border-slate-700 bg-[#182C61]/85/70 flex items-center justify-center text-slate-600">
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
                    ? 'bg-[#182C61]/85 border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.35)] ring-1 ring-amber-400/70'
                    : 'bg-[#122354]/80 border-slate-800'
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
                      ? effectiveLocalMuted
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
                    effectiveLocalMuted || !effectiveLocalStreamReady
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  {effectiveLocalMuted || !effectiveLocalStreamReady ? (
                    <MicOff className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {effectiveLocalMuted || !effectiveLocalStreamReady ? 'Ativar Microfone' : 'Microfone Ativo'}
                  </span>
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
              <>
                {canModerate && session.speakers.length < 4 && (
                  <button
                    type="button"
                    onClick={handleTakeStage}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 flex items-center gap-1.5 transition-colors shadow-xs"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Subir ao Palco</span>
                  </button>
                )}
                {!isMeImprisoned && (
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
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowQueuePanel((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 transition-colors ${
              session.queue.length > 0
                ? 'bg-amber-500/15 text-amber-200 border-amber-400/45 hover:bg-amber-500/25'
                : 'bg-[#122354]/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Fila de Fala ({session.queue.length})</span>
          </button>
        </div>

        {/* Resilient Microphone Permission Prompt / Brave & Safari Address-Bar Guide */}
        {effectiveLocalMicError && (
          <div className="p-2.5 sm:p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 flex flex-wrap items-start justify-between gap-2.5 text-xs">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <p className="font-bold text-amber-200">
                  {effectiveLocalMicErrorKind === 'permission'
                    ? 'Microfone bloqueado pelo navegador'
                    : effectiveLocalMicErrorKind === 'unsupported'
                      ? 'Microfone indisponível neste ambiente'
                      : 'Falha ao acessar o microfone'}
                </p>
                <p className="text-[11px] text-slate-200/90 leading-snug">
                  {effectiveLocalMicErrorKind === 'permission'
                    ? 'Toque no ícone de cadeado ou escudo na barra de endereço (Safari, Chrome ou Brave) → Permissões → Microfone → Permitir.'
                    : effectiveLocalMicError}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await unlockRoomAudio();
                await acquireLocalMicrophone();
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold shrink-0 transition-colors"
            >
              Tentar Novamente
            </button>
          </div>
        )}

        {/* Prompt for speaker promoted from queue by the Chair so mic is requested on explicit click */}
        {mySpeakerSlot && !effectiveLocalStreamReady && !effectiveLocalMicError && (
          <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-400/35 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-sky-200 min-w-0">
              <Mic className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-medium">
                A palavra foi concedida a você! Toque ao lado para liberar seu microfone e falar ao vivo.
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleMute}
              className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-bold shrink-0 transition-colors"
            >
              Ativar Microfone
            </button>
          </div>
        )}

        {/* Expandable Queue Panel (shown when opened or when Chair has queued items) */}
        {(showQueuePanel || (canModerate && session.queue.length > 0)) && (
          <div className="p-2.5 rounded-xl bg-[#122354]/85 border border-slate-800 space-y-2">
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
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#182C61]/85 border border-slate-800 text-xs"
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
      </>
      )}

      {/* 3. CHAT DE TEXTO CONECTADO LOGO ABAIXO — OCULTO ENQUANTO EM RECESSO / SUSPENSA */}
      {session.isOpen && (
      <div className="flex flex-col bg-[#122354]/60">
        {/* Chat Subheader */}
        <div className="px-4 py-2 border-b border-slate-800/80 flex items-center justify-between bg-[#182C61]/85/40">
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
              const canDeleteMsg = isMeMsg || canModerate;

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
                      <div className="ml-auto flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-mono-num text-slate-500">
                          {new Date(m.createdAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {canDeleteMsg && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(m)}
                            className="p-0.5 rounded text-slate-500 hover:text-rose-400 transition-colors"
                            title="Apagar mensagem"
                            aria-label="Apagar mensagem"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      className={`inline-block max-w-full px-3.5 py-2 rounded-2xl rounded-tl-sm border text-xs leading-relaxed break-words ${
                        isMeMsg
                          ? 'bg-sky-950/60 border-sky-500/35 text-slate-100'
                          : 'bg-[#182C61]/85 border-slate-800 text-slate-200'
                      }`}
                    >
                      <ChatMessageText text={m.text} variant="dark" />
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={chatBottomRef} />
        </div>

        {/* Fixed Footer Input Bar */}
        {isMeImprisoned ? (
          <div className="p-3 bg-rose-950/60 border-t border-rose-500/40 text-xs text-rose-100 text-center">
            Você está detido(a) na Penitenciária de Sua Majestade — envio de mensagens e discursos bloqueados até a soltura.
          </div>
        ) : (
          <form
            onSubmit={handleSendMessage}
            className="p-3 bg-[#182C61]/85 border-t border-slate-800 flex items-center gap-2"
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
              placeholder="Escreva sua fala ou cole um link (máx. 1000 caracteres)..."
              maxLength={1000}
              className="flex-1 px-3.5 py-2 rounded-xl bg-[#122354] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-400"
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
        )}
      </div>
      )}
    </div>
  );
}
