import React, { useEffect, useState } from 'react';
import {
  COMMONS_SEATS_CAPACITY,
  LORDS_SEATS_CAPACITY,
  ROYAL_HOUSE_ROLES,
  ROYAL_TITLES,
  UK_ASSETS,
  UK_NATIONS,
  formatGBP,
  formatSeasonalDateString,
  getParty,
  getPartyCodeOrLabel,
  getSectorLabel,
  hasValidNobilityTitle,
  isUnaffiliatedParty,
  type SeasonalPreviewMode,
} from '../../data/ukData';
import {
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  FileCheck2,
  GraduationCap,
  ScrollText,
  Search,
  Server,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type { Bill, Citizen, Company, ElectionContestedHouseId, GameSnapshot, GazetteEntry, MandateDurationsConfig, NotaryDocument, WorldState } from '../../types/game';
import {
  clearServerFirebaseConfig,
  connectFirebaseWithConfig,
  disconnectFirebase,
  getDefaultAppletFirebaseConfig,
  getFirebaseBundle,
  getNormalizedDefaultAppletConfig,
  parseFirebaseConfigSnippet,
  readLocalFirebaseConfig,
  saveServerFirebaseConfig,
  type FirebaseRuntimeConfig,
} from '../../services/firebaseCdn';
import { getPassportNumber } from '../../utils/passport';
import {
  docToCitizen,
  seedFirestoreFromSnapshot,
  writeStoredPlayerUid,
} from '../../services/firestoreSync';
import {
  adminDeleteBill,
  adminDeleteDecree,
  adminDeleteDiploma,
  adminDeleteGazetteEntry,
  adminDeleteLegacyCourse,
  adminDeleteNotaryDoc,
  adminDeleteSessionMinute,
  adminPurgeTestBarRecords,
  adminRegisterElectionCandidate,
  authorizeCompany,
  createFictionalPerson,
  crownInvitePrimeMinister,
  deleteFictionalPerson,
  publishGazette,
  royalApproveCitizen,
  royalPurgeAutoDocuments,
  royalSignNotaryDoc,
  royalUpdateCitizen,
  royalUpdateWorld,
  updateMandateDurations,
} from '../../services/worldService';
import { GENDER_OPTIONS, getGenderLabel, type GenderType } from '../../utils/gender';
import {
  MANDATE_CATEGORY_LABELS,
  getMandateDurations,
  isElectoralCommissionVacant,
} from '../../utils/mandates';
import {
  getContestedHouseLabel,
  getElectionContestedHouseIds,
  sanitizeElectionTitlePt,
} from '../../utils/electionCalendar';
import { CitizenAvatar, CrownSvg, InstitutionBanner, RoyalCoatOfArmsSvg } from '../UkSymbols';
import { AccountModerationPanel } from './AccountModerationPanel';

interface RoyalAdminViewProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  bills: Bill[];
  companies: Company[];
  notaryDocs?: NotaryDocument[];
  gazette?: GazetteEntry[];
  snapshot: GameSnapshot | null;
  firebaseReady: boolean;
  sessionToken: string | null;
  recoveryCode: string | null;
  seasonalPreviewMode?: SeasonalPreviewMode;
  onSeasonalPreviewChange?: (mode: SeasonalPreviewMode) => void;
  onSnapshot: (snap: GameSnapshot) => void;
  onFirebaseConnected: () => void;
  onFirebaseDisconnected: () => void;
  onNotify: (msg: string) => void;
}

export function RoyalAdminView({
  world,
  me,
  citizens,
  bills,
  companies,
  notaryDocs = [],
  gazette = [],
  snapshot,
  firebaseReady,
  sessionToken,
  recoveryCode,
  seasonalPreviewMode = 'auto',
  onSeasonalPreviewChange,
  onSnapshot,
  onFirebaseConnected,
  onFirebaseDisconnected,
  onNotify,
}: RoyalAdminViewProps) {
  const savedCfg = getFirebaseBundle()?.config || readLocalFirebaseConfig() || getNormalizedDefaultAppletConfig();
  const [adminTab, setAdminTab] = useState<'panel' | 'accounts' | 'firebase'>('panel');
  const [fbPasteRaw, setFbPasteRaw] = useState('');
  const [fbApiKey, setFbApiKey] = useState(savedCfg?.apiKey || '');
  const [fbAuthDomain, setFbAuthDomain] = useState(savedCfg?.authDomain || '');
  const [fbProjectId, setFbProjectId] = useState(savedCfg?.projectId || '');
  const [fbStorageBucket, setFbStorageBucket] = useState(savedCfg?.storageBucket || '');
  const [fbMessagingSenderId, setFbMessagingSenderId] = useState(savedCfg?.messagingSenderId || '');
  const [fbAppId, setFbAppId] = useState(savedCfg?.appId || '');
  const [fbDatabaseId, setFbDatabaseId] = useState(savedCfg?.firestoreDatabaseId || '');
  const [fbConnecting, setFbConnecting] = useState(false);
  const [fbStatusMsg, setFbStatusMsg] = useState<string | null>(null);

  const [monarchName, setMonarchName] = useState(world.monarchName);
  const [crownSpeech, setCrownSpeech] = useState(world.crownSpeech || '');
  const [feeInput, setFeeInput] = useState(String(world.companyFoundationFeeGBP || 5000));

  const [targetCitizenUid, setTargetCitizenUid] = useState(citizens[0]?.userId || '');
  const [selectedRoyalTitle, setSelectedRoyalTitle] = useState(ROYAL_TITLES[1]);
  const [selectedHouseRole, setSelectedHouseRole] = useState(ROYAL_HOUSE_ROLES[1]);
  const [grantAmount, setGrantAmount] = useState('5000');

  const [busy, setBusy] = useState(false);
  const [confirmPurgeAutoDocs, setConfirmPurgeAutoDocs] = useState(false);
  const [signingDocId, setSigningDocId] = useState<string | null>(null);

  const [ficName, setFicName] = useState('');
  const [ficGender, setFicGender] = useState<GenderType>('masculino');
  const [ficSurname, setFicSurname] = useState('');

  const [deleteCenterTab, setDeleteCenterTab] = useState<'certidoes' | 'diplomas' | 'leis' | 'historicos'>('certidoes');
  const [notaryFilter, setNotaryFilter] = useState<'nascimento' | 'todos'>('nascimento');
  const [historyFilter, setHistoryFilter] = useState<'todos' | 'renuncias' | 'atas' | 'gazeta'>('todos');
  const [deleteSearch, setDeleteSearch] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const [addCandElecId, setAddCandElecId] = useState('');
  const [addCandUserId, setAddCandUserId] = useState('');
  const [addCandHouseId, setAddCandHouseId] = useState<ElectionContestedHouseId | ''>('');
  const [addCandManifesto, setAddCandManifesto] = useState('');
  const [addCandStatus, setAddCandStatus] = useState<'pending' | 'approved'>('pending');
  const [addCandFeedback, setAddCandFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const curMandates = getMandateDurations(world.mandateDurations);
  const [mandateDraft, setMandateDraft] = useState<Record<keyof MandateDurationsConfig, string>>({
    unionLegislativeDays: String(curMandates.unionLegislativeDays),
    regionalLegislativeDays: String(curMandates.regionalLegislativeDays),
    unionExecutiveDays: String(curMandates.unionExecutiveDays),
    regionalExecutiveDays: String(curMandates.regionalExecutiveDays),
    leadershipBoardDays: String(curMandates.leadershipBoardDays),
    electoralCommissionDays: String(curMandates.electoralCommissionDays),
  });
  useEffect(() => {
    const m = getMandateDurations(world.mandateDurations);
    setMandateDraft({
      unionLegislativeDays: String(m.unionLegislativeDays),
      regionalLegislativeDays: String(m.regionalLegislativeDays),
      unionExecutiveDays: String(m.unionExecutiveDays),
      regionalExecutiveDays: String(m.regionalExecutiveDays),
      leadershipBoardDays: String(m.leadershipBoardDays),
      electoralCommissionDays: String(m.electoralCommissionDays),
    });
  }, [world.mandateDurations]);

  const [realtimePending, setRealtimePending] = useState<Citizen[] | null>(null);

  // Sincronização em tempo real das aprovações pendentes via onSnapshot
  useEffect(() => {
    const bundle = getFirebaseBundle();
    if (!bundle) return;
    const { firestoreMod, db } = bundle;

    const unsub = firestoreMod.onSnapshot(
      firestoreMod.collection(db, 'jogadores'),
      (snap) => {
        const approvedEmails = new Set<string>();
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          const cit = docToCitizen(d.id, raw);
          if ((cit.isRoyalty || cit.approvalStatus === 'approved') && cit.email) {
            approvedEmails.add(cit.email.trim().toLowerCase());
          }
        }

        const list: Citizen[] = [];
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          const rawStatus = String(raw.status || raw.Status || '').trim().toLowerCase();
          const cit = docToCitizen(d.id, raw);
          const cleanEmail = (cit.email || '').trim().toLowerCase();
          if (cleanEmail && approvedEmails.has(cleanEmail)) {
            continue;
          }
          const isPending =
            !cit.isRoyalty &&
            (rawStatus === 'pendente' || raw.aprovado === false || cit.approvalStatus === 'pending') &&
            rawStatus !== 'recusado' &&
            rawStatus !== 'ativo' &&
            rawStatus !== 'aprovado' &&
            raw.aprovado !== true;
          if (isPending) {
            list.push(cit);
          }
        }
        setRealtimePending(list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
      },
      (err) => {
        console.warn('Erro ao escutar aprovações em tempo real:', err);
      }
    );

    return () => unsub();
  }, [firebaseReady]);

  const awaitingAssent = bills.filter(
    (b) => b.status === 'awaiting_royal_assent' && (b.nationScope === 'uk' || b.nationScope === 'england')
  );
  const pendingPlayers =
    realtimePending !== null
      ? realtimePending
      : citizens.filter((c) => !c.isRoyalty && c.approvalStatus === 'pending');
  const pendingCompanies = companies.filter((c) => !c.authorized && !c.rejected);
  const pendingRoyalDocs = notaryDocs.filter((d) => d.signatureStatus !== 'signed');
  const signedRoyalDocsCount = notaryDocs.filter((d) => d.signatureStatus === 'signed').length;

  function handleQuickPasteConfig(raw: string) {
    setFbPasteRaw(raw);
    const parsed = parseFirebaseConfigSnippet(raw);
    if (parsed.apiKey) setFbApiKey(parsed.apiKey);
    if (parsed.authDomain) setFbAuthDomain(parsed.authDomain);
    if (parsed.projectId) setFbProjectId(parsed.projectId);
    if (parsed.storageBucket) setFbStorageBucket(parsed.storageBucket);
    if (parsed.messagingSenderId) setFbMessagingSenderId(parsed.messagingSenderId);
    if (parsed.appId) setFbAppId(parsed.appId);
    if (parsed.firestoreDatabaseId) setFbDatabaseId(parsed.firestoreDatabaseId);
  }

  async function handleConnectAndSaveFirebase(e: React.FormEvent) {
    e.preventDefault();
    const cfg: FirebaseRuntimeConfig = {
      apiKey: fbApiKey.trim(),
      authDomain: fbAuthDomain.trim(),
      projectId: fbProjectId.trim(),
      storageBucket: fbStorageBucket.trim(),
      messagingSenderId: fbMessagingSenderId.trim(),
      appId: fbAppId.trim(),
      firestoreDatabaseId: fbDatabaseId.trim() || '',
    };

    if (!cfg.apiKey || !cfg.projectId || !cfg.appId) {
      setFbStatusMsg('Preencha pelo menos apiKey, projectId e appId do firebaseConfig.');
      return;
    }

    setFbConnecting(true);
    setFbStatusMsg(null);
    try {
      const bundle = await connectFirebaseWithConfig(cfg);

      // Garante signInAnonymously ANTES de tentar ler ou escrever qualquer dado no Firestore para testar a conexão
      if (!bundle.auth.currentUser && typeof bundle.authMod.signInAnonymously === 'function') {
        try {
          await bundle.authMod.signInAnonymously(bundle.auth);
        } catch (authErr) {
          console.warn('Falha em signInAnonymously no botão Conectar e Salvar:', authErr);
        }
      }

      writeStoredPlayerUid(me.userId);

      const baseSnap: GameSnapshot = snapshot || {
        adminClaimed: true,
        currentUser: me,
        world,
        citizens,
        bills,
        companies,
      };
      await seedFirestoreFromSnapshot(baseSnap, me.email);
      await saveServerFirebaseConfig(cfg, sessionToken);

      setFbStatusMsg(
        `Conectado ao projeto "${bundle.config.projectId}" via SDK ${bundle.sdkSource === 'cdn-v10' ? 'Modular CDN v10+' : 'Modular'}. Todos os celulares agora usam o Firestore em tempo real!`
      );
      onFirebaseConnected();
      onNotify('Servidor Firebase conectado e salvo para todos os jogadores!');
    } catch (err) {
      await disconnectFirebase().catch(() => {});
      const rawMsg = err instanceof Error ? err.message : 'Erro ao conectar ao Firebase Firestore.';
      const msg = rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('permission')
        ? 'O Firestore bloqueou a gravação inicial. Verifique se o Firestore Database foi criado e se as Regras permitem acesso antes de clicar em Conectar e Salvar.'
        : rawMsg;
      setFbStatusMsg(msg);
      onNotify(msg);
    } finally {
      setFbConnecting(false);
    }
  }

  async function handleDisconnectFirebase() {
    setFbConnecting(true);
    try {
      await disconnectFirebase();
      await clearServerFirebaseConfig(sessionToken);
      setFbStatusMsg('Conexão Firebase removida. O jogo voltou para o servidor local.');
      onFirebaseDisconnected();
      onNotify('Servidor Firebase desconectado.');
    } finally {
      setFbConnecting(false);
    }
  }

  async function handleApproveCitizen(userId: string, decision: 'approved' | 'rejected') {
    setBusy(true);
    try {
      const next = await royalApproveCitizen(userId, decision, sessionToken);
      onSnapshot(next);
      onNotify(
        decision === 'approved'
          ? 'Conta de jogador aceita com sucesso!'
          : 'Solicitação de cadastro recusada.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao processar solicitação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCrownSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await royalUpdateWorld(
        {
          monarchName: monarchName.trim().slice(0, 120) || 'Sua Majestade · Casa Real do Reino Unido',
          crownSpeech: crownSpeech.trim().slice(0, 800),
        },
        sessionToken
      );
      const next = await publishGazette(
        'royal_proclamation',
        'Discurso da Coroa Atualizado',
        crownSpeech.trim().slice(0, 800) || 'Sua Majestade atualizou o Discurso do Trono.',
        sessionToken
      );
      onSnapshot(next);
      onNotify('Discurso do Trono proclamado na Gazeta Real!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar Casa Real.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleParliament() {
    setBusy(true);
    try {
      const nextVal = !world.parliamentDissolved;
      await royalUpdateWorld({ parliamentDissolved: nextVal }, sessionToken);
      const next = await publishGazette(
        'royal_proclamation',
        nextVal ? 'Proclamação Real: Dissolução do Parlamento' : 'Proclamação Real: Convocação do Parlamento',
        nextVal
          ? 'Por ordem da Família Real, o Parlamento de Westminster foi dissolvido para realização de novas eleições.'
          : 'Sua Majestade convocou a reabertura das sessões do Parlamento de Westminster.',
        sessionToken
      );
      onSnapshot(next);
      onNotify(nextVal ? 'Parlamento dissolvido pela Coroa.' : 'Parlamento convocado pela Coroa.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao alterar Parlamento.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateFictionalPerson(e: React.FormEvent) {
    e.preventDefault();
    if (!ficName.trim()) return;
    setBusy(true);
    try {
      const next = await createFictionalPerson(
        { name: ficName.trim(), gender: ficGender, familySurname: ficSurname.trim() || undefined },
        sessionToken
      );
      onSnapshot(next);
      setFicName('');
      setFicSurname('');
      onNotify('Pessoa fictícia cadastrada para uso no Cartório Civil!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao cadastrar pessoa fictícia.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteFictionalPerson(personId: string) {
    setBusy(true);
    try {
      const next = await deleteFictionalPerson(personId, sessionToken);
      onSnapshot(next);
      onNotify('Pessoa fictícia removida do cadastro.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao excluir pessoa fictícia.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveMandateDurations(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await updateMandateDurations(
        {
          unionLegislativeDays: Number(mandateDraft.unionLegislativeDays),
          regionalLegislativeDays: Number(mandateDraft.regionalLegislativeDays),
          unionExecutiveDays: Number(mandateDraft.unionExecutiveDays),
          regionalExecutiveDays: Number(mandateDraft.regionalExecutiveDays),
          leadershipBoardDays: Number(mandateDraft.leadershipBoardDays),
          electoralCommissionDays: Number(mandateDraft.electoralCommissionDays),
        },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Duração dos mandatos atualizada e publicada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar duração dos mandatos.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleChristmas() {
    setBusy(true);
    try {
      const next = await royalUpdateWorld({ christmasMode: !world.christmasMode }, sessionToken);
      onSnapshot(next);
      onNotify(!world.christmasMode ? 'Decoração de Ano Novo 2027 ativada!' : 'Decoração de Ano Novo 2027 pausada.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao alternar modo sazonal.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGrantTitle() {
    const target = citizens.find((c) => c.userId === targetCitizenUid);
    if (!target) return;
    setBusy(true);
    try {
      const next = await royalUpdateCitizen(
        { userId: target.userId, royalTitle: selectedRoyalTitle },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Título de Nobreza atualizado pela Família Real!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao conceder título.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeAllTitles() {
    const target = citizens.find((c) => c.userId === targetCitizenUid);
    if (!target) return;
    setBusy(true);
    try {
      const next = await royalUpdateCitizen(
        {
          userId: target.userId,
          royalTitle: '',
          royalHouseRole: '',
          isRoyalMember: false,
          revokeAllTitles: true,
        },
        sessionToken
      );
      onSnapshot(next);
      onNotify(`Títulos de ${target.politicalName} revogados pela Coroa.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao revogar título.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignRoyalHouse(includeInHouse: boolean) {
    const target = citizens.find((c) => c.userId === targetCitizenUid);
    if (!target || target.isRoyalty) return;
    setBusy(true);
    try {
      await royalUpdateCitizen(
        {
          userId: target.userId,
          isRoyalMember: includeInHouse,
          royalHouseRole: includeInHouse ? selectedHouseRole : '',
        },
        sessionToken
      );
      const next = await publishGazette(
        'royal_proclamation',
        includeInHouse
          ? `Casa Real: ${target.politicalName} ingressa na Família Real`
          : `Casa Real: Alteração de situação de ${target.politicalName}`,
        includeInHouse
          ? `Sua Majestade integrou ${target.politicalName} à Família Real com o título "${selectedHouseRole}".`
          : `${target.politicalName} deixou os quadros oficiais da Casa Real.`,
        sessionToken
      );
      onSnapshot(next);
      onNotify(
        includeInHouse
          ? `${target.politicalName} agora integra a Família Real e pode conceder títulos!`
          : 'Vínculo com a Casa Real removido.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar Casa Real.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRoyalGrantMoney() {
    const target = citizens.find((c) => c.userId === targetCitizenUid);
    const amount = Number(grantAmount);
    if (!target || !Number.isFinite(amount) || amount <= 0) return;
    setBusy(true);
    try {
      const next = await royalUpdateCitizen(
        { userId: target.userId, grantGBP: amount },
        sessionToken
      );
      onSnapshot(next);
      onNotify(`${formatGBP(amount)} concedidos a ${target.politicalName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao conceder dotação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSuspend(target: Citizen) {
    setBusy(true);
    try {
      const next = await royalUpdateCitizen(
        { userId: target.userId, suspended: !target.suspended },
        sessionToken
      );
      onSnapshot(next);
      onNotify(target.suspended ? 'Cidadão reativado.' : 'Cidadão suspenso pela Administração.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na moderação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleVerified(target: Citizen) {
    setBusy(true);
    try {
      const next = await royalUpdateCitizen(
        { userId: target.userId, verified: !target.verified },
        sessionToken
      );
      onSnapshot(next);
      onNotify(target.verified ? 'Selo verificado removido.' : `Selo Verificado concedido a ${target.politicalName}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar selo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEconomyParams() {
    setBusy(true);
    try {
      const next = await royalUpdateWorld(
        { companyFoundationFeeGBP: Number(feeInput) || 5000 },
        sessionToken
      );
      onSnapshot(next);
      onNotify('Taxa de abertura de empresa atualizada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar parâmetro.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthorizeCompany(compId: string, decision: 'approve' | 'reject') {
    setBusy(true);
    try {
      const next = await authorizeCompany(compId, decision, sessionToken);
      onSnapshot(next);
      onNotify(decision === 'approve' ? 'Alvará concedido!' : 'Empresa recusada e taxa devolvida.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na autorização.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRoyalSignDoc(docId: string) {
    setSigningDocId(docId);
    setBusy(true);
    try {
      const next = await royalSignNotaryDoc(docId, sessionToken);
      onSnapshot(next);
      onNotify(
        docId === '__ALL__'
          ? 'Todos os documentos pendentes do Cartório Real receberam Assinatura Real e Selo Oficial!'
          : 'Documento assinado digitalmente pela Monarca e liberado com Selo Real!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao assinar documento do Cartório.');
    } finally {
      setSigningDocId(null);
      setBusy(false);
    }
  }

  async function handlePurgeLegacyAutoDocs() {
    setBusy(true);
    try {
      const next = await royalPurgeAutoDocuments(sessionToken);
      onSnapshot(next);
      setConfirmPurgeAutoDocs(false);
      onNotify(
        'Documentos automáticos antigos removidos dos perfis existentes! Todos os cadastros de jogadores foram preservados.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao limpar documentos automáticos.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminDeleteItem(
    kind: 'notary' | 'bill' | 'decree' | 'gazette' | 'minute',
    id: string,
    label: string
  ) {
    setBusy(true);
    try {
      let next: GameSnapshot;
      if (kind === 'notary') next = await adminDeleteNotaryDoc(id, sessionToken);
      else if (kind === 'bill') next = await adminDeleteBill(id, sessionToken);
      else if (kind === 'decree') next = await adminDeleteDecree(id, sessionToken);
      else if (kind === 'gazette') next = await adminDeleteGazetteEntry(id, sessionToken);
      else next = await adminDeleteSessionMinute(id, sessionToken);
      onSnapshot(next);
      setConfirmDeleteKey(null);
      onNotify(`${label} apagado definitivamente do Firebase.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao excluir registro.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminDeleteDiplomaItem(
    kind: 'diploma' | 'legacy',
    targetUserId: string,
    itemIdOrTitle: string,
    label: string
  ) {
    setBusy(true);
    try {
      const next =
        kind === 'diploma'
          ? await adminDeleteDiploma(targetUserId, itemIdOrTitle, sessionToken)
          : await adminDeleteLegacyCourse(targetUserId, itemIdOrTitle, sessionToken);
      onSnapshot(next);
      setConfirmDeleteKey(null);
      onNotify(`${label} apagado definitivamente do Firebase.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao excluir certificado/diploma.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePurgeTestBarRecords() {
    setBusy(true);
    try {
      const next = await adminPurgeTestBarRecords(sessionToken);
      onSnapshot(next);
      onNotify('Registros de teste da Ordem dos Advogados removidos! Advogados aprovados válidos foram preservados.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao limpar registros de teste da Ordem.');
    } finally {
      setBusy(false);
    }
  }

  if (!me?.isRoyalty) {
    return null;
  }

  const normalizedDeleteSearch = deleteSearch.trim().toLowerCase();
  const isResignationEntry = (entry: GazetteEntry) =>
    /(renúnci|renunci|nota oficial de renúncia)/i.test(`${entry.title || ''} ${entry.body || ''}`);

  type AdminAcademicRow =
    | {
        kind: 'diploma';
        key: string;
        userId: string;
        citizenName: string;
        diplomaId: string;
        title: string;
        institution: string;
        code: string;
        dateMs: number;
      }
    | {
        kind: 'legacy';
        key: string;
        userId: string;
        citizenName: string;
        courseTitle: string;
        title: string;
        institution: string;
        code: string;
        dateMs: number;
      };

  const allAcademicItems: AdminAcademicRow[] = [];
  for (const cit of citizens) {
    const dipList = cit.universityDiplomas || [];
    const dipTitles = new Set(dipList.map((d) => d.courseTitle.trim().toLowerCase()));
    const citName = `${cit.politicalName}${cit.familySurname ? ` ${cit.familySurname}` : ''}`;
    for (const d of dipList) {
      allAcademicItems.push({
        kind: 'diploma',
        key: `dip:${cit.userId}:${d.id}`,
        userId: cit.userId,
        citizenName: citName,
        diplomaId: d.id,
        title: d.courseTitle,
        institution: d.universityName,
        code: d.verificationCode || d.id.slice(-6).toUpperCase(),
        dateMs: d.graduatedAt || 0,
      });
    }
    const seenLegacy = new Set<string>();
    for (const raw of [...(cit.coursesCompleted || []), ...(cit.universityDegree ? [cit.universityDegree] : [])]) {
      const clean = (raw || '').trim();
      const low = clean.toLowerCase();
      if (!clean || dipTitles.has(low) || seenLegacy.has(low)) continue;
      seenLegacy.add(low);
      allAcademicItems.push({
        kind: 'legacy',
        key: `leg:${cit.userId}:${low}`,
        userId: cit.userId,
        citizenName: citName,
        courseTitle: clean,
        title: clean,
        institution: 'Registro Acadêmico Anterior',
        code: 'LEGADO',
        dateMs: cit.updatedAt || cit.createdAt || 0,
      });
    }
  }
  const visibleAcademicItems = allAcademicItems
    .filter((item) => {
      if (!normalizedDeleteSearch) return true;
      return `${item.title} ${item.citizenName} ${item.institution} ${item.code}`
        .toLowerCase()
        .includes(normalizedDeleteSearch);
    })
    .sort((a, b) => b.dateMs - a.dateMs);

  const visibleNotaryDocs = notaryDocs
    .filter((d) => (notaryFilter === 'nascimento' ? d.type === 'nascimento' : true))
    .filter((d) => {
      if (!normalizedDeleteSearch) return true;
      return `${d.title} ${d.parties} ${d.protocol} ${d.authorName}`.toLowerCase().includes(normalizedDeleteSearch);
    })
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const visibleBills = bills
    .filter((b) => {
      if (!normalizedDeleteSearch) return true;
      return `${b.number} ${b.title} ${b.authorName} ${b.summary}`.toLowerCase().includes(normalizedDeleteSearch);
    })
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const visibleDecrees = (world.decrees || [])
    .filter((d) => {
      if (!normalizedDeleteSearch) return true;
      return `${d.number} ${d.title} ${d.authorName} ${d.body}`.toLowerCase().includes(normalizedDeleteSearch);
    })
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const sessionMinutesList = world.sessionMinutes || [];
  const visibleMinutes = (historyFilter === 'todos' || historyFilter === 'atas' ? sessionMinutesList : [])
    .filter((m) => {
      if (!normalizedDeleteSearch) return true;
      return `${m.title} ${m.houseLabel} ${m.presidingName} ${m.scheduledDate}`.toLowerCase().includes(normalizedDeleteSearch);
    })
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const visibleGazetteHistory = gazette
    .filter((g) => {
      if (historyFilter === 'atas') return false;
      if (historyFilter === 'renuncias') return isResignationEntry(g);
      if (historyFilter === 'gazeta') return !isResignationEntry(g);
      return true;
    })
    .filter((g) => {
      if (!normalizedDeleteSearch) return true;
      return `${g.title} ${g.body} ${g.authorName}`.toLowerCase().includes(normalizedDeleteSearch);
    })
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const billStatusLabel = (status: Bill['status']) => {
    switch (status) {
      case 'commons_debate':
        return 'Câmara dos Comuns';
      case 'lords_review':
        return 'Revisão nos Lordes';
      case 'awaiting_royal_assent':
        return 'Aguardando Sanção Real';
      case 'royal_assent_granted':
        return 'Lei Sancionada';
      case 'vetoed_by_crown':
        return 'Vetado pela Coroa';
      case 'rejected':
        return 'Rejeitado';
      default:
        return status;
    }
  };

  return (
    <div className="space-y-6">
      <InstitutionBanner
        src={UK_ASSETS.buckingham}
        alt="Palácio de Buckingham — Administração da Família Real"
        subtitle="Coroa Real · Palácio de Buckingham, Londres"
        title="Painel Soberano da Família Real"
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-[#D4AF37] text-xs font-bold">
              <Calendar className="w-3.5 h-3.5" />
              <span>{formatSeasonalDateString(new Date(), seasonalPreviewMode)}</span>
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleParliament}
              className="px-3.5 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 hover:border-[#D4AF37] text-[#D4AF37] text-xs font-bold transition-colors"
            >
              {world.parliamentDissolved ? 'Convocar Parlamento' : 'Dissolver Parlamento'}
            </button>
          </div>
        }
      />

      {/* Top Admin Section Switcher including 'Configurar Servidor (Firebase)' */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-2xl bg-[var(--card)] border border-[var(--line)]">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAdminTab('panel')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors border ${
              adminTab === 'panel'
                ? 'bg-[#D4AF37] text-[#071124] border-[#E8C966]'
                : 'bg-[var(--paper)] text-slate-400 border-[var(--line)] hover:text-white'
            }`}
          >
            <CrownSvg className="w-4 h-4" />
            <span>Painel da Coroa & Jogadores ({pendingPlayers.length})</span>
          </button>
          {Boolean(me?.isRoyalty) && (
            <button
              type="button"
              onClick={() => setAdminTab('accounts')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors border ${
                adminTab === 'accounts'
                  ? 'bg-[#D4AF37] text-[#071124] border-[#E8C966]'
                  : 'bg-[var(--paper)] text-slate-400 border-[var(--line)] hover:text-white'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Gestão de Contas</span>
            </button>
          )}
          {Boolean(me?.isRoyalty) && (
            <button
              type="button"
              onClick={() => setAdminTab('firebase')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors border ${
                adminTab === 'firebase'
                  ? 'bg-[#D4AF37] text-[#071124] border-[#E8C966]'
                  : 'bg-[var(--paper)] text-slate-400 border-[var(--line)] hover:text-white'
              }`}
            >
              <Database className="w-4 h-4" />
              <span>Configurar Servidor (Firebase)</span>
            </button>
          )}
        </div>

        <div
          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 ${
            firebaseReady
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
              : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
          }`}
        >
          {firebaseReady ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          <span>
            {firebaseReady
              ? `Firestore Tempo Real: ${savedCfg?.projectId || 'Conectado'}`
              : 'Modo Local (Firebase não configurado)'}
          </span>
        </div>
      </div>

      {adminTab === 'accounts' && Boolean(me?.isRoyalty) ? (
        <AccountModerationPanel
          me={me}
          citizens={citizens}
          onSnapshot={onSnapshot}
          onNotify={onNotify}
        />
      ) : adminTab === 'firebase' && Boolean(me?.isRoyalty) ? (
        <form
          onSubmit={handleConnectAndSaveFirebase}
          className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-5 shadow-md"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Server className="w-5 h-5 text-amber-300" />
                <h3 className="font-display text-xl font-bold">
                  Configurar Servidor (Firebase Firestore)
                </h3>
              </div>
              <p className="text-xs text-[var(--ink-soft)] leading-relaxed max-w-2xl">
                Cole abaixo as chaves do <code className="font-mono-num text-amber-200">firebaseConfig</code> do seu projeto Firebase. Assim que salvar, todos os celulares se conectarão em tempo real via SDK Modular CDN v10+ à coleção <code className="font-mono-num text-emerald-300">jogadores</code> e aos dados do jogo político.
              </p>
            </div>
            {firebaseReady && (
              <button
                type="button"
                disabled={fbConnecting}
                onClick={handleDisconnectFirebase}
                className="px-3 py-1.5 rounded-xl border border-rose-400/50 text-rose-300 hover:bg-rose-500/20 text-xs font-bold"
              >
                Desconectar
              </button>
            )}
            <button
              type="button"
              disabled={fbConnecting}
              onClick={() => {
                const def = getDefaultAppletFirebaseConfig();
                setFbApiKey(def.apiKey);
                setFbAuthDomain(def.authDomain);
                setFbProjectId(def.projectId);
                setFbStorageBucket(def.storageBucket);
                setFbMessagingSenderId(def.messagingSenderId);
                setFbAppId(def.appId);
                setFbDatabaseId(def.firestoreDatabaseId || '');
                setFbStatusMsg('Chaves do projeto AI Studio preenchidas. Clique em "Conectar e Salvar" para ativar!');
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-200 hover:bg-amber-400/30 text-xs font-bold"
            >
              Preencher Banco do Projeto
            </button>
          </div>

          {/* Visualizar / Copiar configuração atual */}
          <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-300">
                Configuração Ativa Atual (Visualizar / Copiar)
              </span>
              <button
                type="button"
                onClick={() => {
                  const snippet = JSON.stringify(
                    {
                      apiKey: fbApiKey,
                      authDomain: fbAuthDomain,
                      projectId: fbProjectId,
                      storageBucket: fbStorageBucket,
                      messagingSenderId: fbMessagingSenderId,
                      appId: fbAppId,
                      firestoreDatabaseId: fbDatabaseId || '(default)',
                    },
                    null,
                    2
                  );
                  void navigator.clipboard?.writeText(snippet).then(() => {
                    onNotify('Configuração Firebase copiada!');
                  });
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-600/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold hover:bg-emerald-600/35"
              >
                Copiar Código JSON
              </button>
            </div>
            <pre className="text-[11px] font-mono-num text-[var(--ink-soft)] overflow-x-auto select-all whitespace-pre-wrap break-all">
{JSON.stringify(
  {
    apiKey: fbApiKey,
    authDomain: fbAuthDomain,
    projectId: fbProjectId,
    storageBucket: fbStorageBucket,
    messagingSenderId: fbMessagingSenderId,
    appId: fbAppId,
    firestoreDatabaseId: fbDatabaseId || '(default)',
  },
  null,
  2
)}
            </pre>
          </div>

          {/* Optional Quick-Paste Snippet Box */}
          <label className="block">
            <span className="text-xs font-bold text-amber-200">
              Colar objeto firebaseConfig completo (preenchimento automático opcional)
            </span>
            <textarea
              rows={3}
              value={fbPasteRaw}
              onChange={(e) => handleQuickPasteConfig(e.target.value)}
              placeholder={'Cole aqui o trecho do Console do Firebase (ex: const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", ... })'}
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink)]">apiKey *</span>
              <input
                type="text"
                required
                value={fbApiKey}
                onChange={(e) => setFbApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink)]">authDomain *</span>
              <input
                type="text"
                required
                value={fbAuthDomain}
                onChange={(e) => setFbAuthDomain(e.target.value)}
                placeholder="seu-projeto.firebaseapp.com"
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink)]">projectId *</span>
              <input
                type="text"
                required
                value={fbProjectId}
                onChange={(e) => setFbProjectId(e.target.value)}
                placeholder="seu-projeto-id"
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink)]">storageBucket</span>
              <input
                type="text"
                value={fbStorageBucket}
                onChange={(e) => setFbStorageBucket(e.target.value)}
                placeholder="seu-projeto.firebasestorage.app"
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink)]">messagingSenderId</span>
              <input
                type="text"
                value={fbMessagingSenderId}
                onChange={(e) => setFbMessagingSenderId(e.target.value)}
                placeholder="123456789012"
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink)]">appId *</span>
              <input
                type="text"
                required
                value={fbAppId}
                onChange={(e) => setFbAppId(e.target.value)}
                placeholder="1:123456789012:web:abcdef..."
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-[var(--ink-soft)]">
                firestoreDatabaseId (opcional — deixe em branco para usar o banco padrão &quot;(default)&quot;)
              </span>
              <input
                type="text"
                value={fbDatabaseId}
                onChange={(e) => setFbDatabaseId(e.target.value)}
                placeholder="(default)"
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
              />
            </label>
          </div>

          {fbStatusMsg && (
            <div
              className={`p-3.5 rounded-xl text-xs font-medium border ${
                firebaseReady
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
              }`}
            >
              {fbStatusMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-[11px] text-[var(--ink-soft)]">
              Coleções sincronizadas: <strong>jogadores</strong>, <strong>partidos</strong>, <strong>candidatos</strong>, <strong>votos</strong>, <strong>eleicoes</strong>, <strong>leis</strong>, <strong>noticias</strong>, <strong>cargos</strong> e <strong>mundo_estado</strong>.
            </div>
            <button
              type="submit"
              disabled={fbConnecting}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-60"
            >
              {fbConnecting ? 'Conectando ao Firestore...' : 'Conectar e Salvar'}
            </button>
          </div>
        </form>
      ) : (
        <>
          {recoveryCode && (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-100">
              <strong>Código Real de Acesso:</strong>{' '}
              <code className="font-mono-num px-2 py-0.5 rounded bg-amber-400/25 text-amber-200 font-bold select-all">
                {recoveryCode}
              </code>{' '}
              (Guarde este código para acessar a conta da Família Real em outro dispositivo.)
            </div>
          )}

          {/* Multiplayer Institution Rules & Current Seat Occupancy */}
          <div className="p-4 rounded-2xl bg-blue-500/15 border border-blue-400/35 text-xs space-y-2">
            <div className="font-bold text-sky-200">
              Regras Multijogador do Reino Unido (Administração Balanceada)
            </div>
            <p className="text-[var(--ink-soft)] leading-relaxed">
              Neste simulador multijogador, cada instituição depende dos jogadores: os eleitores elegem os <strong>{COMMONS_SEATS_CAPACITY} Deputados da Câmara dos Comuns</strong>, os <strong>{LORDS_SEATS_CAPACITY} Pares da Casa dos Lordes</strong> e os Parlamentos Regionais; a maioria parlamentar indica o Primeiro-Ministro, que nomeia os Ministros e indica Juízes para Sabatina nos Lordes; o Comitê Monetário define a taxa de juros. A Coroa conduz o calendário, honrarias, dissolução/convocação, moderação e a <strong>Sanção Real final</strong>.
            </p>
            <div className="flex flex-wrap gap-3 pt-1 font-mono-num">
              <span>Comuns: <strong>{world.commonsSeats?.length || 0}/{COMMONS_SEATS_CAPACITY}</strong></span>
              <span>·</span>
              <span>Lordes: <strong>{world.lordsSeats?.length || 0}/{LORDS_SEATS_CAPACITY}</strong></span>
              <span>·</span>
              <span>Primeiro-Ministro: <strong>{world.pmName || 'Aguardando Eleição'}</strong></span>
              <span>·</span>
              <span>Suprema Corte: <strong>{world.supremeCourt?.length || 0}/5</strong></span>
            </div>
          </div>

          {/* Registro Manual de Candidatura (Silencioso — exclusivo do Painel da Coroa) */}
          {(() => {
            const openElections = (snapshot?.elections || []).filter((el) => el.status !== 'finished');
            const targetEl =
              openElections.find((el) => el.id === addCandElecId) || openElections[0];
            const houses = targetEl ? getElectionContestedHouseIds(targetEl) : [];
            const chosenHouse =
              addCandHouseId && houses.includes(addCandHouseId)
                ? addCandHouseId
                : houses.includes('lords')
                  ? 'lords'
                  : houses[0];
            const selectableCitizens = citizens
              .filter((c) => !c.isRoyalty)
              .sort((a, b) => (a.politicalName || '').localeCompare(b.politicalName || '', 'pt-BR'));
            const selectedCit = selectableCitizens.find((c) => c.userId === addCandUserId);
            const needsNobilityWarn =
              Boolean(selectedCit) &&
              chosenHouse === 'lords' &&
              !hasValidNobilityTitle(selectedCit?.royalTitle);
            const needsPartyWarn =
              Boolean(selectedCit) && isUnaffiliatedParty(selectedCit?.party);

            async function handleManualRegisterCandidate(e: React.FormEvent) {
              e.preventDefault();
              setAddCandFeedback(null);
              if (!targetEl) {
                setAddCandFeedback({ type: 'err', text: 'Não há pleito aberto no momento.' });
                return;
              }
              if (!addCandUserId || !chosenHouse) {
                setAddCandFeedback({ type: 'err', text: 'Selecione o cidadão e a Casa desejada.' });
                return;
              }
              setBusy(true);
              try {
                const next = await adminRegisterElectionCandidate(
                  targetEl.id,
                  addCandUserId,
                  chosenHouse,
                  sessionToken,
                  addCandManifesto,
                  addCandStatus
                );
                onSnapshot(next);
                const addedName = selectedCit?.politicalName || 'Cidadão';
                setAddCandUserId('');
                setAddCandManifesto('');
                setAddCandFeedback({
                  type: 'ok',
                  text: `${addedName} adicionado(a) em ${getContestedHouseLabel(chosenHouse)} sem gerar notificação.`,
                });
              } catch (err) {
                setAddCandFeedback({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Erro ao adicionar candidato.',
                });
              } finally {
                setBusy(false);
              }
            }

            return (
              <div className="bg-[var(--card)] border border-[#d4af37]/35 rounded-2xl p-5 space-y-3 shadow-xs">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#f5d77a]">
                    Adicionar Candidato Manualmente
                  </h3>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Inclusão direta e silenciosa no registro do pleito (exclusiva deste painel — não aparece na Comissão Eleitoral e não publica aviso no Diário).
                  </p>
                </div>

                {openElections.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">
                    Não há eleições em aberto no momento.
                  </p>
                ) : (
                  <form onSubmit={handleManualRegisterCandidate} className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[var(--ink-soft)]">
                          Eleição
                        </span>
                        <select
                          value={targetEl?.id || ''}
                          onChange={(e) => {
                            setAddCandElecId(e.target.value);
                            setAddCandHouseId('');
                            setAddCandFeedback(null);
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        >
                          {openElections.map((el) => (
                            <option key={el.id} value={el.id}>
                              {sanitizeElectionTitlePt(el.title)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[var(--ink-soft)]">
                          Casa / Câmara
                        </span>
                        <select
                          value={chosenHouse || ''}
                          onChange={(e) => {
                            setAddCandHouseId(e.target.value as ElectionContestedHouseId);
                            setAddCandFeedback(null);
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        >
                          {houses.map((h) => (
                            <option key={h} value={h}>
                              {getContestedHouseLabel(h)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[var(--ink-soft)]">
                          Cidadão
                        </span>
                        <select
                          required
                          value={addCandUserId}
                          onChange={(e) => {
                            setAddCandUserId(e.target.value);
                            setAddCandFeedback(null);
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        >
                          <option value="">Selecione um cidadão...</option>
                          {selectableCitizens.map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName} ({isUnaffiliatedParty(c.party) ? 'Sem Partido' : c.party})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-[var(--ink-soft)]">
                          Situação inicial
                        </span>
                        <select
                          value={addCandStatus}
                          onChange={(e) =>
                            setAddCandStatus(e.target.value as 'pending' | 'approved')
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                        >
                          <option value="pending">Inscrito / Aguardando julgamento</option>
                          <option value="approved">Já Deferida</option>
                        </select>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={addCandManifesto}
                      onChange={(e) => setAddCandManifesto(e.target.value)}
                      placeholder="Manifesto / observação (opcional)"
                      className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
                    />
                    {(needsNobilityWarn || needsPartyWarn) && (
                      <div className="p-2.5 rounded-xl bg-amber-950/45 border border-amber-500/40 text-[11px] text-amber-200 leading-snug">
                        {needsNobilityWarn && (
                          <div>
                            Aviso: este cidadão ainda não possui Título de Nobreza/Pariato registrado.
                          </div>
                        )}
                        {needsPartyWarn && (
                          <div>
                            Aviso: este cidadão está sem partido (a filiação partidária pode ser exigida para o cômputo da urna).
                          </div>
                        )}
                      </div>
                    )}
                    {addCandFeedback && (
                      <div
                        className={`p-2.5 rounded-xl text-[11px] font-semibold ${
                          addCandFeedback.type === 'ok'
                            ? 'bg-emerald-950/50 border border-emerald-500/40 text-emerald-200'
                            : 'bg-rose-950/50 border border-rose-500/40 text-rose-200'
                        }`}
                      >
                        {addCandFeedback.text}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={busy || !addCandUserId}
                      className="px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e8c966] text-[#071124] font-extrabold disabled:opacity-50"
                    >
                      Registrar no Pleito
                    </button>
                  </form>
                )}
              </div>
            );
          })()}

          {world.pmNomination && world.pmNomination.status === 'awaiting_invite' && (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100">
              <div>
                <strong>Indicação Parlamentar Aguardando Convite Real:</strong>{' '}
                {world.pmNomination.nome} ({getPartyCodeOrLabel(world.pmNomination.party)}) — {world.pmNomination.reason}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const next = await crownInvitePrimeMinister(world.pmNomination?.userId, sessionToken);
                    onSnapshot(next);
                    onNotify('Convite Real enviado ao líder parlamentar!');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Erro ao enviar Convite Real.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold whitespace-nowrap"
              >
                Enviar Convite Real para PM
              </button>
            </div>
          )}

          {world.pmNomination && world.pmNomination.status === 'invited' && (
            <div className="p-4 rounded-2xl bg-sky-500/15 border border-sky-400/50 flex flex-wrap items-center justify-between gap-3 text-xs text-sky-100">
              <div>
                <strong>Convite Real Enviado ao Líder:</strong>{' '}
                {world.pmNomination.nome} ({getPartyCodeOrLabel(world.pmNomination.party)}) — aguardando aceite ou recusa na tela do jogador.
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const next = await crownInvitePrimeMinister(world.pmNomination?.userId, sessionToken);
                    onSnapshot(next);
                    onNotify('Convite Real reenviado diretamente para a tela do líder parlamentar!');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Erro ao reenviar Convite Real.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold whitespace-nowrap"
              >
                Reenviar Convite Real
              </button>
            </div>
          )}

          {world.pmNomination && world.pmNomination.status === 'declined' && (
            <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-400/50 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-100">
              <div>
                <strong>Convite Real Recusado:</strong>{' '}
                {world.pmNomination.nome} ({getPartyCodeOrLabel(world.pmNomination.party)}) recusou o convite para formar governo
                {world.pmNomination.declinedReason ? ` ("${world.pmNomination.declinedReason}")` : ''}. Convide outro(a) líder parlamentar em <strong>Poderes → Coroa Real</strong>.
              </div>
            </div>
          )}

          {awaitingAssent.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-xs">
              <strong>Atenção, Majestade:</strong> Há {awaitingAssent.length} projeto(s) aprovados por Comuns e Lordes aguardando sua <strong>Sanção Real</strong> na aba <strong>Poderes → Coroa Real</strong>.
            </div>
          )}

          {/* Player Registration Approvals (Real-Time Firestore `jogadores` list) */}
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold">
                  Aceitar Contas de Jogadores ({pendingPlayers.length} pendente{pendingPlayers.length === 1 ? '' : 's'})
                </h3>
                <p className="text-xs text-[var(--ink-soft)]">
                  Novos jogadores cadastrados em qualquer celular aparecem aqui em tempo real com situação pendente até você clicar em Aceitar ou Recusar.
                </p>
              </div>
              {firebaseReady && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 text-[10px] font-bold">
                  Firestore Tempo Real Ativo
                </span>
              )}
            </div>
            {pendingPlayers.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">Nenhuma solicitação aguardando aprovação no momento.</p>
            ) : (
              <div className="space-y-2">
                {pendingPlayers.map((p) => (
                  <div
                    key={p.userId}
                    className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CitizenAvatar
                        avatarUrl={p.avatarUrl}
                        avatar={p.avatar}
                        name={p.politicalName}
                        partyColor={getParty(p.party).color}
                        sizeClass="w-9 h-9"
                        textClass="text-sm"
                        roundedClass="rounded-xl"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">
                          {p.politicalName} ({getPartyCodeOrLabel(p.party)})
                        </div>
                        <div className="text-xs text-[var(--ink-soft)] truncate">
                          {UK_NATIONS.find((n) => n.id === p.nation)?.name} · {p.constituency}
                          {p.email ? ` · ${p.email}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApproveCitizen(p.userId, 'approved')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        Aprovar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApproveCitizen(p.userId, 'rejected')}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                      >
                        Recusar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assinatura Real de Documentos do Cartório & Saneamento de Perfis */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ScrollText className="w-5 h-5 text-amber-300" />
                  <div>
                    <h3 className="font-display text-lg font-bold">
                      Assinatura Real do Cartório ({pendingRoyalDocs.length} pendente{pendingRoyalDocs.length === 1 ? '' : 's'})
                    </h3>
                    <p className="text-xs text-[var(--ink-soft)]">
                      Documentos emitidos pelo Cartório Real aguardando sua assinatura digital e Selo Real ({signedRoyalDocsCount} já assinados).
                    </p>
                  </div>
                </div>
                {pendingRoyalDocs.length > 1 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRoyalSignDoc('__ALL__')}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    <span>Assinar Todos ({pendingRoyalDocs.length})</span>
                  </button>
                )}
              </div>

              {pendingRoyalDocs.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">
                  Nenhum documento do Cartório Real aguardando Assinatura Real neste momento.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto">
                  {pendingRoyalDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3.5 rounded-xl bg-[var(--paper)] border border-amber-400/35 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono-num font-bold uppercase text-amber-300">
                            {doc.type === 'passaporte'
                              ? getPassportNumber(doc, me, notaryDocs)
                              : doc.crownNumber || doc.protocol}{' '}
                            · {doc.type.toUpperCase()}
                          </div>
                          <div className="font-bold text-white truncate">{doc.title}</div>
                          <div className="text-[11px] text-[var(--ink-soft)] truncate">
                            Partes: {doc.parties} · Protocolado por {doc.authorName}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRoyalSignDoc(doc.id)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>
                          {signingDocId === doc.id
                            ? doc.type === 'passaporte'
                              ? 'Chancelando Passaporte...'
                              : 'Assinando...'
                            : doc.type === 'passaporte'
                            ? 'Assinar e Chancelar Passaporte'
                            : 'Assinar & Aplicar Selo Real'}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-[var(--card)] border border-rose-400/30 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2 text-rose-200">
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <h3 className="font-display text-lg font-bold">
                  Limpeza de Documentos Automáticos
                </h3>
              </div>
              <p className="text-xs text-[var(--ink-soft)] leading-relaxed">
                Remove todos os documentos e números de registro antigos gerados automaticamente nos perfis existentes sem passar pelo Cartório Real. Os perfis, saldos e cargos na coleção <code className="font-mono-num text-amber-200">jogadores</code> serão mantidos intactos.
              </p>

              {!confirmPurgeAutoDocs ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmPurgeAutoDocs(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-rose-600/25 hover:bg-rose-600/35 border border-rose-400/50 text-rose-100 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Apagar Documentos Automáticos dos Perfis</span>
                </button>
              ) : (
                <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-400/50 space-y-2.5 text-xs">
                  <div className="font-bold text-rose-200">
                    Confirmar limpeza nos perfis existentes?
                  </div>
                  <p className="text-[11px] text-rose-100/90">
                    Documentos formalmente emitidos pelo Cartório Real não serão apagados; apenas registros sintéticos e identidades não emitidas pelo Cartório serão removidos.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handlePurgeLegacyAutoDocs}
                      className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
                    >
                      Confirmar Limpeza
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmPurgeAutoDocs(false)}
                      className="px-3.5 py-2 rounded-xl border border-[var(--line)] text-white font-semibold"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

      {/* Pending Companies & Economic Config */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-lg font-bold">
            Alvarás de Empresas Pendentes ({pendingCompanies.length})
          </h3>
          {pendingCompanies.length === 0 ? (
            <p className="text-xs text-[var(--ink-soft)]">Nenhuma empresa pendente de autorização.</p>
          ) : (
            <div className="space-y-2">
              {pendingCompanies.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-sm">{c.name}</div>
                    <div className="text-[var(--ink-soft)]">Dono: {c.ownerName} · Setor: {getSectorLabel(c.sector)}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAuthorizeCompany(c.id, 'approve')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Autorizar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAuthorizeCompany(c.id, 'reject')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Recusar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-lg font-bold">Taxa de Abertura de Empresa</h3>
          <p className="text-xs text-[var(--ink-soft)]">
            Valor em Libras (£) cobrado para fundar empresas, jornais e corretoras.
          </p>
          <div className="flex gap-2">
            <input
              type="number"
              min={50}
              max={10000}
              value={feeInput}
              onChange={(e) => setFeeInput(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveEconomyParams}
              className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
            >
              Salvar (£)
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Crown Speech & Monarch Title */}
        <form onSubmit={handleSaveCrownSettings} className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <CrownSvg className="w-5 h-5" />
            <h3 className="font-display text-lg font-bold">Casa Real & Discurso do Trono</h3>
          </div>
          <label className="block">
            <span className="text-xs text-[var(--ink-soft)]">Título do Monarca / Casa Real</span>
            <input
              type="text"
              maxLength={120}
              value={monarchName}
              onChange={(e) => setMonarchName(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[var(--ink-soft)]">Discurso do Trono</span>
            <textarea
              rows={3}
              maxLength={800}
              value={crownSpeech}
              onChange={(e) => setCrownSpeech(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2.5 rounded-xl bg-[#012169] text-white text-xs font-bold"
          >
            Salvar & Proclamar na Gazeta Real
          </button>
        </form>

        {/* Peerages & Privy Purse Grants */}
        <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 shadow-xs">
          <h3 className="font-display text-lg font-bold">Títulos de Nobreza & Bolsa Real</h3>
          <select
            value={targetCitizenUid}
            onChange={(e) => setTargetCitizenUid(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
          >
            {citizens.map((c) => (
              <option key={c.userId} value={c.userId}>
                {c.politicalName} ({getPartyCodeOrLabel(c.party)})
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={selectedRoyalTitle}
              onChange={(e) => setSelectedRoyalTitle(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
            >
              {ROYAL_TITLES.map((t) => (
                <option key={t || 'none'} value={t}>
                  {t || 'Remover título de nobreza'}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={handleGrantTitle}
              className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold whitespace-nowrap"
            >
              Conceder Título
            </button>
          </div>
          {(() => {
            const selectedCit = citizens.find((c) => c.userId === targetCitizenUid);
            const hasAnyTitle = Boolean(
              selectedCit && (selectedCit.royalTitle || selectedCit.royalHouseRole || selectedCit.isRoyalMember)
            );
            if (!selectedCit || !hasAnyTitle) return null;
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-400/35 text-[11px]">
                <span className="text-rose-100 truncate">
                  Título atual: <strong>{[selectedCit.royalTitle, selectedCit.royalHouseRole].filter(Boolean).join(' · ') || 'Membro da Casa Real'}</strong>
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRevokeAllTitles}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold whitespace-nowrap transition-colors"
                >
                  Revogar Título
                </button>
              </div>
            );
          })()}

          <div className="pt-2 border-t border-[var(--line)] space-y-2">
            <div className="text-xs font-bold">Incluir na Família Real (Príncipes, Filhos & Casa Real)</div>
            <div className="flex flex-wrap gap-2">
              <select
                value={selectedHouseRole}
                onChange={(e) => setSelectedHouseRole(e.target.value)}
                className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
              >
                {ROYAL_HOUSE_ROLES.filter(Boolean).map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAssignRoyalHouse(true)}
                className="px-3 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold whitespace-nowrap"
              >
                Nomear na Casa Real
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAssignRoyalHouse(false)}
                className="px-3 py-2 rounded-xl border border-[var(--line)] text-xs font-semibold whitespace-nowrap"
              >
                Remover
              </button>
            </div>
          </div>

          <div className="flex gap-2 pt-2 border-t border-[var(--line)]">
            <input
              type="number"
              min={1}
              value={grantAmount}
              onChange={(e) => setGrantAmount(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs font-mono-num"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleRoyalGrantMoney}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold whitespace-nowrap"
            >
              Conceder £
            </button>
          </div>
        </div>
      </div>

      {/* Duração dos Mandatos & Pessoas Fictícias do Cartório */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSaveMandateDurations}
          className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 shadow-xs text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#D4AF37]" />
              <h3 className="font-display text-lg font-bold">Duração dos Mandatos (Dias)</h3>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                isElectoralCommissionVacant(world)
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#D4AF37]'
                  : 'bg-[#182C61]/85 border-white/15 text-slate-300'
              }`}
            >
              {isElectoralCommissionVacant(world)
                ? 'Fallback Admin Ativo (Comissão Vaga)'
                : 'Controlado pela Comissão Eleitoral'}
            </span>
          </div>
          <p className="text-[11px] text-[var(--ink-soft)] leading-relaxed">
            {isElectoralCommissionVacant(world)
              ? 'Como a Comissão Eleitoral não possui membros ativos, o Administrador pode configurar os prazos abaixo. Assim que houver membros na Comissão, a edição passará exclusivamente para ela.'
              : 'A Comissão Eleitoral está ativa e detém exclusividade para alterar os prazos abaixo na aba Poderes → Justiça & Órgãos.'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(Object.keys(MANDATE_CATEGORY_LABELS) as Array<keyof MandateDurationsConfig>).map((catKey) => (
              <label key={catKey} className="block p-2.5 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
                <span className="text-[10px] text-[var(--ink-soft)] block mb-1">
                  {MANDATE_CATEGORY_LABELS[catKey]}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    disabled={!isElectoralCommissionVacant(world) || busy}
                    value={mandateDraft[catKey]}
                    onChange={(e) => setMandateDraft((prev) => ({ ...prev, [catKey]: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] font-mono-num font-bold disabled:opacity-60"
                  />
                  <span className="text-[11px] text-slate-400 shrink-0">dias</span>
                </div>
              </label>
            ))}
          </div>
          {isElectoralCommissionVacant(world) && (
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] font-bold disabled:opacity-50"
            >
              Salvar Duração dos Mandatos
            </button>
          )}
        </form>

        <div className="lg:col-span-6 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 shadow-xs text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#D4AF37]" />
              <h3 className="font-display text-lg font-bold">
                Pessoas Fictícias / Parentes de Registro ({(world.fictionalPeople || []).length})
              </h3>
            </div>
          </div>
          <p className="text-[11px] text-[var(--ink-soft)] leading-relaxed">
            Cadastre pessoas fictícias ou parentes para serem selecionados como pai, mãe ou filho(a) em Certidões de Nascimento e Filiações do Cartório Civil.
          </p>
          <form onSubmit={handleCreateFictionalPerson} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={ficName}
              onChange={(e) => setFicName(e.target.value)}
              placeholder="Nome completo..."
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] sm:col-span-2"
            />
            <select
              value={ficGender}
              onChange={(e) => setFicGender(e.target.value as GenderType)}
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)]"
            >
              {GENDER_OPTIONS.map((gOpt) => (
                <option key={gOpt.value} value={gOpt.value}>
                  {gOpt.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={ficSurname}
              onChange={(e) => setFicSurname(e.target.value)}
              placeholder="Sobrenome de família (opcional)"
              className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] sm:col-span-2"
            />
            <button
              type="submit"
              disabled={busy || !ficName.trim()}
              className="px-3.5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] font-bold disabled:opacity-50"
            >
              Cadastrar
            </button>
          </form>

          {(world.fictionalPeople || []).length === 0 ? (
            <p className="text-[11px] text-[var(--ink-soft)]">Nenhuma pessoa fictícia cadastrada ainda.</p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {(world.fictionalPeople || []).map((fp) => (
                <div
                  key={fp.id}
                  className="p-2.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      {fp.name}
                      {fp.familySurname ? ` ${fp.familySurname}` : ''}
                    </div>
                    <div className="text-[10px] text-[var(--ink-soft)]">
                      {getGenderLabel(fp.gender)} · Registro de Cartório
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteFictionalPerson(fp.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 hover:border-rose-400/60 text-rose-300 text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Excluir</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Central de Gerenciamento & Exclusão Exclusiva da Administradora */}
      <div className="bg-[var(--card)] border border-[#D4AF37]/35 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-[#D4AF37] flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              <span>Central de Exclusão & Limpeza (Administradora)</span>
            </h3>
            <p className="text-xs text-[var(--ink-soft)] leading-relaxed max-w-2xl">
              Gerencie e apague definitivamente registros do Firebase em um único lugar privado: Certidões de Nascimento e documentos do Cartório, Leis/Projetos/Decretos e Históricos do jogo (renúncias, atas e eventos da Gazeta).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            {
              id: 'certidoes' as const,
              label: `Certidões & Cartório (${notaryDocs.filter((d) => d.type === 'nascimento').length}/${notaryDocs.length})`,
              icon: FileCheck2,
            },
            {
              id: 'diplomas' as const,
              label: `Certificados & Diplomas (${allAcademicItems.length})`,
              icon: GraduationCap,
            },
            {
              id: 'leis' as const,
              label: `Leis, Projetos & Decretos (${bills.length + (world.decrees || []).length})`,
              icon: ScrollText,
            },
            {
              id: 'historicos' as const,
              label: `Históricos do Jogo (${gazette.length + sessionMinutesList.length})`,
              icon: Clock,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = deleteCenterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setDeleteCenterTab(tab.id);
                  setConfirmDeleteKey(null);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                  active
                    ? 'bg-[#D4AF37] text-[#071124] border-[#E8C966]'
                    : 'bg-[#182C61]/85 text-slate-300 border-[#D4AF37]/25 hover:border-[#D4AF37]/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={deleteSearch}
            onChange={(e) => setDeleteSearch(e.target.value)}
            placeholder="Filtrar por título, protocolo, número, autor..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs text-white placeholder:text-slate-500"
          />
        </div>

        {deleteCenterTab === 'certidoes' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setNotaryFilter('nascimento')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  notaryFilter === 'nascimento'
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#D4AF37]'
                    : 'bg-[var(--paper)] border-[var(--line)] text-slate-400'
                }`}
              >
                Certidões de Nascimento ({notaryDocs.filter((d) => d.type === 'nascimento').length})
              </button>
              <button
                type="button"
                onClick={() => setNotaryFilter('todos')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  notaryFilter === 'todos'
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#D4AF37]'
                    : 'bg-[var(--paper)] border-[var(--line)] text-slate-400'
                }`}
              >
                Todos do Cartório ({notaryDocs.length})
              </button>
            </div>

            {visibleNotaryDocs.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)] py-3">Nenhum registro do Cartório encontrado para este filtro.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {visibleNotaryDocs.map((docItem) => {
                  const key = `notary:${docItem.id}`;
                  const isConfirming = confirmDeleteKey === key;
                  return (
                    <div
                      key={docItem.id}
                      className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white truncate">
                          {docItem.title}
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)] truncate">
                          {docItem.type === 'nascimento' ? 'Certidão de Nascimento' : `Tipo: ${docItem.type}`} · Prot. {docItem.protocol} · {docItem.parties || docItem.authorName}
                        </div>
                      </div>
                      {isConfirming ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdminDeleteItem('notary', docItem.id, 'Registro do Cartório')}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                          >
                            Confirmar Exclusão
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-slate-300 text-[11px] font-semibold"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteKey(key)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-rose-400/40 hover:bg-rose-500/20 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Apagar</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {deleteCenterTab === 'leis' && (
          <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                Leis & Projetos de Lei ({visibleBills.length})
              </div>
              {visibleBills.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhuma lei ou projeto encontrado.</p>
              ) : (
                visibleBills.map((bill) => {
                  const key = `bill:${bill.id}`;
                  const isConfirming = confirmDeleteKey === key;
                  return (
                    <div
                      key={bill.id}
                      className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white truncate">
                          {bill.number} — {bill.title}
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)] truncate">
                          {billStatusLabel(bill.status)} · Autor: {bill.authorName}
                        </div>
                      </div>
                      {isConfirming ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdminDeleteItem('bill', bill.id, `Lei/Projeto ${bill.number}`)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                          >
                            Confirmar Exclusão
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-slate-300 text-[11px] font-semibold"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteKey(key)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-rose-400/40 hover:bg-rose-500/20 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Apagar</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-[var(--line)]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                Decretos Executivos & Reais ({visibleDecrees.length})
              </div>
              {visibleDecrees.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">Nenhum decreto encontrado.</p>
              ) : (
                visibleDecrees.map((dec) => {
                  const key = `decree:${dec.id}`;
                  const isConfirming = confirmDeleteKey === key;
                  return (
                    <div
                      key={dec.id}
                      className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white truncate">
                          {dec.number} — {dec.title}
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)] truncate">
                          {dec.isRoyalDecree ? 'Decreto Real' : 'Decreto Executivo'} · {dec.authorName}
                        </div>
                      </div>
                      {isConfirming ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdminDeleteItem('decree', dec.id, `Decreto ${dec.number}`)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                          >
                            Confirmar Exclusão
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-slate-300 text-[11px] font-semibold"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteKey(key)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-rose-400/40 hover:bg-rose-500/20 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Apagar</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {deleteCenterTab === 'historicos' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'todos' as const, label: `Todos (${gazette.length + sessionMinutesList.length})` },
                { id: 'renuncias' as const, label: `Renúncias (${gazette.filter(isResignationEntry).length})` },
                { id: 'atas' as const, label: `Atas Legislativas (${sessionMinutesList.length})` },
                { id: 'gazeta' as const, label: `Gazeta / Eventos (${gazette.filter((g) => !isResignationEntry(g)).length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHistoryFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    historyFilter === f.id
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#D4AF37]'
                      : 'bg-[var(--paper)] border-[var(--line)] text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                type="button"
                disabled={busy}
                onClick={handlePurgeTestBarRecords}
                className="ml-auto px-3 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-bold transition-colors disabled:opacity-50"
              >
                Limpar Testes da Ordem (Preservar Advogados)
              </button>
            </div>

            {visibleMinutes.length === 0 && visibleGazetteHistory.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)] py-3">Nenhum registro histórico encontrado para este filtro.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {visibleMinutes.map((min) => {
                  const key = `minute:${min.id}`;
                  const isConfirming = confirmDeleteKey === key;
                  return (
                    <div
                      key={min.id}
                      className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white truncate">
                          Ata: {min.title}
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)] truncate">
                          {min.houseLabel} · {min.scheduledDate} {min.scheduledTime} · Pres.: {min.presidingName}
                        </div>
                      </div>
                      {isConfirming ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdminDeleteItem('minute', min.id, 'Ata Legislativa')}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                          >
                            Confirmar Exclusão
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-slate-300 text-[11px] font-semibold"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteKey(key)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-rose-400/40 hover:bg-rose-500/20 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Apagar</span>
                        </button>
                      )}
                    </div>
                  );
                })}

                {visibleGazetteHistory.map((entry) => {
                  const key = `gazette:${entry.id}`;
                  const isConfirming = confirmDeleteKey === key;
                  const isResig = isResignationEntry(entry);
                  return (
                    <div
                      key={entry.id}
                      className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white truncate">
                          {entry.title}
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)] truncate">
                          {isResig ? 'Registro de Renúncia' : 'Gazeta / Evento'} · Autor: {entry.authorName}
                        </div>
                      </div>
                      {isConfirming ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdminDeleteItem('gazette', entry.id, isResig ? 'Registro de Renúncia' : 'Publicação da Gazeta')}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                          >
                            Confirmar Exclusão
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-slate-300 text-[11px] font-semibold"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteKey(key)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-rose-400/40 hover:bg-rose-500/20 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Apagar</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {deleteCenterTab === 'diplomas' && (
          <div className="space-y-2.5">
            {visibleAcademicItems.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)] py-3">
                Nenhum certificado acadêmico ou diploma encontrado para este filtro.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {visibleAcademicItems.map((item) => {
                  const isConfirming = confirmDeleteKey === item.key;
                  return (
                    <div
                      key={item.key}
                      className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)] truncate">
                          Titular: <strong className="text-amber-200">{item.citizenName}</strong> · {item.institution} · Cód. {item.code}
                        </div>
                      </div>
                      {isConfirming ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              item.kind === 'diploma'
                                ? handleAdminDeleteDiplomaItem('diploma', item.userId, item.diplomaId, `Diploma "${item.title}"`)
                                : handleAdminDeleteDiplomaItem('legacy', item.userId, item.courseTitle, `Certificado "${item.title}"`)
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                          >
                            Confirmar Exclusão
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-slate-300 text-[11px] font-semibold"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteKey(item.key)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-rose-400/40 hover:bg-rose-500/20 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Apagar</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Citizens Moderation */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4 shadow-xs">
        <h3 className="font-display text-lg font-bold">Cidadãos do Reino Unido ({citizens.length})</h3>
        <div className="divide-y divide-[var(--line)]">
          {citizens.map((c) => (
            <div key={c.userId} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <CitizenAvatar
                  avatarUrl={c.avatarUrl}
                  avatar={c.avatar}
                  name={c.politicalName}
                  partyColor={getParty(c.party).color}
                  sizeClass="w-10 h-10"
                  textClass="text-lg"
                  roundedClass="rounded-xl"
                />
                <div className="min-w-0">
                  <div className="font-bold flex flex-wrap items-center gap-2">
                    <span>
                      {c.politicalName} ({getPartyCodeOrLabel(c.party)}) {c.isRoyalty ? '· Monarca Admin' : c.isRoyalMember ? '· Casa Real' : ''}
                    </span>
                    {!c.isRoyalty && (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          c.approvalStatus === 'approved'
                            ? 'bg-emerald-600 text-white'
                            : c.approvalStatus === 'pending'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-rose-600 text-white'
                        }`}
                      >
                        {c.approvalStatus === 'approved'
                          ? 'Aceito'
                          : c.approvalStatus === 'pending'
                          ? 'Pendente'
                          : 'Recusado'}
                      </span>
                    )}
                  </div>
                  <div className="text-[var(--ink-soft)] truncate">
                    {UK_NATIONS.find((n) => n.id === c.nation)?.name} · {c.royalTitle || c.royalHouseRole || c.roleBadge || 'Cidadão'}
                  </div>
                </div>
              </div>
              {c.userId !== me.userId && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleVerified(c)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ${
                      c.verified
                        ? 'bg-sky-500 text-slate-950'
                        : 'border border-sky-400/50 text-sky-300 hover:bg-sky-500/20'
                    }`}
                  >
                    <BadgeCheck className="w-3.5 h-3.5" />
                    <span>{c.verified ? 'Verificado' : 'Verificar'}</span>
                  </button>
                  {c.approvalStatus !== 'approved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleApproveCitizen(c.userId, 'approved')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      Aceitar
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleSuspend(c)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      c.suspended
                        ? 'bg-emerald-600 text-white'
                        : 'border border-rose-400/50 text-rose-300 hover:bg-rose-500/20'
                    }`}
                  >
                    {c.suspended ? 'Reativar' : 'Suspender'}
                  </button>
                </div>
              )}
              {c.userId === me.userId && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleVerified(c)}
                  className="px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1"
                >
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span>{c.verified ? 'Selo Ativo' : 'Ativar Selo'}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
