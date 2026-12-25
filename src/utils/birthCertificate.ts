import { getNation } from '../data/ukData';
import type {
  BirthCertificateParentRecord,
  Citizen,
  FictionalPerson,
  NotaryDocument,
  WorldState,
} from '../types/game';
import { getGenderLabel, inflectGender, normalizeGender } from './gender';
import { formatMonarchInitialR, resolveOfficialCitizenName } from './passport';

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

const DAY_IN_WORDS_PT: Record<number, string> = {
  1: 'Primeiro',
  2: 'Dois',
  3: 'Três',
  4: 'Quatro',
  5: 'Cinco',
  6: 'Seis',
  7: 'Sete',
  8: 'Oito',
  9: 'Nove',
  10: 'Dez',
  11: 'Onze',
  12: 'Doze',
  13: 'Treze',
  14: 'Quatorze',
  15: 'Quinze',
  16: 'Dezesseis',
  17: 'Dezessete',
  18: 'Dezoito',
  19: 'Dezenove',
  20: 'Vinte',
  21: 'Vinte e um',
  22: 'Vinte e dois',
  23: 'Vinte e três',
  24: 'Vinte e quatro',
  25: 'Vinte e cinco',
  26: 'Vinte e seis',
  27: 'Vinte e sete',
  28: 'Vinte e oito',
  29: 'Vinte e nove',
  30: 'Trinta',
  31: 'Trinta e um',
};

export function formatDayInWordsPt(day: number): string {
  const safe = Math.min(31, Math.max(1, Math.trunc(day || 1)));
  return DAY_IN_WORDS_PT[safe] || String(safe);
}

function resolveMonthIndex(monthName?: string): number {
  const norm = (monthName || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!norm) return -1;
  return BIRTH_MONTH_OPTIONS.findIndex(
    (m) =>
      m
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '') === norm
  );
}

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

export function parseBirthDayMonthParts(params: {
  birthDay?: number;
  birthMonth?: string;
  birthDayMonth?: string;
  fallbackTimestamp?: number;
}): {
  dayNum: number;
  monthIndex: number;
  monthName: string;
  dayTwoDigits: string;
  monthTwoDigits: string;
  inWords: string;
} {
  let dayNum = Number(params.birthDay);
  let monthName = (params.birthMonth || '').trim();
  let monthIdx = resolveMonthIndex(monthName);

  if ((!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31 || monthIdx < 0) && params.birthDayMonth) {
    const m = params.birthDayMonth.trim().match(/^(\d{1,2})\s+de\s+([A-Za-zÀ-ÖØ-öø-ÿçÇ]+)/i);
    if (m) {
      dayNum = Number(m[1]);
      monthName = m[2];
      monthIdx = resolveMonthIndex(monthName);
    }
  }

  if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31 || monthIdx < 0) {
    const ref = params.fallbackTimestamp ? new Date(params.fallbackTimestamp) : new Date();
    dayNum = ref.getDate();
    monthIdx = ref.getMonth();
    monthName = BIRTH_MONTH_OPTIONS[monthIdx] || 'Janeiro';
  } else {
    dayNum = Math.trunc(dayNum);
    monthName = BIRTH_MONTH_OPTIONS[monthIdx] || monthName;
  }

  const dayTwoDigits = String(dayNum).padStart(2, '0');
  const monthTwoDigits = String(monthIdx + 1).padStart(2, '0');
  const inWords = `${formatDayInWordsPt(dayNum)} de ${monthName.toLowerCase()}`;

  return {
    dayNum,
    monthIndex: monthIdx,
    monthName,
    dayTwoDigits,
    monthTwoDigits,
    inWords,
  };
}

export function formatRegistryDateNoYear(timestamp: number): {
  inWords: string;
  cityDateShort: string;
  dayNum: number;
  monthName: string;
} {
  const d = new Date(timestamp || Date.now());
  const dayNum = d.getDate();
  const monthName = BIRTH_MONTH_OPTIONS[d.getMonth()] || 'Janeiro';
  return {
    inWords: `${formatDayInWordsPt(dayNum)} de ${monthName.toLowerCase()}`,
    cityDateShort: `${dayNum} de ${monthName}`,
    dayNum,
    monthName,
  };
}

function normWord(w: string): string {
  return (w || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function dedupeWordList(tokens: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of tokens) {
    const clean = t.trim();
    if (!clean) continue;
    const key = normWord(clean);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function extractParentSurnameTokens(p: {
  name: string;
  familySurname?: string;
}): string[] {
  const explicit = (p.familySurname || '').trim();
  if (explicit) {
    return dedupeWordList(explicit.split(/\s+/).filter(Boolean));
  }
  const nameTokens = p.name.trim().split(/\s+/).filter(Boolean);
  if (nameTokens.length >= 2) {
    return [nameTokens[nameTokens.length - 1]];
  }
  return [];
}

function buildCleanPersonFullName(name: string, familySurname?: string): string {
  const nameTokens = name.trim().split(/\s+/).filter(Boolean);
  const surnameTokens = (familySurname || '').trim().split(/\s+/).filter(Boolean);
  if (surnameTokens.length === 0) return dedupeWordList(nameTokens).join(' ');
  const surnameSet = new Set(surnameTokens.map(normWord));
  const givenOnly = nameTokens.filter((t) => !surnameSet.has(normWord(t)));
  const finalGiven = givenOnly.length > 0 ? givenOnly : [nameTokens[0] || 'Cidadão'];
  return dedupeWordList([...finalGiven, ...surnameTokens]).join(' ');
}

/**
 * Monta o nome oficial completo do cidadão na Certidão de Nascimento
 * combinando o nome próprio com os sobrenomes herdados dos dois genitores
 * sem duplicidade de palavras.
 */
export function resolveBirthCertificateChildFullName(params: {
  childName: string;
  childSurname?: string | null;
  parents: Array<{ name: string; familySurname?: string }>;
}): string {
  const rawNameTokens = params.childName.trim().split(/\s+/).filter(Boolean);
  const explicitChildSurnameTokens = (params.childSurname || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const p1Surnames = params.parents[0] ? extractParentSurnameTokens(params.parents[0]) : [];
  const p2Surnames = params.parents[1] ? extractParentSurnameTokens(params.parents[1]) : [];
  const combinedParentsSurnames = dedupeWordList([...p1Surnames, ...p2Surnames]);

  // Se houver sobrenomes dos dois genitores, garante presença de ambos; caso contrário, usa o sobrenome herdado/cadastrado
  const finalSurnameTokens =
    combinedParentsSurnames.length > 0
      ? dedupeWordList([...combinedParentsSurnames, ...explicitChildSurnameTokens])
      : explicitChildSurnameTokens;

  if (finalSurnameTokens.length === 0) {
    return dedupeWordList(rawNameTokens).join(' ') || 'Cidadão';
  }

  const surnameSet = new Set(finalSurnameTokens.map(normWord));
  const givenOnly = rawNameTokens.filter((t) => !surnameSet.has(normWord(t)));
  const givenTokens = givenOnly.length > 0 ? givenOnly : [rawNameTokens[0] || 'Cidadão'];
  return dedupeWordList([...givenTokens, ...finalSurnameTokens]).join(' ');
}

function deterministicDigits(seed: string, length: number): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let out = '';
  let cur = Math.abs(hash) >>> 0;
  while (out.length < length) {
    cur = Math.imul(cur ^ 0x9e3779b9, 2654435761) >>> 0;
    out += String(cur).padStart(10, '0');
  }
  return out.slice(0, length);
}

function cleanNotarySignerName(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/\s*\((?:Tabeliã?o(?:\s+Público)?|Administração\s*·\s*Cartório|Chefe)\)\s*/gi, '')
    .trim();
}

export interface BirthCertificateViewData {
  districtHeader: string;
  childFullName: string;
  childFullNameUpper: string;
  matriculaFormatted: string;
  birthInWords: string;
  birthDay2: string;
  birthMonth2: string;
  naturalidade: string;
  municipioRegistro: string;
  sexoUpper: string;
  filiationParents: Array<{ label: string; fullName: string }>;
  registroPorExtenso: string;
  declaracaoNumero: string;
  averbacoes: string;
  cartorioNome: string;
  notaryPending: boolean;
  notarySignerDisplay: string;
  cityDateLabel: string;
  bookFolioText: string;
  monarchSigned: boolean;
  monarchSignatureText: string;
  royalSignedAt?: number;
  royalSealCode?: string;
}

/**
 * Construtor único e retroativo da Certidão de Nascimento Oficial do Reino Unido:
 * lê dinamicamente o perfil atual do registrado, os dois genitores, o gênero atualizado,
 * os sobrenomes combinados e o status das assinaturas (Monarca + Cartório).
 */
export function buildBirthCertificateViewData(params: {
  doc: NotaryDocument;
  citizens?: Citizen[];
  fictionalPeople?: FictionalPerson[];
  notaryDocs?: NotaryDocument[];
  world?: WorldState | null;
  monarchName?: string;
}): BirthCertificateViewData {
  const { doc, citizens = [], fictionalPeople = [], notaryDocs, world, monarchName } = params;
  const bd = doc.birthDetails;
  const targetChildId = bd?.childUserId || doc.holderUserId || doc.involvedUserIds?.[0] || doc.authorId;
  const liveChild = citizens.find((c) => c.userId === targetChildId);
  const ficChild = !liveChild
    ? fictionalPeople.find((f) => f.id === targetChildId)
    : undefined;

  const rawParents = bd?.parents || [];
  const resolvedParents = rawParents.slice(0, 2).map((p, idx) => {
    const liveP = citizens.find((c) => c.userId === p.userId);
    const ficP = !liveP ? fictionalPeople.find((f) => f.id === p.userId) : undefined;
    const pName = liveP?.politicalName || ficP?.name || p.name;
    const pSurname = liveP?.familySurname || ficP?.familySurname || p.familySurname;
    const fullName = liveP
      ? resolveOfficialCitizenName(liveP, notaryDocs).fullDisplay
      : buildCleanPersonFullName(pName, pSurname);
    return {
      label: `Genitor(a) ${idx + 1}`,
      name: pName,
      familySurname: pSurname,
      fullName,
    };
  });

  const childBaseName =
    liveChild?.politicalName ||
    ficChild?.name ||
    bd?.childName ||
    doc.parties.split('·')[0]?.trim() ||
    doc.title.replace(/^certid[aã]o de nascimento:\s*/i, '').trim() ||
    'Cidadão';
  const childBaseSurname = liveChild?.familySurname || ficChild?.familySurname || bd?.inheritedSurname;

  const childFullName =
    resolvedParents.length > 0
      ? resolveBirthCertificateChildFullName({
          childName: childBaseName,
          childSurname: childBaseSurname,
          parents: resolvedParents,
        })
      : liveChild
      ? resolveOfficialCitizenName(liveChild, notaryDocs).fullDisplay
      : buildCleanPersonFullName(childBaseName, childBaseSurname);

  const nation = getNation(liveChild?.nation || 'england');
  const rawConstituency = (liveChild?.constituency || '').trim();
  const cityName = nation.capital;
  const districtWord =
    rawConstituency && normWord(rawConstituency) !== normWord(cityName)
      ? rawConstituency
      : nation.name;

  const districtHeader = `DISTRITO DE ${districtWord.toUpperCase()} • ${cityName.toUpperCase()}`;
  const naturalidade = `${cityName} - ${nation.name}`;
  const municipioRegistro =
    rawConstituency && normWord(rawConstituency) !== normWord(cityName)
      ? `${rawConstituency} - ${cityName}`
      : `${cityName} - ${nation.name}`;

  const childGender = liveChild?.gender || ficChild?.gender || bd?.childGender;
  const sexoUpper = getGenderLabel(childGender).toUpperCase();

  const birthParts = parseBirthDayMonthParts({
    birthDay: bd?.birthDay,
    birthMonth: bd?.birthMonth,
    birthDayMonth: bd?.birthDayMonth,
    fallbackTimestamp: liveChild?.createdAt || ficChild?.createdAt || doc.createdAt,
  });

  const regDate = formatRegistryDateNoYear(doc.createdAt || Date.now());

  const seed = `${doc.id}|${doc.protocol}|${doc.crownNumber || ''}|${targetChildId}`;
  const numericOnly = (doc.crownNumber || doc.protocol || '').replace(/\D/g, '');
  const dMat = deterministicDigits(`${seed}|mat`, 24);
  const seg1 = (numericOnly + dMat).slice(0, 6);
  const seg2 = dMat.slice(0, 2);
  const seg3 = '55';
  const seg4 = '1';
  const livro = String((parseInt(dMat.slice(2, 5), 10) % 899) + 100).padStart(5, '0');
  const folha = String((parseInt(dMat.slice(5, 8), 10) % 299) + 1).padStart(3, '0');
  const termo = dMat.slice(8, 15);
  const dv = dMat.slice(15, 17);
  const matriculaFormatted = `${seg1} ${seg2} ${seg3} ${seg4} ${livro} ${folha} ${termo} ${dv}`;

  const declNum = (numericOnly + dMat).slice(0, 6);
  const declaracaoNumero = `UK-${declNum}`;

  const notaryPending = doc.notarySignatureStatus === 'pending';

  const cleanAuthor = cleanNotarySignerName(doc.authorName);
  const authorCitizen = citizens.find((c) => c.userId === doc.authorId);
  const authorIsOfficer = Boolean(
    authorCitizen &&
      (authorCitizen.isRoyalty ||
        (world?.notaryStaff || []).some((s) => s.userId === authorCitizen.userId))
  );
  const cleanSignedBy = cleanNotarySignerName(doc.notarySignedBy);
  const resolvedOfficer =
    cleanSignedBy ||
    (authorIsOfficer && authorCitizen
      ? resolveOfficialCitizenName(authorCitizen, notaryDocs).fullDisplay
      : '') ||
    (/\((?:Tabeliã?o|Administração)/i.test(doc.authorName || '') ? cleanAuthor : '') ||
    cleanNotarySignerName(world?.notaryHeadName) ||
    cleanAuthor ||
    cleanNotarySignerName(monarchName || world?.monarchName) ||
    'Oficial do Cartório Real';

  const cartorioPlace = rawConstituency && normWord(rawConstituency) !== normWord(cityName)
    ? rawConstituency
    : cityName;
  const cartorioNome = `CARTÓRIO DE REGISTRO CIVIL DE ${cartorioPlace.toUpperCase()}`;

  const signRefDate = formatRegistryDateNoYear(doc.notarySignedAt || doc.createdAt || Date.now());
  const cityDateLabel = `${cityName}, ${signRefDate.cityDateShort}`;
  const bookFolioText = `O conteúdo desta certidão confere com o assento original lavrado no Livro A-${livro.slice(-3)}, Folha ${folha}.`;

  const monarchSigned = doc.signatureStatus === 'signed';
  const monarchSignatureText = formatMonarchInitialR(
    doc.royalSignedBy || monarchName || world?.monarchName
  );

  return {
    districtHeader,
    childFullName,
    childFullNameUpper: childFullName.toUpperCase(),
    matriculaFormatted,
    birthInWords: birthParts.inWords,
    birthDay2: birthParts.dayTwoDigits,
    birthMonth2: birthParts.monthTwoDigits,
    naturalidade,
    municipioRegistro,
    sexoUpper,
    filiationParents: resolvedParents.map((p) => ({
      label: p.label,
      fullName: p.fullName,
    })),
    registroPorExtenso: regDate.inWords,
    declaracaoNumero,
    averbacoes: 'Nenhuma averbação até a presente data. Isento de ônus.',
    cartorioNome,
    notaryPending,
    notarySignerDisplay: resolvedOfficer,
    cityDateLabel,
    bookFolioText,
    monarchSigned,
    monarchSignatureText,
    royalSignedAt: doc.royalSignedAt,
    royalSealCode: doc.royalSealCode,
  };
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
  const childFullName = resolveBirthCertificateChildFullName({
    childName: params.childName,
    childSurname: params.childSurname || params.inheritedSurname,
    parents: params.parents,
  });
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

  const parentFullNames = params.parents.map((p) =>
    buildCleanPersonFullName(p.name, p.familySurname)
  );
  const filiationNamesText =
    parentFullNames.length === 0
      ? 'Registro Civil Originário da Coroa Britânica'
      : parentFullNames.length === 1
      ? `Genitor(a) 1: ${parentFullNames[0]}`
      : `Genitor(a) 1: ${parentFullNames[0]} | Genitor(a) 2: ${parentFullNames[1]}`;

  const parentDescriptions = params.parents.map((p, idx) => {
    const pFull = buildCleanPersonFullName(p.name, p.familySurname);
    return `Genitor(a) ${idx + 1}: ${pFull}`;
  });

  const filiationText =
    parentDescriptions.length === 0
      ? 'Registro Civil Originário da Coroa Britânica'
      : parentDescriptions.join(' | ');

  const body = `Assento oficial de nascimento de ${childFullName} (${ukId}), ${bornAdj} em ${birthDayMonthLabel}, sexo ${genderLabel.toLowerCase()}, natural de ${nation.capital} - ${nation.name} (${place}). ${registeredPhrase} como ${childNoun} de ${filiationNamesText}.`;

  const parties = [childFullName, ...parentFullNames].join(' · ');

  return {
    title: `Certidão de Nascimento: ${childFullName}`,
    parties,
    filiationText,
    birthDayMonthLabel,
    body,
  };
}
