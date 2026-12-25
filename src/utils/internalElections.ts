import { isPeerageTitle, type DevolvedNationId } from '../data/ukData';
import { isActiveBarLawyer } from './barAssociation';
import type {
  Citizen,
  InternalElection,
  InternalElectionInstitutionKey,
  InternalElectionTargetRole,
  WorldState,
} from '../types/game';

export interface InternalElectionMeta {
  key: InternalElectionInstitutionKey;
  institutionName: string;
  defaultTitle: string;
  scopeLabel: string;
  voterRequirementLabel: string;
  roles: InternalElectionTargetRole[];
  roleLabels: Partial<Record<InternalElectionTargetRole, string>>;
  powersTab: string;
  nationId?: DevolvedNationId;
}

export const INTERNAL_ELECTION_CATALOG: Record<
  InternalElectionInstitutionKey,
  InternalElectionMeta
> = {
  commons_leadership: {
    key: 'commons_leadership',
    institutionName: 'Câmara dos Comuns',
    defaultTitle: 'Eleição Interna da Mesa Diretora — Câmara dos Comuns',
    scopeLabel: 'Parlamento da União · Westminster',
    voterRequirementLabel: 'Votam apenas Deputados da Câmara dos Comuns',
    roles: ['president', 'vice'],
    roleLabels: {
      president: 'Presidente da Câmara dos Comuns',
      vice: 'Vice-Presidente da Câmara dos Comuns',
    },
    powersTab: 'commons',
  },
  union_pm: {
    key: 'union_pm',
    institutionName: 'Executivo Nacional (União)',
    defaultTitle: 'Eleição Parlamentar para Primeiro-Ministro do Reino Unido',
    scopeLabel: '10 Downing Street · Câmara dos Comuns',
    voterRequirementLabel: 'Votam apenas Deputados da Câmara dos Comuns',
    roles: ['pm'],
    roleLabels: {
      pm: 'Primeiro-Ministro do Reino Unido',
    },
    powersTab: 'executive',
  },
  lords_leadership: {
    key: 'lords_leadership',
    institutionName: 'Casa dos Lordes',
    defaultTitle: 'Eleição Interna da Mesa Diretora — Casa dos Lordes',
    scopeLabel: 'Casa Alta · Westminster',
    voterRequirementLabel: 'Votam apenas Lordes (Pares do Reino)',
    roles: ['president', 'vice'],
    roleLabels: {
      president: 'Presidente da Casa dos Lordes (Lorde Presidente)',
      vice: 'Vice-Presidente da Casa dos Lordes',
    },
    powersTab: 'lords',
  },
  supreme_court_leadership: {
    key: 'supreme_court_leadership',
    institutionName: 'Suprema Corte do Reino Unido',
    defaultTitle: 'Eleição Interna da Presidência — Suprema Corte',
    scopeLabel: 'Poder Judiciário · Corte Constitucional',
    voterRequirementLabel: 'Votam apenas Juízes da Suprema Corte',
    roles: ['president', 'vice'],
    roleLabels: {
      president: 'Presidente da Suprema Corte',
      vice: 'Vice-Presidente da Suprema Corte',
    },
    powersTab: 'judiciary',
  },
  bar_association_leadership: {
    key: 'bar_association_leadership',
    institutionName: 'Ordem dos Advogados do Reino Unido',
    defaultTitle: 'Eleição Interna da Diretoria — Ordem dos Advogados',
    scopeLabel: 'Advocacia Britânica · Registro Suprapartidário',
    voterRequirementLabel: 'Votam apenas Advogados com Carteira da Ordem ativa',
    roles: ['president', 'vice'],
    roleLabels: {
      president: 'Presidente da Ordem dos Advogados',
      vice: 'Vice-Presidente da Ordem dos Advogados',
    },
    powersTab: 'bar_association',
  },
  scotland_leadership: {
    key: 'scotland_leadership',
    institutionName: 'Parlamento da Escócia (Holyrood)',
    defaultTitle: 'Eleição Interna da Mesa Diretora — Parlamento da Escócia',
    scopeLabel: 'Legislativo Regional · Escócia',
    voterRequirementLabel: 'Votam apenas Parlamentares Regionais da Escócia',
    roles: ['president', 'vice'],
    roleLabels: {
      president: 'Presidente do Parlamento da Escócia',
      vice: 'Vice-Presidente do Parlamento da Escócia',
    },
    powersTab: 'devolved:scotland',
    nationId: 'scotland',
  },
  scotland_fm: {
    key: 'scotland_fm',
    institutionName: 'Executivo Regional da Escócia',
    defaultTitle: 'Eleição Parlamentar para Primeiro-Ministro Regional da Escócia',
    scopeLabel: 'Governo Regional · Edimburgo',
    voterRequirementLabel: 'Votam apenas Parlamentares Regionais da Escócia',
    roles: ['fm'],
    roleLabels: {
      fm: 'Primeiro-Ministro Regional da Escócia',
    },
    powersTab: 'devolved:scotland',
    nationId: 'scotland',
  },
  wales_leadership: {
    key: 'wales_leadership',
    institutionName: 'Parlamento do País de Gales (Senedd)',
    defaultTitle: 'Eleição Interna da Mesa Diretora — Senedd Galês',
    scopeLabel: 'Legislativo Regional · País de Gales',
    voterRequirementLabel: 'Votam apenas Parlamentares Regionais do País de Gales',
    roles: ['president', 'vice'],
    roleLabels: {
      president: 'Presidente do Parlamento do País de Gales',
      vice: 'Vice-Presidente do Parlamento do País de Gales',
    },
    powersTab: 'devolved:wales',
    nationId: 'wales',
  },
  wales_fm: {
    key: 'wales_fm',
    institutionName: 'Executivo Regional do País de Gales',
    defaultTitle: 'Eleição Parlamentar para Primeiro-Ministro Regional do País de Gales',
    scopeLabel: 'Governo Regional · Cardiff',
    voterRequirementLabel: 'Votam apenas Parlamentares Regionais do País de Gales',
    roles: ['fm'],
    roleLabels: {
      fm: 'Primeiro-Ministro Regional do País de Gales',
    },
    powersTab: 'devolved:wales',
    nationId: 'wales',
  },
  northern_ireland_leadership: {
    key: 'northern_ireland_leadership',
    institutionName: 'Assembleia da Irlanda do Norte (Stormont)',
    defaultTitle: 'Eleição Interna da Mesa Diretora — Assembleia da Irlanda do Norte',
    scopeLabel: 'Legislativo Regional · Irlanda do Norte',
    voterRequirementLabel: 'Votam apenas Parlamentares Regionais da Irlanda do Norte',
    roles: ['president', 'vice'],
    roleLabels: {
      president: 'Presidente da Assembleia da Irlanda do Norte',
      vice: 'Vice-Presidente da Assembleia da Irlanda do Norte',
    },
    powersTab: 'devolved:northern_ireland',
    nationId: 'northern_ireland',
  },
  northern_ireland_fm: {
    key: 'northern_ireland_fm',
    institutionName: 'Executivo Regional da Irlanda do Norte',
    defaultTitle: 'Eleição Parlamentar para Primeiro-Ministro Regional da Irlanda do Norte',
    scopeLabel: 'Governo Regional · Belfast',
    voterRequirementLabel: 'Votam apenas Parlamentares Regionais da Irlanda do Norte',
    roles: ['fm'],
    roleLabels: {
      fm: 'Primeiro-Ministro Regional da Irlanda do Norte',
    },
    powersTab: 'devolved:northern_ireland',
    nationId: 'northern_ireland',
  },
};

export const INTERNAL_ELECTION_LIST: InternalElectionMeta[] = Object.values(
  INTERNAL_ELECTION_CATALOG
);

export function getInternalRoleLabel(
  institutionKey: InternalElectionInstitutionKey,
  role: InternalElectionTargetRole
): string {
  const meta = INTERNAL_ELECTION_CATALOG[institutionKey];
  if (meta?.roleLabels[role]) return meta.roleLabels[role]!;
  if (role === 'president') return 'Presidente';
  if (role === 'vice') return 'Vice-Presidente';
  if (role === 'pm') return 'Primeiro-Ministro';
  return 'Primeiro-Ministro Regional';
}

export function isEligibleForInternalElection(
  institutionKey: InternalElectionInstitutionKey,
  citizen: Citizen,
  world: WorldState
): boolean {
  if (citizen.isRoyalty) return false;
  const uid = citizen.userId;

  switch (institutionKey) {
    case 'commons_leadership':
    case 'union_pm':
      return (
        (world.commonsSeats || []).some((s) => s.userId === uid) ||
        world.speakerCommonsUserId === uid ||
        world.viceSpeakerCommonsUserId === uid
      );
    case 'lords_leadership':
      return (
        (world.lordsSeats || []).some((s) => s.userId === uid) ||
        world.lordSpeakerUserId === uid ||
        world.viceLordSpeakerUserId === uid ||
        isPeerageTitle(citizen.royalTitle)
      );
    case 'supreme_court_leadership':
      return (
        (world.supremeCourt || []).some((s) => s.userId === uid) ||
        world.supremeCourtPresidentId === uid ||
        world.supremeCourtVicePresidentId === uid
      );
    case 'bar_association_leadership':
      return isActiveBarLawyer(citizen, world);
    case 'scotland_leadership':
    case 'scotland_fm':
      return (
        (world.devolvedSeats?.scotland || []).some((s) => s.userId === uid) ||
        world.nations?.scotland?.presidingOfficerId === uid ||
        world.nations?.scotland?.vicePresidingOfficerId === uid
      );
    case 'wales_leadership':
    case 'wales_fm':
      return (
        (world.devolvedSeats?.wales || []).some((s) => s.userId === uid) ||
        world.nations?.wales?.presidingOfficerId === uid ||
        world.nations?.wales?.vicePresidingOfficerId === uid
      );
    case 'northern_ireland_leadership':
    case 'northern_ireland_fm':
      return (
        (world.devolvedSeats?.northern_ireland || []).some((s) => s.userId === uid) ||
        world.nations?.northern_ireland?.presidingOfficerId === uid ||
        world.nations?.northern_ireland?.vicePresidingOfficerId === uid
      );
    default:
      return false;
  }
}

export function canManageInternalElection(
  institutionKey: InternalElectionInstitutionKey,
  citizen: Citizen,
  world: WorldState,
  isRoyalAdmin: boolean
): boolean {
  if (isRoyalAdmin || citizen.isRoyalty) return true;
  const uid = citizen.userId;
  switch (institutionKey) {
    case 'commons_leadership':
    case 'union_pm':
      return world.speakerCommonsUserId === uid;
    case 'lords_leadership':
      return world.lordSpeakerUserId === uid;
    case 'supreme_court_leadership':
      return world.supremeCourtPresidentId === uid;
    case 'bar_association_leadership':
      return world.barPresidentId === uid;
    case 'scotland_leadership':
    case 'scotland_fm':
      return world.nations?.scotland?.presidingOfficerId === uid;
    case 'wales_leadership':
    case 'wales_fm':
      return world.nations?.wales?.presidingOfficerId === uid;
    case 'northern_ireland_leadership':
    case 'northern_ireland_fm':
      return world.nations?.northern_ireland?.presidingOfficerId === uid;
    default:
      return false;
  }
}

export function hasVotedRoleInInternalElection(
  election: InternalElection,
  userId: string,
  role: InternalElectionTargetRole
): boolean {
  return (election.ballots || []).some(
    (b) => b.userId === userId && b.targetRole === role
  );
}

export function hasPendingVoteInInternalElection(
  election: InternalElection,
  citizen: Citizen,
  world: WorldState
): boolean {
  if (election.phase !== 'voting' && election.phase !== 'simultaneous') return false;
  if (!isEligibleForInternalElection(election.institutionKey, citizen, world)) return false;

  // For each role that has at least 1 candidate (or if any role is open to vote)
  const rolesWithCandidates = election.roles.filter((r) =>
    (election.candidates || []).some((c) => c.targetRole === r)
  );
  if (rolesWithCandidates.length === 0) return false;

  return rolesWithCandidates.some(
    (r) => !hasVotedRoleInInternalElection(election, citizen.userId, r)
  );
}
