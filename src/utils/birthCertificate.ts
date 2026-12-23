import { getNation } from '../data/ukData';
import type { BirthCertificateParentRecord, Citizen, WorldState } from '../types/game';
import { getGenderLabel, inflectGender, normalizeGender } from './gender';

export interface NotaryAuthorityInfo {
  staff: NonNullable<WorldState['notaryStaff']>;
  hasAppointedStaff: boolean;
  headId: string | null;
  headName: string | null;
  isStaff: boolean;
  isHead: boolean;
  isAdminFallback: boolean;
  canManage: boolean;
  canConfigureFees: boolean;
}

export function getNotaryAuthority(world: WorldState, me?: Citizen | null): NotaryAuthorityInfo {
  const staff = world.notaryStaff || [];
  const hasAppointedStaff = staff.length > 0;
  const headEntry =
    (world.notaryHeadId ? staff.find((s) => s.userId === world.notaryHeadId) : undefined) || staff[0];
  const headId = hasAppointedStaff ? headEntry?.userId || null : null;
  const headName = hasAppointedStaff ? headEntry?.nome || world.notaryHeadName || null : null;

  const isStaff = Boolean(me && staff.some((s) => s.userId === me.userId));
  const isHead = Boolean(me && headId && headId === me.userId);
  const isAdminFallback = Boolean(me && !hasAppointedStaff && me.isRoyalty);

  return {
    staff,
    hasAppointedStaff,
    headId,
    headName,
    isStaff,
    isHead,
    isAdminFallback,
    canManage: isHead || isStaff || isAdminFallback || Boolean(me?.isRoyalty),
    canConfigureFees: isHead || isAdminFallback || Boolean(me?.isRoyalty),
  };
}

export function formatParentRoleLabel(
  gender: string | undefined | null,
  relationType: 'biologico' | 'adotivo'
): string {
  const g = normalizeGender(gender);
  if (relationType === 'adotivo') {
    if (g === 'feminino') return 'mãe adotiva';
    if (g === 'nao_binario') return 'genitor(a) adotivo(a)';
    return 'pai adotivo';
  }
  if (g === 'feminino') return 'mãe biológica';
  if (g === 'nao_binario') return 'genitor(a) biológico(a)';
  return 'pai biológico';
}

export const BIRTH_MONTH_OPTIONS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export function formatBirthDayMonth(params: {
  birthDay?: number;
  birthMonth?: string;
  birthDayMonth?: string;
  fallbackTimestamp?: number;
}): string {
  const custom = (params.birthDayMonth || '').trim();
  if (custom) return custom;
  const month = (params.birthMonth || '').trim();
  const dayNum = Number(params.birthDay);
  if (Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 31 && month) {
    return `${Math.trunc(dayNum)} de ${month}`;
  }
  const ref = params.fallbackTimestamp ? new Date(params.fallbackTimestamp) : new Date();
  const d = ref.getDate();
  const m = BIRTH_MONTH_OPTIONS[ref.getMonth()] || 'Janeiro';
  return `${d} de ${m}`;
}

export function buildIntelligentBirthCertificateCopy(params: {
  childName: string;
  childGender?: string | null;
  childSurname?: string | null;
  childUserId: string;
  childCreatedAt?: number;
  birthDay?: number;
  birthMonth?: string;
  birthDayMonth?: string;
  childUkIdNumber?: string;
  nationId: Citizen['nation'];
  constituency?: string;
  parents: BirthCertificateParentRecord[];
  inheritedSurname?: string;
}): {
  title: string;
  parties: string;
  filiationText: string;
  birthDayMonthLabel: string;
  body: string;
} {
  const g = normalizeGender(params.childGender);
  const childFullName = `${params.childName}${params.childSurname ? ` ${params.childSurname}` : ''}`;
  const childNoun = inflectGender(g, 'filho', 'filha', 'filhe');
  const bornAdj = inflectGender(g, 'nascido', 'nascida', 'nascide');
  const registeredPhrase = inflectGender(g, 'Registrado', 'Registrada', 'Registrade');
  const genderLabel = getGenderLabel(g);
  const nation = getNation(params.nationId);
  const place = params.constituency || nation.capital;
  const birthDayMonthLabel = formatBirthDayMonth({
    birthDay: params.birthDay,
    birthMonth: params.birthMonth,
    birthDayMonth: params.birthDayMonth,
    fallbackTimestamp: params.childCreatedAt,
  });
  const ukId = params.childUkIdNumber || 'Emissão via Cartório Real';

  const parentFullNames = params.parents.map(
    (p) => `${p.name}${p.familySurname ? ` ${p.familySurname}` : ''}`
  );
  const filiationNamesText =
    parentFullNames.length === 0
      ? 'Registro Civil Originário da Coroa Britânica'
      : parentFullNames.length === 1
      ? parentFullNames[0]
      : `${parentFullNames[0]} e ${parentFullNames[1]}`;

  const parentDescriptions = params.parents.map((p) => {
    const pFull = `${p.name}${p.familySurname ? ` ${p.familySurname}` : ''}`;
    const roleLabel = formatParentRoleLabel(p.gender, p.relationType);
    return `${pFull} (${roleLabel})`;
  });

  const filiationText =
    parentDescriptions.length === 0
      ? 'Registro Civil Originário da Coroa Britânica'
      : parentDescriptions.length === 1
      ? parentDescriptions[0]
      : `${parentDescriptions[0]} e ${parentDescriptions[1]}`;

  const surnameClause = params.inheritedSurname
    ? ` Por força deste assento civil, ${inflectGender(g, 'o registrado', 'a registrada', 'a pessoa registrada')} passa a portar oficialmente o sobrenome familiar "${params.inheritedSurname}".`
    : '';

  const body = `Certificamos que no Livro de Registro Civil do Cartório Público do Reino Unido consta o assento oficial de nascimento de ${childFullName} (Registro Geral ${ukId}), ${bornAdj} em ${birthDayMonthLabel}, gênero ${genderLabel.toLowerCase()}, natural de ${place} (${nation.name}). ${registeredPhrase} como ${childNoun} de ${filiationNamesText}.\nFiliação: ${filiationText}.${surnameClause}`;

  const parties = [childFullName, ...params.parents.map((p) => p.name)].join(' · ');

  return {
    title: `Certidão de Nascimento: ${childFullName}`,
    parties,
    filiationText,
    birthDayMonthLabel,
    body,
  };
}
