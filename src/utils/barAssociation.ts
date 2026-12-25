import type { BarEthicsCase, Citizen, WorldState } from '../types/game';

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
