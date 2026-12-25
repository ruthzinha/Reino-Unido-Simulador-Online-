import type { BarEthicsCase, BarExam, Citizen, NotaryDocument, WorldState } from '../types/game';
import { resolveOfficialCitizenName } from './passport';

export type CitizenBarStatusCode = 'none' | 'active' | 'suspended' | 'revoked';

export interface CitizenBarStatus {
  isRegistered: boolean;
  isActive: boolean;
  status: CitizenBarStatusCode;
  statusLabel: string;
  regCode: string;
  suspendedUntilAt: number | null;
  reason?: string;
  latestCase?: BarEthicsCase;
}

export function getBarRegCode(citizen: Pick<Citizen, 'ukIdNumber' | 'userId'>): string {
  return `ORDEM-UK-${citizen.ukIdNumber || citizen.userId.slice(0, 6).toUpperCase()}`;
}

export function getBarShortRegSuffix(regCode: string): string {
  const cleaned = (regCode || '')
    .toUpperCase()
    .replace(/^ORDEM-UK-/i, '')
    .replace(/[^A-Z0-9]/g, '');
  return cleaned || '000001';
}

/**
 * Retorna a data exata de aprovação/emissão na Ordem dos Advogados:
 * 1) citizen.barApprovedAt
 * 2) tentativa aprovada em barExams
 * 3) fallback para updatedAt / createdAt
 */
export function getBarIssueTimestamp(
  citizen: Pick<Citizen, 'userId' | 'barApprovedAt' | 'updatedAt' | 'createdAt'>,
  barExams?: BarExam[] | null
): number {
  if (typeof citizen.barApprovedAt === 'number' && citizen.barApprovedAt > 0) {
    return citizen.barApprovedAt;
  }
  if (Array.isArray(barExams) && barExams.length > 0) {
    const passedAttempts = barExams
      .flatMap((exam) => exam.attempts || [])
      .filter((a) => a.userId === citizen.userId && a.passed && typeof a.submittedAt === 'number' && a.submittedAt > 0)
      .sort((a, b) => a.submittedAt - b.submittedAt);
    if (passedAttempts.length > 0) {
      return passedAttempts[0].submittedAt;
    }
  }
  return citizen.updatedAt || citizen.createdAt || Date.now();
}

function sanitizeBarMrzSegment(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '<')
    .replace(/^<+|<+$/g, '');
}

/**
 * Calcula número sequencial estável da carteira (ex.: 000007) a partir da lista de advogados
 * ou do identificador do jogador quando renderizada isoladamente.
 */
export function getBarSequenceNumber(
  citizen: Pick<Citizen, 'userId'>,
  registeredLawyers?: Citizen[] | null,
  explicitIndex?: number
): string {
  if (typeof explicitIndex === 'number' && explicitIndex > 0) {
    return String(Math.floor(explicitIndex)).padStart(6, '0');
  }
  if (Array.isArray(registeredLawyers) && registeredLawyers.length > 0) {
    const ordered = registeredLawyers
      .slice()
      .sort((a, b) => {
        const ta = a.barApprovedAt || a.createdAt || 0;
        const tb = b.barApprovedAt || b.createdAt || 0;
        if (ta !== tb) return ta - tb;
        return a.userId.localeCompare(b.userId);
      });
    const idx = ordered.findIndex((c) => c.userId === citizen.userId);
    if (idx >= 0) {
      return String(idx + 1).padStart(6, '0');
    }
  }
  let hash = 0;
  for (let i = 0; i < citizen.userId.length; i++) {
    hash = (hash * 31 + citizen.userId.charCodeAt(i)) % 9999;
  }
  return String(Math.max(1, hash)).padStart(6, '0');
}

/**
 * Linha de código inferior no formato:
 * UK-BAR<000001<<NOME<SOBRENOME<CODIGO_REGISTRO
 */
export function buildBarMrzCode(
  citizen: Citizen,
  regCode: string,
  notaryDocs?: NotaryDocument[] | null,
  sequenceNumber?: string | number
): string {
  const seq =
    typeof sequenceNumber === 'number'
      ? String(Math.max(1, Math.floor(sequenceNumber))).padStart(6, '0')
      : typeof sequenceNumber === 'string' && /^\d+$/.test(sequenceNumber)
      ? sequenceNumber.padStart(6, '0')
      : getBarSequenceNumber(citizen);
  const { fullDisplay } = resolveOfficialCitizenName(citizen, notaryDocs);
  const nameTokens = sanitizeBarMrzSegment(fullDisplay) || 'ADVOGADO';
  const suffix = getBarShortRegSuffix(regCode);
  return `UK-BAR<${seq}<<${nameTokens}<${suffix}`;
}

export function getCitizenBarStatus(
  citizen: Pick<Citizen, 'userId' | 'ukIdNumber' | 'approvedBar' | 'isRoyalty'> | null | undefined,
  world: Pick<WorldState, 'barEthicsCases'> | null | undefined,
  now = Date.now()
): CitizenBarStatus {
  if (!citizen) {
    return {
      isRegistered: false,
      isActive: false,
      status: 'none',
      statusLabel: 'Não Habilitado',
      regCode: '',
      suspendedUntilAt: null,
    };
  }

  const regCode = getBarRegCode(citizen);
  if (!citizen.approvedBar || citizen.isRoyalty) {
    return {
      isRegistered: false,
      isActive: false,
      status: 'none',
      statusLabel: 'Sem Carteira da Ordem',
      regCode,
      suspendedUntilAt: null,
    };
  }

  const ethicsCases = (world?.barEthicsCases || [])
    .filter((c) => c.targetUserId === citizen.userId)
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

  const latestRestrictive = ethicsCases.find(
    (c) =>
      c.penalty === 'revoked' ||
      (c.penalty === 'suspended' && (!c.suspendedUntilAt || c.suspendedUntilAt > now))
  );

  // Caso exista absolvição posterior à sanção, prevalece a decisão mais recente
  const latest = ethicsCases[0];
  if (latest && latest.penalty === 'acquitted') {
    return {
      isRegistered: true,
      isActive: true,
      status: 'active',
      statusLabel: 'Ativo / Habilitado',
      regCode,
      suspendedUntilAt: null,
      latestCase: latest,
    };
  }

  if (latestRestrictive) {
    if (latestRestrictive.penalty === 'revoked') {
      return {
        isRegistered: true,
        isActive: false,
        status: 'revoked',
        statusLabel: 'Cassada',
        regCode,
        suspendedUntilAt: null,
        reason: latestRestrictive.decisionNote || latestRestrictive.infractionTitle,
        latestCase: latestRestrictive,
      };
    }
    if (latestRestrictive.penalty === 'suspended') {
      return {
        isRegistered: true,
        isActive: false,
        status: 'suspended',
        statusLabel: 'Suspenso',
        regCode,
        suspendedUntilAt: latestRestrictive.suspendedUntilAt || null,
        reason: latestRestrictive.decisionNote || latestRestrictive.infractionTitle,
        latestCase: latestRestrictive,
      };
    }
  }

  return {
    isRegistered: true,
    isActive: true,
    status: 'active',
    statusLabel: 'Ativo / Habilitado',
    regCode,
    suspendedUntilAt: null,
    latestCase: latest,
  };
}

export function isActiveBarLawyer(
  citizen: Pick<Citizen, 'userId' | 'ukIdNumber' | 'approvedBar' | 'isRoyalty'> | null | undefined,
  world: Pick<WorldState, 'barEthicsCases'> | null | undefined,
  now = Date.now()
): boolean {
  return getCitizenBarStatus(citizen, world, now).isActive;
}

export function getRegisteredBarLawyers(
  citizens: Citizen[],
  world: Pick<WorldState, 'barEthicsCases'> | null | undefined,
  now = Date.now()
): Citizen[] {
  return citizens
    .filter((c) => !c.isRoyalty && Boolean(c.approvedBar))
    .sort((a, b) => {
      const aActive = isActiveBarLawyer(a, world, now) ? 0 : 1;
      const bActive = isActiveBarLawyer(b, world, now) ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return (a.politicalName || '').localeCompare(b.politicalName || '', 'pt-BR');
    });
}
