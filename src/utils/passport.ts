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

function sanitizeMrzToken(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '<')
    .replace(/^<+|<+$/g, '');
}

export function splitPassportNames(citizen: Citizen): {
  surname: string;
  givenNames: string;
  fullName: string;
} {
  const political = (citizen.politicalName || 'CIDADAO').trim();
  const explicitSurname = (citizen.familySurname || '').trim();
  if (explicitSurname) {
    return {
      surname: explicitSurname.toUpperCase(),
      givenNames: political.toUpperCase(),
      fullName: `${political} ${explicitSurname}`.trim(),
    };
  }
  const parts = political.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const surname = parts[parts.length - 1];
    const given = parts.slice(0, -1).join(' ');
    return {
      surname: surname.toUpperCase(),
      givenNames: given.toUpperCase(),
      fullName: political,
    };
  }
  return {
    surname: political.toUpperCase(),
    givenNames: political.toUpperCase(),
    fullName: political,
  };
}

/**
 * Retorna uma assinatura limpa e legível com Primeiro e Último nome
 * (evitando duplicação ou corte na borda direita do passaporte).
 */
export function getPassportSignatureName(citizen: Citizen): string {
  const raw = `${(citizen.politicalName || '').trim()} ${(citizen.familySurname || '').trim()}`.trim();
  if (!raw) return 'Cidadão';
  const tokens = raw.split(/\s+/).filter(Boolean);
  const deduped: string[] = [];
  for (const t of tokens) {
    if (deduped.length === 0 || deduped[deduped.length - 1].toLowerCase() !== t.toLowerCase()) {
      deduped.push(t);
    }
  }
  if (deduped.length <= 2) return deduped.join(' ');
  return `${deduped[0]} ${deduped[deduped.length - 1]}`;
}

export function getPassportBirthplaceLabel(citizen: Citizen): string {
  const nation = getNation(citizen.nation);
  const place = (citizen.constituency || '').trim();
  if (place && !place.toLowerCase().includes(nation.name.toLowerCase())) {
    return `${place}, ${nation.name}`.toUpperCase();
  }
  return `${nation.capital}, ${nation.name}`.toUpperCase();
}

export function getPassportNumber(doc: NotaryDocument | null | undefined, citizen: Citizen): string {
  if (doc?.crownNumber) return doc.crownNumber;
  if (doc?.protocol) return `HMG-CO-${new Date(doc.createdAt || Date.now()).getFullYear()}-${doc.protocol.replace(/\D/g, '').slice(-5).padStart(5, '0')}`;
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
  birthDateInfo?: PassportBirthDateInfo | null
): [string, string] {
  const { surname, givenNames } = splitPassportNames(citizen);
  const sexCode = getPassportSexCode(citizen.gender);
  const passportNum = getPassportNumber(doc, citizen)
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
