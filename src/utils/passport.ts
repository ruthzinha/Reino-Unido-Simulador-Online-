import { getNation } from '../data/ukData';
import type { Citizen, NotaryDocument } from '../types/game';
import { BIRTH_MONTH_OPTIONS, formatBirthDayMonth } from './birthCertificate';
import { normalizeGender } from './gender';

export type UkRegionIsoCode = 'ENG' | 'SCT' | 'WLS' | 'NIR';

export type UkPassportCountryCode = 'GBR';

export function getPassportCountryCode(_nationId?: string | null): UkPassportCountryCode {
  return 'GBR';
}

export function getRegionIsoCode(nationId?: string | null): UkRegionIsoCode {
  switch (nationId) {
    case 'scotland':
      return 'SCT';
    case 'wales':
      return 'WLS';
    case 'northern_ireland':
      return 'NIR';
    case 'england':
    default:
      return 'ENG';
  }
}

export function getPassportNationalityLabel(gender?: string | null): string {
  const g = normalizeGender(gender);
  if (g === 'feminino') return 'CIDADÃ BRITÂNICA';
  if (g === 'nao_binario') return 'CIDADÃE BRITÂNIQUE';
  return 'CIDADÃO BRITÂNICO';
}

export function getPassportSexCode(gender?: string | null): 'M' | 'F' | 'X' {
  const g = normalizeGender(gender);
  if (g === 'feminino') return 'F';
  if (g === 'nao_binario') return 'X';
  return 'M';
}

/**
 * Formata a assinatura manuscrita oficial da Monarca britânica:
 * sempre "[Primeiro Nome] R." (ex: "Camila R.", "Elizabeth R.", "Charles R.").
 */
export function formatMonarchRoyalSignature(rawName?: string | null): string {
  const fallback = 'Regina R.';
  if (!rawName || !rawName.trim()) return fallback;

  let cleaned = rawName.trim();
  // Remove títulos honoríficos/prefixos antes do primeiro nome
  cleaned = cleaned
    .replace(/^(sua\s+majestade|s\.?\s*m\.?|h\.?\s*m\.?|rainha|rei|queen|king|príncipe|principe|princesa|prince|princess)\s+/gi, '')
    .trim();
  // Se já vier no formato "Camila R." ou "Camila R", preserva
  const alreadyRoyal = cleaned.match(/^([A-Za-zÀ-ÖØ-öø-ÿ]+)\s+R\.?$/i);
  if (alreadyRoyal) {
    const first = alreadyRoyal[1];
    return `${first.charAt(0).toUpperCase()}${first.slice(1).toLowerCase()} R.`;
  }
  const firstToken = cleaned.split(/[\s,]+/)[0] || '';
  if (!firstToken) return fallback;
  return `${firstToken.charAt(0).toUpperCase()}${firstToken.slice(1).toLowerCase()} R.`;
}

/**
 * Formata a assinatura cursiva régia da Monarca exclusivamente como "[Primeiro Nome] R"
 * (ex.: "Elizabeth R", "Charles R", "Victoria R"), omitindo sobrenomes, numerais romanos e títulos.
 */
export function formatMonarchInitialR(rawName?: string | null): string {
  const fallback = 'Regina R';
  if (!rawName || !rawName.trim()) return fallback;

  let cleaned = rawName.trim();
  cleaned = cleaned
    .replace(
      /^(sua\s+majestade|s\.?\s*m\.?|h\.?\s*m\.?|rainha|rei|queen|king|príncipe|principe|princesa|prince|princess)\s+/gi,
      ''
    )
    .trim();

  const alreadyRoyal = cleaned.match(/^([A-Za-zÀ-ÖØ-öø-ÿ]+)\s+R\.?$/i);
  if (alreadyRoyal) {
    const first = alreadyRoyal[1];
    return `${first.charAt(0).toUpperCase()}${first.slice(1).toLowerCase()} R`;
  }

  const tokens = cleaned
    .split(/[\s,]+/)
    .filter((t) => Boolean(t) && !/^(i|ii|iii|iv|v|vi|vii|viii|ix|x|regina|rex|r\.?)$/i.test(t));
  const firstToken = tokens[0] || '';
  if (!firstToken) return fallback;
  return `${firstToken.charAt(0).toUpperCase()}${firstToken.slice(1).toLowerCase()} R`;
}

function sanitizeMrzToken(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '<')
    .replace(/^<+|<+$/g, '');
}

function normalizeNameToken(raw: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function dedupeConsecutiveTokens(tokens: string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    if (!t) continue;
    if (out.length === 0 || normalizeNameToken(out[out.length - 1]) !== normalizeNameToken(t)) {
      out.push(t);
    }
  }
  return out;
}

/**
 * Retorna sempre a URL de foto de perfil atual do cidadão (avatarUrl ou avatar caso seja URL/imagem).
 */
export function getCitizenLivePhotoUrl(citizen?: Pick<Citizen, 'avatarUrl' | 'avatar'> | null): string {
  if (!citizen) return '';
  const url = (citizen.avatarUrl || '').trim();
  if (url) return url;
  const fallback = (citizen.avatar || '').trim();
  if (/^(https?:\/\/|data:image\/|\/)/i.test(fallback)) {
    return fallback;
  }
  return '';
}

/**
 * Resolve o nome oficial e sobrenome herdado/registrado de forma inteligente e SEM duplicidade:
 * - Se houver sobrenome registrado (perfil ou certidão de nascimento/filiação), combina os nomes
 *   próprios antes do sobrenome com o sobrenome registrado, removendo duplicatas.
 *   Ex: perfil "William Windsor" + sobrenome "Windsor Sarkozy" =>
 *       Nome: "WILLIAM" | Sobrenome: "WINDSOR SARKOZY" | Completo: "William Windsor Sarkozy".
 * - Se não houver sobrenome registrado, usa a primeira palavra como Nome e o restante como Sobrenome.
 */
export function resolveOfficialCitizenName(
  citizen: Citizen,
  notaryDocs?: NotaryDocument[] | null
): {
  givenDisplay: string;
  surnameDisplay: string;
  fullDisplay: string;
  givenNames: string;
  surname: string;
  fullName: string;
} {
  const political = (citizen.politicalName || 'Cidadão').trim();
  const politicalTokens = dedupeConsecutiveTokens(political.split(/\s+/).filter(Boolean));

  // Sobrenome registrado no perfil ou herdado via certidão de nascimento
  let registeredSurname = (citizen.familySurname || '').trim();
  if (!registeredSurname && notaryDocs && notaryDocs.length > 0) {
    const birthCert = notaryDocs
      .filter(
        (d) =>
          d.type === 'nascimento' &&
          d.birthDetails?.childUserId === citizen.userId &&
          Boolean(d.birthDetails?.inheritedSurname?.trim())
      )
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    if (birthCert?.birthDetails?.inheritedSurname) {
      registeredSurname = birthCert.birthDetails.inheritedSurname.trim();
    }
  }

  let givenTokens: string[] = [];
  let surnameTokens: string[] = [];

  if (registeredSurname) {
    surnameTokens = dedupeConsecutiveTokens(registeredSurname.split(/\s+/).filter(Boolean));
    const surnameSet = new Set(surnameTokens.map(normalizeNameToken));

    // Mantém apenas os nomes próprios anteriores aos termos que já constam no sobrenome registrado
    const filteredGiven = [...politicalTokens];
    while (
      filteredGiven.length > 1 &&
      surnameSet.has(normalizeNameToken(filteredGiven[filteredGiven.length - 1]))
    ) {
      filteredGiven.pop();
    }
    // Se ainda sobrar algum token repetindo o sobrenome registrado (ex: "William Windsor" + "Windsor Sarkozy"), remove
    const nonDupGiven = filteredGiven.filter((t) => !surnameSet.has(normalizeNameToken(t)));
    givenTokens = nonDupGiven.length > 0 ? nonDupGiven : [politicalTokens[0] || 'Cidadão'];
  } else if (politicalTokens.length >= 2) {
    givenTokens = [politicalTokens[0]];
    surnameTokens = politicalTokens.slice(1);
  } else {
    givenTokens = politicalTokens.length > 0 ? [politicalTokens[0]] : ['Cidadão'];
    surnameTokens = givenTokens;
  }

  const givenDisplay = givenTokens.join(' ');
  const surnameDisplay = surnameTokens.join(' ');
  const combinedTokens = registeredSurname || politicalTokens.length >= 2
    ? dedupeConsecutiveTokens([...givenTokens, ...surnameTokens])
    : givenTokens;
  const fullDisplay = combinedTokens.join(' ');

  return {
    givenDisplay,
    surnameDisplay,
    fullDisplay,
    givenNames: givenDisplay.toUpperCase(),
    surname: surnameDisplay.toUpperCase(),
    fullName: fullDisplay,
  };
}

export function splitPassportNames(
  citizen: Citizen,
  notaryDocs?: NotaryDocument[] | null
): {
  surname: string;
  givenNames: string;
  fullName: string;
} {
  const resolved = resolveOfficialCitizenName(citizen, notaryDocs);
  return {
    surname: resolved.surname,
    givenNames: resolved.givenNames,
    fullName: resolved.fullName,
  };
}

/**
 * Retorna uma assinatura limpa e legível com Primeiro e Último nome
 * (sem duplicação e sem cortes na borda direita do passaporte).
 */
export function getPassportSignatureName(
  citizen: Citizen,
  notaryDocs?: NotaryDocument[] | null
): string {
  const { fullDisplay } = resolveOfficialCitizenName(citizen, notaryDocs);
  const tokens = dedupeConsecutiveTokens(fullDisplay.split(/\s+/).filter(Boolean));
  if (tokens.length <= 2) return tokens.join(' ');
  return `${tokens[0]} ${tokens[tokens.length - 1]}`;
}

export function getPassportBirthplaceLabel(citizen: Citizen): string {
  const nation = getNation(citizen.nation);
  const place = (citizen.constituency || '').trim();
  if (place && !place.toLowerCase().includes(nation.name.toLowerCase())) {
    return `${place}, ${nation.name}`.toUpperCase();
  }
  return `${nation.capital}, ${nation.name}`.toUpperCase();
}

/**
 * Numeração sequencial independente exclusivamente para Passaportes (`HMG-CO-2026-00001`, `00002`, ...).
 * Quando `notaryDocs` é informado, reordena cronologicamente apenas os passaportes emitidos
 * garantindo que até passaportes antigos exibam sua sequência correta começando em 00001.
 */
export function getPassportNumber(
  doc: NotaryDocument | null | undefined,
  citizen: Citizen,
  notaryDocs?: NotaryDocument[] | null
): string {
  const year = new Date(doc?.createdAt || Date.now()).getFullYear();

  if (doc && notaryDocs && notaryDocs.length > 0) {
    const passports = notaryDocs
      .filter((d) => d.type === 'passaporte')
      .slice()
      .sort((a, b) => {
        const diff = (a.createdAt || 0) - (b.createdAt || 0);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });
    const idx = passports.findIndex((d) => d.id === doc.id);
    if (idx >= 0) {
      return `HMG-CO-${year}-${String(idx + 1).padStart(5, '0')}`;
    }
  }

  if (doc?.crownNumber && /^HMG-CO-\d{4}-\d{5}$/i.test(doc.crownNumber)) {
    return doc.crownNumber.toUpperCase();
  }
  if (doc) {
    return `HMG-CO-${year}-00001`;
  }
  return `HMG-CO-${new Date().getFullYear()}-${citizen.userId.replace(/\D/g, '').slice(-5).padStart(5, '0')}`;
}

export function formatPassportDateBr(ms: number): string {
  return new Date(ms).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export interface PassportBirthDateInfo {
  label: string;
  mrzToken: string | null;
}

/**
 * Obtém a data de nascimento exclusivamente a partir da Certidão de Nascimento
 * emitida para o cidadão (sem inventar ano caso a certidão contenha apenas dia e mês).
 */
export function getPassportBirthDateFromCertificate(
  citizen: Citizen,
  notaryDocs?: NotaryDocument[] | null
): PassportBirthDateInfo | null {
  if (!notaryDocs || notaryDocs.length === 0) return null;

  const cert = notaryDocs
    .filter(
      (d) =>
        d.type === 'nascimento' &&
        d.birthDetails &&
        d.birthDetails.childUserId === citizen.userId &&
        Boolean(
          (d.birthDetails.birthDayMonth && d.birthDetails.birthDayMonth.trim()) ||
            (d.birthDetails.birthDay && d.birthDetails.birthMonth)
        )
    )
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];

  const bd = cert?.birthDetails;
  if (!bd) return null;

  const label = formatBirthDayMonth({
    birthDay: bd.birthDay,
    birthMonth: bd.birthMonth,
    birthDayMonth: bd.birthDayMonth,
  });

  if (!label) return null;

  // Calcula token numérico curto (DDMM ou MMDD) apenas quando dia/mês são identificáveis
  let mrzToken: string | null = null;
  const dayNum = Number(bd.birthDay);
  const monthIdx = bd.birthMonth
    ? BIRTH_MONTH_OPTIONS.findIndex(
        (m) =>
          m.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') ===
          bd.birthMonth!.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      )
    : -1;

  if (Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 31 && monthIdx >= 0) {
    const mm = String(monthIdx + 1).padStart(2, '0');
    const dd = String(Math.trunc(dayNum)).padStart(2, '0');
    mrzToken = `${mm}${dd}`;
  } else {
    const slashMatch = label.match(/(\d{1,2})\s*\/\s*(\d{1,2})/);
    if (slashMatch) {
      mrzToken = `${slashMatch[2].padStart(2, '0')}${slashMatch[1].padStart(2, '0')}`;
    }
  }

  return { label, mrzToken };
}

/**
 * Gera exatamente 2 linhas MRZ (44 chars) com o código oficial GBR
 * e dia/mês da certidão quando disponível (sem inventar ano).
 */
export function buildPassportMrzLines(
  citizen: Citizen,
  doc?: NotaryDocument | null,
  birthDateInfo?: PassportBirthDateInfo | null,
  notaryDocs?: NotaryDocument[] | null
): [string, string] {
  const { surname, givenNames } = splitPassportNames(citizen, notaryDocs);
  const sexCode = getPassportSexCode(citizen.gender);
  const passportNum = getPassportNumber(doc, citizen, notaryDocs)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(-9)
    .padEnd(9, '0');

  const issuedAt = doc?.createdAt || Date.now();
  const expDate = new Date(issuedAt);
  expDate.setFullYear(expDate.getFullYear() + 10);
  const expMm = String(expDate.getMonth() + 1).padStart(2, '0');
  const expDd = String(expDate.getDate()).padStart(2, '0');

  const sTok = sanitizeMrzToken(surname) || 'UK';
  const gTok = sanitizeMrzToken(givenNames) || 'CITIZEN';
  const line1 = `P<GBR${sTok}<<${gTok}`.padEnd(44, '<').slice(0, 44);

  // Linha 2: Código do passaporte + código oficial GBR + dia/mês da certidão se houver
  const checkDigit = String((passportNum.charCodeAt(0) + passportNum.charCodeAt(passportNum.length - 1)) % 10);
  const birthTok = birthDateInfo?.mrzToken ? `${birthDateInfo.mrzToken}` : '';
  const line2Core = `${passportNum}${checkDigit}GBR${birthTok}${sexCode}${expMm}${expDd}`;
  const line2 = `${line2Core}`.padEnd(42, '<').slice(0, 42) + '04';

  return [line1, line2];
}
