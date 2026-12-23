import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  GraduationCap,
  Landmark,
  Scale,
  ShieldCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  PUBLIC_UNIVERSITIES_UK,
  UNIVERSITY_DISCIPLINES,
  formatGBP,
  getNation,
  getUniversityDisciplineLabel,
  type UniversityDiscipline,
} from '../../data/ukData';
import type { Citizen, Company, GameSnapshot, UniversityDiploma, WorldState } from '../../types/game';
import {
  appointUniversityStaff,
  createUniversityCourse,
  enrollUniversityCourse,
  finalizeUniversityCourse,
  gradeUniversityStudent,
  updateUniversitySettings,
} from '../../services/worldService';
import {
  canAppointUniversityRector,
  ensurePublicUniversitiesInList,
  isUniversityExecutive,
  isUniversityProfessorOrExecutive,
} from '../../utils/universityHelpers';
import { BritishDiplomaCard, ExpandedDiplomaModal } from '../UkIdentityCard';
import { InstitutionLogo } from '../InstitutionLogo';

interface UniversitiesPanelProps {
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  companies: Company[];
  busy: boolean;
  setBusy: React.Dispatch<React.SetStateAction<boolean>>;
  sessionToken: string | null;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
  onOpenCompanies: () => void;
}

const DURATION_PRESETS: { label: string; hours: number }[] = [
  { label: '6 horas (Intensivo)', hours: 6 },
  { label: '12 horas (Curta Duração)', hours: 12 },
  { label: '24 horas (Formação Superior)', hours: 24 },
  { label: '48 horas (Bacharelado)', hours: 48 },
  { label: '72 horas (Pós-Graduação)', hours: 72 },
  { label: '7 dias / 168h (Mestrado)', hours: 168 },
];

export const UniversitiesPanel: React.FC<UniversitiesPanelProps> = ({
  world,
  me,
  citizens,
  companies,
  busy,
  setBusy,
  sessionToken,
  onSnapshot,
  onNotify,
  onOpenCompanies,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'public' | 'private'>('all');
  const [expandedManagement, setExpandedManagement] = useState<Record<string, boolean>>({});
  const [expandedRegulation, setExpandedRegulation] = useState<Record<string, boolean>>({});
  const [selectedDiploma, setSelectedDiploma] = useState<UniversityDiploma | null>(null);

  const [settingsDrafts, setSettingsDrafts] = useState<
    Record<string, { entryFee: string; courseFee: string; minuta: string }>
  >({});
  const [staffDrafts, setStaffDrafts] = useState<
    Record<string, { rectorUid: string; profUid: string; profSalary: string }>
  >({});
  const [courseDrafts, setCourseDrafts] = useState<
    Record<
      string,
      {
        title: string;
        area: UniversityDiscipline;
        durationHours: number;
        endsAt: string;
        tuitionFee: string;
        pop: string;
      }
    >
  >({});

  const allUniversities = useMemo(() => {
    const hydrated = ensurePublicUniversitiesInList(companies);
    return hydrated
      .filter((c) => c.sector === 'education' && c.authorized)
      .sort((a, b) => {
        const aPub = a.isPublicUniversity || a.isStateOwned ? 0 : 1;
        const bPub = b.isPublicUniversity || b.isStateOwned ? 0 : 1;
        if (aPub !== bPub) return aPub - bPub;
        return a.name.localeCompare(b.name, 'pt-BR');
      });
  }, [companies]);

  const filteredUniversities = useMemo(() => {
    if (filterKind === 'public') {
      return allUniversities.filter((u) => u.isPublicUniversity || u.isStateOwned);
    }
    if (filterKind === 'private') {
      return allUniversities.filter((u) => !u.isPublicUniversity && !u.isStateOwned);
    }
    return allUniversities;
  }, [allUniversities, filterKind]);

  const activeCitizens = useMemo(
    () =>
      citizens
        .filter((c) => !c.isRoyalty && c.approvalStatus === 'approved' && !c.suspended)
        .sort((a, b) => a.politicalName.localeCompare(b.politicalName, 'pt-BR')),
    [citizens]
  );

  const publicCount = allUniversities.filter((u) => u.isPublicUniversity || u.isStateOwned).length;
  const privateCount = allUniversities.length - publicCount;

  async function handleSaveSettings(uni: Company) {
    const draft = settingsDrafts[uni.id] || {
      entryFee: String(uni.universityEnrollmentFeeGBP ?? 80),
      courseFee: String(uni.defaultCourseFeeGBP ?? 200),
      minuta: uni.regulationMinuta || '',
    };
    setBusy(true);
    try {
      const next = await updateUniversitySettings(
        uni.id,
        {
          universityEnrollmentFeeGBP: Math.max(0, Number(draft.entryFee) || 0),
          defaultCourseFeeGBP: Math.max(0, Number(draft.courseFee) || 0),
          regulationMinuta: draft.minuta.trim(),
        },
        sessionToken
      );
      onSnapshot(next);
      onNotify(`Taxas e minuta da ${uni.name} atualizadas com sucesso!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao atualizar configurações da universidade.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppointRector(uni: Company) {
    const draft = staffDrafts[uni.id];
    const uid = draft?.rectorUid;
    if (!uid) {
      onNotify('Selecione um cidadão para nomear como Reitor (Vice-Chanceler).');
      return;
    }
    setBusy(true);
    try {
      const next = await appointUniversityStaff(uni.id, uid, 'reitor', 0, sessionToken);
      onSnapshot(next);
      onNotify(`Reitor (Vice-Chanceler) nomeado para a ${uni.name}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao nomear Reitor.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDismissRector(uni: Company) {
    setBusy(true);
    try {
      const next = await appointUniversityStaff(uni.id, uni.presidentId || '', 'exonerar_reitor', 0, sessionToken);
      onSnapshot(next);
      onNotify(`Reitor(a) exonerado(a) da ${uni.name}. Cargo declarado vacante.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao exonerar Reitor.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppointProfessor(uni: Company) {
    const draft = staffDrafts[uni.id];
    const uid = draft?.profUid;
    if (!uid) {
      onNotify('Selecione um cidadão para nomear como Professor(a).');
      return;
    }
    const salary = Math.max(0, Number(draft?.profSalary) || 120);
    setBusy(true);
    try {
      const next = await appointUniversityStaff(uni.id, uid, 'professor', salary, sessionToken);
      onSnapshot(next);
      setStaffDrafts((p) => ({
        ...p,
        [uni.id]: { ...(p[uni.id] || { rectorUid: '', profUid: '', profSalary: '120' }), profUid: '' },
      }));
      onNotify(`Professor(a) nomeado(a) no corpo docente da ${uni.name}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao nomear Professor(a).');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveProfessor(uni: Company, uid: string) {
    setBusy(true);
    try {
      const next = await appointUniversityStaff(uni.id, uid, 'remover', 0, sessionToken);
      onSnapshot(next);
      onNotify('Docente desligado(a) do corpo de professores.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao desligar professor.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCourse(uni: Company) {
    const defaultFee = uni.defaultCourseFeeGBP ?? 200;
    const d = courseDrafts[uni.id] || {
      title: '',
      area: 'direito' as UniversityDiscipline,
      durationHours: 24,
      endsAt: '',
      tuitionFee: String(defaultFee),
      pop: '20',
    };
    if (!d.title.trim()) {
      onNotify('Informe o nome do curso antes de publicar.');
      return;
    }
    const endsAtTs = d.endsAt ? new Date(d.endsAt).getTime() : undefined;
    const presetLabel =
      DURATION_PRESETS.find((p) => p.hours === d.durationHours)?.label || `${d.durationHours} horas`;
    setBusy(true);
    try {
      const next = await createUniversityCourse(
        uni.id,
        {
          title: d.title.trim(),
          area: d.area,
          durationHours: d.durationHours,
          durationLabel: presetLabel,
          enrollmentFeeGBP: uni.universityEnrollmentFeeGBP ?? 0,
          tuitionFeeGBP: Math.max(0, Number(d.tuitionFee) || defaultFee),
          endsAt: endsAtTs && Number.isFinite(endsAtTs) ? endsAtTs : undefined,
          bonusPopularity: Math.max(5, Math.min(40, Number(d.pop) || 20)),
        },
        sessionToken
      );
      onSnapshot(next);
      setCourseDrafts((p) => ({
        ...p,
        [uni.id]: {
          title: '',
          area: d.area,
          durationHours: d.durationHours,
          endsAt: '',
          tuitionFee: String(defaultFee),
          pop: '20',
        },
      }));
      onNotify(`Novo curso publicado na ${uni.name}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao criar curso universitário.');
    } finally {
      setBusy(false);
    }
  }

  async function handleEnroll(uni: Company, courseId: string) {
    setBusy(true);
    try {
      const next = await enrollUniversityCourse(uni.id, courseId, sessionToken);
      onSnapshot(next);
      onNotify(
        `Matrícula confirmada na ${uni.name}! Taxas creditadas diretamente no caixa da universidade.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao matricular no curso.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGrade(
    uni: Company,
    courseId: string,
    studentUid: string,
    grade: 'aprovado' | 'reprovado'
  ) {
    setBusy(true);
    try {
      const next = await gradeUniversityStudent(uni.id, courseId, studentUid, grade, sessionToken);
      onSnapshot(next);
      onNotify(
        grade === 'aprovado'
          ? 'Aluno(a) aprovado(a) e Diploma Oficial emitido no perfil!'
          : 'Aluno(a) marcado(a) como reprovado(a).'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao avaliar aluno.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalize(uni: Company, courseId: string) {
    setBusy(true);
    try {
      const next = await finalizeUniversityCourse(uni.id, courseId, sessionToken);
      onSnapshot(next);
      onNotify('Turma encerrada e diplomas pendentes emitidos!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao encerrar turma.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Career Requirements Guide */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4" /> Sistema Universitário do Reino Unido
            </div>
            <h2 className="font-display text-xl font-bold mt-0.5">
              Universidades Públicas & Privadas
            </h2>
            <p className="text-xs text-[var(--ink-soft)] mt-1 max-w-3xl">
              Matricule-se em instituições reais (Oxford, Cambridge, LSE, Edimburgo) ou universidades privadas fundadas
              por cidadãos. Toda taxa de entrada e curso vai diretamente para o caixa da universidade, e a aprovação
              emitida pelos Professores ou Reitor garante o Diploma Oficial no seu perfil.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCompanies}
            className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap"
          >
            + Fundar Universidade Privada
          </button>
        </div>

        {/* Career Diploma Requirements */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[var(--paper)] border border-indigo-400/30 space-y-1">
            <div className="font-bold text-indigo-300 flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5" /> Judiciário (Suprema Corte & Promotoria)
            </div>
            <p className="text-[11px] text-[var(--ink-soft)]">
              Exige <strong>Diploma em Direito</strong> para indicação e posse via Sabatina.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--paper)] border border-amber-400/30 space-y-1">
            <div className="font-bold text-amber-300 flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5" /> Banco Central (Comitê Monetário)
            </div>
            <p className="text-[11px] text-[var(--ink-soft)]">
              Exige <strong>Diploma em Economia ou Finanças Públicas</strong> emitido por universidade.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--paper)] border border-emerald-400/30 space-y-1">
            <div className="font-bold text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Tribunal de Contas (NAO)
            </div>
            <p className="text-[11px] text-[var(--ink-soft)]">
              Exige <strong>Economia, Finanças, Administração, Ciências Políticas ou Direito</strong>.
            </p>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => setFilterKind('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              filterKind === 'all'
                ? 'bg-indigo-600 text-white'
                : 'bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)]'
            }`}
          >
            Todas ({allUniversities.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterKind('public')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              filterKind === 'public'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)]'
            }`}
          >
            Instituições Públicas ({publicCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterKind('private')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              filterKind === 'private'
                ? 'bg-emerald-600 text-white'
                : 'bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)]'
            }`}
          >
            Privadas ({privateCount})
          </button>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left/Main: Universities List */}
        <div className="lg:col-span-8 space-y-4">
          {filteredUniversities.length === 0 ? (
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-6 text-center space-y-2">
              <p className="text-sm font-bold">Nenhuma universidade encontrada neste filtro.</p>
              <p className="text-xs text-[var(--ink-soft)]">
                Solicite um Certificado de Incorporação de Educação Superior na Companies House para fundar uma
                universidade privada.
              </p>
            </div>
          ) : (
            filteredUniversities.map((uni) => {
              const isPublic = Boolean(uni.isPublicUniversity || uni.isStateOwned);
              const pubMeta = PUBLIC_UNIVERSITIES_UK.find((p) => p.companyId === uni.id);
              const isExec = isUniversityExecutive(uni, world, me);
              const canRector = canAppointUniversityRector(uni, world, me);
              const isStaffOrExec = isUniversityProfessorOrExecutive(uni, world, me);

              const entryFee = uni.universityEnrollmentFeeGBP ?? (isPublic ? 80 : 50);
              const defaultCourseFee = uni.defaultCourseFeeGBP ?? (isPublic ? 250 : 150);
              const alreadyEnrolledInUni = (uni.enrolledStudentIds || []).includes(me.userId);
              const showMgmt = Boolean(expandedManagement[uni.id]);
              const showReg = Boolean(expandedRegulation[uni.id]);

              const sDraft = settingsDrafts[uni.id] || {
                entryFee: String(entryFee),
                courseFee: String(defaultCourseFee),
                minuta: uni.regulationMinuta || '',
              };
              const stDraft = staffDrafts[uni.id] || {
                rectorUid: uni.presidentId || '',
                profUid: '',
                profSalary: '120',
              };
              const cDraft = courseDrafts[uni.id] || {
                title: '',
                area: 'direito' as UniversityDiscipline,
                durationHours: 24,
                endsAt: '',
                tuitionFee: String(defaultCourseFee),
                pop: '20',
              };

              const professors = uni.employees || [];
              const courses = uni.courses || [];

              return (
                <div
                  key={uni.id}
                  className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-4"
                >
                  {/* University Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <InstitutionLogo
                        company={uni}
                        sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                        roundedClass="rounded-2xl"
                        borderClass="border border-[#d4af37]/55"
                        textClass="text-lg"
                        showShadow
                      />
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              isPublic
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            }`}
                          >
                            {isPublic ? 'Instituição Pública' : 'Instituição Privada'}
                          </span>
                          <span className="text-[11px] font-mono-num text-[var(--ink-soft)]">
                            {uni.companyNumber || uni.id}
                          </span>
                          <span className="text-[11px] text-[var(--ink-soft)]">
                            · {pubMeta ? `${pubMeta.city}, ` : ''}
                            {getNation(uni.nation).name}
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-white leading-tight">
                          {uni.name}
                        </h3>
                        {pubMeta && (
                          <div className="text-[11px] text-sky-300 font-semibold">{pubMeta.prestige}</div>
                        )}
                      <div className="text-xs text-[var(--ink-soft)] flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          Mantenedora / Dono: <strong className="text-white">{uni.ownerName}</strong>
                        </span>
                        <span>
                          Reitor (Vice-Chanceler):{' '}
                          <strong className="text-amber-200">
                            {uni.presidentName || (isPublic ? 'Vacante (Ministério da Educação / PM)' : uni.ownerName)}
                          </strong>
                        </span>
                        <span>
                          Docentes: <strong className="text-white">{professors.length}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                    {/* Financial Badges */}
                    <div className="flex flex-wrap gap-2 text-right">
                      <div className="px-3 py-1.5 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
                        <div className="text-[10px] text-[var(--ink-soft)]">Caixa da Universidade</div>
                        <div className="text-xs font-bold font-mono-num text-emerald-300">
                          {formatGBP(uni.cashGBP)}
                        </div>
                      </div>
                      <div className="px-3 py-1.5 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
                        <div className="text-[10px] text-[var(--ink-soft)]">Taxa de Entrada</div>
                        <div className="text-xs font-bold font-mono-num text-amber-300">
                          {alreadyEnrolledInUni ? 'Já matriculado (£0)' : formatGBP(entryFee)}
                        </div>
                      </div>
                      <div className="px-3 py-1.5 rounded-xl bg-[var(--paper)] border border-[var(--line)]">
                        <div className="text-[10px] text-[var(--ink-soft)]">Taxa Padrão/Curso</div>
                        <div className="text-xs font-bold font-mono-num text-sky-300">
                          {formatGBP(defaultCourseFee)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Toolbar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedRegulation((p) => ({ ...p, [uni.id]: !p[uni.id] }))
                      }
                      className="px-3 py-1.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs font-bold flex items-center gap-1.5 hover:border-amber-400/50"
                    >
                      <FileText className="w-3.5 h-3.5 text-amber-300" />
                      {showReg ? 'Ocultar Minuta & Regulamento' : 'Ler Minuta & Regulamento'}
                    </button>

                    {isExec && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedManagement((p) => ({ ...p, [uni.id]: !p[uni.id] }))
                        }
                        className="px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1.5 hover:bg-amber-400/25"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        {showMgmt ? 'Fechar Gestão da Reitoria' : 'Gerir Taxas, Professores & Minuta'}
                      </button>
                    )}

                    {professors.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-soft)] ml-auto">
                        <Users className="w-3.5 h-3.5 text-sky-300" />
                        <span>Corpo Docente:</span>
                        {professors.map((prof) => (
                          <span
                            key={prof.userId}
                            className="px-2 py-0.5 rounded bg-[var(--paper)] border border-[var(--line)] text-white font-semibold"
                          >
                            {prof.nome}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Minuta / Regulamento Expandable */}
                  {showReg && (
                    <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-amber-400/25 text-xs space-y-1.5">
                      <div className="font-bold text-amber-300 flex items-center justify-between">
                        <span>Minuta Oficial & Regulamento Acadêmico</span>
                        {uni.regulationUpdatedBy && (
                          <span className="text-[10px] font-normal text-[var(--ink-soft)]">
                            Atualizada por {uni.regulationUpdatedBy}
                          </span>
                        )}
                      </div>
                      <p className="text-[var(--ink-soft)] whitespace-pre-line leading-relaxed">
                        {uni.regulationMinuta ||
                          'Nenhum regulamento específico publicado até o momento. Aplicam-se as normas gerais do Ministério da Educação.'}
                      </p>
                    </div>
                  )}

                  {/* Nomear / Exonerar Reitor — visível exclusivamente para PM, Ministro da Educação ou Administrador */}
                  {canRector && (
                    <div className="p-3.5 rounded-xl bg-sky-950/35 border border-sky-400/35 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-sky-300 flex items-center gap-1.5">
                          <UserPlus className="w-3.5 h-3.5" />
                          Nomear / Exonerar Reitor (Vice-Chanceler)
                        </div>
                        {uni.presidentId && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDismissRector(uni)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-[11px] font-bold"
                          >
                            Exonerar Reitor Atual
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={stDraft.rectorUid}
                          onChange={(e) =>
                            setStaffDrafts((p) => ({
                              ...p,
                              [uni.id]: { ...stDraft, rectorUid: e.target.value },
                            }))
                          }
                          className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)]"
                        >
                          <option value="">Selecione um cidadão...</option>
                          {activeCitizens.map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.politicalName} ({c.party === 'IND' ? 'Sem partido' : c.party})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAppointRector(uni)}
                          className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold whitespace-nowrap"
                        >
                          Nomear Reitor
                        </button>
                      </div>
                      {!uni.presidentId && isPublic && (
                        <p className="text-[11px] text-amber-200/85">
                          Reitoria vacante. Nomeie um(a) Reitor(a) para habilitar a gestão interna, taxas e contratação docente.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Management Panel (Somente Reitor nomeado, Dono privado ou Administrador) */}
                  {isExec && showMgmt && (
                    <div className="p-4 rounded-xl bg-slate-950/60 border border-amber-400/35 space-y-4 text-xs">
                      <div className="font-bold text-amber-300 flex items-center gap-1.5">
                        <UserPlus className="w-4 h-4" /> Administração da Reitoria · Taxas, Docentes & Minuta
                      </div>

                      {/* Fees & Minuta */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] text-[var(--ink-soft)] mb-1">
                            Taxa de Matrícula / Entrada (£)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={sDraft.entryFee}
                            onChange={(e) =>
                              setSettingsDrafts((p) => ({
                                ...p,
                                [uni.id]: { ...sDraft, entryFee: e.target.value },
                              }))
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[var(--ink-soft)] mb-1">
                            Taxa Padrão de Cada Curso (£)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={sDraft.courseFee}
                            onChange={(e) =>
                              setSettingsDrafts((p) => ({
                                ...p,
                                [uni.id]: { ...sDraft, courseFee: e.target.value },
                              }))
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] font-mono-num"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] text-[var(--ink-soft)] mb-1">
                            Minuta / Regulamento da Universidade
                          </label>
                          <textarea
                            rows={3}
                            value={sDraft.minuta}
                            onChange={(e) =>
                              setSettingsDrafts((p) => ({
                                ...p,
                                [uni.id]: { ...sDraft, minuta: e.target.value },
                              }))
                            }
                            placeholder="Redija as normas de matrícula, critérios de avaliação e expedição de diplomas..."
                            className="w-full px-3 py-2 rounded-lg bg-[var(--card)] border border-[var(--line)]"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveSettings(uni)}
                        className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold"
                      >
                        Salvar Taxas & Minuta
                      </button>

                      {/* Staff Appointments */}
                      <div className="pt-3 border-t border-[var(--line)] space-y-2">
                        <div className="space-y-2">
                          <div className="font-bold text-emerald-300">Nomear Professor(a)</div>
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={stDraft.profUid}
                              onChange={(e) =>
                                setStaffDrafts((p) => ({
                                  ...p,
                                  [uni.id]: { ...stDraft, profUid: e.target.value },
                                }))
                              }
                              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)]"
                            >
                              <option value="">Selecione um docente...</option>
                              {activeCitizens.map((c) => (
                                <option key={c.userId} value={c.userId}>
                                  {c.politicalName}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min={0}
                              value={stDraft.profSalary}
                              onChange={(e) =>
                                setStaffDrafts((p) => ({
                                  ...p,
                                  [uni.id]: { ...stDraft, profSalary: e.target.value },
                                }))
                              }
                              title="Salário base £"
                              placeholder="Salário £"
                              className="w-20 px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] font-mono-num"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleAppointProfessor(uni)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold whitespace-nowrap"
                            >
                              + Professor
                            </button>
                          </div>
                        </div>
                      </div>

                      {professors.length > 0 && (
                        <div className="pt-2 border-t border-[var(--line)] flex flex-wrap gap-2">
                          {professors.map((prof) => (
                            <div
                              key={prof.userId}
                              className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)]"
                            >
                              <span>
                                {prof.nome} · <span className="text-[var(--ink-soft)]">{formatGBP(prof.salaryGBP)}</span>
                              </span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRemoveProfessor(uni, prof.userId)}
                                className="text-rose-400 hover:text-rose-300 font-bold"
                                title="Remover professor"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Courses List */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" /> Cursos Ofertados ({courses.length})
                    </div>

                    {courses.length === 0 ? (
                      <div className="p-3 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)]">
                        Nenhum curso ativo nesta universidade ainda. O Reitor ou os Professores podem publicar novos
                        cursos abaixo.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {courses.map((course) => {
                          const enrolled = (course.enrolledUserIds || []).includes(me.userId);
                          const myGrade = course.studentGrades?.[me.userId];
                          const courseFee = course.tuitionFeeGBP ?? course.costGBP ?? defaultCourseFee;
                          const effectiveEntryFee = alreadyEnrolledInUni ? 0 : entryFee;
                          const totalToPay = effectiveEntryFee + courseFee;
                          const deadlinePassed = Boolean(course.endsAt && Date.now() >= course.endsAt);

                          return (
                            <div
                              key={course.id}
                              className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-2.5 text-xs"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 text-[10px] font-bold">
                                      {getUniversityDisciplineLabel(course.area)}
                                    </span>
                                    {course.finalized ? (
                                      <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-200 text-[10px] font-bold">
                                        Turma Finalizada
                                      </span>
                                    ) : deadlinePassed ? (
                                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                                        Prazo Concluído · Pronto p/ Avaliação
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                                        Matrículas Abertas
                                      </span>
                                    )}
                                  </div>
                                  <div className="font-bold text-sm">{course.title}</div>
                                  <div className="text-[11px] text-[var(--ink-soft)] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                    <span className="flex items-center gap-1">
                                      <Clock className="w-3 h-3 text-amber-300" />
                                      {course.durationLabel || `${course.durationHours || 24}h`}
                                    </span>
                                    <span>
                                      Taxa do Curso: <strong className="text-white">{formatGBP(courseFee)}</strong>
                                      {!alreadyEnrolledInUni && entryFee > 0 && (
                                        <> + Entrada: <strong className="text-amber-200">{formatGBP(entryFee)}</strong></>
                                      )}
                                    </span>
                                    <span>{(course.enrolledUserIds || []).length} aluno(s)</span>
                                    {course.createdByName && <span>Docente: {course.createdByName}</span>}
                                  </div>
                                  {course.endsAt && (
                                    <div className="text-[10px] text-amber-200/90">
                                      Prazo final da turma: {new Date(course.endsAt).toLocaleString('pt-BR')}
                                    </div>
                                  )}
                                </div>

                                {/* Enroll / Status Button */}
                                <div className="shrink-0">
                                  {enrolled ? (
                                    <span
                                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-white text-[11px] font-bold ${
                                        myGrade === 'aprovado'
                                          ? 'bg-emerald-600'
                                          : myGrade === 'reprovado'
                                          ? 'bg-rose-600'
                                          : 'bg-sky-600'
                                      }`}
                                    >
                                      {myGrade === 'aprovado' ? (
                                        <>
                                          <CheckCircle2 className="w-3.5 h-3.5" /> Aprovado · Diploma Emitido
                                        </>
                                      ) : myGrade === 'reprovado' ? (
                                        <>
                                          <XCircle className="w-3.5 h-3.5" /> Reprovado(a)
                                        </>
                                      ) : (
                                        'Matriculado · Aguardando Avaliação'
                                      )}
                                    </span>
                                  ) : course.finalized ? (
                                    <span className="px-3 py-1.5 rounded-xl bg-slate-700 text-slate-300 text-[11px] font-bold">
                                      Encerrado
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleEnroll(uni, course.id)}
                                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap"
                                    >
                                      Matricular ({formatGBP(totalToPay)})
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Grading Panel for Professors & Reitor */}
                              {isStaffOrExec && (course.enrolledUserIds || []).length > 0 && (
                                <div className="pt-2.5 border-t border-[var(--line)] space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-amber-300">
                                      Avaliação Docente & Expedição de Diploma:
                                    </span>
                                    {!course.finalized && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleFinalize(uni, course.id)}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[10px]"
                                      >
                                        Encerrar Turma
                                      </button>
                                    )}
                                  </div>
                                  <div className="space-y-1.5">
                                    {(course.enrolledUserIds || []).map((uid) => {
                                      const stu = citizens.find((c) => c.userId === uid);
                                      const stGrade = course.studentGrades?.[uid] || 'cursando';
                                      return (
                                        <div
                                          key={uid}
                                          className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[11px]"
                                        >
                                          <div>
                                            <strong>{stu?.politicalName || uid}</strong>{' '}
                                            <span
                                              className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                stGrade === 'aprovado'
                                                  ? 'bg-emerald-500/20 text-emerald-300'
                                                  : stGrade === 'reprovado'
                                                  ? 'bg-rose-500/20 text-rose-300'
                                                  : 'bg-sky-500/20 text-sky-300'
                                              }`}
                                            >
                                              {stGrade === 'aprovado'
                                                ? 'Aprovado + Diploma'
                                                : stGrade === 'reprovado'
                                                ? 'Reprovado'
                                                : 'Em Avaliação'}
                                            </span>
                                          </div>
                                          <div className="flex gap-1.5">
                                            <button
                                              type="button"
                                              disabled={busy || stGrade === 'aprovado'}
                                              onClick={() => handleGrade(uni, course.id, uid, 'aprovado')}
                                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold"
                                            >
                                              Aprovar & Emitir Diploma
                                            </button>
                                            <button
                                              type="button"
                                              disabled={busy || stGrade === 'reprovado'}
                                              onClick={() => handleGrade(uni, course.id, uid, 'reprovado')}
                                              className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold"
                                            >
                                              Reprovar
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Create Course Form (Professors & Reitor) */}
                  {isStaffOrExec && (
                    <div className="pt-3 border-t border-[var(--line)] space-y-2.5 text-xs">
                      <div className="font-bold text-indigo-300">
                        Lançar Novo Curso (Reitoria / Professores)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        <input
                          type="text"
                          value={cDraft.title}
                          onChange={(e) =>
                            setCourseDrafts((p) => ({
                              ...p,
                              [uni.id]: { ...cDraft, title: e.target.value },
                            }))
                          }
                          placeholder="Nome do curso (ex: Direito Constitucional)"
                          className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)]"
                        />
                        <select
                          value={cDraft.area}
                          onChange={(e) =>
                            setCourseDrafts((p) => ({
                              ...p,
                              [uni.id]: { ...cDraft, area: e.target.value as UniversityDiscipline },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)]"
                        >
                          {UNIVERSITY_DISCIPLINES.map((disc) => (
                            <option key={disc.id} value={disc.id}>
                              {disc.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={cDraft.durationHours}
                          onChange={(e) =>
                            setCourseDrafts((p) => ({
                              ...p,
                              [uni.id]: { ...cDraft, durationHours: Number(e.target.value) || 24 },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)]"
                        >
                          {DURATION_PRESETS.map((pr) => (
                            <option key={pr.hours} value={pr.hours}>
                              {pr.label}
                            </option>
                          ))}
                        </select>
                        <div>
                          <label className="block text-[10px] text-[var(--ink-soft)] mb-0.5">
                            Taxa do Curso (£)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={cDraft.tuitionFee}
                            onChange={(e) =>
                              setCourseDrafts((p) => ({
                                ...p,
                                [uni.id]: { ...cDraft, tuitionFee: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] font-mono-num"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] text-[var(--ink-soft)] mb-0.5">
                            Prazo Final Personalizado (opcional)
                          </label>
                          <input
                            type="datetime-local"
                            value={cDraft.endsAt}
                            onChange={(e) =>
                              setCourseDrafts((p) => ({
                                ...p,
                                [uni.id]: { ...cDraft, endsAt: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--paper)] border border-[var(--line)] text-white"
                          />
                        </div>
                        <div className="flex items-end">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleCreateCourse(uni)}
                            className="w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
                          >
                            + Publicar Curso
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Right Sidebar: My Official Diplomas */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-300" />
                Meus Diplomas Oficiais
              </h3>
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono-num text-xs font-bold">
                {(me.universityDiplomas || []).length}
              </span>
            </div>

            {(me.universityDiplomas || []).length === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--paper)] border border-[var(--line)] text-xs text-[var(--ink-soft)] space-y-1">
                <p className="font-bold text-white">Nenhum diploma emitido ainda.</p>
                <p>
                  Matricule-se em um curso universitário e aguarde a aprovação do(a) Professor(a) ou Reitor para
                  receber seu Diploma Oficial no perfil.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {(me.universityDiplomas || []).map((dip) => (
                  <BritishDiplomaCard
                    key={dip.id}
                    diploma={dip}
                    citizen={me}
                    onClick={() => setSelectedDiploma(dip)}
                  />
                ))}
              </div>
            )}
          </div>

          <ExpandedDiplomaModal
            diploma={selectedDiploma}
            citizen={me}
            companies={companies}
            onClose={() => setSelectedDiploma(null)}
          />
        </div>
      </div>
    </div>
  );
};
