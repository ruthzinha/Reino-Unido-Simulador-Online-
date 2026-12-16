import { UK_MINISTRIES, getNation } from '../data/ukData';
import type { Citizen, WorldState } from '../types/game';
import {
  getGenderedCitizenNoun,
  getGenderedDeputyPM,
  getGenderedMinistryTitle,
  getGenderedOfficeString,
  getGenderedPM,
  inflectGender,
} from './gender';

export type PresenceStatus = 'online' | 'offline' | 'inativo';

export function getCitizenPresence(citizen: Citizen): PresenceStatus {
  const ts = typeof citizen.updatedAt === 'number' ? citizen.updatedAt : typeof citizen.createdAt === 'number' ? citizen.createdAt : 0;
  const diffMs = Date.now() - ts;
  if (diffMs < 5 * 60 * 1000) return 'online';
  if (diffMs < 7 * 24 * 60 * 1000) return 'offline';
  return 'inativo';
}

export function isCitizenEmployed(citizen: Citizen, world: WorldState): boolean {
  if (citizen.isRoyalty || citizen.isRoyalMember) return true;
  const offices = getCitizenOffices(citizen, world);
  if (offices.some((o) => !o.includes('Eleitor') && !o.includes('Detento'))) return true;
  if ((citizen.ownedProperties || []).length > 0) return true;
  return false;
}

export function getCitizenOffices(citizen: Citizen, world: WorldState): string[] {
  const offices: string[] = [];
  const g = citizen.gender;

  if (citizen.isRoyalty) {
    offices.push('Monarca · Família Real');
  } else if (citizen.isRoyalMember) {
    offices.push(getGenderedOfficeString(citizen.royalHouseRole || 'Casa Real', g));
  }

  if (citizen.royalTitle) {
    offices.push(getGenderedOfficeString(citizen.royalTitle, g));
  }

  if (world.pmUserId === citizen.userId) {
    offices.push(`${getGenderedPM(g)} (Governo do Reino Unido)`);
  }
  if (world.deputyPmUserId === citizen.userId) {
    offices.push(getGenderedDeputyPM(g));
  }
  if (world.speakerCommonsUserId === citizen.userId) {
    offices.push(inflectGender(g, 'Presidente da Câmara dos Comuns', 'Presidenta da Câmara dos Comuns', 'Presidente da Câmara dos Comuns'));
  }
  if (world.lordSpeakerUserId === citizen.userId) {
    offices.push(inflectGender(g, 'Presidente da Câmara dos Lordes', 'Presidenta da Câmara dos Lordes', 'Presidente da Câmara dos Lordes'));
  }
  if (world.supremeCourtPresidentId === citizen.userId) {
    offices.push(inflectGender(g, 'Presidente da Suprema Corte', 'Presidenta da Suprema Corte', 'Presidente da Suprema Corte'));
  }
  if (world.centralBankGovernorId === citizen.userId) {
    offices.push(inflectGender(g, 'Presidente do Banco Central', 'Presidenta do Banco Central', 'Presidente do Banco Central'));
  }

  if (world.cabinet) {
    for (const m of UK_MINISTRIES) {
      if (world.cabinet[m.id]?.userId === citizen.userId) {
        offices.push(getGenderedMinistryTitle(m.id, g));
      }
    }
  }

  if ((world.commonsSeats || []).some((s) => s.userId === citizen.userId)) {
    offices.push(`${inflectGender(g, 'Deputado', 'Deputada', 'Deputade')} · Câmara dos Comuns`);
  }
  if ((world.lordsSeats || []).some((s) => s.userId === citizen.userId)) {
    offices.push('Par · Câmara dos Lordes');
  }

  for (const natId of ['scotland', 'wales', 'northern_ireland'] as const) {
    const nat = world.nations?.[natId];
    if (nat?.firstMinisterId === citizen.userId) {
      offices.push(`${getGenderedPM(g)} de ${getNation(natId).name}`);
    }
    if ((world.devolvedSeats?.[natId] || []).some((s) => s.userId === citizen.userId)) {
      offices.push(`${inflectGender(g, 'Deputado', 'Deputada', 'Deputade')} · ${getNation(natId).assemblyName}`);
    }
  }

  if ((world.supremeCourt || []).some((s) => s.userId === citizen.userId) && world.supremeCourtPresidentId !== citizen.userId) {
    offices.push(`${inflectGender(g, 'Juiz', 'Juíza', 'Juíze')} da Suprema Corte`);
  }
  if ((world.monetaryCommittee || []).some((s) => s.userId === citizen.userId) && world.centralBankGovernorId !== citizen.userId) {
    offices.push(`${inflectGender(g, 'Diretor', 'Diretora', 'Diretore')} do Banco Central`);
  }
  if ((world.cps || []).some((s) => s.userId === citizen.userId)) {
    offices.push(`${inflectGender(g, 'Promotor', 'Promotora', 'Promotore')} Real`);
  }
  if ((world.scotlandYard || []).some((s) => s.userId === citizen.userId)) {
    offices.push(`${inflectGender(g, 'Comissário', 'Comissária', 'Comissárie')} da Polícia Metropolitana`);
  }
  if ((world.electoralCommission || []).some((s) => s.userId === citizen.userId)) {
    offices.push(`${inflectGender(g, 'Comissário Eleitoral', 'Comissária Eleitoral', 'Comissárie Eleitoral')}`);
  }
  if ((world.auditOffice || []).some((s) => s.userId === citizen.userId)) {
    offices.push(`${inflectGender(g, 'Auditor', 'Auditora', 'Auditore')} de Contas Públicas`);
  }
  if ((world.notaryStaff || []).some((s) => s.userId === citizen.userId)) {
    const isNotaryHead =
      world.notaryHeadId === citizen.userId ||
      (!world.notaryHeadId && world.notaryStaff?.[0]?.userId === citizen.userId);
    offices.push(
      isNotaryHead
        ? `${inflectGender(g, 'Tabelião-Chefe', 'Tabeliã-Chefe', 'Tabelião(ã)-Chefe')} do Cartório Público`
        : `${inflectGender(g, 'Tabelião', 'Tabeliã', 'Tabelião(ã)')} do Cartório Público`
    );
  }
  if (citizen.imprisoned) {
    offices.push(`${inflectGender(g, 'Detento', 'Detenta', 'Detente')} · Sistema Penitenciário`);
  }

  if (offices.length === 0) {
    offices.push(`${getGenderedCitizenNoun(g)} ${inflectGender(g, 'Eleitor', 'Eleitora', 'Eleitore')}`);
  }

  return Array.from(new Set(offices));
}

export function getResignableOffices(
  citizen: Citizen,
  world: WorldState,
  companies: { presidentId?: string | null; name: string }[] = []
): string[] {
  const offices: string[] = [];
  const g = citizen.gender;
  const uid = citizen.userId;

  if (world.pmUserId === uid) {
    offices.push(`${getGenderedPM(g)} (Governo do Reino Unido)`);
  }
  if (world.deputyPmUserId === uid) {
    offices.push(getGenderedDeputyPM(g));
  }
  if (world.speakerCommonsUserId === uid) {
    offices.push(inflectGender(g, 'Presidente da Câmara dos Comuns', 'Presidenta da Câmara dos Comuns', 'Presidente da Câmara dos Comuns'));
  }
  if (world.lordSpeakerUserId === uid) {
    offices.push(inflectGender(g, 'Presidente da Câmara dos Lordes', 'Presidenta da Câmara dos Lordes', 'Presidente da Câmara dos Lordes'));
  }
  if (world.supremeCourtPresidentId === uid) {
    offices.push(inflectGender(g, 'Presidente da Suprema Corte', 'Presidenta da Suprema Corte', 'Presidente da Suprema Corte'));
  }
  if (world.centralBankGovernorId === uid) {
    offices.push(inflectGender(g, 'Presidente do Banco Central', 'Presidenta do Banco Central', 'Presidente do Banco Central'));
  }
  if (world.cabinet) {
    for (const m of UK_MINISTRIES) {
      if (world.cabinet[m.id]?.userId === uid) {
        offices.push(getGenderedMinistryTitle(m.id, g));
      }
    }
  }
  if ((world.commonsSeats || []).some((s) => s.userId === uid)) {
    offices.push(`${inflectGender(g, 'Deputado', 'Deputada', 'Deputade')} · Câmara dos Comuns`);
  }
  if (
    (world.lordsSeats || []).some((s) => s.userId === uid) ||
    Boolean(citizen.lordsMandateCycle && citizen.lordsMandateCycle >= world.cycle)
  ) {
    offices.push('Par · Câmara dos Lordes');
  }
  for (const natId of ['scotland', 'wales', 'northern_ireland'] as const) {
    const nat = world.nations?.[natId];
    if (nat?.firstMinisterId === uid) {
      offices.push(`${getGenderedPM(g)} de ${getNation(natId).name}`);
    }
    if ((world.devolvedSeats?.[natId] || []).some((s) => s.userId === uid)) {
      offices.push(`${inflectGender(g, 'Deputado', 'Deputada', 'Deputade')} · ${getNation(natId).assemblyName}`);
    }
  }
  if ((world.supremeCourt || []).some((s) => s.userId === uid) && world.supremeCourtPresidentId !== uid) {
    offices.push(`${inflectGender(g, 'Juiz', 'Juíza', 'Juíze')} da Suprema Corte`);
  }
  if ((world.monetaryCommittee || []).some((s) => s.userId === uid) && world.centralBankGovernorId !== uid) {
    offices.push(`${inflectGender(g, 'Diretor', 'Diretora', 'Diretore')} do Banco Central`);
  }
  if ((world.cps || []).some((s) => s.userId === uid)) {
    offices.push(`${inflectGender(g, 'Promotor', 'Promotora', 'Promotore')} Real`);
  }
  if ((world.scotlandYard || []).some((s) => s.userId === uid)) {
    offices.push(`${inflectGender(g, 'Comissário', 'Comissária', 'Comissárie')} da Polícia Metropolitana`);
  }
  if ((world.electoralCommission || []).some((s) => s.userId === uid)) {
    offices.push(inflectGender(g, 'Comissário Eleitoral', 'Comissária Eleitoral', 'Comissárie Eleitoral'));
  }
  if ((world.auditOffice || []).some((s) => s.userId === uid)) {
    offices.push(`${inflectGender(g, 'Auditor', 'Auditora', 'Auditore')} de Contas Públicas`);
  }
  if ((world.notaryStaff || []).some((s) => s.userId === uid)) {
    const isNotaryHead =
      world.notaryHeadId === uid || (!world.notaryHeadId && world.notaryStaff?.[0]?.userId === uid);
    offices.push(
      isNotaryHead
        ? `${inflectGender(g, 'Tabelião-Chefe', 'Tabeliã-Chefe', 'Tabelião(ã)-Chefe')} do Cartório Público`
        : `${inflectGender(g, 'Tabelião', 'Tabeliã', 'Tabelião(ã)')} do Cartório Público`
    );
  }
  if (world.parties) {
    for (const [pCode, pRec] of Object.entries(world.parties)) {
      if (pRec.presidentId === uid || pRec.vicePresidentId === uid || pRec.secretaryGeneralId === uid) {
        offices.push(`Mesa Diretora (${pCode})`);
      }
    }
  }
  for (const c of companies) {
    if (c.presidentId === uid) {
      offices.push(`Presidência de ${c.name}`);
    }
  }

  return Array.from(new Set(offices));
}

export function formatRelativeTime(ts?: number): string {
  if (!ts) return 'agora';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'agora';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `há ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `há ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `há ${days}d`;
}
