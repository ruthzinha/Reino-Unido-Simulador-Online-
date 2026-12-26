import { isLegacyRemovedNotaryDoc } from '../data/ukData';
import type { Citizen, FictionalPerson, NotaryDocument } from '../types/game';
import { resolveOfficialCitizenName } from './passport';

const TITLE_PREFIX_REGEX =
  /^(?:certid[aã]o\s+de\s+nascimento(?:\s+oficial)?|certid[aã]o\s+de\s+irmandade(?:\s+civil)?|certid[aã]o\s+de\s+casamento(?:\s+civil)?|averba[cç][aã]o\s+de\s+div[oó]rcio|registro\s+de\s+filia[cç][aã]o(?:\s*\([^)]*\))?|registro\s+de\s+sobrenome\s+familiar|passaporte\s+brit[aâ]nico(?:\s+oficial)?|documento\s+oficial\s+de\s+identidade\s+e\s+registro\s+eleitoral|identidade\s+nacional(?:\s+e\s+registro\s+eleitoral)?)\s*[:·\-–—]\s*/i;

const ROLE_PREFIX_REGEX =
  /^(?:genitor\(a\)\s*\d*|genitor\s*\d*|genitora\s*\d*|pai(?:\s+biol[oó]gico|\s+adotivo)?|m[aã]e(?:\s+biol[oó]gica|\s+adotiva)?|titular|partes?|filh[oa]|irm[aã][oa]?|registrad[oa])\s*:\s*/i;

const ROYAL_TITLE_PREFIX_REGEX =
  /^(?:sua\s+majestade|s\.?\s*m\.?|h\.?\s*m\.?|rainha|rei|queen|king|pr[ií]ncipe|princesa|prince|princess|lorde|lord|lady|dame|sir)\s+/i;

export function normalizeDocPersonName(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/\([^)]*\)/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function dedupeConsecutiveNormalizedWords(value: string): string {
  const words = value.split(' ').filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    if (out.length === 0 || out[out.length - 1] !== w) {
      out.push(w);
    }
  }
  return out.join(' ');
}

export function isFictionalRecordId(
  userId?: string | null,
  fictionalPeople?: FictionalPerson[]
): boolean {
  const id = (userId || '').trim();
  if (!id) return false;
  if (id.startsWith('fic_')) return true;
  if (fictionalPeople && fictionalPeople.some((f) => f.id === id)) return true;
  return false;
}

export function buildFullNormalizedName(name?: string | null, surname?: string | null): string {
  const base = normalizeDocPersonName(name);
  const sur = normalizeDocPersonName(surname);
  if (!sur) return dedupeConsecutiveNormalizedWords(base);
  if (!base) return dedupeConsecutiveNormalizedWords(sur);
  const baseWords = base.split(' ').filter(Boolean);
  const surWords = sur.split(' ').filter(Boolean);
  const surSet = new Set(surWords);
  const merged = [...baseWords.filter((w) => !surSet.has(w)), ...surWords];
  return dedupeConsecutiveNormalizedWords(merged.join(' '));
}

/**
 * Gera os nomes exatos normalizados de um cidadão real para cruzamento seguro
 * com registros do Cartório e da Chancelaria (sem correspondência parcial).
 */
export function getCitizenExactNameVariants(
  citizen: Citizen,
  notaryDocs?: NotaryDocument[]
): Set<string> {
  const variants = new Set<string>();
  const add = (raw?: string | null) => {
    const norm = dedupeConsecutiveNormalizedWords(normalizeDocPersonName(raw));
    if (norm.length >= 2) {
      variants.add(norm);
      const withoutTitle = norm.replace(ROYAL_TITLE_PREFIX_REGEX, '').trim();
      if (withoutTitle.length >= 2) {
        variants.add(withoutTitle);
      }
    }
  };

  add(citizen.politicalName);
  if (citizen.familySurname) {
    add(buildFullNormalizedName(citizen.politicalName, citizen.familySurname));
    add(`${citizen.politicalName} ${citizen.familySurname}`);
  }
  const official = resolveOfficialCitizenName(citizen, notaryDocs);
  add(official.fullDisplay);
  if (official.givenDisplay && official.surnameDisplay) {
    add(`${official.givenDisplay} ${official.surnameDisplay}`);
  }

  return variants;
}

function exactMatchesCitizen(
  candidate: string | undefined | null,
  variants: Set<string>
): boolean {
  const norm = dedupeConsecutiveNormalizedWords(normalizeDocPersonName(candidate));
  if (!norm || norm.length < 2) return false;
  if (variants.has(norm)) return true;
  const withoutTitle = norm.replace(ROYAL_TITLE_PREFIX_REGEX, '').trim();
  if (withoutTitle && variants.has(withoutTitle)) return true;
  return false;
}

export function extractNameTokensFromText(text?: string | null): string[] {
  if (!text) return [];
  const cleaned = text.trim().replace(TITLE_PREFIX_REGEX, '');
  const rawParts = cleaned.split(/\s*(?:&|·|\||\/|;|,|\s+e\s+)\s*/i);
  const tokens: string[] = [];
  for (const part of rawParts) {
    const stripped = part.replace(ROLE_PREFIX_REGEX, '').trim();
    const norm = dedupeConsecutiveNormalizedWords(normalizeDocPersonName(stripped));
    if (norm.length >= 2) {
      tokens.push(norm);
    }
  }
  return tokens;
}

function getAllDocTextNameTokens(doc: NotaryDocument): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of [
    ...extractNameTokensFromText(doc.parties),
    ...extractNameTokensFromText(doc.title),
  ]) {
    if (!seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

function getExistingRealCitizenIds(citizens: Citizen[]): Set<string> {
  return new Set(citizens.map((c) => c.userId));
}

function getFictionalNormalizedNames(fictionalPeople?: FictionalPerson[]): Set<string> {
  const out = new Set<string>();
  for (const f of fictionalPeople || []) {
    const n1 = dedupeConsecutiveNormalizedWords(normalizeDocPersonName(f.name));
    if (n1) out.add(n1);
    if (f.familySurname) {
      const n2 = buildFullNormalizedName(f.name, f.familySurname);
      if (n2) out.add(n2);
    }
  }
  return out;
}

export interface DocMatchOptions {
  citizens?: Citizen[];
  fictionalPeople?: FictionalPerson[];
  notaryDocs?: NotaryDocument[];
}

/**
 * Determina se um documento oficial do Cartório ou Chancelaria pertence ou
 * envolve diretamente o perfil de um personagem real:
 * - Vincula por ID do usuário E por correspondência exata do nome oficial.
 * - Compartilha Certidões de Nascimento entre filho(a) e pais/mães reais registrados
 *   (ignorando personagens fictícios sem conta, ex.: IDs `fic_*` ou `fictionalPeople`).
 * - Compartilha Certidões de Irmandade (e casamento/divórcio/filiação) entre ambos os envolvidos.
 * - Impede que documentos pessoais de terceiros vazem no perfil do tabelião/admin que emitiu.
 */
export function isDocLinkedToCitizen(
  doc: NotaryDocument,
  citizen: Citizen,
  options: DocMatchOptions = {}
): boolean {
  if (!doc || !citizen || isLegacyRemovedNotaryDoc(doc)) return false;
  const citizens = options.citizens || [];
  const fictionalPeople = options.fictionalPeople || [];
  const notaryDocs = options.notaryDocs;

  if (isFictionalRecordId(citizen.userId, fictionalPeople)) return false;

  const realIds = getExistingRealCitizenIds(citizens);
  const nameVariants = getCitizenExactNameVariants(citizen, notaryDocs);
  const fictionalNames = getFictionalNormalizedNames(fictionalPeople);

  const isExactTokenMatchForMe = (tokens: string[]) =>
    tokens.some((tok) => exactMatchesCitizen(tok, nameVariants));

  // 1) Documentos pessoais: Identidade Unificada & Passaporte Britânico
  if (doc.type === 'identidade_eleitoral' || doc.type === 'passaporte') {
    const holderId = (doc.holderUserId || '').trim();
    if (holderId && !isFictionalRecordId(holderId, fictionalPeople)) {
      if (holderId === citizen.userId) return true;
      // Se o holderUserId aponta para OUTRO jogador real existente, não roubar por nome igual
      if (realIds.has(holderId)) return false;
    }

    // Cruzamento por correspondência exata do nome (recupera docs com ID antigo/ausente)
    const partyTokens = extractNameTokensFromText(doc.parties);
    if (isExactTokenMatchForMe(partyTokens)) return true;
    const titleTokens = extractNameTokensFromText(doc.title);
    if (isExactTokenMatchForMe(titleTokens)) return true;

    // Fallback seguro apenas se não houver titular definido e nem nomes em parties
    if (!holderId && partyTokens.length === 0) {
      if (doc.involvedUserIds?.includes(citizen.userId)) return true;
      if (doc.authorId === citizen.userId) return true;
    }
    return false;
  }

  // 2) Certidão de Nascimento (compartilhada entre filho(a) e pais/mães REAIS)
  if (doc.type === 'nascimento') {
    if (doc.birthDetails) {
      const bd = doc.birthDetails;
      // Filho(a) registrado(a)
      if (!isFictionalRecordId(bd.childUserId, fictionalPeople)) {
        if (bd.childUserId && bd.childUserId === citizen.userId) return true;
        if (
          exactMatchesCitizen(bd.childName, nameVariants) ||
          exactMatchesCitizen(buildFullNormalizedName(bd.childName, bd.inheritedSurname), nameVariants)
        ) {
          return true;
        }
      }

      // Pais/mães reais registrados (ignora expressamente personagens fictícios sem conta)
      for (const p of bd.parents || []) {
        if (isFictionalRecordId(p.userId, fictionalPeople)) continue;
        if (p.userId && p.userId === citizen.userId) return true;
        if (
          exactMatchesCitizen(p.name, nameVariants) ||
          exactMatchesCitizen(buildFullNormalizedName(p.name, p.familySurname), nameVariants)
        ) {
          return true;
        }
      }

      // Não vincula ao tabelião/admin que apenas lavrou a certidão via involvedUserIds/authorId
      return false;
    }

    // Fallback para certidões de nascimento legadas sem birthDetails
    if (
      doc.holderUserId &&
      !isFictionalRecordId(doc.holderUserId, fictionalPeople) &&
      doc.holderUserId === citizen.userId
    ) {
      return true;
    }
    const textTokens = getAllDocTextNameTokens(doc).filter(
      (tok) => !fictionalNames.has(tok) || exactMatchesCitizen(tok, nameVariants)
    );
    if (isExactTokenMatchForMe(textTokens)) return true;
    if (
      doc.involvedUserIds &&
      doc.involvedUserIds.some((id) => !isFictionalRecordId(id, fictionalPeople) && id === citizen.userId)
    ) {
      return true;
    }
    return false;
  }

  // 3) Certidões familiares compartilhadas (Irmandade, Casamento, Divórcio, Filiação)
  if (
    doc.type === 'irmandade' ||
    doc.type === 'casamento' ||
    doc.type === 'divorcio' ||
    doc.type === 'filiacao'
  ) {
    if (
      doc.holderUserId &&
      !isFictionalRecordId(doc.holderUserId, fictionalPeople) &&
      doc.holderUserId === citizen.userId
    ) {
      return true;
    }
    if (
      doc.involvedUserIds?.some(
        (id) => !isFictionalRecordId(id, fictionalPeople) && id === citizen.userId
      )
    ) {
      return true;
    }
    const textTokens = getAllDocTextNameTokens(doc);
    if (isExactTokenMatchForMe(textTokens)) return true;
    if (
      !doc.holderUserId &&
      (!doc.involvedUserIds || doc.involvedUserIds.length === 0) &&
      doc.authorId === citizen.userId
    ) {
      return true;
    }
    return false;
  }

  // 4) Demais atos cartorários (contratos, procurações, certidões gerais)
  if (doc.holderUserId && doc.holderUserId === citizen.userId) return true;
  if (doc.involvedUserIds?.includes(citizen.userId)) return true;
  if (isExactTokenMatchForMe(extractNameTokensFromText(doc.parties))) return true;
  if (doc.authorId === citizen.userId) return true;
  return false;
}

export function getCitizenLinkedNotaryDocs(
  citizen: Citizen,
  notaryDocs: NotaryDocument[] = [],
  options: Omit<DocMatchOptions, 'notaryDocs'> = {}
): NotaryDocument[] {
  const seen = new Set<string>();
  const matched: NotaryDocument[] = [];
  for (const doc of notaryDocs) {
    if (!doc || seen.has(doc.id)) continue;
    if (isDocLinkedToCitizen(doc, citizen, { ...options, notaryDocs })) {
      seen.add(doc.id);
      matched.push(doc);
    }
  }
  return matched.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function resolveDocHolderCitizen(
  doc: NotaryDocument,
  fallbackCitizen: Citizen,
  citizens: Citizen[] = [],
  notaryDocs?: NotaryDocument[],
  fictionalPeople?: FictionalPerson[]
): Citizen {
  if (doc.type === 'nascimento' && doc.birthDetails?.childUserId) {
    const child = citizens.find((c) => c.userId === doc.birthDetails!.childUserId);
    if (child) return child;
  }
  if (doc.holderUserId && !isFictionalRecordId(doc.holderUserId, fictionalPeople)) {
    const byHolder = citizens.find((c) => c.userId === doc.holderUserId);
    if (byHolder) return byHolder;
  }
  const tokens = getAllDocTextNameTokens(doc);
  if (tokens.length > 0) {
    for (const c of citizens) {
      if (isFictionalRecordId(c.userId, fictionalPeople)) continue;
      const variants = getCitizenExactNameVariants(c, notaryDocs);
      if (tokens.some((t) => exactMatchesCitizen(t, variants))) {
        return c;
      }
    }
  }
  const firstInvolved = (doc.involvedUserIds || []).find(
    (id) => !isFictionalRecordId(id, fictionalPeople)
  );
  if (firstInvolved) {
    const byInv = citizens.find((c) => c.userId === firstInvolved);
    if (byInv) return byInv;
  }
  return fallbackCitizen;
}

/**
 * Resolve apenas o nome exibido de pais/mães REAIS (com conta no jogo) para exibição rápida
 * no card da Certidão de Nascimento dentro do perfil.
 */
export function getBirthCertLinkedParentNames(
  doc: NotaryDocument,
  citizens: Citizen[] = [],
  fictionalPeople?: FictionalPerson[]
): string[] {
  const parents = doc.birthDetails?.parents || [];
  const names: string[] = [];
  for (const p of parents) {
    if (isFictionalRecordId(p.userId, fictionalPeople)) continue;
    const live = citizens.find((c) => c.userId === p.userId);
    if (live) {
      names.push(
        live.familySurname && !live.politicalName.toLowerCase().includes(live.familySurname.toLowerCase())
          ? `${live.politicalName} ${live.familySurname}`
          : live.politicalName
      );
    } else if (p.name) {
      names.push(p.familySurname ? `${p.name} ${p.familySurname}` : p.name);
    }
  }
  return names;
}
