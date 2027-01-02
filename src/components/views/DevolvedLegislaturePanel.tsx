import React, { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  Gavel,
  Landmark,
  MessageSquareWarning,
  Radio,
  ScrollText,
  ShieldAlert,
  Users,
  Vote,
  XCircle,
} from 'lucide-react';
import {
  DEVOLVED_SEATS_CAPACITY,
  REGIONAL_BILL_CATEGORIES,
  REGIONAL_MINISTRIES,
  getNation,
  getPartyCodeOrLabel,
  type DevolvedNationId,
  type NationId,
  type RegionalMinistryId,
} from '../../data/ukData';
import type {
  Bill,
  Citizen,
  DevolvedNationState,
  GameSnapshot,
  InternalElection,
  LegalArticle,
  LegislativeHouseId,
  WorldState,
} from '../../types/game';
import {
  addBillAmendment,
  claimRegionalViceSpeaker,
  createRegionalCommittee,
  joinOrReportRegionalCommittee,
  proposeBill,
  proposeRegionalNoConfidence,
  regionalSpeakerElectionAction,
  respondRegionalSummon,
  summonRegionalSecretary,
  updateBillStatus,
  voteBillAmendment,
  voteRegionalNoConfidence,
} from '../../services/worldService';
import { formatLegalDocumentText } from '../../utils/legalDocument';
import { AttachmentBadges, AttachmentPicker } from '../AttachmentControls';
import { HemicycleBar } from '../HemicycleBar';
import { InstitutionInternalElectionBanner } from '../InternalElectionPanel';
import { LiveSessionPanel } from '../LiveSessionPanel';
import { LegalDocumentEditor, LegalDocumentView } from '../LegalDocumentEditor';
import { InstitutionBanner } from '../UkSymbols';

interface DevolvedLegislaturePanelProps {
  nationId: DevolvedNationId;
  world: WorldState;
  me: Citizen;
  citizens?: Citizen[];
  bills: Bill[];
  internalElections?: InternalElection[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onVoteBill: (bill: Bill, choice: 'aye' | 'no' | 'abstain') => Promise<void>;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
  renderSessionPanel: (
    house: LegislativeHouseId,
    houseLabel: string,
    houseBills: Bill[],
    canPreside: boolean,
    canAttend: boolean
  ) => React.ReactNode;
}

const STATUS_LABELS: Record<Bill['status'], { label: string; cls: string }> = {
  commons_debate: { label: 'Em Plenário Regional', cls: 'bg-amber-400 text-slate-950' },
  lords_review: { label: 'Em Revisão', cls: 'bg-indigo-600 text-white' },
  awaiting_royal_assent: { label: 'Aguardando Sanção Regional', cls: 'bg-sky-600 text-white' },
  royal_assent_granted: { label: 'Lei Sancionada', cls: 'bg-emerald-600 text-white' },
  vetoed_by_crown: { label: 'Vetada pelo Executivo', cls: 'bg-rose-600 text-white' },
  rejected: { label: 'Rejeitada', cls: 'bg-slate-600 text-white' },
};

export function DevolvedLegislaturePanel({
  nationId,
  world,
  me,
  citizens = [],
  bills,
  internalElections = [],
  isRoyalAdmin,
  sessionToken,
  onVoteBill,
  onSnapshot,
  onNotify,
  renderSessionPanel,
}: DevolvedLegislaturePanelProps) {
  const nat = getNation(nationId);
  const natState: DevolvedNationState = world.nations?.[nationId] || {
    firstMinisterId: null,
    firstMinisterName: null,
    deputyFirstMinisterId: null,
    deputyFirstMinisterName: null,
    presidingOfficerId: null,
    presidingOfficerName: null,
    vicePresidingOfficerId: null,
    vicePresidingOfficerName: null,
    treasuryBalance: nationId === 'scotland' ? 120_000_000 : nationId === 'wales' ? 85_000_000 : 75_000_000,
    taxRate: 20,
    cabinet: {},
    summons: [],
    committees: [],
    noConfidenceMotions: [],
  };
  const seats = world.devolvedSeats?.[nationId] || [];
  const isFm = natState.firstMinisterId === me.userId;
  const isPresiding = natState.presidingOfficerId === me.userId;
  const isVicePresiding = natState.vicePresidingOfficerId === me.userId;
  const isRegSeat = seats.some((s) => s.userId === me.userId);
  const isRegMember = isRegSeat || isFm || isPresiding || isVicePresiding;
  const canParticipateRegional = !isRoyalAdmin && me.nation === nationId && (seats.length === 0 || isRegMember);

  const regionalBills = bills.filter((b) => b.nationScope === nationId);
  const activeDebateBills = regionalBills.filter((b) => b.status === 'commons_debate');
  const openRegionalBills = regionalBills.filter(
    (b) => b.status === 'commons_debate' || b.status === 'lords_review' || b.status === 'awaiting_royal_assent'
  );
  const archivedRegionalBills = regionalBills.filter(
    (b) => b.status === 'royal_assent_granted' || b.status === 'vetoed_by_crown' || b.status === 'rejected'
  );

  const [legTab, setLegTab] = useState<'plenario' | 'pauta' | 'bancadas' | 'atas'>('plenario');
  const [busy, setBusy] = useState(false);

  // Bill proposal state
  const [billCategory, setBillCategory] = useState<Bill['category']>('economy');
  const [billTitle, setBillTitle] = useState('');
  const [billSummary, setBillSummary] = useState('');
  const [billArticles, setBillArticles] = useState<LegalArticle[]>([]);
  const [billDocUrl, setBillDocUrl] = useState('');
  const [billPdfName, setBillPdfName] = useState('');
  const [billPdfDataUrl, setBillPdfDataUrl] = useState('');

  // Amendments state per bill
  const [amendTitleDraft, setAmendTitleDraft] = useState<Record<string, string>>({});
  const [amendTextDraft, setAmendTextDraft] = useState<Record<string, string>>({});

  // Oversight sub-tab
  const [oversightTab, setOversightTab] = useState<'summons' | 'committees' | 'no_confidence'>('summons');

  // Summons state
  const [sumMinistryId, setSumMinistryId] = useState<RegionalMinistryId>('cabinet_affairs');
  const [sumSubject, setSumSubject] = useState('');
  const [sumQuestions, setSumQuestions] = useState('');
  const [sumReplyDraft, setSumReplyDraft] = useState<Record<string, string>>({});

  // Committees state
  const [comName, setComName] = useState('');
  const [comTheme, setComTheme] = useState('');
  const [repTitleDraft, setRepTitleDraft] = useState<Record<string, string>>({});
  const [repSummaryDraft, setRepSummaryDraft] = useState<Record<string, string>>({});

  // No confidence state
  const [ncKind, setNcKind] = useState<'first_minister' | 'secretary'>('first_minister');
  const [ncMinistryId, setNcMinistryId] = useState<RegionalMinistryId>('finance');
  const [ncReason, setNcReason] = useState('');

  async function handleProposeRegionalBill(e: React.FormEvent) {
    e.preventDefault();
    if (!billTitle.trim() || !billSummary.trim()) return;
    setBusy(true);
    try {
      const formattedText =
        billArticles.length > 0
          ? formatLegalDocumentText({
              kind: 'bill',
              title: billTitle,
              summary: billSummary,
              articles: billArticles,
              scopeLabel: nat.name,
            })
          : undefined;
      const next = await proposeBill(
        {
          title: billTitle,
          summary: billSummary,
          category: billCategory,
          chamber: 'devolved',
          nationScope: nationId,
          articles: billArticles.length > 0 ? billArticles : undefined,
          formattedText,
          docUrl: billDocUrl || undefined,
          pdfName: billPdfName || undefined,
          pdfDataUrl: billPdfDataUrl || undefined,
        },
        sessionToken
      );
      onSnapshot(next);
      setBillTitle('');
      setBillSummary('');
      setBillArticles([]);
      setBillDocUrl('');
      setBillPdfName('');
      setBillPdfDataUrl('');
      onNotify(`Projeto de Lei protocolado no ${nat.legislatureName}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao protocolar projeto regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddAmendment(billId: string) {
    const title = (amendTitleDraft[billId] || '').trim();
    const text = (amendTextDraft[billId] || '').trim();
    if (!title || !text) return;
    setBusy(true);
    try {
      const next = await addBillAmendment(billId, { title, text }, sessionToken);
      onSnapshot(next);
      setAmendTitleDraft((p) => ({ ...p, [billId]: '' }));
      setAmendTextDraft((p) => ({ ...p, [billId]: '' }));
      onNotify('Emenda parlamentar protocolada para deliberação em plenário!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao protocolar emenda.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVoteAmendment(billId: string, amendmentId: string, approve: boolean) {
    setBusy(true);
    try {
      const next = await voteBillAmendment(billId, amendmentId, approve, sessionToken);
      onSnapshot(next);
      onNotify('Voto na emenda registrado!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao votar emenda.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdvanceRegionalBill(billId: string) {
    setBusy(true);
    try {
      const next = await updateBillStatus(billId, 'awaiting_royal_assent', sessionToken);
      onSnapshot(next);
      onNotify(`Projeto aprovado e encaminhado para Sanção ou Veto do Executivo de ${nat.name}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encaminhar projeto.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSpeakerAction(
    action: 'open' | 'candidate' | 'vote' | 'close' | 'claim',
    candidateId?: string
  ) {
    setBusy(true);
    try {
      const next = await regionalSpeakerElectionAction(nationId, action, candidateId, sessionToken);
      onSnapshot(next);
      const msgs: Record<typeof action, string> = {
        open: `Eleição da Presidência do ${nat.legislatureName} aberta!`,
        candidate: 'Candidatura à Presidência da Casa registrada!',
        vote: 'Voto registrado para a Presidência da Casa!',
        close: 'Eleição encerrada e novo(a) Presidente da Casa empossado(a)!',
        claim: `Você assumiu a Presidência do ${nat.legislatureName}!`,
      };
      onNotify(msgs[action]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na eleição da Presidência.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClaimViceSpeaker() {
    setBusy(true);
    try {
      const next = await claimRegionalViceSpeaker(nationId, sessionToken);
      onSnapshot(next);
      onNotify(`Você assumiu a Vice-Presidência do ${nat.legislatureName}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível assumir a Vice-Presidência.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSummonSecretary(e: React.FormEvent) {
    e.preventDefault();
    if (!sumSubject.trim() || !sumQuestions.trim()) return;
    setBusy(true);
    try {
      const next = await summonRegionalSecretary(
        nationId,
        { ministryId: sumMinistryId, subject: sumSubject, questions: sumQuestions },
        sessionToken
      );
      onSnapshot(next);
      setSumSubject('');
      setSumQuestions('');
      onNotify('Requerimento de convocação enviado ao Secretário Regional!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao convocar Secretário Regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRespondSummon(summonId: string) {
    const resp = (sumReplyDraft[summonId] || '').trim();
    if (!resp) return;
    setBusy(true);
    try {
      const next = await respondRegionalSummon(nationId, summonId, resp, sessionToken);
      onSnapshot(next);
      setSumReplyDraft((p) => ({ ...p, [summonId]: '' }));
      onNotify('Prestação de contas registrada no plenário e na Gazeta Regional!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao responder convocação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCommittee(e: React.FormEvent) {
    e.preventDefault();
    if (!comName.trim() || !comTheme.trim()) return;
    setBusy(true);
    try {
      const next = await createRegionalCommittee(nationId, { name: comName, theme: comTheme }, sessionToken);
      onSnapshot(next);
      setComName('');
      setComTheme('');
      onNotify('Comissão Parlamentar Regional instaurada!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao criar comissão regional.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCommitteeAction(committeeId: string, action: 'join' | 'report') {
    setBusy(true);
    try {
      const next = await joinOrReportRegionalCommittee(
        nationId,
        committeeId,
        action === 'join'
          ? { action: 'join' }
          : {
              action: 'report',
              title: repTitleDraft[committeeId] || 'Parecer de Comissão',
              summary: repSummaryDraft[committeeId] || '',
            },
        sessionToken
      );
      onSnapshot(next);
      if (action === 'report') {
        setRepTitleDraft((p) => ({ ...p, [committeeId]: '' }));
        setRepSummaryDraft((p) => ({ ...p, [committeeId]: '' }));
      }
      onNotify(action === 'join' ? 'Você ingressou na Comissão!' : 'Parecer publicado pela Comissão!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro na comissão parlamentar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleProposeNoConfidence(e: React.FormEvent) {
    e.preventDefault();
    if (!ncReason.trim()) return;
    setBusy(true);
    try {
      const next = await proposeRegionalNoConfidence(
        nationId,
        {
          targetKind: ncKind,
          targetMinistryId: ncKind === 'secretary' ? ncMinistryId : undefined,
          reason: ncReason,
        },
        sessionToken
      );
      onSnapshot(next);
      setNcReason('');
      onNotify('Moção de Desconfiança protocolada para votação nominal!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao protocolar moção de desconfiança.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVoteNoConfidence(motionId: string, support: boolean) {
    setBusy(true);
    try {
      const next = await voteRegionalNoConfidence(nationId, motionId, support, sessionToken);
      onSnapshot(next);
      onNotify('Voto nominal registrado na Moção de Desconfiança!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao votar moção.');
    } finally {
      setBusy(false);
    }
  }

  const speakerElec = natState.speakerElection;
  const summons = natState.summons || [];
  const committees = natState.committees || [];
  const motions = natState.noConfidenceMotions || [];

  return (
    <div className="space-y-5">
      <InstitutionBanner
        src={nat.legislatureBanner}
        alt={`${nat.legislatureName} — ${nat.legislatureSeat}`}
        eyebrow={`${nat.legislatureName} · ${nat.legislatureSeat}`}
        title={nat.legislatureName}
        heightClass="h-48 sm:h-56"
        badge={
          <span
            className="px-3 py-1.5 rounded-xl text-white text-xs font-bold shadow-xs whitespace-nowrap border border-[#d4af37]/40"
            style={{ backgroundColor: nat.color }}
          >
            {seats.length}/{DEVOLVED_SEATS_CAPACITY} cadeiras
          </span>
        }
      />

      {/* Indicadores compactos em 3 colunas (sem empilhar no mobile) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 text-xs">
        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#182C61]/85 border border-amber-400/25 min-w-0">
          <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-amber-300 leading-tight">
            Presidência
          </div>
          <div className="font-bold text-white mt-0.5 leading-tight break-words text-[11px] sm:text-xs">
            {natState.presidingOfficerName || 'Cargo Vago'}
          </div>
        </div>
        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#182C61]/85 border border-sky-400/25 min-w-0">
          <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-sky-300 leading-tight">
            Vice-Presidência
          </div>
          <div className="font-bold text-white mt-0.5 leading-tight break-words text-[11px] sm:text-xs">
            {natState.vicePresidingOfficerName || 'Cargo Vago'}
          </div>
        </div>
        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#182C61]/85 border border-blue-400/25 min-w-0">
          <div className="text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-300 leading-tight">
            Bancada &amp; Sede
          </div>
          <div className="font-bold text-[#f3d479] mt-0.5 leading-tight text-[11px] sm:text-xs font-mono-num">
            {seats.length}/{DEVOLVED_SEATS_CAPACITY} · {nat.capital}
          </div>
        </div>
      </div>

      <InstitutionInternalElectionBanner
        institutionKeys={[`${nationId}_leadership`]}
        world={world}
        me={me}
        citizens={citizens}
        internalElections={internalElections}
        isRoyalAdmin={isRoyalAdmin}
        sessionToken={sessionToken}
        onSnapshot={onSnapshot}
        onNotify={onNotify}
      />

      {/* Sub-abas compactas sem cortes de texto (Plenário, Bancadas, Pauta & Leis) */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'plenario' as const, label: 'Plenário', icon: Radio, iconColor: 'text-sky-400', bgTint: 'bg-sky-500/15' },
          { id: 'bancadas' as const, label: 'Bancadas', icon: Landmark, iconColor: 'text-indigo-300', bgTint: 'bg-indigo-500/15' },
          { id: 'pauta' as const, label: 'Pauta & Leis', icon: ScrollText, iconColor: 'text-amber-400', bgTint: 'bg-amber-500/15' },
        ].map((item) => {
          const Icon = item.icon;
          const active = legTab === item.id || (item.id === 'pauta' && legTab === 'atas');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setLegTab(item.id)}
              className={`rounded-xl px-2 py-2.5 flex items-center justify-center gap-1.5 border transition-all text-center ${
                active
                  ? 'bg-[#182C61]/85 border-[#d4af37] ring-1 ring-[#d4af37]/45 shadow-md text-[#f3d479]'
                  : 'bg-[#182C61]/85/80 border-blue-400/20 hover:border-blue-300/45 text-slate-200'
              }`}
            >
              <span className={`w-6 h-6 rounded-lg ${item.bgTint} flex items-center justify-center shrink-0`}>
                <Icon className={`w-3.5 h-3.5 ${item.iconColor}`} />
              </span>
              <span className="text-[11px] sm:text-xs font-bold leading-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* ABA 1: Plenário ao Vivo */}
      {legTab === 'plenario' && (
        <LiveSessionPanel
          institutionId={nat.id as 'scotland' | 'wales' | 'northern_ireland'}
          institutionName={nat.legislatureName}
          me={me}
          world={world}
          citizens={citizens}
          bills={bills}
          isRoyalAdmin={isRoyalAdmin}
          isPresident={natState.presidingOfficerId === me.userId}
          isVicePresident={natState.vicePresidingOfficerId === me.userId}
          userRoleTitle={
            natState.presidingOfficerId === me.userId
              ? `Presidente · ${nat.legislatureName}`
              : natState.vicePresidingOfficerId === me.userId
              ? `Vice-Presidente · ${nat.legislatureName}`
              : isRegSeat
              ? 'Parlamentar Regional'
              : `Cidadão (${nat.name})`
          }
          queueButtonLabel="Pedir a Palavra"
          onSnapshot={onSnapshot}
          onNotify={onNotify}
        />
      )}

      {/* ABA 3: Bancadas & Mesa */}
      {legTab === 'bancadas' && (
        <div className="space-y-5">
          <HemicycleBar
            title={`Bancada · ${nat.legislatureName}`}
            subtitle={`Presidência: ${natState.presidingOfficerName || 'Vaga'} · Vice-Presidência: ${natState.vicePresidingOfficerName || 'Vaga'} · Competências devolvidas (sem Saúde, Transporte ou Judiciário)`}
            capacity={DEVOLVED_SEATS_CAPACITY}
            seats={seats}
            citizens={citizens}
            seatRoleLabel="Deputado(a) Regional"
            president={{
              userId: natState.presidingOfficerId,
              nome: natState.presidingOfficerName,
              titleLabel: `Presidente · ${nat.legislatureName}`,
              emptyLabel: 'Vago (Eleição Aberta)',
            }}
            vicePresident={{
              userId: natState.vicePresidingOfficerId,
              nome: natState.vicePresidingOfficerName,
              titleLabel: `Vice-Presidente · ${nat.legislatureName}`,
              emptyLabel: 'Cargo Vago',
            }}
            canClaimLeadership={!isRoyalAdmin && (isRegSeat || isFm)}
            onClaimPresident={() => handleSpeakerAction('claim')}
            onClaimVice={handleClaimViceSpeaker}
            accentColor={nat.color}
          />

      {/* Eleição do Presidente da Casa Regional */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Gavel className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Eleição da Presidência & Vice-Presidência · {nat.legislatureName}
              </h3>
              <p className="text-xs text-[var(--ink-soft)]">
                Presidente em exercício:{' '}
                <strong className="text-white">{natState.presidingOfficerName || 'Cargo Vago'}</strong>
                {' · '}
                Vice-Presidente:{' '}
                <strong className="text-sky-300">{natState.vicePresidingOfficerName || 'Cargo Vago'}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isRoyalAdmin && !natState.presidingOfficerId && (isRegSeat || isFm) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSpeakerAction('claim')}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                Assumir Presidência Vaga
              </button>
            )}
            {!isRoyalAdmin && !natState.vicePresidingOfficerId && (isRegSeat || isFm) && (
              <button
                type="button"
                disabled={busy}
                onClick={handleClaimViceSpeaker}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                Assumir Vice-Presidência Vaga
              </button>
            )}
            {(canParticipateRegional || isRoyalAdmin) && (!speakerElec || speakerElec.status === 'closed') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSpeakerAction('open')}
                className="px-3 py-1.5 rounded-xl bg-[#012169] hover:bg-[#0B2D7A] text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                Abrir Eleição da Presidência
              </button>
            )}
          </div>
        </div>

        {speakerElec?.status === 'open' && (
          <div className="p-4 rounded-xl bg-[var(--paper)] border border-amber-400/35 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-amber-300">
                Eleição Aberta para Presidente da Casa · {speakerElec.candidates.length} candidato(s)
              </span>
              <div className="flex flex-wrap gap-2">
                {canParticipateRegional && !speakerElec.candidates.some((c) => c.userId === me.userId) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSpeakerAction('candidate')}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold whitespace-nowrap"
                  >
                    Candidatar-me
                  </button>
                )}
                {(canParticipateRegional || isRoyalAdmin) && speakerElec.candidates.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSpeakerAction('close')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold whitespace-nowrap"
                  >
                    Encerrar & Empossar Vencedor
                  </button>
                )}
              </div>
            </div>

            {speakerElec.candidates.length === 0 ? (
              <p className="text-[var(--ink-soft)]">Aguardando candidaturas de parlamentares da região.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {speakerElec.candidates.map((cand) => {
                  const votesCount = Object.values(speakerElec.votes || {}).filter((v) => v === cand.userId).length;
                  const myPick = speakerElec.votes?.[me.userId] === cand.userId;
                  return (
                    <div
                      key={cand.userId}
                      className="p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{cand.nome}</div>
                        <div className="text-[11px] text-[var(--ink-soft)] font-mono-num">
                          {getPartyCodeOrLabel(cand.party)} · {votesCount} voto(s)
                        </div>
                      </div>
                      {canParticipateRegional && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSpeakerAction('vote', cand.userId)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 ${
                            myPick
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#012169] hover:bg-[#0B2D7A] text-white'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1">
                            {myPick && <CheckCircle2 className="w-3 h-3" />}
                            <span>{myPick ? 'Votado' : 'Votar'}</span>
                          </span>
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
        </div>
      )}

      {/* ABA 2: Pauta & Leis (Projetos de Lei em Tramitação + Fiscalização Parlamentar) */}
      {legTab === 'pauta' && (
        <div className="space-y-5">
      {/* Projetos de Lei Regionais + Emendas + Votação Nominal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleProposeRegionalBill}
          className="lg:col-span-5 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3 h-fit"
        >
          <div className="flex items-center gap-2">
            <FilePlus2 className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Propor Projeto de Lei Regional
              </h3>
              <p className="text-[11px] text-[var(--ink-soft)]">
                Competências devolvidas de {nat.name} (sem Saúde, Transporte ou Judiciário).
              </p>
            </div>
          </div>

          {isRoyalAdmin ? (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-100">
              A Coroa não apresenta projetos legislativos regionais; os projetos são propostos pelos membros de {nat.name}.
            </div>
          ) : me.nation !== nationId ? (
            <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
              Apenas residentes e parlamentares de {nat.name} podem protocolar projetos nesta Assembleia.
            </div>
          ) : (
            <>
              <select
                value={billCategory}
                onChange={(e) => setBillCategory(e.target.value as Bill['category'])}
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-xs"
              >
                {REGIONAL_BILL_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>

              <LegalDocumentEditor
                kind="bill"
                title={billTitle}
                onChangeTitle={setBillTitle}
                summary={billSummary}
                onChangeSummary={setBillSummary}
                articles={billArticles}
                onChangeArticles={setBillArticles}
                scopeLabel={nat.name}
                titlePlaceholder={`Título do Projeto de Lei (${nat.name})`}
                summaryPlaceholder="Ementa, objeto e justificativa nas competências regionais..."
                summaryLabel="Ementa / Justificativa"
              />

              <AttachmentPicker
                compact
                docUrl={billDocUrl}
                pdfName={billPdfName}
                pdfDataUrl={billPdfDataUrl}
                onChangeDocUrl={setBillDocUrl}
                onChangePdf={(n, d) => {
                  setBillPdfName(n);
                  setBillPdfDataUrl(d);
                }}
                onError={onNotify}
              />

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap"
              >
                Protocolar no {nat.legislatureName}
              </button>
            </>
          )}
        </form>

        <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-white">
              Projetos em Pauta, Emendas & Votação Nominal ({openRegionalBills.length})
            </h3>
            {archivedRegionalBills.length > 0 && (
              <button
                type="button"
                onClick={() => setLegTab('atas')}
                className="text-[11px] font-bold text-amber-300 hover:underline whitespace-nowrap"
              >
                Ver {archivedRegionalBills.length} no arquivo →
              </button>
            )}
          </div>

          {openRegionalBills.length === 0 ? (
            <p className="text-xs text-[var(--ink-soft)]">
              Nenhum projeto em tramitação em {nat.legislatureName} no momento.
              {archivedRegionalBills.length > 0 ? ' Consulte as leis concluídas na aba Atas/Arquivo.' : ''}
            </p>
          ) : (
            <div className="space-y-3.5 max-h-[680px] overflow-y-auto pr-1">
              {openRegionalBills.map((bill) => {
                const hasVoted = bill.votedBy?.includes(me.userId);
                const canAdvance =
                  bill.status === 'commons_debate' &&
                  !isRoyalAdmin &&
                  (isPresiding || isFm || bill.authorId === me.userId);
                const st = STATUS_LABELS[bill.status] || STATUS_LABELS.commons_debate;
                const amendments = bill.amendments || [];
                const nominalVotes = bill.nominalVotes || [];

                return (
                  <div
                    key={bill.id}
                    className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-[var(--ink-soft)]">
                        <strong className="text-amber-300">{bill.number}</strong> · {bill.authorName} (
                        {getPartyCodeOrLabel(bill.authorParty)})
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>

                    <h4 className="font-semibold text-sm text-white">{bill.title}</h4>
                    <p className="text-[var(--ink-soft)] leading-relaxed">{bill.summary}</p>
                    <AttachmentBadges docUrl={bill.docUrl} pdfName={bill.pdfName} pdfDataUrl={bill.pdfDataUrl} />
                    <LegalDocumentView
                      articles={bill.articles}
                      formattedText={bill.formattedText}
                      electronicSignature={bill.electronicSignature}
                      royalSeal={bill.royalSeal}
                      compact
                    />

                    {/* Controles de Votação Nominal */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--line)]">
                      <span className="font-mono-num text-white">
                        Sim {bill.yesVotes} · Não {bill.noVotes} · Abst. {bill.abstainVotes}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {bill.status === 'commons_debate' && canParticipateRegional && !hasVoted && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onVoteBill(bill, 'aye')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold whitespace-nowrap"
                            >
                              Sim
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onVoteBill(bill, 'no')}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold whitespace-nowrap"
                            >
                              Não
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onVoteBill(bill, 'abstain')}
                              className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] text-white whitespace-nowrap"
                            >
                              Abster
                            </button>
                          </>
                        )}
                        {hasVoted && (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Voto Nominal Registrado</span>
                          </span>
                        )}
                        {canAdvance && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdvanceRegionalBill(bill.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#012169] hover:bg-[#0B2D7A] text-white font-bold whitespace-nowrap"
                          >
                            Enviar à Sanção Regional →
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Registro de Votação Nominal */}
                    {nominalVotes.length > 0 && (
                      <div className="p-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] space-y-1.5">
                        <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                          <Vote className="w-3.5 h-3.5" />
                          <span>Painel de Votação Nominal ({nominalVotes.length})</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {nominalVotes.map((nv) => (
                            <span
                              key={nv.userId}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                nv.choice === 'aye'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : nv.choice === 'no'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-slate-600/30 text-slate-200'
                              }`}
                            >
                              {nv.nome} ({getPartyCodeOrLabel(nv.party)}):{' '}
                              {nv.choice === 'aye' ? 'SIM' : nv.choice === 'no' ? 'NÃO' : 'ABST.'}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Emendas ao Projeto */}
                    <div className="p-3 rounded-lg bg-[var(--card)] border border-[var(--line)] space-y-2">
                      <div className="text-[11px] font-bold text-sky-300">
                        Emendas Parlamentares ({amendments.length})
                      </div>
                      {amendments.map((amd) => {
                        const amdVoted = amd.votedBy.includes(me.userId);
                        return (
                          <div
                            key={amd.id}
                            className="p-2.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-white">{amd.title}</span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  amd.status === 'adopted'
                                    ? 'bg-emerald-600 text-white'
                                    : amd.status === 'rejected'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-amber-400 text-slate-950'
                                }`}
                              >
                                {amd.status === 'adopted'
                                  ? 'Incorporada'
                                  : amd.status === 'rejected'
                                  ? 'Rejeitada'
                                  : 'Em Votação'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--ink-soft)]">{amd.text}</p>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--ink-soft)]">
                              <span>
                                Autoria: {amd.authorName} ({getPartyCodeOrLabel(amd.authorParty)}) · Sim {amd.yesVotes} / Não {amd.noVotes}
                              </span>
                              {amd.status === 'pending' && canParticipateRegional && !amdVoted && (
                                <div className="flex gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleVoteAmendment(bill.id, amd.id, true)}
                                    className="px-2 py-1 rounded bg-emerald-600 text-white font-bold"
                                  >
                                    Aprovar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleVoteAmendment(bill.id, amd.id, false)}
                                    className="px-2 py-1 rounded bg-rose-600 text-white font-bold"
                                  >
                                    Rejeitar
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {bill.status === 'commons_debate' && canParticipateRegional && (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                          <input
                            type="text"
                            value={amendTitleDraft[bill.id] || ''}
                            onChange={(e) =>
                              setAmendTitleDraft((p) => ({ ...p, [bill.id]: e.target.value }))
                            }
                            placeholder="Título da emenda (ex: Art. 2º — Redação)"
                            className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                          />
                          <input
                            type="text"
                            value={amendTextDraft[bill.id] || ''}
                            onChange={(e) =>
                              setAmendTextDraft((p) => ({ ...p, [bill.id]: e.target.value }))
                            }
                            placeholder="Texto substitutivo ou aditivo..."
                            className="sm:col-span-6 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] text-[11px]"
                          />
                          <button
                            type="button"
                            disabled={busy || !(amendTitleDraft[bill.id] || '').trim() || !(amendTextDraft[bill.id] || '').trim()}
                            onClick={() => handleAddAmendment(bill.id)}
                            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[#012169] hover:bg-[#0B2D7A] text-white text-[11px] font-bold disabled:opacity-50 whitespace-nowrap"
                          >
                            + Emenda
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Controle Parlamentar fica dentro de Pauta & Leis */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Controle Parlamentar, Convocações, Comissões & Moções de Desconfiança
            </h3>
            <p className="text-xs text-[var(--ink-soft)]">
              Instrumentos de fiscalização do {nat.legislatureName} sobre o Executivo de {nat.name}.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setOversightTab('summons')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                oversightTab === 'summons'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)] hover:text-white'
              }`}
            >
              <MessageSquareWarning className="w-3.5 h-3.5" />
              <span>Convocações ({summons.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setOversightTab('committees')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                oversightTab === 'committees'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)] hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Comissões ({committees.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setOversightTab('no_confidence')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                oversightTab === 'no_confidence'
                  ? 'bg-rose-600 text-white'
                  : 'bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)] hover:text-white'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Moções de Desconfiança ({motions.length})</span>
            </button>
          </div>
        </div>

        {/* 1. Convocações de Secretários Regionais */}
        {oversightTab === 'summons' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <form
              onSubmit={handleSummonSecretary}
              className="lg:col-span-5 p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 h-fit"
            >
              <div className="font-bold text-amber-300">Convocar Secretário(a) Regional</div>
              <select
                value={sumMinistryId}
                onChange={(e) => setSumMinistryId(e.target.value as RegionalMinistryId)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
              >
                {REGIONAL_MINISTRIES.map((rm) => {
                  const holder = natState.cabinet?.[rm.id]?.nome;
                  return (
                    <option key={rm.id} value={rm.id}>
                      {rm.shortLabel} {holder ? `· ${holder}` : '(Vaga)'}
                    </option>
                  );
                })}
              </select>
              <input
                type="text"
                required
                value={sumSubject}
                onChange={(e) => setSumSubject(e.target.value)}
                placeholder="Assunto do requerimento de prestação de contas"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
              />
              <textarea
                rows={3}
                required
                value={sumQuestions}
                onChange={(e) => setSumQuestions(e.target.value)}
                placeholder="Questionamentos formais ao Secretário Regional..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
              />
              <button
                type="submit"
                disabled={busy || !canParticipateRegional}
                className="w-full py-2 px-3 rounded-xl bg-[#012169] hover:bg-[#0B2D7A] text-white font-bold disabled:opacity-50"
              >
                Enviar Convocação Parlamentar
              </button>
            </form>

            <div className="lg:col-span-7 space-y-2.5">
              {summons.length === 0 ? (
                <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)]">
                  Nenhum requerimento de convocação registrado ainda.
                </div>
              ) : (
                summons.map((s) => {
                  const currentHolderId = natState.cabinet?.[s.ministryId]?.userId;
                  const canAnswer =
                    !isRoyalAdmin &&
                    s.status === 'pending' &&
                    (currentHolderId === me.userId || s.secretaryId === me.userId || isFm);
                  return (
                    <div
                      key={s.id}
                      className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-white">{s.subject}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            s.status === 'answered' ? 'bg-emerald-600 text-white' : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {s.status === 'answered' ? 'Respondida' : 'Aguardando Esclarecimentos'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--ink-soft)]">
                        Pasta: <strong>{s.ministryLabel}</strong> · Convocado(a): {s.secretaryName} · Autor(a):{' '}
                        {s.authorName}
                      </div>
                      <p className="text-[var(--ink)]">{s.questions}</p>
                      {s.responseText && (
                        <div className="p-3 rounded-lg bg-[var(--card)] border border-emerald-500/35 space-y-1">
                          <div className="text-[11px] font-bold text-emerald-300">
                            Resposta Oficial ({s.respondedByName})
                          </div>
                          <p className="text-[var(--ink-soft)]">{s.responseText}</p>
                        </div>
                      )}
                      {canAnswer && (
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input
                            type="text"
                            value={sumReplyDraft[s.id] || ''}
                            onChange={(e) => setSumReplyDraft((p) => ({ ...p, [s.id]: e.target.value }))}
                            placeholder="Redigir prestação de contas oficial ao Parlamento..."
                            className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                          />
                          <button
                            type="button"
                            disabled={busy || !(sumReplyDraft[s.id] || '').trim()}
                            onClick={() => handleRespondSummon(s.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold whitespace-nowrap"
                          >
                            Prestar Contas
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* 2. Comissões Parlamentares Regionais */}
        {oversightTab === 'committees' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <form
              onSubmit={handleCreateCommittee}
              className="lg:col-span-5 p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 h-fit"
            >
              <div className="font-bold text-amber-300 flex items-center gap-1.5">
                <ClipboardList className="w-4 h-4" />
                <span>Criar Comissão Parlamentar Regional</span>
              </div>
              <input
                type="text"
                required
                value={comName}
                onChange={(e) => setComName(e.target.value)}
                placeholder="Nome (ex: Comissão de Educação e Cultura)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
              />
              <textarea
                rows={3}
                required
                value={comTheme}
                onChange={(e) => setComTheme(e.target.value)}
                placeholder="Escopo e competência temática da comissão..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
              />
              <button
                type="submit"
                disabled={busy || !canParticipateRegional}
                className="w-full py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold disabled:opacity-50"
              >
                Instaurar Comissão
              </button>
            </form>

            <div className="lg:col-span-7 space-y-2.5">
              {committees.length === 0 ? (
                <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)]">
                  Nenhuma comissão parlamentar instalada nesta Assembleia Regional.
                </div>
              ) : (
                committees.map((c) => {
                  const isMember = c.members.some((m) => m.userId === me.userId);
                  return (
                    <div
                      key={c.id}
                      className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-white">{c.name}</div>
                          <div className="text-[11px] text-[var(--ink-soft)]">
                            Presidência: {c.chairName} · {c.members.length} membro(s)
                          </div>
                        </div>
                        {canParticipateRegional && !isMember && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleCommitteeAction(c.id, 'join')}
                            className="px-3 py-1.5 rounded-lg bg-[#012169] text-white font-bold whitespace-nowrap"
                          >
                            Ingressar na Comissão
                          </button>
                        )}
                      </div>
                      <p className="text-[var(--ink-soft)]">{c.theme}</p>
                      <div className="text-[11px] text-[var(--ink-soft)]">
                        Membros: {c.members.map((m) => `${m.nome} (${getPartyCodeOrLabel(m.party)})`).join(', ')}
                      </div>

                      {c.reports.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {c.reports.map((r) => (
                            <div key={r.id} className="p-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)]">
                              <div className="font-bold text-amber-200">{r.title}</div>
                              <p className="text-[11px] text-[var(--ink-soft)]">{r.summary}</p>
                              <div className="text-[10px] text-[var(--ink-soft)] mt-0.5">Relatoria: {r.authorName}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {isMember && canParticipateRegional && (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                          <input
                            type="text"
                            value={repTitleDraft[c.id] || ''}
                            onChange={(e) => setRepTitleDraft((p) => ({ ...p, [c.id]: e.target.value }))}
                            placeholder="Título do parecer"
                            className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                          />
                          <input
                            type="text"
                            value={repSummaryDraft[c.id] || ''}
                            onChange={(e) => setRepSummaryDraft((p) => ({ ...p, [c.id]: e.target.value }))}
                            placeholder="Conclusão técnica da comissão..."
                            className="sm:col-span-6 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)]"
                          />
                          <button
                            type="button"
                            disabled={busy || !(repSummaryDraft[c.id] || '').trim()}
                            onClick={() => handleCommitteeAction(c.id, 'report')}
                            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold disabled:opacity-50"
                          >
                            Publicar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* 3. Moções de Desconfiança */}
        {oversightTab === 'no_confidence' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <form
              onSubmit={handleProposeNoConfidence}
              className="lg:col-span-5 p-4 rounded-xl bg-[var(--paper)] border border-rose-500/35 space-y-2.5 h-fit"
            >
              <div className="font-bold text-rose-300">Protocolar Moção de Desconfiança</div>
              <p className="text-[11px] text-[var(--ink-soft)]">
                A aprovação por maioria destitui automaticamente o(a) Primeiro-Ministro(a) Regional ou o(a) Secretário(a) Regional alvo.
              </p>
              <select
                value={ncKind}
                onChange={(e) => setNcKind(e.target.value as 'first_minister' | 'secretary')}
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
              >
                <option value="first_minister">Contra o(a) Primeiro-Ministro(a) Regional</option>
                <option value="secretary">Contra Secretário(a) Regional específico(a)</option>
              </select>
              {ncKind === 'secretary' && (
                <select
                  value={ncMinistryId}
                  onChange={(e) => setNcMinistryId(e.target.value as RegionalMinistryId)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
                >
                  {REGIONAL_MINISTRIES.map((rm) => {
                    const sec = natState.cabinet?.[rm.id];
                    return (
                      <option key={rm.id} value={rm.id}>
                        {rm.shortLabel} {sec ? `· ${sec.nome}` : '(Vaga)'}
                      </option>
                    );
                  })}
                </select>
              )}
              <textarea
                rows={3}
                required
                value={ncReason}
                onChange={(e) => setNcReason(e.target.value)}
                placeholder="Fundamentação política ou administrativa da perda de confiança..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)]"
              />
              <button
                type="submit"
                disabled={busy || !canParticipateRegional}
                className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold disabled:opacity-50"
              >
                Protocolar Moção de Desconfiança
              </button>
            </form>

            <div className="lg:col-span-7 space-y-2.5">
              {motions.length === 0 ? (
                <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)]">
                  Nenhuma Moção de Desconfiança apresentada nesta Assembleia.
                </div>
              ) : (
                motions.map((m) => {
                  const voted = m.votedBy.includes(me.userId);
                  return (
                    <div
                      key={m.id}
                      className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-white">
                            Alvo: {m.targetUserName} · {m.targetLabel}
                          </div>
                          <div className="text-[11px] text-[var(--ink-soft)]">
                            Autoria: {m.authorName} · Votos nominais: A favor {m.yesVotes} / Contra {m.noVotes}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            m.status === 'approved'
                              ? 'bg-rose-600 text-white'
                              : m.status === 'rejected'
                              ? 'bg-slate-600 text-white'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {m.status === 'approved'
                            ? 'Aprovada · Destituído(a)'
                            : m.status === 'rejected'
                            ? 'Rejeitada'
                            : 'Em Votação Nominal'}
                        </span>
                      </div>
                      <p className="text-[var(--ink-soft)]">{m.reason}</p>

                      {(m.nominalVotes || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {m.nominalVotes.map((nv) => (
                            <span
                              key={nv.userId}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                nv.support ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {nv.nome}: {nv.support ? 'DESTITUIR' : 'MANTER'}
                            </span>
                          ))}
                        </div>
                      )}

                      {m.status === 'voting' && canParticipateRegional && !voted && (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleVoteNoConfidence(m.id, true)}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aprovar Desconfiança</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleVoteNoConfidence(m.id, false)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Manter no Cargo</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
        </div>
      )}

      {/* ABA 4: Atas/Arquivo (Sessões Legislativas, Quórum, Atas & Leis Concluídas) */}
      {legTab === 'atas' && (
        <div className="space-y-5">
          {renderSessionPanel(
            nationId as NationId,
            nat.legislatureName,
            activeDebateBills,
            !isRoyalAdmin && (isPresiding || isFm || isRegSeat),
            isRegMember || me.nation === nationId
          )}

          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Archive className="w-5 h-5 text-amber-300 shrink-0" />
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Arquivo de Leis Regionais · {nat.legislatureName}
                  </h3>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Registro histórico das matérias sancionadas, vetadas ou rejeitadas em {nat.name}.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[var(--paper)] border border-[var(--line)] text-[11px] font-mono-num text-amber-300">
                {archivedRegionalBills.length} registro(s)
              </span>
            </div>

            {archivedRegionalBills.length === 0 ? (
              <p className="text-xs text-[var(--ink-soft)]">
                Nenhuma lei regional arquivada em {nat.legislatureName} até o momento.
              </p>
            ) : (
              <div className="space-y-3">
                {archivedRegionalBills.map((bill) => {
                  const st = STATUS_LABELS[bill.status] || STATUS_LABELS.rejected;
                  return (
                    <div
                      key={bill.id}
                      className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          <strong className="text-amber-300">{bill.number}</strong> · {bill.authorName} (
                          {getPartyCodeOrLabel(bill.authorParty)})
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${st.cls}`}>
                          {st.label}
                        </span>
                      </div>
                      <h4 className="font-semibold text-sm text-white">{bill.title}</h4>
                      <p className="text-[var(--ink-soft)] leading-relaxed">{bill.summary}</p>
                      <div className="font-mono-num text-[11px] text-[var(--ink-soft)]">
                        Resultado final: Sim {bill.yesVotes} · Não {bill.noVotes} · Abst. {bill.abstainVotes}
                      </div>
                      <AttachmentBadges docUrl={bill.docUrl} pdfName={bill.pdfName} pdfDataUrl={bill.pdfDataUrl} />
                      <LegalDocumentView
                        articles={bill.articles}
                        formattedText={bill.formattedText}
                        electronicSignature={bill.electronicSignature}
                        royalSeal={bill.royalSeal}
                        compact
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
