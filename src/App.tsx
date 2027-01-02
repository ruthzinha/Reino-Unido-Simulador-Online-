import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Ban, Bell, BookOpen, Eye, Globe, Home, Landmark, Lock, Mail, Menu, MessageSquare, Moon, Plus, ScrollText, Search, ShieldAlert, Sun, Trophy, Vote, X } from 'lucide-react';
import { SOCIAL_NETWORK_NAME, formatGBP, getLoadingDurationMs, londonTimeNow, type SeasonalPreviewMode } from './data/ukData';
import type { Bill, Citizen, GameSnapshot, PlenaryInstitutionId } from './types/game';
import {
  connectFirebaseWithConfig,
  disconnectFirebase,
  getDefaultAppletFirebaseConfig,
  isFirebaseConnected,
  type FirebaseRuntimeConfig,
} from './services/firebaseCdn';
import {
  collectActiveOfficeUserIds,
  fetchFirestoreSnapshotOnce,
  readStoredPlayerEmailFallback,
  readStoredPlayerUid,
  recordUserLastAccess,
  subscribeToFirestoreWorld,
  writeStoredPlayerUid,
} from './services/firestoreSync';
import {
  fsAutoReleaseExpiredStatuses,
  fsCheckEmailBanned,
} from './services/firestoreActions';
import {
  applySavingsYield,
  checkAutoResolvePmSuccession,
  checkPlayerApproval,
  claimChristmasGift,
  cleanupExpiredNotifications,
  cleanupExpiredPosts,
  ensureLotteryDistribution,
  fetchWorldState,
  logoutSession,
  markNotificationsRead,
  registerCitizen,
  syncRecoveredProfileMedia,
  toggleFollowCitizen,
  voteOnBill,
} from './services/worldService';
import { auth, ensureAuthPersistence } from './firebase';
import { getRedirectResult, onAuthStateChanged, signInAnonymously, signOut } from 'firebase/auth';
import {
  RODRIGO_WINDSOR_EMAIL,
  ROYAL_ADMIN_EMAIL,
  WILLIAM_WINDSOR_EMAIL,
  healAndReconstructMissingPlayers,
  normalizePlayerEmail,
  recoverAndDeduplicatePlayer,
} from './services/playerRecovery';
import { ensureWilliamAndRodrigoCredit } from './utils/creditWilliamRodrigo';
import {
  recoverBrowserProfileMedia,
  saveBrowserProfileMediaBackup,
} from './utils/profileMedia';
import { formatRelativeTime } from './utils/citizenOffices';
import { getOrCreateDeviceId, DEVICE_ALREADY_REGISTERED_MESSAGE } from './utils/deviceId';
import { filterActivePosts } from './utils/postLifecycle';
import { listDmThreadsForUser } from './utils/dmChannel';
import {
  SAVINGS_YIELD_INTERVAL_MS,
  filterFreshNotifications,
  formatGBPExact,
} from './utils/banking';
import {
  formatDateTimePtBR,
  formatRemainingCountdown,
  getPrisonReasonText,
  getSuspensionReasonText,
  isCitizenCurrentlyImprisoned,
  isCitizenCurrentlySuspended,
  isCitizenPrisonExpired,
  isCitizenSuspensionExpired,
  type BannedEmailRecord,
} from './utils/moderation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LondonLoadingScreen } from './components/LondonLoadingScreen';
import { AuthOnboarding } from './components/AuthOnboarding';
import { PublicProfileModal } from './components/PublicProfileModal';
import { DirectMessageModal } from './components/DirectMessageModal';
import { CreateActionModal, type CreateActionTarget } from './components/CreateActionModal';
import { DirectoryModal } from './components/DirectoryModal';
import { TutorialModal } from './components/TutorialModal';
import { RoyalPmInviteModal } from './components/RoyalPmInviteModal';
import { FloatingVoiceBar, VoiceProvider } from './contexts/VoiceContext';
import {
  CrownSvg,
  NewYear2027SideMarginsOverlay,
  RoyalCoatOfArmsSvg,
} from './components/UkSymbols';
import ukTopbarBg from './assets/images/uk_topbar_london_jan_1798896784399.jpg';
import { HomeView } from './components/views/HomeView';
import { PowersView } from './components/views/PowersView';
import { ElectionsView } from './components/views/ElectionsView';
import { CommsView } from './components/views/CommsView';
import { GazetteView } from './components/views/GazetteView';
import { MoreView } from './components/views/MoreView';

type MainTab = 'home' | 'comms' | 'powers' | 'nations' | 'elections' | 'gazette' | 'more';

const SESSION_STORAGE_KEY = 'reino_unido_session_token';

function readStoredToken(): string | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined' || trimmed.length > 512) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(SESSION_STORAGE_KEY, token);
    else window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore storage restriction
  }
}

function ReinoUnidoApp() {
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(() => readStoredToken());
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [loadingStep, setLoadingStep] = useState(0);
  const [bootDone, setBootDone] = useState(false);
  const [bootTimedOut, setBootTimedOut] = useState(false);
  const [loadingDurationMs] = useState<number>(() => getLoadingDurationMs());

  const [tab, setTab] = useState<MainTab>('home');
  const [subTarget, setSubTarget] = useState<string | undefined>(undefined);
  const [navHistory, setNavHistory] = useState<{ tab: MainTab; sub?: string }[]>([]);
  const [hideGlobalBack, setHideGlobalBack] = useState(false);
  const [fromQuickAccess, setFromQuickAccess] = useState(false);
  const [clock, setClock] = useState(londonTimeNow());
  const [darkMode, setDarkMode] = useState(false);
  const [citizenPreviewMode, setCitizenPreviewMode] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [dismissedPmInviteKey, setDismissedPmInviteKey] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadNotifsAtOpen, setUnreadNotifsAtOpen] = useState<Set<string>>(new Set());
  const lotteryAutoEnsuredKeyRef = useRef<string>('');
  const [profileModalCitizen, setProfileModalCitizen] = useState<Citizen | null>(null);
  const [dmOpen, setDmOpen] = useState(false);
  const [dmPeer, setDmPeer] = useState<Citizen | null>(null);
  const [seenDmAt, setSeenDmAt] = useState<number>(() => {
    try {
      return Number(window.localStorage.getItem('uk_seen_dm_at') || 0) || 0;
    } catch {
      return 0;
    }
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [seasonalPreviewMode, setSeasonalPreviewMode] = useState<SeasonalPreviewMode>('auto');
  const [bannedRecord, setBannedRecord] = useState<BannedEmailRecord | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const autoReleaseKeyRef = useRef<string>('');
  const mediaRecoveryCheckedRef = useRef<string>('');
  const playersHealDoneRef = useRef(false);

  const tokenRef = useRef<string | null>(null);
  tokenRef.current = sessionToken;
  const snapshotRef = useRef<GameSnapshot | null>(null);
  snapshotRef.current = snapshot;

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3600);
  }

  const applySnapshot = useCallback((next: GameSnapshot) => {
    if (next.currentUser === null) {
      writeStoredPlayerUid(null);
      setSessionToken(null);
      tokenRef.current = null;
      writeStoredToken(null);
      setRecoveryCode(null);
      setCitizenPreviewMode(false);
    } else {
      if (next.sessionToken) {
        setSessionToken(next.sessionToken);
        tokenRef.current = next.sessionToken;
        writeStoredToken(next.sessionToken);
      }
      if (next.recoveryCode) {
        setRecoveryCode(next.recoveryCode);
      }
    }
    setSnapshot(next);
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const data = await fetchWorldState(tokenRef.current);
      setSnapshot(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  const [checkingApproval, setCheckingApproval] = useState(false);

  const handleVerifyNow = useCallback(async () => {
    const currentCitizen = snapshotRef.current?.currentUser;
    if (!currentCitizen?.userId) return;
    setCheckingApproval(true);
    try {
      const nextSnap = await checkPlayerApproval(currentCitizen.userId, currentCitizen.email, tokenRef.current);
      if (nextSnap && nextSnap.currentUser) {
        setSnapshot(nextSnap);
        const status = nextSnap.currentUser.approvalStatus;
        if (status === 'approved') {
          showToast('Sua conta foi aprovada pela Família Real! Entrando no Reino Unido...');
          return;
        } else if (status === 'rejected') {
          showToast('Seu cadastro foi recusado pela Administração da Família Real.');
          return;
        }
      } else {
        await refreshState();
      }
      showToast('Sua solicitação continua em análise pela Família Real. Aguarde a aprovação.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível verificar no momento.');
    } finally {
      setCheckingApproval(false);
    }
  }, [refreshState, showToast]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const id = setInterval(() => setClock(londonTimeNow()), 10000);
    return () => clearInterval(id);
  }, []);

  // Conexão permanente e automática com o Firebase do Reino Unido
  useEffect(() => {
    let active = true;

    const defaultCfg = getDefaultAppletFirebaseConfig();
    connectFirebaseWithConfig(defaultCfg)
      .then(async () => {
        if (!active) return;
        setFirebaseReady(true);
      })
      .catch((err) => {
        console.warn('Erro na conexão automática com o Firebase:', err);
      });

    const stepUnit = loadingDurationMs / 5;
    const t1 = setTimeout(() => active && setLoadingStep(1), stepUnit * 1);
    const t2 = setTimeout(() => active && setLoadingStep(2), stepUnit * 2);
    const t3 = setTimeout(() => active && setLoadingStep(3), stepUnit * 3);
    const t4 = setTimeout(() => active && setLoadingStep(4), stepUnit * 4);
    const tDone = setTimeout(() => active && setBootDone(true), loadingDurationMs);
    // Só exibe fallback de recarregamento se a conexão travar após o término da tela de carregamento
    const tSafety = setTimeout(() => {
      if (!active) return;
      setBootTimedOut(true);
    }, loadingDurationMs + 5000);

    return () => {
      active = false;
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearTimeout(tDone);
      clearTimeout(tSafety);
    };
  }, []);

  // Suporte a retorno de redirect do Google no Safari / iOS via getRedirectResult
  useEffect(() => {
    let active = true;
    ensureAuthPersistence()
      .then(() => getRedirectResult(auth))
      .then(async (cred) => {
        if (!active || !cred?.user) return;
        const authUser = cred.user;
        if (!isFirebaseConnected()) {
          await connectFirebaseWithConfig(getDefaultAppletFirebaseConfig()).catch(() => {});
        }
        if (authUser.email) {
          const banned = await fsCheckEmailBanned(authUser.email).catch(() => null);
          if (banned && active) {
            writeStoredPlayerUid(null);
            writeStoredToken(null);
            setBannedRecord(banned);
            setSnapshot((prev) => (prev ? { ...prev, currentUser: null } : null));
            await signOut(auth).catch(() => {});
            return;
          }
        }
        const cleanAuthEmail = normalizePlayerEmail(authUser.email || '');
        const recovered = await recoverAndDeduplicatePlayer({
          uid: authUser.uid,
          email: cleanAuthEmail || null,
          displayName:
            authUser.displayName ||
            (cleanAuthEmail === WILLIAM_WINDSOR_EMAIL
              ? 'William Windsor'
              : cleanAuthEmail === RODRIGO_WINDSOR_EMAIL
              ? 'Rodrigo Windsor'
              : null),
          photoURL: authUser.photoURL || null,
          isAnonymous: Boolean(authUser.isAnonymous),
        });
        if (!active) return;
        if (recovered) {
          writeStoredPlayerUid(recovered.userId);
          const fullSnap = await fetchFirestoreSnapshotOnce(() => recovered.userId).catch(() => null);
          if (active && fullSnap) {
            setSnapshot(fullSnap);
            setFirebaseReady(true);
          }
        } else {
          // Só cria nova conta se o jogador iniciou explicitamente o fluxo de cadastro (explicitRegister === true)
          try {
            const raw = window.sessionStorage.getItem('reino_unido_redirect_reg');
            if (raw) {
              window.sessionStorage.removeItem('reino_unido_redirect_reg');
              const reg = JSON.parse(raw) as Record<string, unknown>;
              if (reg && reg.explicitRegister === true) {
                const cleanEmail = normalizePlayerEmail(authUser.email || String(reg.email || ''));
                const isAdmin = cleanEmail === ROYAL_ADMIN_EMAIL;
                const snap = await registerCitizen({
                  name:
                    String(reg.name || '') ||
                    authUser.displayName ||
                    (cleanEmail === WILLIAM_WINDSOR_EMAIL
                      ? 'William Windsor'
                      : cleanEmail === RODRIGO_WINDSOR_EMAIL
                      ? 'Rodrigo Windsor'
                      : 'Cidadão'),
                  email: cleanEmail,
                  gender: reg.gender as 'masculino' | 'feminino' | 'nao_binario' | undefined,
                  party: typeof reg.party === 'string' ? reg.party : undefined,
                  nation: reg.nation as 'england' | 'scotland' | 'wales' | 'northern_ireland' | undefined,
                  constituency: typeof reg.constituency === 'string' ? reg.constituency : undefined,
                  avatar: isAdmin ? 'crown' : typeof reg.avatar === 'string' ? reg.avatar : undefined,
                  avatarUrl: (typeof reg.avatarUrl === 'string' && reg.avatarUrl) || authUser.photoURL || undefined,
                  slogan: typeof reg.slogan === 'string' ? reg.slogan : undefined,
                  claimRoyalAdmin: isAdmin,
                  deviceId: isAdmin ? undefined : getOrCreateDeviceId(),
                });
                if (active) {
                  setSnapshot(snap);
                  setFirebaseReady(true);
                }
              }
            }
          } catch (regErr) {
            const msg = regErr instanceof Error ? regErr.message : '';
            if (msg.startsWith('DISPOSITIVO_JA_REGISTRADO:')) {
              await signOut(auth).catch(() => {});
              showToast(
                msg.slice('DISPOSITIVO_JA_REGISTRADO:'.length).trim() ||
                  DEVICE_ALREADY_REGISTERED_MESSAGE
              );
            } else {
              console.warn('Erro ao processar registro pós-redirect:', regErr);
            }
          }
        }
      })
      .catch((err: unknown) => {
        const error = err as { code?: string };
        if (error?.code === 'auth/account-exists-with-different-credential') {
          showToast('Esta conta já existe com outro método de login. Entre usando o mesmo e-mail cadastrado.');
        }
        console.warn('getRedirectResult erro:', err);
      });

    return () => {
      active = false;
    };
  }, []);

  // Sessão Permanente: aguarda authStateReady + onAuthStateChanged restaurarem a conta sem voltar ao cadastro após atualizações
  useEffect(() => {
    let active = true;
    const safetyTimer = setTimeout(() => {
      if (active) setAuthReady(true);
    }, 4500);

    let unsub: (() => void) | undefined;
    void (async () => {
      await ensureAuthPersistence().catch(() => {});
      await auth.authStateReady().catch(() => {});
      if (!active) return;

      unsub = onAuthStateChanged(auth, async (authUser) => {
        if (!active) return;

        try {
          if (authUser && !authUser.isAnonymous) {
            if (!isFirebaseConnected()) {
              await connectFirebaseWithConfig(getDefaultAppletFirebaseConfig()).catch(() => {});
            }
            if (authUser.email) {
              const banned = await fsCheckEmailBanned(authUser.email).catch(() => null);
              if (banned && active) {
                writeStoredPlayerUid(null);
                writeStoredToken(null);
                setBannedRecord(banned);
                setSnapshot((prev) => (prev ? { ...prev, currentUser: null } : null));
                await signOut(auth).catch(() => {});
                return;
              }
            }
            const cleanAuthEmail = normalizePlayerEmail(authUser.email || '');
            const recovered = await recoverAndDeduplicatePlayer({
              uid: authUser.uid,
              email: cleanAuthEmail || null,
              displayName:
                authUser.displayName ||
                (cleanAuthEmail === WILLIAM_WINDSOR_EMAIL
                  ? 'William Windsor'
                  : cleanAuthEmail === RODRIGO_WINDSOR_EMAIL
                  ? 'Rodrigo Windsor'
                  : null),
              photoURL: authUser.photoURL || null,
              isAnonymous: false,
            });
            if (!active) return;
            if (recovered) {
              writeStoredPlayerUid(recovered.userId);
              try {
                window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(recovered));
              } catch {
                // ignore
              }
              if (cleanAuthEmail === ROYAL_ADMIN_EMAIL && !playersHealDoneRef.current) {
                playersHealDoneRef.current = true;
                void healAndReconstructMissingPlayers()
                  .then(async (res) => {
                    if (!active || (res.healedCount === 0 && res.reconstructedNames.length === 0)) return;
                    const refreshed = await fetchFirestoreSnapshotOnce(() => recovered.userId).catch(() => null);
                    if (active && refreshed) {
                      setSnapshot(refreshed);
                      if (res.reconstructedNames.length > 0) {
                        const shown = res.reconstructedNames.slice(0, 6).join(', ');
                        const suffix = res.reconstructedNames.length > 6 ? '...' : '';
                        showToast(`Perfis recuperados automaticamente: ${shown}${suffix}`);
                      } else {
                        showToast(`Contas sincronizadas automaticamente (${res.healedCount}).`);
                      }
                    }
                  })
                  .catch(() => {});
              }
              const fullSnap = await fetchFirestoreSnapshotOnce(() => recovered.userId).catch(() => null);
              if (active && fullSnap) {
                const preferredSnap =
                  !fullSnap.currentUser ||
                  (fullSnap.currentUser.approvalStatus === 'pending' && recovered.approvalStatus === 'approved')
                    ? { ...fullSnap, currentUser: recovered }
                    : fullSnap;
                const creditedSnap = await ensureWilliamAndRodrigoCredit(preferredSnap);
                setSnapshot(creditedSnap);
                setFirebaseReady(true);
              }
            } else if (cleanAuthEmail === ROYAL_ADMIN_EMAIL) {
              const royalSnap = await registerCitizen({
                name: authUser.displayName || 'Rainha Camila Windsor',
                email: cleanAuthEmail,
                claimRoyalAdmin: true,
              }).catch(() => null);
              if (active && royalSnap) {
                setSnapshot(royalSnap);
                setFirebaseReady(true);
              }
            }
          } else {
            // Trata tanto authUser === null quanto sessões anônimas preservadas (login por e-mail sem senha)
            if (!authUser) {
              await signInAnonymously(auth).catch(() => {});
            }
            if (!isFirebaseConnected()) {
              await connectFirebaseWithConfig(getDefaultAppletFirebaseConfig()).catch(() => {});
            }
            const localUid = readStoredPlayerUid();
            if (localUid) {
              const fullSnap = await fetchFirestoreSnapshotOnce(() => localUid).catch(() => null);
              if (active && fullSnap?.currentUser) {
                const creditedSnap = await ensureWilliamAndRodrigoCredit(fullSnap);
                setSnapshot(creditedSnap);
                setFirebaseReady(true);
                return;
              }
            }
            const fallbackEmail = readStoredPlayerEmailFallback();
            if (fallbackEmail) {
              const recovered = await recoverAndDeduplicatePlayer({
                uid: auth.currentUser?.uid || 'cit_rest',
                email: fallbackEmail,
                isAnonymous: true,
              }).catch(() => null);
              if (active && recovered) {
                writeStoredPlayerUid(recovered.userId);
                const fullSnap = await fetchFirestoreSnapshotOnce(() => recovered.userId).catch(() => null);
                if (active && fullSnap?.currentUser) {
                  const creditedSnap = await ensureWilliamAndRodrigoCredit(fullSnap);
                  setSnapshot(creditedSnap);
                  setFirebaseReady(true);
                }
              }
            }
          }
        } catch (err) {
          console.warn('onAuthStateChanged restore:', err);
        } finally {
          if (active) setAuthReady(true);
        }
      });
    })();

    return () => {
      active = false;
      clearTimeout(safetyTimer);
      unsub?.();
    };
  }, []);

  // Reconexão silenciosa no Safari iOS + status de presença em tempo real (Online / Offline imediato ao sair)
  useEffect(() => {
    function handleResume() {
      if (!isFirebaseConnected()) return;
      const uid = readStoredPlayerUid();
      if (!uid) return;
      if (document.visibilityState === 'visible') {
        recordUserLastAccess(uid, { online: true, force: true });
        fetchFirestoreSnapshotOnce(() => uid)
          .then((snap) => {
            if (snap) setSnapshot(snap);
          })
          .catch(() => {});
      } else if (document.visibilityState === 'hidden') {
        recordUserLastAccess(uid, { online: false });
      }
    }

    function handleExit() {
      if (!isFirebaseConnected()) return;
      const uid = readStoredPlayerUid();
      if (uid) recordUserLastAccess(uid, { online: false });
    }

    function handleInteraction() {
      if (!isFirebaseConnected() || document.visibilityState !== 'visible') return;
      const uid = readStoredPlayerUid();
      if (uid) recordUserLastAccess(uid, { online: true });
    }

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('pagehide', handleExit);
    window.addEventListener('beforeunload', handleExit);
    window.addEventListener('pointerdown', handleInteraction, { passive: true });
    window.addEventListener('keydown', handleInteraction, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handleResume);
      window.removeEventListener('pagehide', handleExit);
      window.removeEventListener('beforeunload', handleExit);
      window.removeEventListener('pointerdown', handleInteraction);
      window.removeEventListener('keydown', handleInteraction);
    };
  }, []);

  // Marca online imediatamente ao abrir o aplicativo com sessão ativa
  const activeCitizenId = snapshot?.currentUser?.userId;
  useEffect(() => {
    if (!firebaseReady || !activeCitizenId) return;
    recordUserLastAccess(activeCitizenId, { online: true, force: true });
  }, [firebaseReady, activeCitizenId]);

  // Contador regressivo em tempo real para prisão/suspensão e liberação automática no Firebase ao vencer
  const activeCitizen = snapshot?.currentUser || null;

  // Backup automático e recuperação de fotos de perfil/capa gravadas antes de atualizações
  useEffect(() => {
    if (!firebaseReady || !activeCitizen?.userId) return;
    saveBrowserProfileMediaBackup(activeCitizen);
    if (
      activeCitizen.email &&
      normalizePlayerEmail(activeCitizen.email) === ROYAL_ADMIN_EMAIL &&
      !playersHealDoneRef.current
    ) {
      playersHealDoneRef.current = true;
      void healAndReconstructMissingPlayers()
        .then(async (res) => {
          if (res.healedCount === 0 && res.reconstructedNames.length === 0) return;
          const refreshed = await fetchFirestoreSnapshotOnce(() => activeCitizen.userId).catch(() => null);
          if (refreshed) {
            setSnapshot(refreshed);
            if (res.reconstructedNames.length > 0) {
              const shown = res.reconstructedNames.slice(0, 6).join(', ');
              const suffix = res.reconstructedNames.length > 6 ? '...' : '';
              showToast(`Perfis recuperados automaticamente: ${shown}${suffix}`);
            } else {
              showToast(`Contas sincronizadas automaticamente (${res.healedCount}).`);
            }
          }
        })
        .catch(() => {});
    }
    const missingAvatar = !activeCitizen.avatarUrl;
    const missingCover = !activeCitizen.coverUrl;
    if ((!missingAvatar && !missingCover) || mediaRecoveryCheckedRef.current === activeCitizen.userId) {
      return;
    }
    mediaRecoveryCheckedRef.current = activeCitizen.userId;
    let cancelled = false;
    void recoverBrowserProfileMedia(activeCitizen)
      .then(async (recovered) => {
        if (cancelled) return;
        const patch: { avatarUrl?: string; coverUrl?: string } = {};
        if (missingAvatar && recovered.avatarUrl) patch.avatarUrl = recovered.avatarUrl;
        if (missingCover && recovered.coverUrl) patch.coverUrl = recovered.coverUrl;
        if (!patch.avatarUrl && !patch.coverUrl) return;
        const updatedSnap = await syncRecoveredProfileMedia(activeCitizen.userId, patch);
        if (!cancelled && updatedSnap) {
          setSnapshot(updatedSnap);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [firebaseReady, activeCitizen?.userId, activeCitizen?.avatarUrl, activeCitizen?.coverUrl]);

  // Distribuição automática e idempotente de bilhetes gratuitos da Loteria Real para todos os cidadãos / novo cidadão
  const activeLotteryEditionId = snapshot?.world?.lotteryState?.editionId || 'ano_novo_2027';
  const activeLotteryStatus = snapshot?.world?.lotteryState?.status || 'open';
  const activeLotteryIsFree =
    snapshot?.world?.lotteryState?.isFree !== undefined
      ? snapshot.world.lotteryState.isFree
      : true;
  useEffect(() => {
    if (!activeCitizen?.userId || activeCitizen.approvalStatus === 'rejected') return;
    if (activeLotteryStatus !== 'open' || !activeLotteryIsFree) return;
    const isLotteryMgr =
      Boolean(activeCitizen.isRoyalty) ||
      snapshot?.world?.pmUserId === activeCitizen.userId ||
      snapshot?.world?.lotteryDirectorId === activeCitizen.userId;
    const hasMyTicketForEdition = (snapshot?.lotteryTickets || []).some(
      (t) => t.userId === activeCitizen.userId && t.editionId === activeLotteryEditionId
    );
    const runKey = `${activeCitizen.userId}:${activeLotteryEditionId}:${isLotteryMgr ? 'mgr' : 'cit'}`;
    if (lotteryAutoEnsuredKeyRef.current === runKey && hasMyTicketForEdition) return;
    lotteryAutoEnsuredKeyRef.current = runKey;
    let cancelled = false;
    void ensureLotteryDistribution({ onlySelf: !isLotteryMgr }, tokenRef.current)
      .then((res) => {
        if (!cancelled && res?.snap && res.issuedCount > 0) {
          setSnapshot(res.snap);
        }
      })
      .catch(() => {
        lotteryAutoEnsuredKeyRef.current = '';
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeCitizen?.userId,
    activeCitizen?.approvalStatus,
    activeCitizen?.isRoyalty,
    snapshot?.world?.pmUserId,
    snapshot?.world?.lotteryDirectorId,
    activeLotteryEditionId,
    activeLotteryStatus,
    activeLotteryIsFree,
  ]);

  const hasTimedRestriction = Boolean(
    activeCitizen &&
      (activeCitizen.preso || activeCitizen.imprisoned || activeCitizen.suspenso || activeCitizen.suspended)
  );
  useEffect(() => {
    if (!hasTimedRestriction) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasTimedRestriction]);

  useEffect(() => {
    if (!firebaseReady || !activeCitizen) return;
    const prisonExpired = isCitizenPrisonExpired(activeCitizen, nowMs);
    const suspensionExpired = isCitizenSuspensionExpired(activeCitizen, nowMs);
    if (!prisonExpired && !suspensionExpired) return;
    const releaseKey = `${activeCitizen.userId}:${activeCitizen.presoAte || 0}:${activeCitizen.suspensoAte || 0}:${prisonExpired}:${suspensionExpired}`;
    if (autoReleaseKeyRef.current === releaseKey) return;
    autoReleaseKeyRef.current = releaseKey;
    void fsAutoReleaseExpiredStatuses(activeCitizen)
      .then((released) => {
        if (released) {
          if (suspensionExpired) {
            showToast('O prazo da sua suspensão terminou. Seu acesso foi liberado automaticamente!');
          } else if (prisonExpired) {
            showToast('Sua pena na Penitenciária de Sua Majestade foi cumprida. Liberdade automática concedida!');
          }
          void refreshState();
        }
      })
      .catch(() => {
        autoReleaseKeyRef.current = '';
      });
  }, [firebaseReady, activeCitizen, nowMs, refreshState]);

  // Limpeza automática de notificações com mais de 3 dias (72h) e rendimento automático da Conta Poupança
  const savingsYieldLockRef = useRef(false);
  const notifCleanupLockRef = useRef(false);
  useEffect(() => {
    if (!activeCitizen) return;
    let cancelled = false;

    const runBackgroundMaintenance = async () => {
      // 1. Limpeza de notificações expiradas (> 72 horas) no banco de dados
      if (!notifCleanupLockRef.current) {
        notifCleanupLockRef.current = true;
        try {
          const cleaned = await cleanupExpiredNotifications(tokenRef.current);
          if (!cancelled && cleaned) {
            setSnapshot(cleaned);
          }
        } catch {
          // ignore transient error
        } finally {
          notifCleanupLockRef.current = false;
        }
      }

      // 1b. Limpeza automática de publicações expiradas (>= 14 dias / 336 horas)
      try {
        const cleanedPosts = await cleanupExpiredPosts(tokenRef.current);
        if (!cancelled && cleanedPosts) {
          setSnapshot(cleanedPosts);
        }
      } catch {
        // ignore transient error
      }

      // 2. Rendimento automático periódico da Conta Poupança
      const sa = snapshotRef.current?.currentUser?.savingsAccount;
      if (
        sa?.opened &&
        sa.balanceGBP > 0 &&
        Date.now() - (sa.lastYieldAt || sa.openedAt) >= SAVINGS_YIELD_INTERVAL_MS &&
        !savingsYieldLockRef.current
      ) {
        savingsYieldLockRef.current = true;
        try {
          const res = await applySavingsYield(tokenRef.current);
          if (!cancelled && res) {
            setSnapshot(res.snapshot);
            if (res.yieldAdded > 0) {
              showToast(`Rendimento automático da Conta Poupança: +${formatGBPExact(res.yieldAdded)}!`);
            }
          }
        } catch {
          // ignore transient error
        } finally {
          savingsYieldLockRef.current = false;
        }
      }

      // 3. Verificação e resolução automática de Moções e Eleições de Liderança do PM
      try {
        const pmResolvedSnap = await checkAutoResolvePmSuccession();
        if (!cancelled && pmResolvedSnap) {
          setSnapshot(pmResolvedSnap);
        }
      } catch {
        // ignore transient error
      }
    };

    void runBackgroundMaintenance();
    const timer = setInterval(() => {
      void runBackgroundMaintenance();
    }, 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeCitizen?.userId, firebaseReady]);

  // Real-time Firestore multiplayer subscription when Firebase is configured
  const prevApprovalRef = useRef<string | null>(null);
  const seenIncomingTxIdsRef = useRef<Set<string> | null>(null);
  const seenIncomingTxUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!firebaseReady) return;
    let recovered = false;
    const unsubscribe = subscribeToFirestoreWorld(
      () => readStoredPlayerUid(),
      (nextSnap) => {
        const nextStatus = nextSnap.currentUser?.approvalStatus || null;
        if (prevApprovalRef.current === 'pending' && nextStatus === 'approved') {
          showToast('Sua conta foi aceita pela Família Real! Bem-vindo(a) ao Reino Unido.');
        }
        prevApprovalRef.current = nextStatus;

        const uid = nextSnap.currentUser?.userId || null;
        if (uid) {
          const incomingTxs = (nextSnap.transactions || []).filter(
            (tx) => tx.toId === uid && tx.fromId !== uid
          );
          if (seenIncomingTxIdsRef.current === null || seenIncomingTxUidRef.current !== uid) {
            seenIncomingTxUidRef.current = uid;
            seenIncomingTxIdsRef.current = new Set(incomingTxs.map((tx) => tx.id));
          } else {
            const now = Date.now();
            for (const tx of incomingTxs) {
              if (!seenIncomingTxIdsRef.current.has(tx.id)) {
                seenIncomingTxIdsRef.current.add(tx.id);
                if (!tx.createdAt || now - tx.createdAt <= 120000) {
                  showToast(
                    `Você recebeu ${formatGBP(tx.amountGBP)} de ${tx.fromName}!`
                  );
                }
              }
            }
          }
        }

        setSnapshot(nextSnap);
      },
      () => {
        if (!snapshotRef.current && !recovered) {
          recovered = true;
          void disconnectFirebase().then(() => {
            setFirebaseReady(false);
            void refreshState();
            showToast('Firestore indisponível. Voltando ao modo local para você acessar o Painel.');
          });
        }
      }
    );
    return unsubscribe;
  }, [firebaseReady, refreshState]);

  // Live WebSocket sync (local mode + real-time Firebase config broadcast across phones)
  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let everOpened = false;

    function connect() {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      try {
        ws = new WebSocket(url);
        ws.onopen = () => {
          everOpened = true;
        };
        ws.onmessage = async (event) => {
          try {
            const payload = JSON.parse(event.data as string);
            if (payload?.type === 'firebase_config') {
              const cfg = payload.config as FirebaseRuntimeConfig | null;
              if (cfg) {
                try {
                  await connectFirebaseWithConfig(cfg);
                  setFirebaseReady(true);
                } catch {
                  // ignore
                }
              } else {
                await disconnectFirebase();
                setFirebaseReady(false);
                void refreshState();
              }
            } else if (payload?.type === 'state_update' && !firebaseReady) {
              void refreshState();
            }
          } catch {
            // ignore non-json
          }
        };
        ws.onclose = () => {
          // Em hospedagem estática (Vercel) com Firebase conectado, não insistir em /ws inexistente
          if (!closed && (everOpened || !firebaseReady)) {
            retryTimer = setTimeout(connect, 3000);
          }
        };
      } catch {
        if (!closed && !firebaseReady) {
          retryTimer = setTimeout(connect, 3000);
        }
      }
    }

    connect();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (ws && ws.readyState < WebSocket.CLOSING) {
        ws.close();
      }
    };
  }, [refreshState, firebaseReady]);

  const me = snapshot?.currentUser || null;
  const world = snapshot?.world || null;
  const citizens = snapshot?.citizens || [];
  const bills = snapshot?.bills || [];
  const cpis = snapshot?.cpis || [];
  const elections = snapshot?.elections || [];
  const internalElections = snapshot?.internalElections || [];
  const gazette = snapshot?.gazette || [];
  const rawPosts = snapshot?.posts || [];
  const posts = useMemo(
    () => filterActivePosts(rawPosts, nowMs),
    [rawPosts, nowMs]
  );
  const chats = snapshot?.chats || {};
  const courtCases = snapshot?.courtCases || [];
  const companies = snapshot?.companies || [];
  const transactions = snapshot?.transactions || [];
  const notaryDocs = snapshot?.notaryDocs || [];
  const approvals = snapshot?.approvals || [];
  const polls = snapshot?.polls || [];
  const lotteryTickets = snapshot?.lotteryTickets || [];
  const claims = snapshot?.claims || [];
  const rawNotifications = snapshot?.notifications || [];
  const notifications = useMemo(
    () => filterFreshNotifications(rawNotifications),
    [rawNotifications]
  );
  const activeOfficeIds = useMemo(() => collectActiveOfficeUserIds(world), [world]);

  const isRealRoyalOwner = Boolean(me?.isRoyalty);
  const isRoyalAdmin = isRealRoyalOwner && !citizenPreviewMode;
  const visibleCitizens = useMemo(
    () => citizens.filter((c) => !isCitizenCurrentlySuspended(c, nowMs)),
    [citizens, nowMs]
  );
  const unreadNotifs = me
    ? notifications.filter((n) => !n.readBy?.includes(me.userId)).length
    : 0;
  const dmThreads = me ? listDmThreadsForUser(chats, me.userId, visibleCitizens) : [];
  const incomingDmThreads = me
    ? dmThreads.filter((t) => t.lastMessage.authorId !== me.userId && t.peer)
    : [];
  const unreadDmCount = incomingDmThreads.filter(
    (t) => (t.lastMessage.createdAt || 0) > seenDmAt
  ).length;
  const totalBellUnread = unreadNotifs + unreadDmCount;
  const myMediaCompanies = me
    ? companies.filter(
        (c) =>
          c.sector === 'media' &&
          c.authorized &&
          (c.ownerId === me.userId || (c.employees || []).some((e) => e.userId === me.userId))
      )
    : [];

  function navigateToRoot(nextTab: MainTab) {
    if (firebaseReady && snapshotRef.current?.currentUser?.userId) {
      recordUserLastAccess(snapshotRef.current.currentUser.userId);
    }
    setNavHistory([]);
    setHideGlobalBack(false);
    setFromQuickAccess(false);
    setSubTarget(undefined);
    setTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resolveRoute(nextTab: MainTab, sub?: string): { tab: MainTab; sub?: string } {
    if (nextTab === 'comms' && sub === 'gazette') {
      return { tab: 'gazette', sub: undefined };
    }
    if (nextTab === 'powers' && (sub === 'devolved' || (sub && sub.startsWith('devolved:')))) {
      return { tab: 'nations', sub };
    }
    return { tab: nextTab, sub };
  }

  function navigateFromQuickAccess(nextTab: MainTab, sub?: string) {
    if (firebaseReady && snapshotRef.current?.currentUser?.userId) {
      recordUserLastAccess(snapshotRef.current.currentUser.userId);
    }
    const { tab: resolvedTab, sub: resolvedSub } = resolveRoute(nextTab, sub);
    setHideGlobalBack(false);
    setFromQuickAccess(true);
    setNavHistory((prev) => [...prev.slice(-29), { tab: 'home', sub: undefined }]);
    setSubTarget(resolvedSub);
    setTab(resolvedTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function navigateTo(nextTab: MainTab, sub?: string) {
    if (firebaseReady && snapshotRef.current?.currentUser?.userId) {
      recordUserLastAccess(snapshotRef.current.currentUser.userId);
    }
    const { tab: resolvedTab, sub: resolvedSub } = resolveRoute(nextTab, sub);
    if (resolvedTab === tab && resolvedSub === subTarget) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setHideGlobalBack(false);
    if (resolvedTab !== 'more' && !resolvedSub) {
      setNavHistory([]);
      setFromQuickAccess(false);
    } else {
      setNavHistory((prev) => [...prev.slice(-29), { tab, sub: subTarget }]);
    }
    setSubTarget(resolvedSub);
    setTab(resolvedTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function navigateBack() {
    setHideGlobalBack(false);
    if (navHistory.length > 0) {
      const target = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, -1));
      setSubTarget(target.sub);
      setTab(target.tab);
      if (target.tab === 'home' || (!target.sub && target.tab !== 'more') || (target.tab === 'more' && target.sub === 'hub')) {
        setFromQuickAccess(false);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setFromQuickAccess(false);
    if (tab === 'more' && subTarget && subTarget !== 'hub') {
      setSubTarget('hub');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab !== 'home') {
      setSubTarget(undefined);
      setTab('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleReturnToPlenary(instId: PlenaryInstitutionId) {
    if (instId === 'commons' || instId === 'lords') {
      navigateTo('powers', instId);
    } else if (instId === 'supreme_court' || instId === 'electoral_commission') {
      navigateTo('powers', `judiciary:${instId}`);
    } else {
      navigateTo('nations', `devolved:${instId}`);
    }
  }

  async function handleAuthenticated(next: GameSnapshot) {
    applySnapshot(next);
    if (next.currentUser?.isRoyalty) {
      showToast(`Coroa assumida! Bem-vinda ao Reino Unido, ${next.currentUser.politicalName}.`);
    } else {
      showToast(`Bem-vindo(a) ao Reino Unido, ${next.currentUser?.politicalName || ''}!`);
    }
  }

  async function handleLogout() {
    const logoutUid = snapshotRef.current?.currentUser?.userId || readStoredPlayerUid();
    if (firebaseReady && logoutUid) {
      recordUserLastAccess(logoutUid, { online: false });
    }
    try {
      await logoutSession(sessionToken);
    } catch {
      // ignore
    }
    writeStoredPlayerUid(null);
    setSessionToken(null);
    tokenRef.current = null;
    writeStoredToken(null);
    setRecoveryCode(null);
    setCitizenPreviewMode(false);
    setBannedRecord(null);
    await signOut(auth).catch(() => {});
    if (firebaseReady) {
      setSnapshot((prev) => (prev ? { ...prev, currentUser: null } : null));
      return;
    }
    const data = await refreshState();
    if (!data) {
      setSnapshot((prev) => (prev ? { ...prev, currentUser: null } : null));
    }
  }

  async function handleVoteBill(bill: Bill, choice: 'aye' | 'no' | 'abstain') {
    if (!me) return;
    try {
      const next = await voteOnBill(bill.id, choice, sessionToken);
      applySnapshot(next);
      const label = choice === 'aye' ? 'Sim' : choice === 'no' ? 'Não' : 'Abstenção';
      showToast(`Voto (${label}) registrado em ${bill.number}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível votar.');
    }
  }

  async function handleClaimGift(giftKey: string, label: string, rewardGBP: number) {
    if (!me || !world) return;
    try {
      const next = await claimChristmasGift(giftKey, label, rewardGBP, sessionToken);
      applySnapshot(next);
      showToast(`Brinde de Ano Novo em ${label}: +£${rewardGBP} creditados!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Benefício já recolhido hoje.');
    }
  }

  async function handleToggleFollow(targetId: string) {
    try {
      const next = await toggleFollowCitizen(targetId, sessionToken);
      applySnapshot(next);
      const updatedMe = next.currentUser;
      const nowFollowing = updatedMe?.followingIds?.includes(targetId);
      showToast(nowFollowing ? 'Você começou a seguir este perfil!' : 'Deixou de seguir.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível seguir.');
    }
  }

  async function handleOpenNotifications() {
    if (me?.userId) {
      const unreadIds = notifications
        .filter((n) => !(n.readBy || []).includes(me.userId))
        .map((n) => n.id);
      setUnreadNotifsAtOpen(new Set(unreadIds));
    }
    setNotificationsOpen(true);
    try {
      const cleaned = await cleanupExpiredNotifications(sessionToken);
      if (cleaned) applySnapshot(cleaned);
    } catch {
      // ignore cleanup error
    }
    if (unreadNotifs > 0) {
      try {
        const next = await markNotificationsRead(sessionToken);
        applySnapshot(next);
      } catch {
        // ignore read error
      }
    }
  }

  function handleOpenDmFromNotification(peer: Citizen, messageTs: number) {
    const nextSeen = Math.max(seenDmAt, messageTs || Date.now());
    setSeenDmAt(nextSeen);
    try {
      window.localStorage.setItem('uk_seen_dm_at', String(nextSeen));
    } catch {
      // ignore storage error
    }
    setNotificationsOpen(false);
    setDmPeer(peer);
    setDmOpen(true);
  }

  if (!bootDone || !authReady || (firebaseReady && !snapshot)) {
    return (
      <LondonLoadingScreen
        stepIndex={loadingStep}
        ready={loadingStep >= 4}
        christmasMode={snapshot?.world?.christmasMode}
        durationMs={loadingDurationMs}
        showBypassAction={bootDone && bootTimedOut && !snapshot}
        onReload={() => window.location.reload()}
      />
    );
  }

  if (bannedRecord) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#122354]">
        <div className="max-w-md w-full bg-[#111b31] border border-rose-500/50 rounded-3xl p-6 sm:p-7 space-y-4 text-center shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center">
            <Ban className="w-7 h-7 text-rose-400" />
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            E-mail Banido Permanentemente
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            O endereço <strong className="text-rose-200 break-all">{bannedRecord.email}</strong> foi banido permanentemente do Reino Unido e não pode acessar nem criar novas contas.
          </p>
          <div className="rounded-2xl bg-[#122354]/50 border border-rose-500/30 p-3.5 text-left space-y-1.5 text-xs">
            <div>
              <span className="text-slate-400">Motivo: </span>
              <span className="text-white font-medium">{bannedRecord.motivo || 'Violação grave das diretrizes da Coroa'}</span>
            </div>
            <div>
              <span className="text-slate-400">Data do banimento: </span>
              <span className="text-amber-200 font-mono-num">{formatDateTimePtBR(bannedRecord.banidoEm)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors"
          >
            Sair / Trocar Conta
          </button>
        </div>
      </div>
    );
  }

  if (!me) {
    return (
      <AuthOnboarding
        adminClaimed={Boolean(snapshot?.adminClaimed)}
        onAuthenticated={handleAuthenticated}
        onBanned={(record) => setBannedRecord(record)}
      />
    );
  }

  if (!world) {
    return (
      <LondonLoadingScreen
        stepIndex={3}
        ready={false}
        christmasMode={snapshot?.world?.christmasMode}
        durationMs={loadingDurationMs}
        showBypassAction={bootDone && bootTimedOut}
        onReload={() => window.location.reload()}
      />
    );
  }

  const hasActiveOfficeInWorld = activeOfficeIds.has(me.userId);
  const isPendingApproval =
    !isRealRoyalOwner &&
    !hasActiveOfficeInWorld &&
    (me.approvalStatus === 'pending' ||
      (me as unknown as Record<string, unknown>).status === 'pendente' ||
      (me as unknown as Record<string, unknown>).aprovado === false);

  if (isPendingApproval) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--paper)]">
        <div className="max-w-md w-full bg-[var(--card)] border border-amber-400/40 rounded-3xl p-6 space-y-4 text-center shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#012169] flex items-center justify-center border border-amber-300/30">
            <CrownSvg className="w-8 h-8" />
          </div>
          <h2 className="font-display text-xl font-bold text-white">
            Cadastro em análise — Aguardando aprovação da Coroa/Administração
          </h2>
          <p className="text-xs text-[var(--ink-soft)] leading-relaxed">
            Olá, <strong className="text-white">{me.politicalName}</strong>! Sua solicitação de entrada no <strong className="text-amber-300">Reino Unido</strong> foi enviada com status <code className="font-mono-num text-amber-200">pendente</code> para a Administração da Coroa.
          </p>
          {firebaseReady && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-semibold text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Conectado em tempo real · Esta tela libera automaticamente quando aprovada</span>
            </div>
          )}
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              disabled={checkingApproval}
              onClick={() => void handleVerifyNow()}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold disabled:opacity-50"
            >
              {checkingApproval ? 'Verificando no Firebase...' : 'Verificar Agora'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs font-medium text-white"
            >
              Sair
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isCitizenCurrentlySuspended(me, nowMs) && !isRealRoyalOwner) {
    const suspensionDays = Math.max(1, Number(me.suspensoDias || 1));
    const suspensionReason = getSuspensionReasonText(me);
    const releaseDateText = formatDateTimePtBR(me.suspensoAte);
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#122354]">
        <div className="max-w-md w-full bg-[#111b31] border border-amber-400/50 rounded-3xl p-6 sm:p-7 space-y-4 text-center shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7 text-amber-300" />
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            Conta Suspensa Temporariamente
          </h2>
          <p className="text-xs sm:text-sm text-amber-100 leading-relaxed bg-[#122354]/45 border border-amber-400/25 rounded-2xl p-4">
            Sua conta está suspensa por {suspensionDays} dias. Motivo: {suspensionReason}. Seu acesso será liberado em: {releaseDateText}
          </p>
          {me.suspensoAte && me.suspensoAte > 0 && (
            <div className="text-xs text-slate-300">
              Tempo restante:{' '}
              <span className="font-mono-num font-bold text-[#d4af37]">
                {formatRemainingCountdown(me.suspensoAte, nowMs)}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full py-2.5 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white transition-colors"
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  if (me.approvalStatus === 'rejected' && !isRealRoyalOwner) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--paper)]">
        <div className="max-w-md w-full bg-[var(--card)] border border-rose-400/40 rounded-2xl p-6 space-y-3 text-center">
          <CrownSvg className="w-8 h-8 mx-auto" />
          <h2 className="font-display text-xl font-semibold text-white">
            Cadastro Recusado pela Coroa
          </h2>
          <p className="text-xs text-[var(--ink-soft)]">
            Seu registro político foi recusado pela Administração da Família Real.
          </p>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="px-4 py-2 rounded-lg border border-[var(--line)] text-xs font-medium text-white"
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  const liveModalCitizen = profileModalCitizen
    ? citizens.find((c) => c.userId === profileModalCitizen.userId) ||
      visibleCitizens.find((c) => c.userId === profileModalCitizen.userId) ||
      profileModalCitizen
    : null;

  const hasPendingPmInvite =
    !isRoyalAdmin &&
    !me.isRoyalty &&
    !isCitizenCurrentlyImprisoned(me, nowMs) &&
    world.pmNomination?.status === 'invited' &&
    world.pmNomination.userId === me.userId;
  const pmInviteKey = hasPendingPmInvite
    ? `${world.pmNomination?.userId}__${world.pmNomination?.invitedAt || world.pmNomination?.nominatedAt || 'pending'}`
    : null;
  const showPmInviteModal = Boolean(
    hasPendingPmInvite && pmInviteKey && dismissedPmInviteKey !== pmInviteKey
  );

  return (
    <VoiceProvider
      myUserId={me.userId}
      livePlenarySessions={snapshot?.livePlenarySessions}
      onNotify={showToast}
    >
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col relative overflow-x-hidden">
      {/* Lateral New Year 2027 decoration ONLY on general app shell/social screens (never inside State Institutions) */}
      {tab !== 'powers' && <NewYear2027SideMarginsOverlay />}

      {/* Official British Royal Blue Top Bar with Full-Width Continuous January London Photo & Thin Gold Line */}
      <header className="sticky top-0 z-30 bg-[#122354] border-b border-[#D4AF37]/60 shadow-md overflow-hidden">
        <img
          src={ukTopbarBg}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-[center_42%] opacity-[0.17]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#122354]/30"
        />
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 relative z-20">
          {/* Esquerda: Metade dos ícones e ações */}
          <div className="flex items-center justify-start gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDirectoryOpen(true)}
              aria-label="Buscar Cidadãos e Jornais"
              title="Buscar Cidadãos e Jornais"
              className="w-8 h-8 rounded-full bg-white/10 border border-[#D4AF37]/25 text-slate-300 hover:text-[#D4AF37] hover:bg-white/15 flex items-center justify-center shrink-0 transition-colors"
            >
              <Search className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => setTutorialOpen(true)}
              aria-label="Guia do Reino Unido"
              title="Como jogar"
              className="w-8 h-8 rounded-full bg-white/10 border border-[#D4AF37]/25 text-slate-300 hover:text-[#D4AF37] hover:bg-white/15 flex items-center justify-center shrink-0 transition-colors"
            >
              <BookOpen className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Alternar paleta noturna"
              title="Alternar paleta de cores"
              className="hidden sm:flex w-8 h-8 rounded-full bg-white/10 border border-[#D4AF37]/25 text-slate-300 hover:text-[#D4AF37] hover:bg-white/15 items-center justify-center shrink-0 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" strokeWidth={1.75} /> : <Moon className="w-4 h-4" strokeWidth={1.75} />}
            </button>

            {isRealRoyalOwner && (
              <button
                type="button"
                onClick={() => setCitizenPreviewMode((v) => !v)}
                title={citizenPreviewMode ? 'Voltar ao Modo Coroa Admin' : 'Simular Cidadão Comum'}
                className={`hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 transition-colors whitespace-nowrap ${
                  citizenPreviewMode
                    ? 'bg-sky-500/25 border-sky-300/50 text-sky-200'
                    : 'bg-white/10 border-white/20 text-amber-200 hover:bg-white/20'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{citizenPreviewMode ? 'Modo Cidadão' : 'Ver Cidadão'}</span>
              </button>
            )}
          </div>

          {/* Centro Exato: Brasão Real Oficial (mesmo da Gazeta Oficial) + Título + Data/Hora */}
          <button
            type="button"
            onClick={() => navigateToRoot('home')}
            className="flex items-center justify-center gap-1.5 sm:gap-2 text-left whitespace-nowrap shrink-0 px-1 group"
          >
            <RoyalCoatOfArmsSvg className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 drop-shadow-sm" />
            <div className="flex flex-col items-start leading-none">
              <span className="font-display text-sm sm:text-lg font-bold tracking-tight text-white group-hover:text-amber-200 transition-colors leading-none drop-shadow-sm">
                Reino Unido
              </span>
              <span className="text-[9px] sm:text-[10px] font-mono-num text-amber-200/90 mt-0.5 leading-none">
                {clock}
              </span>
            </div>
          </button>

          {/* Direita: Metade dos ícones e ações */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              aria-label="Criar"
              title="Criar publicação, empresa, lei..."
              className="hidden md:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Criar</span>
            </button>

            <button
              type="button"
              onClick={handleOpenNotifications}
              aria-label="Notificações"
              title="Notificações"
              className="relative w-8 h-8 rounded-full bg-white/10 border border-[#D4AF37]/25 text-slate-300 hover:text-[#D4AF37] hover:bg-white/15 flex items-center justify-center shrink-0 transition-colors"
            >
              <Bell className="w-4 h-4" strokeWidth={1.75} />
              {totalBellUnread > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D4AF37] text-[#071124] text-[10px] font-bold font-mono-num flex items-center justify-center">
                  {totalBellUnread > 9 ? '9+' : totalBellUnread}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Alternar paleta noturna"
              title="Alternar paleta de cores"
              className="sm:hidden w-8 h-8 rounded-full bg-white/10 border border-[#D4AF37]/25 text-slate-300 hover:text-[#D4AF37] hover:bg-white/15 flex items-center justify-center shrink-0 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" strokeWidth={1.75} /> : <Moon className="w-4 h-4" strokeWidth={1.75} />}
            </button>

            <button
              type="button"
              onClick={() => navigateTo('more', 'rankings')}
              title="Rankings Forbes & Popularidade"
              aria-label="Rankings Forbes & Popularidade"
              className="w-8 h-8 rounded-full bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] shadow-sm shrink-0 flex items-center justify-center transition-colors"
            >
              <Trophy className="w-4 h-4" strokeWidth={2} />
            </button>

            {!isRoyalAdmin && (
              <button
                type="button"
                onClick={() => navigateTo('more', 'profile')}
                className="px-2.5 sm:px-3 py-1.5 rounded-full bg-[#182C61]/85 hover:bg-[#1E3779] border border-[#D4AF37]/45 text-[#E8C966] text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                <span className="sm:hidden">Perfil</span>
                <span className="hidden sm:inline">Meu Perfil</span>
              </button>
            )}
          </div>
        </div>

        {/* Barra de Navegação Desktop Centralizada */}
        <nav className="hidden md:flex items-center justify-center gap-5 lg:gap-7 border-t border-[#D4AF37]/25 bg-[#122354]/92 h-10 px-6 text-xs font-medium relative z-20">
          {[
            { id: 'home', label: 'Início' },
            { id: 'powers', label: 'Poderes' },
            { id: 'comms', label: SOCIAL_NETWORK_NAME },
            { id: 'elections', label: 'Eleições' },
            { id: 'gazette', label: 'Gazeta' },
            { id: 'nations', label: 'Nações & Regiões' },
            { id: 'more', label: 'Serviços' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToRoot(item.id as MainTab)}
              className={`h-full px-1.5 inline-flex items-center transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                !fromQuickAccess && tab === item.id
                  ? 'border-[#E0AE49] text-white font-bold'
                  : 'border-transparent text-blue-100/75 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Persistent Banner if player temporarily dismissed the Royal PM Invitation */}
      {hasPendingPmInvite && !showPmInviteModal && (
        <div className="bg-gradient-to-r from-amber-600/30 via-amber-500/25 to-[#182C61] border-b border-amber-400/60 px-4 py-2.5 text-xs text-amber-100">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 font-semibold">
              <CrownSvg className="w-4 h-4 shrink-0" />
              <span>
                <strong>Convite Real Pendente:</strong> Sua Majestade convidou você para assumir como <strong>Primeiro-Ministro(a)</strong> e formar o Governo.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedPmInviteKey(null)}
              className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold whitespace-nowrap shrink-0"
            >
              Abrir Convite Real
            </button>
          </div>
        </div>
      )}

      {/* Global Floating Voice Indicator (shown only when mic is active outside the plenary tab) */}
      <FloatingVoiceBar onReturnToPlenary={handleReturnToPlenary} />

      {/* Prison Status Notice */}
      {isCitizenCurrentlyImprisoned(me, nowMs) && (
        <div className="bg-rose-950/90 border-b border-rose-400/50 px-4 py-3 text-xs text-rose-100">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div>
                  <strong className="text-white">Você está detido na Penitenciária de Sua Majestade</strong>
                  {me.presoAte && me.presoAte > 0 && (
                    <span className="ml-2 font-mono-num font-bold text-[#d4af37]">
                      · Soltura em {formatRemainingCountdown(me.presoAte, nowMs)}
                    </span>
                  )}
                </div>
                <div className="text-rose-200/90">
                  <strong>Motivo:</strong> {getPrisonReasonText(me)}
                  {me.presoAte && me.presoAte > 0 ? ` · Liberação prevista: ${formatDateTimePtBR(me.presoAte)}` : ''}
                  {' '}— Sem acesso a chat, votações, criação de leis, discursos ou publicações até a soltura automática.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('powers', 'judiciary:scotland_yard')}
              className="px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] shrink-0"
            >
              Ver Penitenciária
            </button>
          </div>
        </div>
      )}

      {/* Citizen Preview Banner if Royal Owner toggled preview */}
      {isRealRoyalOwner && citizenPreviewMode && (
        <div className="bg-sky-500/20 border-b border-sky-400/35 px-4 py-2 text-xs text-sky-100">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Modo Cidadão Comum ativo:</strong> você está visualizando o Reino Unido como um jogador comum.
            </span>
            <button
              type="button"
              onClick={() => setCitizenPreviewMode(false)}
              className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-bold text-[11px]"
            >
              Voltar à Coroa Admin
            </button>
          </div>
        </div>
      )}

      {/* One-time Royal Recovery Code Banner after Admin Claim */}
      {recoveryCode && isRealRoyalOwner && (
        <div className="bg-amber-500/20 border-b border-amber-400/40 px-4 py-2.5 text-xs text-amber-100">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CrownSvg className="w-4 h-4 shrink-0" />
              <span>
                <strong>Código Real da Administração:</strong>{' '}
                <code className="font-mono-num px-2 py-0.5 rounded bg-[#122354]/55 text-amber-300 font-bold select-all">
                  {recoveryCode}
                </code>{' '}
                — Guarde este código caso queira entrar como Família Real em outro dispositivo.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRecoveryCode(null)}
              className="px-2.5 py-1 rounded border border-amber-300/40 text-[11px] font-medium hover:bg-white/10"
            >
              Já anotei
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-28 md:pb-12 ${
          tab === 'home' ? 'pt-[10px]' : 'pt-4 lg:pt-5'
        }`}
      >
        {tab === 'more' &&
          Boolean(subTarget) &&
          subTarget !== 'hub' &&
          subTarget !== 'profile' &&
          subTarget !== 'profile_edit' &&
          !hideGlobalBack && (
          <div className="mb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={navigateBack}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#182C61]/85 hover:bg-[#1E3779] border border-[#D4AF37]/50 text-[#D4AF37] hover:text-[#f5d77a] text-xs font-bold shadow-sm transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>
          </div>
        )}
        {tab === 'home' && (
          <HomeView
            world={world}
            me={me}
            citizens={visibleCitizens}
            bills={bills}
            elections={elections}
            internalElections={internalElections}
            polls={polls}
            approvals={approvals}
            companies={companies}
            notaryDocs={notaryDocs}
            livePlenarySessions={snapshot?.livePlenarySessions}
            isRoyalAdmin={isRoyalAdmin}
            sessionToken={sessionToken}
            seasonalPreviewMode={isRoyalAdmin ? seasonalPreviewMode : 'auto'}
            onSnapshot={applySnapshot}
            onNavigate={navigateTo}
            onQuickAccessNavigate={navigateFromQuickAccess}
            onOpenProfile={(c) => setProfileModalCitizen(c)}
            onOpenTutorial={() => setTutorialOpen(true)}
            onVoteBill={handleVoteBill}
            onNotify={showToast}
          />
        )}

        {(tab === 'powers' || tab === 'nations') && (
          <PowersView
            key={`${tab}-${subTarget || 'default'}`}
            onlyDevolved={tab === 'nations'}
            initialSub={tab === 'nations' ? (subTarget?.startsWith('devolved:') ? subTarget : 'devolved') : subTarget}
            world={world}
            me={me}
            citizens={visibleCitizens}
            bills={bills}
            cpis={cpis}
            elections={elections}
            internalElections={internalElections}
            gazette={gazette}
            courtCases={courtCases}
            claims={claims}
            companies={companies}
            notaryDocs={notaryDocs}
            incorporationCertificates={snapshot?.incorporationCertificates || []}
            propertyRentals={snapshot?.propertyRentals || []}
            treasuryTransactions={snapshot?.treasuryTransactions || []}
            openContracts={snapshot?.openContracts || world.openContracts || []}
            barExams={snapshot?.barExams || []}
            isRoyalAdmin={isRoyalAdmin}
            sessionToken={sessionToken}
            onSnapshot={applySnapshot}
            onVoteBill={handleVoteBill}
            onClaimGift={handleClaimGift}
            onOpenRoyalAdmin={() => navigateTo('more', 'royal_admin')}
            onNavigate={navigateTo}
            onNotify={showToast}
          />
        )}

        {tab === 'elections' && (
          <ElectionsView
            key={subTarget || 'default'}
            initialSub={subTarget}
            world={world}
            me={me}
            citizens={visibleCitizens}
            elections={elections}
            internalElections={internalElections}
            gazette={gazette}
            notaryDocs={notaryDocs}
            claims={claims}
            isRoyalAdmin={isRoyalAdmin}
            sessionToken={sessionToken}
            onSnapshot={applySnapshot}
            onNavigate={navigateTo}
            onClaimGift={handleClaimGift}
            onNotify={showToast}
          />
        )}

        {tab === 'comms' && (
          <CommsView
            key={subTarget || 'default'}
            initialSub={subTarget}
            world={world}
            me={me}
            citizens={visibleCitizens}
            companies={companies}
            posts={posts}
            gazette={gazette}
            chats={chats}
            claims={claims}
            isRoyalAdmin={isRoyalAdmin}
            sessionToken={sessionToken}
            onSnapshot={applySnapshot}
            onOpenProfile={(c) => setProfileModalCitizen(c)}
            onOpenDirectory={() => setDirectoryOpen(true)}
            onNavigate={navigateTo}
            onClaimGift={handleClaimGift}
            onNotify={showToast}
          />
        )}

        {tab === 'gazette' && (
          <GazetteView
            world={world}
            me={me}
            citizens={visibleCitizens}
            gazette={gazette}
            isRoyalAdmin={isRoyalAdmin}
            sessionToken={sessionToken}
            onSnapshot={applySnapshot}
            onNotify={showToast}
          />
        )}

        {tab === 'more' && (
          <MoreView
            key={subTarget || 'default'}
            initialSub={subTarget}
            world={world}
            me={me}
            citizens={citizens}
            companies={companies}
            transactions={transactions}
            notaryDocs={notaryDocs}
            approvals={approvals}
            polls={polls}
            lotteryTickets={lotteryTickets}
            claims={claims}
            bills={bills}
            gazette={gazette}
            posts={posts}
            isRoyalAdmin={isRoyalAdmin}
            isRealRoyalOwner={isRealRoyalOwner}
            citizenPreviewMode={citizenPreviewMode}
            snapshot={snapshot}
            onOpenProfile={(c) => setProfileModalCitizen(c)}
            firebaseReady={firebaseReady}
            sessionToken={sessionToken}
            recoveryCode={recoveryCode}
            seasonalPreviewMode={seasonalPreviewMode}
            onSeasonalPreviewChange={setSeasonalPreviewMode}
            onSnapshot={applySnapshot}
            onFirebaseConnected={() => setFirebaseReady(true)}
            onFirebaseDisconnected={() => setFirebaseReady(false)}
            onLogout={handleLogout}
            onTogglePreviewMode={() => setCitizenPreviewMode((v) => !v)}
            onOpenTutorial={() => setTutorialOpen(true)}
            onClaimGift={handleClaimGift}
            onNavigate={navigateTo}
            onBack={navigateBack}
            onHideGlobalBack={setHideGlobalBack}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation — Exact Order: [Início] | [Poderes] | [Rede] | [+] | [Eleições] | [Gazeta] | [Nações & Regiões] */}
      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#122354]/96 backdrop-blur-lg border-t border-[#D4AF37]/40 grid grid-cols-7 items-end shadow-[0_-6px_24px_rgba(8,18,52,0.5)] pb-[env(safe-area-inset-bottom)]"
      >
        {[
          { id: 'home', label: 'Início', icon: Home },
          { id: 'powers', label: 'Poderes', icon: Landmark },
          { id: 'comms', label: 'Rede', icon: MessageSquare },
        ].map((item) => {
          const isActive = !fromQuickAccess && tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToRoot(item.id as MainTab)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[56px] px-0.5 py-1.5 flex flex-col items-center justify-center gap-0.5 transition-all ${
                isActive
                  ? 'text-[#D4AF37] bg-[#D4AF37]/[0.08]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-2 h-[2px] rounded-full bg-[#D4AF37]"
                />
              )}
              <Icon
                aria-hidden="true"
                strokeWidth={1.75}
                className={`w-[18px] h-[18px] shrink-0 transition-transform ${
                  isActive ? 'text-[#D4AF37] scale-105' : 'text-slate-400'
                }`}
              />
              <span
                className={`leading-[1.08] tracking-tight text-center text-[9.5px] ${
                  isActive ? 'font-bold text-[#D4AF37]' : 'font-medium text-slate-400'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}

        {/* Central Gold Circular "+" Publish Button */}
        <div className="flex items-center justify-center min-h-[56px] relative">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            aria-label="Nova publicação"
            title="Nova publicação"
            className="w-11 h-11 -mt-4 rounded-full bg-gradient-to-br from-[#F2D16B] via-[#D4AF37] to-[#B89225] text-[#122354] border-2 border-[#122354] shadow-[0_6px_18px_rgba(212,175,55,0.45)] flex items-center justify-center active:scale-95 transition-transform"
          >
            <Plus className="w-6 h-6" strokeWidth={2.75} />
          </button>
        </div>

        {[
          { id: 'elections', label: 'Eleições', icon: Vote },
          { id: 'gazette', label: 'Gazeta', icon: ScrollText },
          { id: 'nations', label: 'Nações & Regiões', icon: Globe },
        ].map((item) => {
          const isActive = !fromQuickAccess && tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToRoot(item.id as MainTab)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[56px] px-0.5 py-1.5 flex flex-col items-center justify-center gap-0.5 transition-all ${
                isActive
                  ? 'text-[#D4AF37] bg-[#D4AF37]/[0.08]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-2 h-[2px] rounded-full bg-[#D4AF37]"
                />
              )}
              <Icon
                aria-hidden="true"
                strokeWidth={1.75}
                className={`w-[18px] h-[18px] shrink-0 transition-transform ${
                  isActive ? 'text-[#D4AF37] scale-105' : 'text-slate-400'
                }`}
              />
              <span
                className={`leading-[1.05] tracking-tight text-center ${
                  item.id === 'nations' ? 'text-[8px]' : 'text-[9.5px]'
                } ${
                  isActive ? 'font-bold text-[#D4AF37]' : 'font-medium text-slate-400'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Create Action Sheet (+ Nova Publicação: Rede Britânia | Jornais | Instituições) */}
      <CreateActionModal
        open={createOpen}
        me={me}
        world={world}
        citizens={visibleCitizens}
        myMediaCompanies={myMediaCompanies}
        companies={companies}
        isRoyalAdmin={isRoyalAdmin}
        sessionToken={sessionToken}
        onClose={() => setCreateOpen(false)}
        onSnapshot={applySnapshot}
        onSelect={(target: CreateActionTarget) => navigateTo(target.tab, target.sub)}
        onNotify={showToast}
      />

      {/* Search & Directory Modal */}
      <DirectoryModal
        open={directoryOpen}
        me={me}
        citizens={visibleCitizens}
        companies={companies}
        world={world}
        onClose={() => setDirectoryOpen(false)}
        onOpenProfile={(c) => setProfileModalCitizen(c)}
        onToggleFollow={handleToggleFollow}
        onOpenJornais={() => navigateTo('comms', 'jornais')}
        onNavigateService={(sub) => navigateTo('more', sub)}
        onOpenTutorial={() => setTutorialOpen(true)}
      />

      {/* Tutorial Modal */}
      <TutorialModal open={tutorialOpen} onClose={() => setTutorialOpen(false)} />

      {/* Notifications Drawer Modal */}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setNotificationsOpen(false)}
        >
          <div
            className="bg-[#182C61]/95 backdrop-blur-md border border-[#D4AF37]/40 rounded-3xl max-w-md w-full max-h-[80vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#122354] border-b border-[#D4AF37]/35 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-300" />
                <h3 className="font-display text-lg font-bold text-white">Notificações do Reino</h3>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
                aria-label="Fechar notificações"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto divide-y divide-[var(--line)]">
              {incomingDmThreads.length > 0 && (
                <div className="pb-3 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#F5D77A] flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Mensagens Diretas (DM)</span>
                  </div>
                  {incomingDmThreads.map((t) => {
                    const isUnread = (t.lastMessage.createdAt || 0) > seenDmAt;
                    return (
                      <button
                        key={t.channelId}
                        type="button"
                        onClick={() =>
                          t.peer &&
                          handleOpenDmFromNotification(t.peer, t.lastMessage.createdAt || Date.now())
                        }
                        className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-start justify-between gap-2 ${
                          isUnread
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 hover:bg-[#D4AF37]/25'
                            : 'bg-[#182C61]/85/60 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span className="truncate">Nova mensagem de {t.peer?.politicalName || 'Cidadão'}</span>
                            {isUnread && (
                              <span className="w-2 h-2 rounded-full bg-[#D4AF37] shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-300 truncate mt-0.5">
                            {t.lastMessage.text}
                          </p>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(t.lastMessage.createdAt)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {notifications.length === 0 && incomingDmThreads.length === 0 ? (
                <p className="text-center text-xs text-[var(--ink-soft)] py-8">
                  Nenhuma notificação recente no Reino Unido.
                </p>
              ) : (
                notifications.slice(0, 25).map((n) => {
                  const isPmInviteNotif =
                    hasPendingPmInvite &&
                    /Convite Real/i.test(n.title);
                  const isNewNotif = Boolean(
                    me && (!(n.readBy || []).includes(me.userId) || unreadNotifsAtOpen.has(n.id))
                  );
                  const canNavigate = Boolean(n.tabTarget);
                  return (
                    <div key={n.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold text-amber-200 truncate">{n.title}</span>
                          {isNewNotif && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[9px] font-bold uppercase tracking-wider">
                              novo
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-[var(--ink-soft)] shrink-0">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink)]">{n.body}</p>
                      {(isPmInviteNotif || canNavigate) && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setNotificationsOpen(false);
                              if (isPmInviteNotif) {
                                setDismissedPmInviteKey(null);
                                return;
                              }
                              const [targetTab, targetSub] = String(n.tabTarget || '').split(':');
                              if (targetTab) {
                                navigateTo(targetTab as MainTab, targetSub);
                              }
                            }}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                              isPmInviteNotif
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                : 'bg-white/10 hover:bg-white/15 text-amber-200 border border-amber-400/30'
                            }`}
                          >
                            {isPmInviteNotif ? 'Responder Convite Real (Aceitar / Recusar)' : 'Abrir seção'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Public Profile Modal (Perfil Completo estilo X/Twitter) */}
      <PublicProfileModal
        citizen={liveModalCitizen}
        me={me}
        citizens={visibleCitizens}
        world={world}
        elections={snapshot?.elections || []}
        bills={bills}
        posts={posts}
        companies={companies}
        notaryDocs={notaryDocs}
        incorporationCertificates={snapshot?.incorporationCertificates || []}
        barExams={snapshot?.barExams || []}
        propertyRentals={snapshot?.propertyRentals || []}
        sessionToken={sessionToken}
        onClose={() => setProfileModalCitizen(null)}
        onToggleFollow={handleToggleFollow}
        onEditProfile={() => navigateTo('more', 'profile_edit')}
        onOpenDirectMessage={(target) => {
          setDmPeer(target);
          setDmOpen(true);
        }}
        onOpenProfile={(target) => setProfileModalCitizen(target)}
        onSnapshot={applySnapshot}
        onNotify={showToast}
      />

      {/* Direct Messages (DM) Inbox & 1-on-1 Chat */}
      <DirectMessageModal
        open={dmOpen}
        initialPeer={dmPeer}
        me={me}
        citizens={visibleCitizens}
        chats={chats}
        sessionToken={sessionToken}
        onClose={() => setDmOpen(false)}
        onSnapshot={applySnapshot}
        onOpenProfile={(c) => setProfileModalCitizen(c)}
        onNotify={showToast}
      />

      {/* Auto-Opening Royal PM Invitation Modal (Buckingham Palace · Kissing Hands) */}
      <RoyalPmInviteModal
        open={showPmInviteModal}
        world={world}
        me={me}
        sessionToken={sessionToken}
        onDismissTemporarily={() => pmInviteKey && setDismissedPmInviteKey(pmInviteKey)}
        onAccepted={(next) => {
          applySnapshot(next);
          setDismissedPmInviteKey(null);
          navigateTo('powers', 'executive');
        }}
        onDeclined={(next) => {
          applySnapshot(next);
          setDismissedPmInviteKey(null);
        }}
        onNotify={showToast}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-16 md:bottom-6 right-4 z-50 px-4 py-2.5 rounded-xl bg-[#182C61]/95 backdrop-blur-md text-white text-xs font-medium shadow-lg border border-[#D4AF37]/45">
          {toastMsg}
        </div>
      )}
    </div>
    </VoiceProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ReinoUnidoApp />
    </ErrorBoundary>
  );
}
