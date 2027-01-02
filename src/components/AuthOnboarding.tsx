import React, { useState } from 'react';
import { Camera, Compass, Crown, Landmark, Search, ShieldCheck, UserCheck, UserPlus, Users } from 'lucide-react';
import {
  UK_ASSETS,
  UK_AVATARS,
  UK_NATIONS,
  getNation,
  getParty,
  type NationId,
} from '../data/ukData';
import type { GameSnapshot } from '../types/game';
import { registerCitizen } from '../services/worldService';
import { resizeAvatarToDataUrl } from '../utils/imageUpload';
import { GENDER_OPTIONS, type GenderType } from '../utils/gender';
import { CitizenAvatar, CrownSvg, UnionJackSvg, VectorAvatarIcon } from './UkSymbols';
import { auth, ensureAuthPersistence } from '../firebase';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { connectFirebaseWithConfig, getDefaultAppletFirebaseConfig, isFirebaseConnected } from '../services/firebaseCdn';
import { fetchFirestoreSnapshotOnce, writeStoredPlayerUid } from '../services/firestoreSync';
import { fsCheckEmailBanned } from '../services/firestoreActions';
import {
  findExistingCitizenForRecovery,
  linkEmailToExistingUnlinkedCitizen,
  recoverAndDeduplicatePlayer,
  type CitizenRecoveryMatch,
} from '../services/playerRecovery';
import { formatDateTimePtBR, type BannedEmailRecord } from '../utils/moderation';
import {
  DEVICE_ALREADY_REGISTERED_MESSAGE,
  getOrCreateDeviceId,
} from '../utils/deviceId';

interface AuthOnboardingProps {
  adminClaimed: boolean;
  onAuthenticated: (snapshot: GameSnapshot) => void;
  onBanned?: (record: BannedEmailRecord) => void;
}

type AuthScreenMode = 'login' | 'lookup' | 'register';

export function AuthOnboarding({ adminClaimed: _adminClaimed, onAuthenticated, onBanned }: AuthOnboardingProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<AuthScreenMode>('login');
  const [emailNotFound, setEmailNotFound] = useState(false);

  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<CitizenRecoveryMatch[] | null>(null);
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupHint, setLookupHint] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  const [name, setName] = useState('');
  const [gender, setGender] = useState<GenderType>('masculino');
  const [party] = useState('IND');
  const [nation, setNation] = useState<NationId>('england');
  const [constituency, setConstituency] = useState('Westminster & Londres');
  const [avatar, setAvatar] = useState('user');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [slogan, setSlogan] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  function handleNationChange(nextNation: NationId) {
    setNation(nextNation);
    const nObj = getNation(nextNation);
    if (nObj.defaultConstituencies.length > 0) {
      setConstituency(nObj.defaultConstituencies[0]);
    }
  }

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeAvatarToDataUrl(file, 256, 0.82);
      setAvatarUrl(dataUrl);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível carregar a foto.');
    }
  }

  async function ensureConnected() {
    if (!isFirebaseConnected()) {
      await connectFirebaseWithConfig(getDefaultAppletFirebaseConfig()).catch(() => {});
    }
    if (!auth.currentUser) {
      await signInAnonymously(auth).catch(() => {});
    }
  }

  async function completeExistingCitizenSignIn(userId: string, citizenSnapshotObj: unknown) {
    writeStoredPlayerUid(userId);
    try {
      window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(citizenSnapshotObj));
    } catch {
      // ignore storage errors
    }
    let snap = await fetchFirestoreSnapshotOnce(() => userId).catch(() => null);
    if (!snap) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      snap = await fetchFirestoreSnapshotOnce(() => userId).catch(() => null);
    }
    if (snap) {
      onAuthenticated(snap);
      return true;
    }
    setErrorMsg('Sua conta foi localizada, mas a conexão com o servidor oscilara. Clique em entrar novamente.');
    setLoading(false);
    return false;
  }

  async function processEmailLogin(
    targetEmail: string,
    suggestedName?: string | null,
    suggestedPhoto?: string | null,
    isRealAuthSession = false
  ) {
    const cleanEmail = targetEmail.trim().toLowerCase();
    const isAdminEmail = cleanEmail === 'ruthzinha2002@gmail.com';
    setEmailNotFound(false);

    const banned = await fsCheckEmailBanned(cleanEmail).catch(() => null);
    if (banned) {
      await signOut(auth).catch(() => {});
      setErrorMsg(
        `Este e-mail (${banned.email}) está banido permanentemente. Motivo: ${banned.motivo || 'Violação grave das regras'}. Data: ${formatDateTimePtBR(banned.banidoEm)}.`
      );
      setLoading(false);
      onBanned?.(banned);
      return;
    }

    const hasRealAuth = Boolean(isRealAuthSession || (auth.currentUser && !auth.currentUser.isAnonymous));
    const currentUid =
      hasRealAuth && auth.currentUser?.uid
        ? auth.currentUser.uid
        : 'cit_' + Math.random().toString(36).substring(2, 10);
    const effectiveSuggestedName =
      cleanEmail === 'joaovictortav947@gmail.com'
        ? suggestedName || 'William Windsor'
        : cleanEmail === 'lpsoares290830@gmail.com'
        ? suggestedName || 'Rodrigo Windsor'
        : suggestedName;

    const matchedPlayer = await recoverAndDeduplicatePlayer({
      uid: currentUid,
      email: cleanEmail,
      displayName: effectiveSuggestedName,
      photoURL: suggestedPhoto,
      isAnonymous: !hasRealAuth,
    });

    // Se o e-mail já existir no Firestore, entra diretamente sem nunca ir para cadastro
    if (matchedPlayer) {
      await completeExistingCitizenSignIn(matchedPlayer.userId, matchedPlayer);
      return;
    }

    // Se for o e-mail da monarca mas o doc de jogadores ainda não existe (primeira inicialização)
    if (isAdminEmail) {
      const snapshot = await registerCitizen({
        name: suggestedName?.trim() || 'Rainha Camila Windsor',
        email: cleanEmail,
        avatar: 'crown',
        avatarUrl: suggestedPhoto || undefined,
        claimRoyalAdmin: true,
      });
      onAuthenticated(snapshot);
      return;
    }

    // Nunca joga o jogador automaticamente para a tela de cadastro!
    // Mantém na tela de login com opções explícitas: localizar conta existente ou criar nova conta.
    setEmail(cleanEmail);
    setLookupEmail(cleanEmail);
    if (suggestedName && !lookupQuery) {
      setLookupQuery(suggestedName.trim().slice(0, 60));
    }
    if (suggestedName && !name) {
      setName(suggestedName.trim().slice(0, 60));
    }
    if (suggestedPhoto && !avatarUrl) {
      setAvatarUrl(suggestedPhoto);
    }
    setEmailNotFound(true);
    setMode('login');
    setLoading(false);
  }

  // Google Login: compatível com iPhone (Safari), Android e PC.
  // Só grava rascunho de registro quando o usuário escolheu explicitamente o modo 'register'.
  async function handleGoogleLogin(e?: React.MouseEvent) {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    setErrorMsg('');
    setEmailNotFound(false);
    setLoading(true);

    try {
      await ensureConnected();
      await ensureAuthPersistence();

      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });

      try {
        if (mode === 'register') {
          window.sessionStorage.setItem(
            'reino_unido_redirect_reg',
            JSON.stringify({
              explicitRegister: true,
              name: name.trim(),
              gender,
              party,
              nation,
              constituency,
              avatar,
              avatarUrl,
              slogan: slogan.trim(),
              email: email.trim(),
            })
          );
        } else {
          window.sessionStorage.removeItem('reino_unido_redirect_reg');
        }
      } catch {
        // ignore
      }

      const isIos = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const isSafari = typeof navigator !== 'undefined' && /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

      let googleUser = null;
      try {
        const cred = await signInWithPopup(auth, provider);
        googleUser = cred.user;
      } catch (popupErr: unknown) {
        const error = popupErr as { code?: string; message?: string; customData?: { email?: string } };
        if (error?.code === 'auth/account-exists-with-different-credential') {
          const existingEmail = (error?.customData?.email || email || '').trim().toLowerCase();
          if (existingEmail) {
            setEmail(existingEmail);
          }
          setErrorMsg(
            `Esta conta (${existingEmail || 'e-mail informado'}) já existe com outro método de login (E-mail/Senha). Entre abaixo usando o mesmo e-mail cadastrado.`
          );
          setLoading(false);
          return;
        }
        if (
          error?.code === 'auth/popup-blocked' ||
          error?.code === 'auth/cancelled-popup-request' ||
          isIos ||
          isSafari
        ) {
          await signInWithRedirect(auth, provider);
          return;
        }
        if (error?.code === 'auth/popup-closed-by-user') {
          setLoading(false);
          return;
        }
        throw popupErr;
      }

      if (!googleUser || !googleUser.email) {
        throw new Error('Não foi possível obter o e-mail verificado da sua conta Google.');
      }

      await processEmailLogin(googleUser.email, googleUser.displayName, googleUser.photoURL, true);
    } catch (err: unknown) {
      const error = err as { code?: string; message?: string; customData?: { email?: string } };
      if (error?.code === 'auth/account-exists-with-different-credential') {
        const existingEmail = (error?.customData?.email || email || '').trim().toLowerCase();
        if (existingEmail) setEmail(existingEmail);
        setErrorMsg(
          `Esta conta (${existingEmail || 'e-mail informado'}) já existe com outro método de login (E-mail/Senha). Entre usando o mesmo e-mail cadastrado.`
        );
      } else {
        setErrorMsg(error?.message || 'Falha ao autenticar com o Google. Tente novamente.');
      }
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e?: React.FormEvent | React.MouseEvent) {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Informe o seu e-mail ou use o botão "Entrar com Google" acima.');
      return;
    }

    setErrorMsg('');
    setEmailNotFound(false);
    setLoading(true);

    try {
      await ensureConnected();
      await ensureAuthPersistence();

      if (password.trim().length > 0) {
        try {
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
          await processEmailLogin(
            cred.user.email || cleanEmail,
            cred.user.displayName,
            cred.user.photoURL,
            true
          );
          return;
        } catch (authErr: unknown) {
          const errObj = authErr as { code?: string; message?: string };
          if (errObj?.code === 'auth/wrong-password') {
            setErrorMsg('Senha incorreta para este e-mail. Tente novamente ou entre com o Google.');
            setLoading(false);
            return;
          }
        }
      }

      await processEmailLogin(cleanEmail, null, null, false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(
        msg ||
          'Não foi possível consultar seu e-mail no servidor. Tente novamente ou use "Entrar com Google".'
      );
      setLoading(false);
    }
  }

  async function handleLookupSearch(e?: React.FormEvent | React.MouseEvent) {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    const q = lookupQuery.trim();
    if (q.length < 2) {
      setErrorMsg('Digite pelo menos 2 letras do seu Nome Político ou @usuário.');
      return;
    }
    setErrorMsg('');
    setLookupHint('');
    setLookupLoading(true);
    try {
      await ensureConnected();
      const matches = await findExistingCitizenForRecovery(q);
      setLookupResults(matches);
      if (matches.length === 0) {
        setLookupHint('Nenhum perfil existente encontrado com esse nome ou @usuário.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível buscar sua conta.');
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleLinkAndEnter(match: CitizenRecoveryMatch) {
    const targetEmail = (lookupEmail || email).trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      setErrorMsg('Informe o e-mail que você deseja vincular ao perfil selecionado.');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    try {
      await ensureConnected();
      await ensureAuthPersistence();
      const isAnon = Boolean(!auth.currentUser || auth.currentUser.isAnonymous);
      const linked = await linkEmailToExistingUnlinkedCitizen(
        match.docId,
        targetEmail,
        auth.currentUser?.uid,
        isAnon
      );
      if (linked) {
        await completeExistingCitizenSignIn(linked.userId, linked);
      } else {
        setLoading(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível vincular o e-mail.');
      setLoading(false);
    }
  }

  async function handleRegisterSubmit(e?: React.FormEvent | React.MouseEvent) {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim().slice(0, 60);

    if (cleanName.length < 2) {
      setErrorMsg('Informe seu nome político (mínimo 2 caracteres).');
      return;
    }

    setErrorMsg('');
    setLoading(true);

    const isAdmin = cleanEmail === 'ruthzinha2002@gmail.com';

    try {
      await ensureConnected();
      await ensureAuthPersistence();

      if (cleanEmail) {
        const banned = await fsCheckEmailBanned(cleanEmail).catch(() => null);
        if (banned) {
          await signOut(auth).catch(() => {});
          setErrorMsg(
            `Este e-mail (${banned.email}) está banido permanentemente e não pode criar novas contas. Motivo: ${banned.motivo || 'Violação grave das regras'}.`
          );
          setLoading(false);
          onBanned?.(banned);
          return;
        }
      }

      if (cleanEmail) {
        const isRealAuth = Boolean(auth.currentUser && !auth.currentUser.isAnonymous);
        const existingPlayer = await recoverAndDeduplicatePlayer({
          uid: isRealAuth && auth.currentUser ? auth.currentUser.uid : 'cit_' + Math.random().toString(36).substring(2, 10),
          email: cleanEmail,
          displayName: cleanName,
          isAnonymous: !isRealAuth,
        });
        if (existingPlayer) {
          await completeExistingCitizenSignIn(existingPlayer.userId, existingPlayer);
          return;
        }
      }

      if (cleanEmail && password.trim().length >= 6) {
        try {
          await createUserWithEmailAndPassword(auth, cleanEmail, password);
        } catch (authErr: unknown) {
          const errObj = authErr as { code?: string; message?: string };
          if (errObj?.code === 'auth/email-already-in-use') {
            try {
              const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
              await processEmailLogin(cred.user.email || cleanEmail, cred.user.displayName, cred.user.photoURL, true);
              return;
            } catch {
              const isRealAuth = Boolean(auth.currentUser && !auth.currentUser.isAnonymous);
              const existingPlayer = await recoverAndDeduplicatePlayer({
                uid: isRealAuth && auth.currentUser ? auth.currentUser.uid : 'cit_' + Math.random().toString(36).substring(2, 10),
                email: cleanEmail,
                displayName: cleanName,
                isAnonymous: !isRealAuth,
              });
              if (existingPlayer) {
                await completeExistingCitizenSignIn(existingPlayer.userId, existingPlayer);
                return;
              }
              setErrorMsg(
                'Este e-mail já está cadastrado. Volte e entre com sua senha existente ou clique em "Entrar com Google".'
              );
              setLoading(false);
              return;
            }
          }
          throw authErr;
        }
      }

      const deviceId = isAdmin ? undefined : getOrCreateDeviceId();
      const snapshot = await registerCitizen({
        name: cleanName,
        email: cleanEmail,
        gender,
        party,
        nation,
        constituency,
        avatar: isAdmin ? 'crown' : avatar,
        avatarUrl: avatarUrl || undefined,
        slogan: slogan.trim(),
        claimRoyalAdmin: isAdmin,
        deviceId,
      });
      onAuthenticated(snapshot);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('EMAIL_BANIDO:')) {
        const parts = msg.slice('EMAIL_BANIDO:'.length).split('|');
        const emailClean = (parts[0] || cleanEmail).trim() || cleanEmail;
        const motivo = (parts[1] || 'Violação grave das regras').trim();
        const banidoEmRaw = parts[2] || '0';
        const record: BannedEmailRecord = {
          id: emailClean,
          email: emailClean,
          motivo,
          banidoEm: Number(banidoEmRaw) || Date.now(),
        };
        await signOut(auth).catch(() => {});
        setErrorMsg(
          `Este e-mail (${record.email}) está banido permanentemente e não pode criar novas contas. Motivo: ${record.motivo}.`
        );
        setLoading(false);
        onBanned?.(record);
        return;
      }
      if (msg.startsWith('DISPOSITIVO_JA_REGISTRADO:')) {
        const friendly =
          msg.slice('DISPOSITIVO_JA_REGISTRADO:'.length).trim() ||
          DEVICE_ALREADY_REGISTERED_MESSAGE;
        await signOut(auth).catch(() => {});
        setErrorMsg(friendly);
        setLoading(false);
        return;
      }
      setErrorMsg(
        msg ||
          'Não foi possível concluir o cadastro no servidor. Verifique sua conexão e tente novamente.'
      );
    } finally {
      setLoading(false);
    }
  }

  const selectedNation = getNation(nation);
  const selectedParty = getParty(party);

  return (
    <div className="min-h-screen bg-[#122354] text-[var(--ink)] relative overflow-hidden flex items-center justify-center px-4 py-8">
      {/* Rich Royal Ambient Backdrop */}
      <img
        src={UK_ASSETS.westminster}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-20 scale-105"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_15%_18%,rgba(1,33,105,0.72),transparent_48%),radial-gradient(circle_at_85%_20%,rgba(200,16,46,0.42),transparent_44%),linear-gradient(160deg,rgba(7,19,39,0.94)_0%,rgba(11,28,58,0.92)_55%,rgba(54,11,26,0.90)_100%)]"
      />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-amber-300/25 shadow-2xl">
        {/* Left Royal Editorial Showcase */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#182C61] via-[#182C61] to-[#560D20] text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <UnionJackSvg className="w-8 h-5" />
                <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                  Simulação Política Multijogador
                </span>
              </div>
              <CrownSvg className="w-8 h-8 shrink-0" />
            </div>

            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
                Reino Unido
              </h1>
              <p className="text-xs sm:text-sm text-blue-100/85 mt-2 leading-relaxed">
                Construa sua trajetória em Westminster e nas quatro regiões do Reino: debata leis, filie-se a partidos, conquiste títulos da Coroa e publique na Rede Britânia.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {UK_NATIONS.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleNationChange(n.id)}
                  className={`text-left p-3 rounded-2xl border transition-all ${
                    nation === n.id
                      ? 'bg-white/15 border-amber-300/70 shadow-sm'
                      : 'bg-[#122354]/40 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: n.color }} />
                    <span className="text-xs font-bold truncate">{n.name}</span>
                  </div>
                  <div className="text-[11px] text-amber-200/90 mt-1">
                    Capital: <strong>{n.capital}</strong>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-white/15 text-xs text-blue-100/90">
            <div className="flex items-center gap-2.5">
              <Landmark className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Palácio de Westminster, 10 Downing Street & Suprema Corte</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Crown className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Família Real com Sanção Real e Títulos de Nobreza</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Compass className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Mapas interativos da União, Regiões e Casas Legislativas</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Rede Britânia, Jornais criados por jogadores e Gazeta Real do Reino Unido</span>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 bg-[var(--card)] p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
            <div>
              <h2 className="font-display text-2xl font-bold">
                {mode === 'login'
                  ? 'Entrar na Minha Conta · Reino Unido'
                  : mode === 'lookup'
                  ? 'Localizar Minha Conta Existente'
                  : 'Criar Nova Cidadania · Reino Unido'}
              </h2>
              <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                {mode === 'login'
                  ? 'Acesse sua conta existente com Google ou E-mail, preservando seus cargos e dados.'
                  : mode === 'lookup'
                  ? 'Se você já joga e entrou após atualização, localize seu perfil pelo Nome Político ou @usuário.'
                  : 'Somente para novos jogadores que ainda não têm cidadania no Reino Unido.'}
              </p>
            </div>
            <ShieldCheck className="w-6 h-6 text-amber-300 shrink-0" />
          </div>

          {mode === 'login' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  handleGoogleLogin(e);
                }}
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-800 font-bold text-sm transition-all flex items-center justify-center gap-3 shadow-md border border-slate-300 disabled:opacity-60 cursor-pointer"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>{loading ? 'Conectando ao Google...' : 'Entrar com Google'}</span>
              </button>

              <div className="relative flex items-center justify-center my-3">
                <div className="border-t border-[var(--line)] w-full" />
                <span className="bg-[var(--card)] px-3 text-[11px] text-[var(--ink-soft)] uppercase tracking-wider font-semibold whitespace-nowrap">
                  ou entre informando seu e-mail
                </span>
              </div>

              <form
                action="#"
                method="dialog"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleEmailSubmit(e);
                }}
                className="space-y-4"
              >
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">E-mail Cadastrado</span>
                  <input
                    type="email"
                    required
                    maxLength={120}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailNotFound) setEmailNotFound(false);
                    }}
                    placeholder="seu@email.com"
                    className="mt-1.5 w-full px-3.5 py-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Senha (opcional — para login por E-mail/Senha)</span>
                  <input
                    type="password"
                    maxLength={100}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite sua senha ou deixe em branco"
                    className="mt-1.5 w-full px-3.5 py-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                  />
                </label>

                {emailNotFound && (
                  <div className="p-3.5 rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-100 text-xs space-y-2.5">
                    <p className="leading-relaxed">
                      Nenhuma conta encontrada com o e-mail <strong className="text-white">{email}</strong>. Se você já joga e teve a sessão desconectada após uma atualização, localize sua conta pelo Nome Político para entrar sem alterar seu perfil.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg('');
                          setLookupEmail(email);
                          setMode('lookup');
                        }}
                        className="px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>Localizar minha conta pelo Nome</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg('');
                          setEmailNotFound(false);
                          setMode('register');
                        }}
                        className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Sou novo(a) aqui · Criar nova conta</span>
                      </button>
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div className="p-3 rounded-xl border border-rose-400/50 bg-rose-500/20 text-rose-100 text-xs font-medium">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    handleEmailSubmit(e);
                  }}
                  disabled={loading}
                  className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#012169] via-[#1B3F92] to-[#A0102A] hover:opacity-95 text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  <UnionJackSvg className="w-5 h-3.5" />
                  <span>{loading ? 'Verificando...' : 'Entrar com E-mail'}</span>
                </button>
              </form>

              <div className="pt-3 border-t border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setEmailNotFound(false);
                    setLookupEmail(email);
                    setMode('lookup');
                  }}
                  className="inline-flex items-center gap-1.5 text-amber-300 hover:text-amber-200 font-semibold cursor-pointer text-left"
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span>Já joga? Localizar conta pelo Nome Político</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setEmailNotFound(false);
                    setMode('register');
                  }}
                  className="inline-flex items-center gap-1.5 text-blue-200 hover:text-white font-semibold cursor-pointer text-left sm:text-right"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>Primeira vez aqui? Criar nova conta</span>
                </button>
              </div>
            </div>
          )}

          {mode === 'lookup' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleLookupSearch(e);
                }}
                className="space-y-3"
              >
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    Nome Político ou @usuário da conta existente
                  </span>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      autoFocus
                      maxLength={80}
                      value={lookupQuery}
                      onChange={(e) => setLookupQuery(e.target.value)}
                      placeholder="Ex: William Windsor ou @williamwindsor"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                    />
                    <button
                      type="submit"
                      disabled={lookupLoading}
                      className="px-4 py-2.5 rounded-xl bg-[#012169] hover:bg-[#1E3779] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>{lookupLoading ? 'Buscando...' : 'Buscar'}</span>
                    </button>
                  </div>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    Seu e-mail para vincular (caso o perfil ainda não tenha e-mail salvo)
                  </span>
                  <input
                    type="email"
                    maxLength={120}
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                  />
                </label>
              </form>

              {lookupHint && (
                <div className="p-3 rounded-xl border border-amber-400/40 bg-amber-500/10 text-amber-100 text-xs">
                  {lookupHint}
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl border border-rose-400/50 bg-rose-500/20 text-rose-100 text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              {lookupResults && lookupResults.length > 0 && (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {lookupResults.map((match) => (
                    <div
                      key={match.docId}
                      className="p-3 rounded-2xl border border-[var(--line)] bg-[var(--paper)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {match.politicalName}
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)] flex flex-wrap items-center gap-2 mt-0.5">
                          {match.handle && <span>@{match.handle}</span>}
                          <span>· {getParty(match.party).shortName}</span>
                          <span>
                            ·{' '}
                            {match.approvalStatus === 'approved'
                              ? 'Conta aprovada'
                              : match.approvalStatus === 'rejected'
                              ? 'Recusada'
                              : 'Aguardando aprovação'}
                          </span>
                        </div>
                        {match.hasEmail ? (
                          <div className="text-[11px] text-amber-300 mt-1">
                            E-mail cadastrado: <strong>{match.maskedEmail}</strong>
                          </div>
                        ) : (
                          <div className="text-[11px] text-emerald-300 mt-1">
                            Perfil sem e-mail vinculado — pronto para vincular com segurança
                          </div>
                        )}
                      </div>

                      <div className="shrink-0">
                        {match.hasEmail || match.isRoyalty ? (
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg('');
                              setMode('login');
                              setEmailNotFound(false);
                              setLookupHint('');
                            }}
                            className="px-3 py-2 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-bold cursor-pointer"
                          >
                            Voltar e entrar com {match.maskedEmail || 'e-mail da Coroa'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void handleLinkAndEnter(match)}
                            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{loading ? 'Entrando...' : 'Vincular e Entrar'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setLookupHint('');
                    setMode('login');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-[var(--line)] text-xs font-semibold cursor-pointer"
                >
                  Voltar ao Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setMode('register');
                  }}
                  className="text-xs font-semibold text-blue-200 hover:text-white cursor-pointer"
                >
                  Não tenho conta ainda · Criar nova cidadania
                </button>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <form
              action="#"
              method="dialog"
              onSubmit={(e) => {
                e.preventDefault();
                handleRegisterSubmit(e);
              }}
              className="space-y-4"
            >
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  Cadastro exclusivo para novos cidadãos. Se você já tem conta no jogo, não crie outra!
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setMode('lookup');
                  }}
                  className="text-left sm:text-right font-bold text-white underline shrink-0 cursor-pointer"
                >
                  Já tenho conta · Localizar
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-[var(--ink)]">Seu E-mail</span>
                  <input
                    type="email"
                    required
                    maxLength={120}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Nome Político</span>
                  <input
                    type="text"
                    required
                    autoFocus
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Arthur Wellesley"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Gênero</span>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as GenderType)}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm"
                  >
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Região & Capital</span>
                  <select
                    value={nation}
                    onChange={(e) => handleNationChange(e.target.value as NationId)}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm"
                  >
                    {UK_NATIONS.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} (Capital: {n.capital})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Distrito / Cidade</span>
                  <select
                    value={constituency}
                    onChange={(e) => setConstituency(e.target.value)}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm"
                  >
                    {selectedNation.defaultConstituencies.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-[var(--ink)]">Slogan (opcional)</span>
                  <input
                    type="text"
                    maxLength={140}
                    value={slogan}
                    onChange={(e) => setSlogan(e.target.value)}
                    placeholder="Pelo futuro do Reino Unido"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm"
                  />
                </label>
              </div>

              {/* Profile Photo + Emblems */}
              <div className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CitizenAvatar
                      avatarUrl={avatarUrl}
                      avatar={avatar}
                      name={name || 'Cidadão'}
                      partyColor={selectedParty.color}
                      sizeClass="w-12 h-12"
                    />
                    <div>
                      <div className="text-xs font-bold">{name.trim() || 'Novo Cidadão'}</div>
                      <div className="text-[11px] text-[var(--ink-soft)]">
                        {selectedNation.name} · Sem Partido
                      </div>
                    </div>
                  </div>

                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#012169] text-white text-xs font-bold">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{avatarUrl ? 'Trocar Foto' : 'Enviar Foto'}</span>
                    <input type="file" accept="image/*" onChange={handlePhotoPick} className="hidden" />
                  </label>
                </div>

                {!avatarUrl && (
                  <div>
                    <span className="text-xs text-[var(--ink-soft)] block mb-1">Ou escolha um emblema:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {UK_AVATARS.map((av) => (
                        <button
                          key={av}
                          type="button"
                          onClick={() => setAvatar(av)}
                          className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
                            avatar === av
                              ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                              : 'border-[#1E3560] bg-[#182C61]/85 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <VectorAvatarIcon
                            code={av}
                            className={`w-4 h-4 ${avatar === av ? 'text-[#D4AF37]' : 'text-slate-400'}`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl border border-rose-400/50 bg-rose-500/20 text-rose-100 text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    handleRegisterSubmit(e);
                  }}
                  disabled={loading}
                  className="flex-1 py-3 px-4 rounded-xl bg-[#012169] hover:bg-[#1E3779] text-white font-bold text-sm transition-all shadow-sm cursor-pointer"
                >
                  {loading ? 'Criando Cidadania...' : 'Criar Conta de Cidadão e Entrar'}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setErrorMsg('');
                    setMode('login');
                  }}
                  className="px-4 py-3 rounded-xl border border-[var(--line)] text-xs font-semibold cursor-pointer"
                >
                  Voltar
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
