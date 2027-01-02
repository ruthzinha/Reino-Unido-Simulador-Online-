import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  ScrollText,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { BarExam, BarExamQuestion, Citizen, GameSnapshot, NotaryDocument, WorldState } from '../types/game';
import {
  closeBarExam,
  createBarExam,
  signBarLicense,
  submitBarExamAttempt,
} from '../services/worldService';
import { getCitizenBarStatus } from '../utils/barAssociation';
import { BarLicenseCard } from './BarLicenseCard';

interface BarExamPanelProps {
  world: WorldState;
  me: Citizen;
  barExams: BarExam[];
  notaryDocs?: NotaryDocument[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
  hideBuilderButton?: boolean;
}

interface DraftQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

function makeEmptyQuestion(idx: number): DraftQuestion {
  return {
    id: `dq_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    prompt: '',
    options: ['', '', '', ''],
    correctIndex: 0,
  };
}

export function BarExamPanel({
  world,
  me,
  barExams,
  notaryDocs = [],
  isRoyalAdmin,
  sessionToken,
  onSnapshot,
  onNotify,
  hideBuilderButton = false,
}: BarExamPanelProps) {
  const isBarPresident = world.barPresidentId === me.userId;
  const canManageExams = isBarPresident || isRoyalAdmin;
  const myBarStatus = getCitizenBarStatus(me, world, undefined, barExams);
  const isMeBarApproved = Boolean(!me.isRoyalty && (me.approvedBar || myBarStatus.isRegistered));

  const openStatusExam = useMemo(
    () => barExams.find((ex) => ex.status === 'open') || null,
    [barExams]
  );

  const openExam = useMemo(
    () =>
      barExams.find(
        (ex) => ex.status === 'open' && (!ex.deadlineAt || Date.now() <= ex.deadlineAt)
      ) || null,
    [barExams]
  );

  const myAttempt = useMemo(
    () =>
      openExam
        ? (openExam.attempts || []).find((a) => a.userId === me.userId) || null
        : null,
    [openExam, me.userId]
  );

  // Admin / President builder state
  const [showBuilder, setShowBuilder] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [minScorePct, setMinScorePct] = useState('70');
  const [deadlineLocal, setDeadlineLocal] = useState('');
  const [questions, setQuestions] = useState<DraftQuestion[]>([makeEmptyQuestion(0)]);
  const [busy, setBusy] = useState(false);

  // Candidate exam answers
  const [startedExamId, setStartedExamId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [lastResult, setLastResult] = useState<{
    passed: boolean;
    scorePct: number;
    correctCount: number;
    totalQuestions: number;
  } | null>(null);

  function updateQuestion(idx: number, patch: Partial<DraftQuestion>) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function updateOption(qIdx: number, oIdx: number, value: string) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...q.options];
        nextOpts[oIdx] = value;
        return { ...q, options: nextOpts };
      })
    );
  }

  function addOption(qIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => (i === qIdx && q.options.length < 6 ? { ...q, options: [...q.options, ''] } : q))
    );
  }

  function removeOption(qIdx: number, oIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || q.options.length <= 2) return q;
        const nextOpts = q.options.filter((_, idx) => idx !== oIdx);
        const nextCorrect = Math.min(q.correctIndex, nextOpts.length - 1);
        return { ...q, options: nextOpts, correctIndex: nextCorrect };
      })
    );
  }

  async function handlePublishExam(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      onNotify('Informe o título oficial do Exame da Ordem.');
      return;
    }
    setBusy(true);
    try {
      const payloadQuestions: BarExamQuestion[] = questions.map((q) => {
        const indexed = q.options
          .map((o, idx) => ({ text: o.trim(), idx }))
          .filter((item) => item.text.length > 0);
        const mappedCorrect = indexed.findIndex((item) => item.idx === q.correctIndex);
        return {
          id: q.id,
          prompt: q.prompt,
          options: indexed.map((item) => item.text),
          correctIndex: mappedCorrect >= 0 ? mappedCorrect : 0,
        };
      });
      const deadlineAt = deadlineLocal ? new Date(deadlineLocal).getTime() : null;
      const next = await createBarExam(
        {
          title: title.trim(),
          description: description.trim(),
          minScorePct: Number(minScorePct) || 70,
          deadlineAt: deadlineAt && Number.isFinite(deadlineAt) ? deadlineAt : null,
          questions: payloadQuestions,
        },
        sessionToken
      );
      onSnapshot(next);
      setTitle('');
      setDescription('');
      setMinScorePct('70');
      setDeadlineLocal('');
      setQuestions([makeEmptyQuestion(0)]);
      setAnswers({});
      setStartedExamId(null);
      setLastResult(null);
      setShowBuilder(false);
      onNotify('Exame da Ordem publicado e divulgado na Gazeta Real!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar Exame da Ordem.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseExam(examId: string) {
    setBusy(true);
    try {
      const next = await closeBarExam(examId, sessionToken);
      onSnapshot(next);
      onNotify('Exame da Ordem encerrado pela Presidência.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar exame.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitCandidate(e: React.FormEvent) {
    e.preventDefault();
    if (!openExam) return;
    const allAnswered = openExam.questions.every((_, idx) => answers[idx] !== undefined);
    if (!allAnswered) {
      onNotify('Responda a todas as questões antes de enviar sua prova.');
      return;
    }
    setBusy(true);
    try {
      const list = openExam.questions.map((_, idx) => answers[idx] ?? -1);
      const res = await submitBarExamAttempt(openExam.id, list, sessionToken);
      onSnapshot(res.snapshot);
      setLastResult({
        passed: res.passed,
        scorePct: res.scorePct,
        correctCount: res.correctCount,
        totalQuestions: res.totalQuestions,
      });
      if (res.passed) {
        onNotify(
          `Aprovado(a) com ${res.scorePct}%! Sua Carteira Profissional da Ordem foi emitida e publicada na Gazeta Oficial.`
        );
      } else {
        onNotify(
          `Resultado: ${res.scorePct}% (${res.correctCount}/${res.totalQuestions}). Nota mínima exigida: ${openExam.minScorePct}%.`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao enviar prova.');
    } finally {
      setBusy(false);
    }
  }

  const roleTitle =
    world.barPresidentId === me.userId
      ? 'Presidente da Ordem dos Advogados'
      : world.barVicePresidentId === me.userId
      ? 'Vice-Presidente da Ordem dos Advogados'
      : 'Advogado(a) Habilitado(a)';

  return (
    <div className="space-y-4">
      {/* Header & Admin Action */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#D4AF37]" />
            <h3 className="font-display text-lg font-bold text-white">
              Exame da Ordem &amp; Registro Profissional
            </h3>
          </div>
          {canManageExams && !hideBuilderButton && (
            <button
              type="button"
              onClick={() => setShowBuilder((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showBuilder ? 'Fechar Construtor' : 'Criar Novo Exame'}</span>
            </button>
          )}
        </div>

        {/* President / Admin Builder */}
        {canManageExams && showBuilder && (
          <form
            onSubmit={handlePublishExam}
            className="p-4 rounded-2xl bg-[#122354] border border-[#D4AF37]/40 space-y-4 text-xs"
          >
            <div className="font-bold text-[#F5D77A] text-sm">
              Painel da Presidência — Criar Novo Exame da Ordem
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-slate-300 font-semibold">Título do Exame</span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: XLII Exame Unificado da Ordem dos Advogados"
                  className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="text-slate-300 font-semibold">Instruções / Edital (opcional)</span>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Orientações aos candidatos..."
                  className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Nota Mínima (%)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={minScorePct}
                  onChange={(e) => setMinScorePct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white font-mono-num"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Prazo de Encerramento (opcional)</span>
                <input
                  type="datetime-local"
                  value={deadlineLocal}
                  onChange={(e) => setDeadlineLocal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                />
              </label>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Questões ({questions.length})</span>
                <button
                  type="button"
                  onClick={() => setQuestions((prev) => [...prev, makeEmptyQuestion(prev.length)])}
                  className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#F5D77A] font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Questão
                </button>
              </div>

              {questions.map((q, qIdx) => (
                <div key={q.id} className="p-3.5 rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/40 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#F5D77A]">Questão {qIdx + 1}</span>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                        className="text-rose-300 hover:text-rose-200 flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remover
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={q.prompt}
                    onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                    placeholder="Enunciado completo da questão..."
                    className="w-full px-3 py-2 rounded-lg bg-[#122354] border border-white/15 text-white"
                  />
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-slate-400">
                      Alternativas (marque o botão da resposta correta):
                    </div>
                    {q.options.map((opt, oIdx) => (
                      <div key={oIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`correct_${q.id}`}
                          checked={q.correctIndex === oIdx}
                          onChange={() => updateQuestion(qIdx, { correctIndex: oIdx })}
                          title="Marcar como resposta correta"
                        />
                        <span className="font-mono-num text-[#F5D77A] w-4">
                          {String.fromCharCode(65 + oIdx)})
                        </span>
                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                          placeholder={`Alternativa ${String.fromCharCode(65 + oIdx)}`}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#122354] border border-white/15 text-white"
                        />
                        {q.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeOption(qIdx, oIdx)}
                            className="text-slate-400 hover:text-rose-300 px-1"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    {q.options.length < 6 && (
                      <button
                        type="button"
                        onClick={() => addOption(qIdx)}
                        className="text-[11px] text-sky-300 hover:underline pt-1"
                      >
                        + Adicionar alternativa
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] font-bold disabled:opacity-50"
            >
              Publicar Exame da Ordem Oficial
            </button>
          </form>
        )}

        {/* Active Exam Management Banner for President */}
        {canManageExams && openStatusExam && (
          <div className="p-3.5 rounded-xl bg-[#122354] border border-[#D4AF37]/30 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-[#F5D77A]">
                Exame Vigente: {openStatusExam.title}
              </div>
              <div className="text-slate-400 mt-0.5">
                {openStatusExam.questions.length} questão(ões) · Mínimo {openStatusExam.minScorePct}% · {(openStatusExam.attempts || []).length} submissão(ões)
                {openStatusExam.deadlineAt && Date.now() > openStatusExam.deadlineAt ? ' · Prazo expirado (aguardando encerramento)' : ''}
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCloseExam(openStatusExam.id)}
              className="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white font-bold"
            >
              Encerrar Exame
            </button>
          </div>
        )}

        {/* Candidate Flow */}
        {isMeBarApproved && (
          <div className="space-y-3">
            <BarLicenseCard
              citizen={me}
              roleTitle={roleTitle}
              barStatus={myBarStatus}
              barExams={barExams}
              notaryDocs={notaryDocs}
              canSign={isBarPresident && !me.barLicenseSignedBy}
              signing={busy}
              onSign={async () => {
                setBusy(true);
                try {
                  const next = await signBarLicense(me.userId, sessionToken);
                  onSnapshot(next);
                  onNotify('Carteira da Ordem assinada oficialmente pelo Presidente da Ordem!');
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Erro ao assinar carteira profissional.');
                } finally {
                  setBusy(false);
                }
              }}
            />
            <p
              className={`text-xs leading-relaxed ${
                myBarStatus.status === 'active'
                  ? 'text-emerald-100/90'
                  : myBarStatus.status === 'suspended'
                  ? 'text-amber-200'
                  : 'text-rose-200'
              }`}
            >
              {myBarStatus.status === 'active'
                ? 'Seu registro na Ordem dos Advogados do Reino Unido está ativo e averbado na Gazeta Real.'
                : myBarStatus.status === 'suspended'
                ? `Sua Carteira da Ordem encontra-se temporariamente suspensa pelo Tribunal de Ética.${myBarStatus.reason ? ` Motivo: ${myBarStatus.reason}` : ''}`
                : `Sua Carteira da Ordem foi cassada pelo Tribunal de Ética.${myBarStatus.reason ? ` Motivo: ${myBarStatus.reason}` : ''}`}
            </p>
          </div>
        )}

        {!openExam ? (
          !isMeBarApproved ? (
            <div className="p-5 rounded-2xl bg-[#122354] border border-white/10 text-center space-y-2">
              <ScrollText className="w-7 h-7 text-[#D4AF37]/60 mx-auto" />
              <p className="text-xs sm:text-sm font-semibold text-slate-200 leading-relaxed">
                Nenhum Exame da Ordem aberto no momento. Aguarde convocação da Presidência da Ordem
              </p>
            </div>
          ) : null
        ) : !isMeBarApproved && (myAttempt || lastResult) ? (
          (() => {
            const res = myAttempt || lastResult!;
            return (
              <div
                className={`p-4 rounded-2xl border space-y-1.5 text-xs ${
                  res.passed
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-100'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5 text-sm">
                  {res.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-300" />
                  )}
                  <span>
                    {res.passed
                      ? `Aprovado(a) com ${res.scorePct}% (${res.correctCount}/${res.totalQuestions})`
                      : `Não atingiu a nota mínima (${res.scorePct}% · ${res.correctCount}/${res.totalQuestions})`}
                  </span>
                </div>
                <p className="text-[11px] opacity-90">
                  {res.passed
                    ? 'Sua habilitação profissional foi emitida e publicada na Gazeta Real.'
                    : `A nota mínima exigida pela Presidência neste exame é ${openExam.minScorePct}%. Aguarde nova convocação oficial.`}
                </p>
              </div>
            );
          })()
        ) : (
          <div className="space-y-3.5 text-xs">
            {/* Card Principal do Exame Aberto */}
            <div className="p-4 rounded-2xl bg-[#122354] border border-[#D4AF37]/45 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span>Exame da Ordem Aberto · Inscrições Ativas</span>
                  </div>
                  <div className="font-display font-bold text-white text-base leading-snug">
                    {openExam.title}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#F5D77A] font-mono-num text-[11px] font-bold shrink-0">
                  Mínimo {openExam.minScorePct}%
                </span>
              </div>

              {openExam.description && (
                <p className="text-slate-200 leading-relaxed">{openExam.description}</p>
              )}

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#F5D77A]">
                <span className="font-mono-num font-semibold">
                  {openExam.questions.length} questão(ões)
                </span>
                <span className="font-mono-num">
                  {(openExam.attempts || []).length} candidato(s) avaliado(s)
                </span>
                {openExam.deadlineAt && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Até {new Date(openExam.deadlineAt).toLocaleString('pt-BR')}
                  </span>
                )}
              </div>

              {!isMeBarApproved && startedExamId !== openExam.id && (
                <button
                  type="button"
                  onClick={() => {
                    setAnswers({});
                    setStartedExamId(openExam.id);
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
                >
                  <Award className="w-4 h-4" />
                  <span>Iniciar Prova do Exame da Ordem</span>
                </button>
              )}
            </div>

            {/* Formulário da Prova após Iniciar */}
            {!isMeBarApproved && startedExamId === openExam.id && (
              <form onSubmit={handleSubmitCandidate} className="space-y-3.5">
                {openExam.questions.map((q, qIdx) => (
                  <div
                    key={q.id}
                    className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2"
                  >
                    <div className="font-bold text-white">
                      {qIdx + 1}. {q.prompt}
                    </div>
                    {q.options.map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className="flex items-start gap-2 cursor-pointer text-[var(--ink-soft)] hover:text-white"
                      >
                        <input
                          type="radio"
                          name={`cand_q_${q.id}`}
                          checked={answers[qIdx] === oIdx}
                          onChange={() => setAnswers((p) => ({ ...p, [qIdx]: oIdx }))}
                          className="mt-0.5"
                        />
                        <span>
                          <strong className="text-[#F5D77A] mr-1">
                            {String.fromCharCode(65 + oIdx)})
                          </strong>
                          {opt}
                        </span>
                      </label>
                    ))}
                  </div>
                ))}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] font-bold disabled:opacity-50"
                >
                  Enviar Prova do Exame da Ordem
                </button>
              </form>
            )}
          </div>
        )}

        {/* Recent Attempts Summary for President/Admin */}
        {canManageExams && openExam && (openExam.attempts || []).length > 0 && (
          <div className="pt-3 border-t border-white/10 space-y-2 text-xs">
            <div className="font-bold text-slate-300">
              Submissões Recebidas ({openExam.attempts.length})
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {openExam.attempts.map((a) => (
                <div
                  key={a.userId}
                  className="px-3 py-2 rounded-lg bg-[#122354] border border-white/10 flex items-center justify-between gap-2"
                >
                  <span className="font-semibold text-white truncate">{a.politicalName}</span>
                  <span
                    className={`font-mono-num font-bold shrink-0 ${
                      a.passed ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {a.scorePct}% ({a.correctCount}/{a.totalQuestions}) · {a.passed ? 'Aprovado' : 'Reprovado'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface BarExamBuilderModalProps {
  open: boolean;
  canManageExams: boolean;
  sessionToken: string | null;
  onClose: () => void;
  onCreated?: () => void;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

export function BarExamBuilderModal({
  open,
  canManageExams,
  sessionToken,
  onClose,
  onCreated,
  onSnapshot,
  onNotify,
}: BarExamBuilderModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [minScorePct, setMinScorePct] = useState('70');
  const [deadlineLocal, setDeadlineLocal] = useState('');
  const [questions, setQuestions] = useState<DraftQuestion[]>([makeEmptyQuestion(0)]);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  function updateQuestion(idx: number, patch: Partial<DraftQuestion>) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function updateOption(qIdx: number, oIdx: number, value: string) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...q.options];
        nextOpts[oIdx] = value;
        return { ...q, options: nextOpts };
      })
    );
  }

  function addOption(qIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => (i === qIdx && q.options.length < 6 ? { ...q, options: [...q.options, ''] } : q))
    );
  }

  function removeOption(qIdx: number, oIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || q.options.length <= 2) return q;
        const nextOpts = q.options.filter((_, idx) => idx !== oIdx);
        const nextCorrect = Math.min(q.correctIndex, nextOpts.length - 1);
        return { ...q, options: nextOpts, correctIndex: nextCorrect };
      })
    );
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      onNotify('Informe o título oficial do Exame da Ordem.');
      return;
    }
    setBusy(true);
    try {
      const payloadQuestions: BarExamQuestion[] = questions.map((q) => {
        const indexed = q.options
          .map((o, idx) => ({ text: o.trim(), idx }))
          .filter((item) => item.text.length > 0);
        const mappedCorrect = indexed.findIndex((item) => item.idx === q.correctIndex);
        return {
          id: q.id,
          prompt: q.prompt,
          options: indexed.map((item) => item.text),
          correctIndex: mappedCorrect >= 0 ? mappedCorrect : 0,
        };
      });
      const deadlineAt = deadlineLocal ? new Date(deadlineLocal).getTime() : null;
      const next = await createBarExam(
        {
          title: title.trim(),
          description: description.trim(),
          minScorePct: Number(minScorePct) || 70,
          deadlineAt: deadlineAt && Number.isFinite(deadlineAt) ? deadlineAt : null,
          questions: payloadQuestions,
        },
        sessionToken
      );
      onSnapshot(next);
      setTitle('');
      setDescription('');
      setMinScorePct('70');
      setDeadlineLocal('');
      setQuestions([makeEmptyQuestion(0)]);
      onClose();
      onCreated?.();
      onNotify('Exame da Ordem publicado na subaba Exame e divulgado na Gazeta Real!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar Exame da Ordem.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#122354] border border-[#d4af37]/50 shadow-2xl p-5 space-y-4 text-xs text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#D4AF37]" />
            <h3 className="font-display text-base sm:text-lg font-bold text-[#F5D77A]">
              Convocar Exame da Ordem
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!canManageExams ? (
          <div className="p-4 rounded-xl bg-[#122354] border border-white/10 text-slate-300 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span>Exclusivo para a Presidência da Ordem dos Advogados ou a Administradora.</span>
          </div>
        ) : (
          <form onSubmit={handlePublish} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-slate-300 font-semibold">Título do Exame</span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: XLII Exame Unificado da Ordem dos Advogados"
                  className="w-full px-3 py-2 rounded-xl bg-[#122354] border border-white/15 text-white"
                />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="text-slate-300 font-semibold">Instruções / Edital (opcional)</span>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Orientações aos candidatos..."
                  className="w-full px-3 py-2 rounded-xl bg-[#122354] border border-white/15 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Nota Mínima (%)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={minScorePct}
                  onChange={(e) => setMinScorePct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#122354] border border-white/15 text-white font-mono-num"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Prazo de Encerramento (opcional)</span>
                <input
                  type="datetime-local"
                  value={deadlineLocal}
                  onChange={(e) => setDeadlineLocal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#122354] border border-white/15 text-white"
                />
              </label>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Questões ({questions.length})</span>
                <button
                  type="button"
                  onClick={() => setQuestions((prev) => [...prev, makeEmptyQuestion(prev.length)])}
                  className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#F5D77A] font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Questão
                </button>
              </div>

              {questions.map((q, qIdx) => (
                <div key={q.id} className="p-3.5 rounded-xl bg-[#122354] border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#F5D77A]">Questão {qIdx + 1}</span>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                        className="text-rose-300 hover:text-rose-200 flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remover
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={q.prompt}
                    onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                    placeholder="Enunciado completo da questão..."
                    className="w-full px-3 py-2 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                  />
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-slate-400">
                      Alternativas (marque o botão da resposta correta):
                    </div>
                    {q.options.map((opt, oIdx) => (
                      <div key={oIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`modal_correct_${q.id}`}
                          checked={q.correctIndex === oIdx}
                          onChange={() => updateQuestion(qIdx, { correctIndex: oIdx })}
                          title="Marcar como resposta correta"
                        />
                        <span className="font-mono-num text-[#F5D77A] w-4">
                          {String.fromCharCode(65 + oIdx)})
                        </span>
                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                          placeholder={`Alternativa ${String.fromCharCode(65 + oIdx)}`}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#182C61]/85 border border-[#D4AF37]/40 text-white"
                        />
                        {q.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeOption(qIdx, oIdx)}
                            className="text-slate-400 hover:text-rose-300 px-1"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    {q.options.length < 6 && (
                      <button
                        type="button"
                        onClick={() => addOption(qIdx)}
                        className="text-[11px] text-sky-300 hover:underline pt-1"
                      >
                        + Adicionar alternativa
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] font-bold disabled:opacity-50"
            >
              Publicar Exame da Ordem Oficial
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
