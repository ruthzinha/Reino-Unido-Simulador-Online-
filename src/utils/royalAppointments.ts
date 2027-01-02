import {
  REGIONAL_MINISTRIES,
  UK_MINISTRIES,
  getParty,
  isMonarchCitizen,
  type NationId,
  type RegionalMinistryId,
} from '../data/ukData';
import type {
  Citizen,
  ConstitutionalInstrumentType,
  MinisterialAppointment,
  WorldState,
} from '../types/game';
import { normalizeGender, type GenderType } from './gender';

export interface MonarchGenderForms {
  gender: GenderType;
  title: string;
  articleTitle: string;
  majesty: string;
  majestyShort: string;
  sovereign: string;
  byMonarch: string;
  toMonarch: string;
}

export function resolveMonarchCitizen(
  citizens: Citizen[] = [],
  world?: Pick<WorldState, 'monarchName'>
): Citizen | undefined {
  const byFlag = citizens.find((c) => isMonarchCitizen(c));
  if (byFlag) return byFlag;
  const byRoyalTitle = citizens.find(
    (c) =>
      c.isRoyalty &&
      /\b(rei|rainha|monarca|king|queen|soberan[oa])\b/i.test(c.royalTitle || c.politicalName || '')
  );
  if (byRoyalTitle) return byRoyalTitle;
  if (world?.monarchName) {
    const clean = world.monarchName.trim().toLowerCase();
    const matched = citizens.find(
      (c) => c.politicalName.trim().toLowerCase() === clean && (c.isRoyalty || c.isRoyalMember)
    );
    if (matched) return matched;
  }
  return citizens.find((c) => c.isRoyalty);
}

export function resolveMonarchGender(
  citizens: Citizen[] = [],
  world?: Pick<WorldState, 'monarchName'>,
  fallbackGender?: string | null
): GenderType {
  if (fallbackGender === 'feminino' || fallbackGender === 'masculino') {
    return fallbackGender;
  }
  const monarch = resolveMonarchCitizen(citizens, world);
  if (monarch?.gender) {
    return normalizeGender(monarch.gender);
  }
  if (world?.monarchName && /\b(rainha|queen|elizabeth|isabel|victoria|anne|camila|mary)\b/i.test(world.monarchName)) {
    return 'feminino';
  }
  return 'masculino';
}

export function getMonarchForms(gender?: string | null): MonarchGenderForms {
  const g = normalizeGender(gender);
  if (g === 'feminino') {
    return {
      gender: 'feminino',
      title: 'Rainha',
      articleTitle: 'a Rainha',
      majesty: 'Sua Majestade, a Rainha',
      majestyShort: 'Sua Majestade a Rainha',
      sovereign: 'a Soberana',
      byMonarch: 'pela Rainha',
      toMonarch: 'à Rainha',
    };
  }
  return {
    gender: 'masculino',
    title: 'Rei',
    articleTitle: 'o Rei',
    majesty: 'Sua Majestade, o Rei',
    majestyShort: 'Sua Majestade o Rei',
    sovereign: 'o Soberano',
    byMonarch: 'pelo Rei',
    toMonarch: 'ao Rei',
  };
}

export function getMonarchFormsFromWorld(
  citizens: Citizen[] = [],
  world?: Pick<WorldState, 'monarchName'>
): MonarchGenderForms {
  return getMonarchForms(resolveMonarchGender(citizens, world));
}

export function getConstitutionalInstrument(
  ministryId: string,
  scope: 'uk' | NationId
): ConstitutionalInstrumentType {
  if (ministryId === 'justice' || ministryId.includes('attorney') || ministryId.includes('chancellor_justice')) {
    return 'letters_patent';
  }
  if (
    ministryId === 'treasury' ||
    ministryId === 'finance' ||
    ministryId === 'cabinet_affairs' ||
    (scope === 'uk' && ministryId === 'trade')
  ) {
    return 'royal_warrant';
  }
  return 'seals_of_office';
}

export function formatConstitutionalInstrument(type: ConstitutionalInstrumentType): {
  label: string;
  short: string;
  description: string;
} {
  switch (type) {
    case 'letters_patent':
      return {
        label: 'Carta-Patente Real',
        short: 'Carta-Patente',
        description: 'Instrumento formal da Coroa para altos cargos jurídicos e de Estado.',
      };
    case 'royal_warrant':
      return {
        label: 'Mandado Real',
        short: 'Mandado Real',
        description: 'Ordem formal sob o Selo da Coroa para o Tesouro e pastas auxiliares de governo.',
      };
    default:
      return {
        label: 'Entrega dos Selos de Ofício',
        short: 'Selos de Ofício',
        description: 'Rito tradicional britânico de investidura dos Secretários de Estado no Palácio de Buckingham.',
      };
  }
}

export function getGovernmentScopeLabel(scope: 'uk' | NationId): {
  short: string;
  full: string;
  seat: string;
  pmTitle: string;
} {
  switch (scope) {
    case 'scotland':
      return {
        short: 'Escócia',
        full: 'Governo Escocês (Edimburgo)',
        seat: 'Edimburgo · Holyrood',
        pmTitle: 'Primeiro-Ministro da Escócia',
      };
    case 'wales':
      return {
        short: 'País de Gales',
        full: 'Governo Galês (Cardiff)',
        seat: 'Cardiff · Senedd',
        pmTitle: 'Primeiro-Ministro do País de Gales',
      };
    case 'northern_ireland':
      return {
        short: 'Irlanda do Norte',
        full: 'Executivo da Irlanda do Norte (Belfast)',
        seat: 'Belfast · Castelo de Stormont',
        pmTitle: 'Primeiro-Ministro da Irlanda do Norte',
      };
    default:
      return {
        short: 'Reino Unido',
        full: 'Governo de Sua Majestade — Reino Unido (Westminster)',
        seat: 'Palácio de Buckingham / Downing Street',
        pmTitle: 'Primeiro-Ministro',
      };
  }
}

export function getAppointmentStatusMeta(status: MinisterialAppointment['status']): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'awaiting_deputy_signature':
      return {
        label: 'Aguardando Assinatura Dupla (FM/DFM)',
        badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/45',
      };
    case 'awaiting_royal_assent':
      return {
        label: 'Aguardando Sanção Real',
        badgeClass: 'bg-amber-500/20 text-[#F5D77A] border-[#D4AF37]/50',
      };
    case 'sanctioned':
      return {
        label: 'Sancionada e Publicada na Gazeta',
        badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45',
      };
    case 'revision_requested':
      return {
        label: 'Revisão Solicitada pela Coroa',
        badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
      };
  }
}

export function formatCurrentGameDateLabel(world?: Pick<WorldState, 'day' | 'cycle'>): string {
  const dateStr = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  if (world?.day) {
    return `${dateStr} (Dia ${world.day} · Ciclo ${world.cycle || 1})`;
  }
  return dateStr;
}

export interface MinisterialGazetteCopy {
  title: string;
  heading: string;
  body: string;
}

export function buildMinisterialGazetteCopy(
  appointment: Pick<
    MinisterialAppointment,
    'scope' | 'nomineeName' | 'ministryTitle' | 'ministryDepartment' | 'holyroodConsent' | 'gameDateLabel'
  >,
  monarchGender: string | null | undefined
): MinisterialGazetteCopy {
  const forms = getMonarchForms(monarchGender);
  const cargo = appointment.ministryTitle || appointment.ministryDepartment;
  const dateLabel = appointment.gameDateLabel || formatCurrentGameDateLabel();

  if (appointment.scope === 'uk' || appointment.scope === 'england') {
    return {
      heading: 'WHITEHALL — NOMEAÇÕES DE ESTADO',
      title: `WHITEHALL — NOMEAÇÕES DE ESTADO: ${cargo}`,
      body:
        `${forms.majesty} houve por bem aprovar, por recomendação do Primeiro-Ministro, a nomeação de ${appointment.nomineeName} para exercer o cargo de ${cargo} no Governo de Sua Majestade.\n\n` +
        `Os Selos de Ofício foram devidamente entregues nesta data.\n\n` +
        `Palácio de Buckingham / Downing Street — ${dateLabel}.`,
    };
  }

  if (appointment.scope === 'scotland') {
    const consentClause = appointment.holyroodConsent !== false
      ? ' e com a concordância do Parlamento Escocês'
      : '';
    return {
      heading: 'EDIMBURGO — NOMEAÇÕES DO GOVERNO DEVOLVIDO',
      title: `EDIMBURGO — NOMEAÇÕES DO GOVERNO DEVOLVIDO: ${cargo}`,
      body:
        `${forms.majesty} sancionou a nomeação de ${appointment.nomineeName} para o cargo de ${cargo} no Governo Escocês, por recomendação do Primeiro-Ministro da Escócia${consentClause}.\n\n` +
        `Registrado sob o Selo Oficial — ${dateLabel}.`,
    };
  }

  if (appointment.scope === 'wales') {
    return {
      heading: 'CARDIFF — NOMEAÇÕES DO GOVERNO DEVOLVIDO',
      title: `CARDIFF — NOMEAÇÕES DO GOVERNO DEVOLVIDO: ${cargo}`,
      body:
        `${forms.majesty} sancionou a nomeação de ${appointment.nomineeName} para o cargo de ${cargo} no Governo Galês, por recomendação do Primeiro-Ministro do País de Gales.\n\n` +
        `Registrado sob o Selo Oficial — ${dateLabel}.`,
    };
  }

  return {
    heading: 'BELFAST — EXECUTIVO DA IRLANDA DO NORTE',
    title: `BELFAST — EXECUTIVO DA IRLANDA DO NORTE: ${cargo}`,
    body:
      `Sob o mecanismo constitucional de partilha de poder e com a assinatura conjunta do Primeiro-Ministro e do Vice-Primeiro-Ministro, registra-se a nomeação de ${appointment.nomineeName} para o cargo de ${cargo}.\n\n` +
      `Castelo de Stormont — ${dateLabel}.`,
  };
}

export interface SelectableMinistryOption {
  id: string;
  title: string;
  department: string;
  color: string;
  instrumentType: ConstitutionalInstrumentType;
}

export function getSelectableMinistries(scope: 'uk' | NationId): SelectableMinistryOption[] {
  if (scope === 'uk' || scope === 'england') {
    return UK_MINISTRIES.map((m) => ({
      id: m.id,
      title: m.title.replace(/\(a\)/g, ''),
      department: m.department,
      color: m.color,
      instrumentType: getConstitutionalInstrument(m.id, 'uk'),
    }));
  }
  return REGIONAL_MINISTRIES.map((rm) => ({
    id: rm.id as RegionalMinistryId,
    title: rm.title.replace(/\(a\)/g, ''),
    department: rm.department,
    color: rm.color,
    instrumentType: getConstitutionalInstrument(rm.id, scope),
  }));
}

export interface NiDhondtQuotaRow {
  partyCode: string;
  partyName: string;
  partyColor: string;
  seats: number;
  quotas: number;
}

/**
 * Calculates proportional ministerial quotas for Northern Ireland's Executive
 * using the D'Hondt method across the seats held in the Stormont Assembly.
 */
export function calculateNiDhondtQuotas(
  world: WorldState,
  totalMinistries = REGIONAL_MINISTRIES.length
): NiDhondtQuotaRow[] {
  const niSeats = world.devolvedSeats?.northern_ireland || [];
  const counts: Record<string, number> = {};
  for (const s of niSeats) {
    const code = s.party || 'IND';
    counts[code] = (counts[code] || 0) + 1;
  }

  const partyCodes = Object.keys(counts);
  if (partyCodes.length === 0) return [];

  const allocated: Record<string, number> = {};
  for (const code of partyCodes) allocated[code] = 0;

  for (let round = 0; round < totalMinistries; round += 1) {
    let bestParty = partyCodes[0];
    let bestScore = -1;
    for (const code of partyCodes) {
      const score = counts[code] / (allocated[code] + 1);
      if (score > bestScore) {
        bestScore = score;
        bestParty = code;
      }
    }
    allocated[bestParty] = (allocated[bestParty] || 0) + 1;
  }

  return partyCodes
    .map((code) => {
      const p = getParty(code);
      return {
        partyCode: code,
        partyName: p.name,
        partyColor: p.color,
        seats: counts[code],
        quotas: allocated[code] || 0,
      };
    })
    .sort((a, b) => b.quotas - a.quotas || b.seats - a.seats);
}
