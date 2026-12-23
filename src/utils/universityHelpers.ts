import {
  OXFORD_COURSES,
  PUBLIC_UNIVERSITIES_UK,
  type UniversityDiscipline,
} from '../data/ukData';
import type { Citizen, Company, UniversityDiploma, WorldState } from '../types/game';
import {
  NSI_COMPANY_ID,
  NSI_OFFICIAL_LOGO_URL,
  NSI_OFFICIAL_NAME,
} from './banking';
import { OFFICIAL_INSTITUTION_LOGOS, matchOfficialInstitutionKey } from './institutionLogos';

export function buildDefaultPublicUniversities(now = Date.now()): Company[] {
  return PUBLIC_UNIVERSITIES_UK.map((uni) => {
    const starterCourses = OXFORD_COURSES.filter((c) => c.universityId === uni.id).map((c) => ({
      id: `pub_${c.id}`,
      title: c.title,
      area: c.area,
      durationHours: c.durationHours,
      durationLabel: c.durationLabel,
      enrollmentFeeGBP: 0,
      tuitionFeeGBP: c.costGBP,
      costGBP: c.costGBP,
      bonusPopularity: c.bonusPopularity,
      createdById: 'system',
      createdByName: `Reitoria · ${uni.name}`,
      enrolledUserIds: [],
      studentGrades: {},
      endsAt: now + c.durationHours * 3600 * 1000,
      finalized: false,
      createdAt: now,
    }));

    const crestKey = matchOfficialInstitutionKey({
      id: uni.companyId,
      companyNumber: uni.companyNumber,
      name: uni.name,
      sector: 'education',
    });

    return {
      id: uni.companyId,
      companyNumber: uni.companyNumber,
      name: uni.name,
      sector: 'education',
      logoUrl: crestKey ? OFFICIAL_INSTITUTION_LOGOS[crestKey].url : undefined,
      ownerId: 'system',
      ownerName: 'Coroa & Ministério da Educação',
      isStateOwned: true,
      isPublicUniversity: true,
      presidentId: null,
      presidentName: null,
      authorized: true,
      cashGBP: 15000,
      capitalGBP: 15000,
      totalShares: 1000,
      availableShares: 0,
      sharePriceGBP: 15,
      shareholders: { system: 1000 },
      universityEnrollmentFeeGBP: uni.defaultEnrollmentFeeGBP,
      defaultCourseFeeGBP: uni.defaultCourseFeeGBP,
      enrolledStudentIds: [],
      regulationMinuta: `Estatuto e Minuta Acadêmica da ${uni.name}: o ingresso exige pagamento da Taxa de Matrícula/Entrada institucional e inscrição nos cursos ofertados pela Reitoria e Corpo Docente, com aprovação vinculada à avaliação final dentro do prazo previsto.`,
      employees: [],
      courses: starterCourses,
      serviceLogs: [],
      nation: uni.nation,
      createdAt: now,
      updatedAt: now,
    };
  });
}

export function buildNsiStateInstitution(now = Date.now()): Company {
  return {
    id: NSI_COMPANY_ID,
    companyNumber: 'RU-000NS&I',
    name: NSI_OFFICIAL_NAME,
    sector: 'bank',
    isStateOwned: true,
    isPublicSavingsInstitution: true,
    logoUrl: NSI_OFFICIAL_LOGO_URL,
    authorized: true,
    cashGBP: 100000,
    capitalGBP: 100000,
    savingsInterestRatePct: 4.25,
    totalShares: 0,
    availableShares: 0,
    sharePriceGBP: 0,
    clients: [],
    totalClientes: 0,
    employees: [],
    ownerId: 'system',
    ownerName: 'Tesouro Nacional',
    nation: 'england',
    createdAt: now,
    updatedAt: now,
  };
}

export function ensurePublicUniversitiesInList(companies: Company[]): Company[] {
  const defaults = buildDefaultPublicUniversities();
  const nsiDef = buildNsiStateInstitution();
  const byId = new Map(companies.map((c) => [c.id, c]));
  const result = companies.map((c) => {
    if (c.id === nsiDef.id) {
      return {
        ...nsiDef,
        ...c,
        name: NSI_OFFICIAL_NAME,
        ownerName: 'Tesouro Nacional',
        isStateOwned: true,
        isPublicSavingsInstitution: true,
        authorized: true,
        logoUrl: c.logoUrl && c.logoUrl.trim() ? c.logoUrl : NSI_OFFICIAL_LOGO_URL,
        savingsInterestRatePct: c.savingsInterestRatePct ?? nsiDef.savingsInterestRatePct,
        clients: Array.isArray(c.clients) ? c.clients : [],
        totalClientes:
          typeof c.totalClientes === 'number' && Number.isFinite(c.totalClientes)
            ? Math.max(0, Math.round(c.totalClientes))
            : Array.isArray(c.clients)
            ? c.clients.length
            : 0,
      };
    }
    const def = defaults.find((d) => d.id === c.id);
    if (!def) {
      const crestKey = matchOfficialInstitutionKey(c);
      if (crestKey && (!c.logoUrl || !c.logoUrl.trim())) {
        return { ...c, logoUrl: OFFICIAL_INSTITUTION_LOGOS[crestKey].url };
      }
      return c;
    }
    return {
      ...def,
      ...c,
      logoUrl: c.logoUrl && c.logoUrl.trim() ? c.logoUrl : def.logoUrl,
      isStateOwned: true,
      isPublicUniversity: true,
      authorized: true,
      universityEnrollmentFeeGBP: c.universityEnrollmentFeeGBP ?? def.universityEnrollmentFeeGBP,
      defaultCourseFeeGBP: c.defaultCourseFeeGBP ?? def.defaultCourseFeeGBP,
      enrolledStudentIds: Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [],
      regulationMinuta: c.regulationMinuta ?? def.regulationMinuta,
      courses: Array.isArray(c.courses) && c.courses.length > 0 ? c.courses : def.courses,
      employees: Array.isArray(c.employees) ? c.employees : [],
    };
  });
  for (const def of defaults) {
    if (!byId.has(def.id)) {
      result.push(def);
    }
  }
  if (!byId.has(nsiDef.id)) {
    result.push(nsiDef);
  }
  return result;
}

export function isUniversityExecutive(comp: Company, _world: WorldState, me: Citizen): boolean {
  if (comp.sector !== 'education') return false;
  if (me.isRoyalty) return true; // Permissão global de Administração (Modo Teste / Supervisão)
  if (comp.isPublicUniversity || comp.isStateOwned) {
    // Em universidades públicas, enquanto o cargo de Reitor estiver vacante, apenas o Administrador gerencia internamente.
    return Boolean(comp.presidentId && comp.presidentId === me.userId);
  }
  return Boolean(comp.ownerId === me.userId || (comp.presidentId && comp.presidentId === me.userId));
}

export function canAppointUniversityRector(comp: Company, world: WorldState, me: Citizen): boolean {
  if (comp.sector !== 'education') return false;
  if (me.isRoyalty) return true; // Permissão global de Administração (Modo Teste / Supervisão)
  if (comp.isPublicUniversity || comp.isStateOwned) {
    const isEduMinister = world.cabinet?.education?.userId === me.userId;
    const isPm = world.pmUserId === me.userId;
    return Boolean(isEduMinister || isPm);
  }
  return comp.ownerId === me.userId;
}

export function isUniversityProfessorOrExecutive(comp: Company, world: WorldState, me: Citizen): boolean {
  if (comp.sector !== 'education') return false;
  if (isUniversityExecutive(comp, world, me)) return true;
  return (comp.employees || []).some((e) => e.userId === me.userId);
}

export function inferDiplomaDiscipline(
  dip: Pick<UniversityDiploma, 'area' | 'courseId' | 'courseTitle'>
): UniversityDiscipline {
  if (dip.area) return dip.area;
  const hay = `${dip.courseId || ''} ${dip.courseTitle || ''}`.toLowerCase();
  if (hay.includes('direito') || hay.includes('law') || hay.includes('jurid') || hay.includes('juríd')) {
    return 'direito';
  }
  if (hay.includes('finan') || hay.includes('contab') || hay.includes('tesouro')) {
    return 'financas';
  }
  if (hay.includes('econom') || hay === 'ppe' || hay.includes('ppe ')) {
    return 'economia';
  }
  if (hay.includes('administra') || hay.includes('gestao') || hay.includes('gestão')) {
    return 'administracao';
  }
  if (hay.includes('politic') || hay.includes('polític') || hay.includes('governan') || hay.includes('devolution')) {
    return 'ciencias_politicas';
  }
  if (hay.includes('comunic') || hay.includes('imprensa') || hay.includes('jornal') || hay.includes('journalism')) {
    return 'comunicacao';
  }
  return 'geral';
}

export function getSabatinaDiplomaRequirement(organ: string): {
  required: boolean;
  label: string;
  acceptedAreas: UniversityDiscipline[];
} {
  if (organ === 'supremeCourt' || organ === 'cps') {
    return {
      required: true,
      label: 'Diploma em Direito',
      acceptedAreas: ['direito'],
    };
  }
  if (organ === 'monetaryCommittee') {
    return {
      required: true,
      label: 'Diploma em Economia ou Finanças',
      acceptedAreas: ['economia', 'financas'],
    };
  }
  if (organ === 'auditOffice') {
    return {
      required: true,
      label: 'Diploma em Economia, Finanças, Administração, Ciências Políticas ou Direito',
      acceptedAreas: ['economia', 'financas', 'administracao', 'ciencias_politicas', 'direito'],
    };
  }
  return {
    required: false,
    label: 'Sem exigência acadêmica específica',
    acceptedAreas: [],
  };
}

export function hasRequiredUniversityDiploma(
  citizen: Pick<Citizen, 'universityDiplomas' | 'coursesCompleted' | 'universityDegree'> | null | undefined,
  organ: string
): { ok: boolean; requirementLabel: string; matchingDiploma?: UniversityDiploma } {
  const req = getSabatinaDiplomaRequirement(organ);
  if (!req.required) {
    return { ok: true, requirementLabel: req.label };
  }
  if (!citizen) {
    return { ok: false, requirementLabel: req.label };
  }
  const diplomas = citizen.universityDiplomas || [];
  for (const dip of diplomas) {
    const area = inferDiplomaDiscipline(dip);
    if (req.acceptedAreas.includes(area)) {
      return { ok: true, requirementLabel: req.label, matchingDiploma: dip };
    }
    // PPE covers Politics + Economy
    if (
      (dip.courseId === 'ppe' || dip.courseId === 'pub_ppe') &&
      (req.acceptedAreas.includes('economia') || req.acceptedAreas.includes('ciencias_politicas'))
    ) {
      return { ok: true, requirementLabel: req.label, matchingDiploma: dip };
    }
  }
  return { ok: false, requirementLabel: req.label };
}
