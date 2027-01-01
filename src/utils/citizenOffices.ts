import { UK_MINISTRIES, UK_PROPERTIES_CATALOG, REGIONAL_MINISTRIES, REGIONAL_PARLIAMENT_IDS, getNation, type DevolvedNationId } from '../data/ukData';
import type { Citizen, PropertyRentalListing, WorldState } from '../types/game';
import {
  getGenderedCitizenNoun,
  getGenderedDeputyPM,
  getGenderedMinistryTitle,
  getGenderedOfficeString,
  getGenderedPM,
  inflectGender,
} from './gender';
import { isCitizenCurrentlyImprisoned } from './moderation';

export type PresenceStatus = 'online' | 'offline' | 'inativo';

export interface CitizenActivityDetails {
  key: PresenceStatus;
  rank: 0 | 1 | 2;
  label: string;
  dotClass: string;
  badgeClass: string;
  effectiveLastSeen: number;
}

/**
 * Global Administrator / Supervision override (Item 0).
 * Grants unrestricted view/test access to admin panels and buttons across the simulator.
 */
export function isSystemAdmin(me: Citizen | null | undefined): boolean {
  return Boolean(me?.isRoyalty);
}

const ONLINE_SAFETY_WINDOW_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const INACTIVE_THRESHOLD_MS = 7 * DAY_MS;

export function getCitizenActivityDetails(
  citizen: Pick<Citizen, 'isOnline' | 'lastSeen' | 'ultimoAcesso' | 'updatedAt' | 'createdAt'> | null | undefined,
  nowMs = Date.now(),
  forceSelfOnline = false
): CitizenActivityDetails {
  if (!citizen) {
    return {
      key: 'inativo',
      rank: 2,
      label: 'Inativo',
      dotClass: 'bg-rose-500',
      badgeClass: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
      effectiveLastSeen: 0,
    };
  }

  const lastSeenRaw =
    typeof citizen.lastSeen === 'number' && citizen.lastSeen > 0
      ? citizen.lastSeen
      : typeof citizen.ultimoAcesso === 'number' && citizen.ultimoAcesso > 0
      ? citizen.ultimoAcesso
      : typeof citizen.updatedAt === 'number' && citizen.updatedAt > 0
      ? citizen.updatedAt
      : 0;

  if (forceSelfOnline) {
    return {
      key: 'online',
      rank: 0,
      label: 'Online',
      dotClass: 'bg-emerald-400',
      badgeClass: 'bg-emerald-500/18 border-emerald-400/40 text-emerald-300',
      effectiveLastSeen: Math.max(lastSeenRaw, nowMs),
    };
  }

  const isExplicitlyOnline = citizen.isOnline === true;
  if (isExplicitlyOnline && lastSeenRaw > 0 && Math.max(0, nowMs - lastSeenRaw) < ONLINE_SAFETY_WINDOW_MS) {
    return {
      key: 'online',
      rank: 0,
      label: 'Online',
      dotClass: 'bg-emerald-400',
      badgeClass: 'bg-emerald-500/18 border-emerald-400/40 text-emerald-300',
      effectiveLastSeen: lastSeenRaw,
    };
  }

  if (lastSeenRaw <= 0) {
    return {
      key: 'inativo',
      rank: 2,
      label: 'Inativo',
      dotClass: 'bg-rose-500',
      badgeClass: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
      effectiveLastSeen: 0,
    };
  }

  const elapsed = Math.max(0, nowMs - lastSeenRaw);
  if (elapsed < DAY_MS) {
    return {
      key: 'offline',
      rank: 1,
      label: 'Offline hoje',
      dotClass: 'bg-amber-400',
      badgeClass: 'bg-amber-500/15 border-amber-400/35 text-amber-200',
      effectiveLastSeen: lastSeenRaw,
    };
  }

  if (elapsed < INACTIVE_THRESHOLD_MS) {
    const days = Math.max(1, Math.floor(elapsed / DAY_MS));
    return {
      key: 'offline',
      rank: 1,
      label: `Offline há ${days} ${days === 1 ? 'dia' : 'dias'}`,
      dotClass: 'bg-orange-400',
      badgeClass: 'bg-orange-500/15 border-orange-400/35 text-orange-200',
      effectiveLastSeen: lastSeenRaw,
    };
  }

  return {
    key: 'inativo',
    rank: 2,
    label: 'Inativo',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
    effectiveLastSeen: lastSeenRaw,
  };
}

export function getCitizenPresence(citizen: Citizen): PresenceStatus {
  return getCitizenActivityDetails(citizen).key;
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
    offices.push(`${getGenderedPM(g)} do Reino Unido`);
  }
  if (world.deputyPmUserId === citizen.userId) {
    offices.push(getGenderedDeputyPM(g));
  }
  if (world.speakerCommonsUserId === citizen.userId) {
    offices.push('Presidente da Câmara dos Comuns');
  }
  if (world.viceSpeakerCommonsUserId === citizen.userId) {
    offices.push('Vice-Presidente da Câmara dos Comuns');
  }
  if (world.lordSpeakerUserId === citizen.userId) {
    offices.push(inflectGender(g, 'Lorde Presidente (Lord Speaker)', 'Lady Presidente (Lord Speaker)', 'Lorde Presidente (Lord Speaker)'));
  }
  if (world.viceLordSpeakerUserId === citizen.userId) {
    offices.push(inflectGender(g, 'Vice-Lorde Presidente', 'Vice-Lady Presidente', 'Vice-Lorde Presidente'));
  }
  if (world.supremeCourtPresidentId === citizen.userId) {
    offices.push('Presidente da Suprema Corte');
  }
  if (world.supremeCourtVicePresidentId === citizen.userId) {
    offices.push('Vice-Presidente da Suprema Corte');
  }
  if (world.centralBankGovernorId === citizen.userId) {
    offices.push(inflectGender(g, 'Governador do Banco da Inglaterra', 'Governadora do Banco da Inglaterra', 'Governador(a) do Banco da Inglaterra'));
  }
  if (world.centralBankViceGovernorId === citizen.userId) {
    offices.push(inflectGender(g, 'Vice-Governador do Banco da Inglaterra', 'Vice-Governadora do Banco da Inglaterra', 'Vice-Governador(a) do Banco da Inglaterra'));
  }
  if (world.cpsPresidentId === citizen.userId) {
    offices.push('Presidente da Promotoria da Coroa');
  }
  if (world.cpsVicePresidentId === citizen.userId) {
    offices.push('Vice-Presidente da Promotoria da Coroa');
  }
  if (world.scotlandYardPresidentId === citizen.userId) {
    offices.push('Presidente da Polícia Metropolitana');
  }
  if (world.scotlandYardVicePresidentId === citizen.userId) {
    offices.push('Vice-Presidente da Polícia Metropolitana');
  }
  if (world.electoralCommissionPresidentId === citizen.userId) {
    offices.push('Presidente da Comissão Eleitoral');
  }
  if (world.electoralCommissionVicePresidentId === citizen.userId) {
    offices.push('Vice-Presidente da Comissão Eleitoral');
  }
  if (world.auditOfficePresidentId === citizen.userId) {
    offices.push('Controlador e Auditor-Geral');
  }
  if (world.auditOfficeVicePresidentId === citizen.userId) {
    offices.push('Vice-Controlador e Auditor-Geral');
  }
  if (world.barPresidentId === citizen.userId) {
    offices.push('Presidente da Ordem dos Advogados');
  }
  if (world.barVicePresidentId === citizen.userId) {
    offices.push('Vice-Presidente da Ordem dos Advogados');
  }
  if (world.lotteryDirectorId === citizen.userId) {
    offices.push(inflectGender(g, 'Diretor da Loteria Real', 'Diretora da Loteria Real', 'Diretore da Loteria Real'));
  }

  if (world.cabinet) {
    for (const m of UK_MINISTRIES) {
      if (world.cabinet[m.id]?.userId === citizen.userId) {
        offices.push(getGenderedMinistryTitle(m.id, g));
      }
    }
  }

  if ((world.commonsSeats || []).some((s) => s.userId === citizen.userId)) {
    offices.push('Membro do Parlamento (Deputado)');
  }
  if ((world.lordsSeats || []).some((s) => s.userId === citizen.userId)) {
    offices.push(inflectGender(g, 'Lorde (Par do Reino)', 'Lady (Par do Reino)', 'Lorde (Par do Reino)'));
  }

  for (const natId of REGIONAL_PARLIAMENT_IDS as DevolvedNationId[]) {
    const nat = world.nations?.[natId];
    const natName = getNation(natId).name;
    if (nat?.firstMinisterId === citizen.userId) {
      offices.push(`${getGenderedPM(g)} Regional de ${natName}`);
    }
    if (nat?.deputyFirstMinisterId === citizen.userId) {
      offices.push(`Vice-Primeiro-Ministro Regional de ${natName}`);
    }
    if (nat?.presidingOfficerId === citizen.userId) {
      offices.push(
        `${inflectGender(g, 'Presidente do Parlamento Regional', 'Presidenta do Parlamento Regional', 'Presidente da Assembleia Regional')} · ${getNation(natId).assemblyName}`
      );
    }
    if (nat?.vicePresidingOfficerId === citizen.userId) {
      offices.push(`Vice-Presidente · ${getNation(natId).assemblyName}`);
    }
    if (nat?.cabinet) {
      for (const rm of REGIONAL_MINISTRIES) {
        if (nat.cabinet[rm.id]?.userId === citizen.userId) {
          offices.push(
            `${inflectGender(g, 'Secretário Regional', 'Secretária Regional', 'Secretárie Regional')} de ${rm.shortLabel} (${natName})`
          );
        }
      }
    }
    if ((world.devolvedSeats?.[natId] || []).some((s) => s.userId === citizen.userId)) {
      offices.push(`Parlamentar Regional · ${getNation(natId).assemblyName}`);
    }
  }
  if (world.nations?.england?.firstMinisterId === citizen.userId) {
    offices.push(`${getGenderedPM(g)} Regional da Inglaterra`);
  }
  if ((world.devolvedSeats?.england || []).some((s) => s.userId === citizen.userId)) {
    offices.push('Parlamentar Regional · Assembleia da Inglaterra');
  }

  if (
    (world.supremeCourt || []).some((s) => s.userId === citizen.userId) &&
    world.supremeCourtPresidentId !== citizen.userId &&
    world.supremeCourtVicePresidentId !== citizen.userId
  ) {
    offices.push(inflectGender(g, 'Juiz da Suprema Corte', 'Juíza da Suprema Corte', 'Juiz(a) da Suprema Corte'));
  }
  if (
    (world.monetaryCommittee || []).some((s) => s.userId === citizen.userId) &&
    world.centralBankGovernorId !== citizen.userId &&
    world.centralBankViceGovernorId !== citizen.userId
  ) {
    offices.push(inflectGender(g, 'Diretor do Comitê de Política Monetária', 'Diretora do Comitê de Política Monetária', 'Diretore do Comitê de Política Monetária'));
  }
  if (
    (world.cps || []).some((s) => s.userId === citizen.userId) &&
    world.cpsPresidentId !== citizen.userId &&
    world.cpsVicePresidentId !== citizen.userId
  ) {
    offices.push(`${inflectGender(g, 'Promotor', 'Promotora', 'Promotore')} Real`);
  }
  if (
    (world.scotlandYard || []).some((s) => s.userId === citizen.userId) &&
    world.scotlandYardPresidentId !== citizen.userId &&
    world.scotlandYardVicePresidentId !== citizen.userId
  ) {
    offices.push(`${inflectGender(g, 'Comissário', 'Comissária', 'Comissárie')} da Polícia Metropolitana`);
  }
  if (
    (world.electoralCommission || []).some((s) => s.userId === citizen.userId) &&
    world.electoralCommissionPresidentId !== citizen.userId &&
    world.electoralCommissionVicePresidentId !== citizen.userId
  ) {
    offices.push(`${inflectGender(g, 'Comissário Eleitoral', 'Comissária Eleitoral', 'Comissárie Eleitoral')}`);
  }
  if (
    (world.auditOffice || []).some((s) => s.userId === citizen.userId) &&
    world.auditOfficePresidentId !== citizen.userId &&
    world.auditOfficeVicePresidentId !== citizen.userId
  ) {
    offices.push(inflectGender(g, 'Auditor Público', 'Auditora Pública', 'Auditore Público'));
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
  if (
    citizen.approvedBar &&
    world.barPresidentId !== citizen.userId &&
    world.barVicePresidentId !== citizen.userId
  ) {
    offices.push(inflectGender(g, 'Advogado', 'Advogada', 'Advogade'));
  }
  if (isCitizenCurrentlyImprisoned(citizen)) {
    offices.push(`${inflectGender(g, 'Detento', 'Detenta', 'Detente')} · Penitenciária de Sua Majestade`);
  }

  if (offices.length === 0) {
    offices.push(`${getGenderedCitizenNoun(g)} ${inflectGender(g, 'Eleitor', 'Eleitora', 'Eleitore')}`);
  }

  return Array.from(new Set(offices));
}

function normalizeBadgeKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^(titulo|casa real)\s*:\s*/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function getUniqueProfileBadges(citizen: Citizen, world: WorldState): string[] {
  const rawOffices = getCitizenOffices(citizen, world);
  const g = citizen.gender;
  const barLabel = 'Ordem dos Advogados · Suprema Corte';
  const bareLawyerKeys = new Set(['advogado', 'advogada', 'advogade']);

  const candidateBadges: string[] = [];
  for (const raw of rawOffices) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const norm = normalizeBadgeKey(trimmed);
    if (bareLawyerKeys.has(norm)) {
      candidateBadges.push(barLabel);
      continue;
    }
    candidateBadges.push(trimmed);
  }

  if (citizen.approvedBar && !candidateBadges.some((b) => normalizeBadgeKey(b).includes('ordem dos advogados'))) {
    candidateBadges.push(barLabel);
  }

  // Fallback citizen noun if someone has no public offices at all
  if (candidateBadges.length === 0) {
    candidateBadges.push(getGenderedCitizenNoun(g));
  }

  const deduped: string[] = [];
  const seenKeys: string[] = [];

  for (const badge of candidateBadges) {
    const key = normalizeBadgeKey(badge);
    if (!key) continue;

    // Skip exact or redundant royal/family overlaps (e.g., "Sua Majestade · Família Real" vs "Monarca · Família Real" or "Família Real")
    const isDuplicate = seenKeys.some((existing) => {
      if (existing === key) return true;
      if (
        (existing.includes('monarca') || existing.includes('familia real') || existing.includes('casa real')) &&
        (key === 'monarca' || key === 'familia real' || key === 'casa real')
      ) {
        return true;
      }
      return false;
    });
    if (isDuplicate) continue;

    seenKeys.push(key);
    deduped.push(badge);
  }

  return deduped;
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
    offices.push(`${getGenderedPM(g)} do Reino Unido`);
  }
  if (world.deputyPmUserId === uid) {
    offices.push(getGenderedDeputyPM(g));
  }
  if (world.speakerCommonsUserId === uid) {
    offices.push('Presidente da Câmara dos Comuns');
  }
  if (world.viceSpeakerCommonsUserId === uid) {
    offices.push('Vice-Presidente da Câmara dos Comuns');
  }
  if (world.lordSpeakerUserId === uid) {
    offices.push(inflectGender(g, 'Lorde Presidente (Lord Speaker)', 'Lady Presidente (Lord Speaker)', 'Lorde Presidente (Lord Speaker)'));
  }
  if (world.viceLordSpeakerUserId === uid) {
    offices.push(inflectGender(g, 'Vice-Lorde Presidente', 'Vice-Lady Presidente', 'Vice-Lorde Presidente'));
  }
  if (world.supremeCourtPresidentId === uid) {
    offices.push('Presidente da Suprema Corte');
  }
  if (world.supremeCourtVicePresidentId === uid) {
    offices.push('Vice-Presidente da Suprema Corte');
  }
  if (world.centralBankGovernorId === uid) {
    offices.push(inflectGender(g, 'Governador do Banco da Inglaterra', 'Governadora do Banco da Inglaterra', 'Governador(a) do Banco da Inglaterra'));
  }
  if (world.centralBankViceGovernorId === uid) {
    offices.push(inflectGender(g, 'Vice-Governador do Banco da Inglaterra', 'Vice-Governadora do Banco da Inglaterra', 'Vice-Governador(a) do Banco da Inglaterra'));
  }
  if (world.cpsPresidentId === uid) {
    offices.push('Presidente da Promotoria da Coroa');
  }
  if (world.cpsVicePresidentId === uid) {
    offices.push('Vice-Presidente da Promotoria da Coroa');
  }
  if (world.scotlandYardPresidentId === uid) {
    offices.push('Presidente da Polícia Metropolitana');
  }
  if (world.scotlandYardVicePresidentId === uid) {
    offices.push('Vice-Presidente da Polícia Metropolitana');
  }
  if (world.electoralCommissionPresidentId === uid) {
    offices.push('Presidente da Comissão Eleitoral');
  }
  if (world.electoralCommissionVicePresidentId === uid) {
    offices.push('Vice-Presidente da Comissão Eleitoral');
  }
  if (world.auditOfficePresidentId === uid) {
    offices.push('Controlador e Auditor-Geral');
  }
  if (world.auditOfficeVicePresidentId === uid) {
    offices.push('Vice-Controlador e Auditor-Geral');
  }
  if (world.barPresidentId === uid) {
    offices.push('Presidente da Ordem dos Advogados');
  }
  if (world.barVicePresidentId === uid) {
    offices.push('Vice-Presidente da Ordem dos Advogados');
  }
  if (world.lotteryDirectorId === uid) {
    offices.push(inflectGender(g, 'Diretor da Loteria Real', 'Diretora da Loteria Real', 'Diretore da Loteria Real'));
  }
  if (world.cabinet) {
    for (const m of UK_MINISTRIES) {
      if (world.cabinet[m.id]?.userId === uid) {
        offices.push(getGenderedMinistryTitle(m.id, g));
      }
    }
  }
  if ((world.commonsSeats || []).some((s) => s.userId === uid)) {
    offices.push('Membro do Parlamento (Deputado)');
  }
  if (
    (world.lordsSeats || []).some((s) => s.userId === uid) ||
    Boolean(citizen.lordsMandateCycle && citizen.lordsMandateCycle >= world.cycle)
  ) {
    offices.push(inflectGender(g, 'Lorde (Par do Reino)', 'Lady (Par do Reino)', 'Lorde (Par do Reino)'));
  }
  for (const natId of REGIONAL_PARLIAMENT_IDS as DevolvedNationId[]) {
    const nat = world.nations?.[natId];
    const natName = getNation(natId).name;
    if (nat?.firstMinisterId === uid) {
      offices.push(`${getGenderedPM(g)} Regional de ${natName}`);
    }
    if (nat?.deputyFirstMinisterId === uid) {
      offices.push(`Vice-Primeiro-Ministro Regional de ${natName}`);
    }
    if (nat?.presidingOfficerId === uid) {
      offices.push(
        `${inflectGender(g, 'Presidente do Parlamento Regional', 'Presidenta do Parlamento Regional', 'Presidente da Assembleia Regional')} · ${getNation(natId).assemblyName}`
      );
    }
    if (nat?.vicePresidingOfficerId === uid) {
      offices.push(`Vice-Presidente · ${getNation(natId).assemblyName}`);
    }
    if (nat?.cabinet) {
      for (const rm of REGIONAL_MINISTRIES) {
        if (nat.cabinet[rm.id]?.userId === uid) {
          offices.push(
            `${inflectGender(g, 'Secretário Regional', 'Secretária Regional', 'Secretárie Regional')} de ${rm.shortLabel} (${natName})`
          );
        }
      }
    }
    if ((world.devolvedSeats?.[natId] || []).some((s) => s.userId === uid)) {
      offices.push(`Parlamentar Regional · ${getNation(natId).assemblyName}`);
    }
  }
  if (world.nations?.england?.firstMinisterId === uid) {
    offices.push(`${getGenderedPM(g)} Regional da Inglaterra`);
  }
  if ((world.devolvedSeats?.england || []).some((s) => s.userId === uid)) {
    offices.push('Parlamentar Regional · Assembleia da Inglaterra');
  }
  if (
    (world.supremeCourt || []).some((s) => s.userId === uid) &&
    world.supremeCourtPresidentId !== uid &&
    world.supremeCourtVicePresidentId !== uid
  ) {
    offices.push(inflectGender(g, 'Juiz da Suprema Corte', 'Juíza da Suprema Corte', 'Juiz(a) da Suprema Corte'));
  }
  if (
    (world.monetaryCommittee || []).some((s) => s.userId === uid) &&
    world.centralBankGovernorId !== uid &&
    world.centralBankViceGovernorId !== uid
  ) {
    offices.push(inflectGender(g, 'Diretor do Comitê de Política Monetária', 'Diretora do Comitê de Política Monetária', 'Diretore do Comitê de Política Monetária'));
  }
  if (
    (world.cps || []).some((s) => s.userId === uid) &&
    world.cpsPresidentId !== uid &&
    world.cpsVicePresidentId !== uid
  ) {
    offices.push(`${inflectGender(g, 'Promotor', 'Promotora', 'Promotore')} Real`);
  }
  if (
    (world.scotlandYard || []).some((s) => s.userId === uid) &&
    world.scotlandYardPresidentId !== uid &&
    world.scotlandYardVicePresidentId !== uid
  ) {
    offices.push(`${inflectGender(g, 'Comissário', 'Comissária', 'Comissárie')} da Polícia Metropolitana`);
  }
  if (
    (world.electoralCommission || []).some((s) => s.userId === uid) &&
    world.electoralCommissionPresidentId !== uid &&
    world.electoralCommissionVicePresidentId !== uid
  ) {
    offices.push(inflectGender(g, 'Comissário Eleitoral', 'Comissária Eleitoral', 'Comissárie Eleitoral'));
  }
  if (
    (world.auditOffice || []).some((s) => s.userId === uid) &&
    world.auditOfficePresidentId !== uid &&
    world.auditOfficeVicePresidentId !== uid
  ) {
    offices.push(inflectGender(g, 'Auditor Público', 'Auditora Pública', 'Auditore Público'));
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

const ROYAL_HOUSE_BADGE_RE =
  /\b(rei|rainha|principe|princesa|monarca|majestade|alteza|casa real|familia real)\b/;

const NOBILITY_BADGE_RE =
  /\b(duque|duquesa|marques|marquesa|conde|condessa|visconde|viscondessa|barao|baronesa|baronete|lorde|lady|nobreza|pariato|par do reino)\b/;

export type ProfileBadgeTier = 'royal_house' | 'nobility' | 'political';

export function getProfileBadgeTier(
  badge: string,
  isRoyalHouseMember = false
): ProfileBadgeTier {
  const norm = badge
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (ROYAL_HOUSE_BADGE_RE.test(norm)) return 'royal_house';
  if (NOBILITY_BADGE_RE.test(norm)) {
    return isRoyalHouseMember ? 'royal_house' : 'nobility';
  }
  return 'political';
}

export function isRoyalOrNobilityBadge(badge: string): boolean {
  const tier = getProfileBadgeTier(badge);
  return tier === 'royal_house' || tier === 'nobility';
}

export function getProfileTitleBadgeClass(
  badge: string,
  isRoyalHouseMember = false
): string {
  const tier = getProfileBadgeTier(badge, isRoyalHouseMember);
  if (tier === 'royal_house') {
    return 'bg-[#1a1508]/85 border-[#D4AF37]/60 text-[#F3E5AB] backdrop-blur-xs';
  }
  if (tier === 'nobility') {
    return 'bg-[#241026]/85 border-purple-400/50 text-purple-200 backdrop-blur-xs';
  }
  return 'bg-slate-800/85 border-sky-400/40 text-sky-200 backdrop-blur-xs';
}

export function sortProfileBadgesByHierarchy(
  badges: string[],
  isRoyalHouseMember = false
): string[] {
  const weight: Record<ProfileBadgeTier, number> = {
    royal_house: 0,
    nobility: 1,
    political: 2,
  };
  return [...badges].sort(
    (a, b) =>
      weight[getProfileBadgeTier(a, isRoyalHouseMember)] -
      weight[getProfileBadgeTier(b, isRoyalHouseMember)]
  );
}

export function formatParliamentaryDisplayName(
  citizen: Pick<Citizen, 'userId' | 'politicalName' | 'familySurname' | 'gender' | 'isRoyalty' | 'isRoyalMember'>,
  world?: Pick<WorldState, 'commonsSeats' | 'lordsSeats'> | null
): string {
  const baseName = `${citizen.politicalName || ''}${citizen.familySurname ? ` ${citizen.familySurname}` : ''}`.trim();
  if (!baseName) return '';
  if (!world) return baseName;

  const isFem = citizen.gender === 'feminino';
  const norm = baseName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const inLords = (world.lordsSeats || []).some((s) => s.userId === citizen.userId);
  const inCommons = (world.commonsSeats || []).some((s) => s.userId === citizen.userId);

  if (inLords) {
    if (/^(lorde|lady|dom|dona|sua majestade|sua alteza|rei|rainha|principe|princesa)\b/.test(norm)) {
      return baseName;
    }
    return `${isFem ? 'Lady' : 'Lorde'} ${baseName}`;
  }
  if (inCommons && !citizen.isRoyalty) {
    if (/^(deputado|deputada|deputade|sua majestade|sua alteza|rei|rainha|principe|princesa)\b/.test(norm)) {
      return baseName;
    }
    return `${isFem ? 'Deputada' : 'Deputado'} ${baseName}`;
  }
  return baseName;
}

export function getOfficialAddressLabel(
  citizen: Pick<Citizen, 'nation' | 'constituency' | 'residencePropertyId' | 'residencePropertyName'>,
  propertyRentals: PropertyRentalListing[] = []
): string {
  const nation = getNation(citizen.nation);
  const district = (citizen.constituency || nation.capital || '').trim();

  let residenceName = (citizen.residencePropertyName || '').trim();
  let extraLocation = '';

  if (citizen.residencePropertyId) {
    const rentalMatch = propertyRentals.find(
      (r) => r.propertyId === citizen.residencePropertyId || r.id === citizen.residencePropertyId
    );
    if (rentalMatch) {
      if (!residenceName && rentalMatch.propertyName) residenceName = rentalMatch.propertyName.trim();
      const locParts = [rentalMatch.address, rentalMatch.city].filter(Boolean);
      if (locParts.length > 0) extraLocation = locParts.join(', ');
    }
    if (!residenceName) {
      const assetMatch = UK_PROPERTIES_CATALOG.find((a) => a.id === citizen.residencePropertyId);
      if (assetMatch) {
        residenceName = assetMatch.name;
        if (assetMatch.location && !extraLocation) extraLocation = assetMatch.location;
      }
    }
  }

  const regionLabel = district ? `${district}, ${nation.name}` : nation.name;
  const parts: string[] = [];
  if (residenceName) parts.push(residenceName);
  if (extraLocation && !extraLocation.toLowerCase().includes(district.toLowerCase())) {
    parts.push(extraLocation);
  }
  parts.push(regionLabel);

  return parts.join(' · ');
}

function parseHexColor(hex?: string | null): [number, number, number] {
  const clean = (hex || '').trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return [100, 116, 139]; // slate-500 fallback
}

export function getPartyBadgeInlineStyle(hex?: string | null): {
  backgroundColor: string;
  borderColor: string;
  color: string;
} {
  const [r, g, b] = parseHexColor(hex);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.62);
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.24)`,
    borderColor: `rgba(${r}, ${g}, ${b}, 0.65)`,
    color: `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`,
  };
}


