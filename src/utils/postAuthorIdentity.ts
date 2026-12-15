import { UK_ASSETS, UK_MINISTRIES, getNation, getParty } from '../data/ukData';
import type { PostAuthorProfileType } from '../types/game';

export interface PostAuthorVisual {
  imageUrl: string;
  title: string;
  subtitle: string;
  badge: string;
  accentColor: string;
  isOfficial: boolean;
}

export const OFFICIAL_POST_TYPES = new Set<PostAuthorProfileType>([
  'government',
  'ministry',
  'crown',
  'supreme_court',
  'speaker_commons',
  'speaker_lords',
  'regional_gov',
  'central_bank',
  'cps',
  'scotland_yard',
  'electoral_commission',
  'audit_office',
  'party',
]);

export function isOfficialPostType(type?: PostAuthorProfileType): boolean {
  return Boolean(type && OFFICIAL_POST_TYPES.has(type));
}

export function resolvePostAuthorVisual(
  postAsType?: PostAuthorProfileType,
  postAsId?: string,
  postAsLabel?: string,
  authorParty?: string,
  journalName?: string
): PostAuthorVisual | null {
  if (!postAsType || postAsType === 'personal') return null;

  if (postAsType === 'journal') {
    return {
      imageUrl: UK_ASSETS.pressCrest,
      title: journalName || postAsLabel || 'Jornal Independente',
      subtitle: 'Veículo de Imprensa',
      badge: 'Imprensa Independente',
      accentColor: '#D97706',
      isOfficial: false,
    };
  }

  if (postAsType === 'government') {
    return {
      imageUrl: UK_ASSETS.downingStreet,
      title: postAsLabel || 'Governo do Reino Unido · 10 Downing Street',
      subtitle: 'Gabinete do Primeiro-Ministro',
      badge: 'Selo Oficial · Executivo',
      accentColor: '#012169',
      isOfficial: true,
    };
  }

  if (postAsType === 'ministry') {
    const ministry = UK_MINISTRIES.find((m) => m.id === postAsId);
    const minImage =
      postAsId === 'treasury'
        ? UK_ASSETS.hmTreasury
        : postAsId === 'justice'
        ? UK_ASSETS.royalCourts
        : UK_ASSETS.downingStreet;
    return {
      imageUrl: minImage,
      title: ministry?.department || postAsLabel || 'Secretaria de Estado',
      subtitle: postAsLabel || ministry?.title || '10 Downing Street',
      badge: 'Selo Oficial · Secretaria',
      accentColor: ministry?.color || '#1D4ED8',
      isOfficial: true,
    };
  }

  if (postAsType === 'crown') {
    return {
      imageUrl: UK_ASSETS.royalCrest,
      title: postAsLabel || 'Família Real do Reino Unido',
      subtitle: 'Palácio de Buckingham · Coroa Britânica',
      badge: 'Selo Real Oficial',
      accentColor: '#C68A1A',
      isOfficial: true,
    };
  }

  if (postAsType === 'supreme_court') {
    return {
      imageUrl: UK_ASSETS.supremeCourt,
      title: postAsLabel || 'Suprema Corte do Reino Unido',
      subtitle: 'Mais Alta Instância Judicial',
      badge: 'Selo Oficial · Judiciário',
      accentColor: '#7C2D12',
      isOfficial: true,
    };
  }

  if (postAsType === 'speaker_commons') {
    return {
      imageUrl: UK_ASSETS.westminster,
      title: postAsLabel || 'Câmara dos Comuns · Presidência',
      subtitle: 'Palácio de Westminster',
      badge: 'Selo Oficial · Legislativo',
      accentColor: '#047857',
      isOfficial: true,
    };
  }

  if (postAsType === 'speaker_lords') {
    return {
      imageUrl: UK_ASSETS.westminster,
      title: postAsLabel || 'Câmara dos Lordes · Presidência',
      subtitle: 'Palácio de Westminster',
      badge: 'Selo Oficial · Legislativo',
      accentColor: '#991B1B',
      isOfficial: true,
    };
  }

  if (postAsType === 'regional_gov') {
    const nat = getNation(postAsId);
    return {
      imageUrl: UK_ASSETS.westminster,
      title: postAsLabel || `Governo Regional · ${nat.name}`,
      subtitle: nat.assemblyName,
      badge: 'Selo Oficial · Regional',
      accentColor: nat.color,
      isOfficial: true,
    };
  }

  if (postAsType === 'central_bank') {
    return {
      imageUrl: UK_ASSETS.bankEngland,
      title: postAsLabel || 'Banco Central do Reino Unido',
      subtitle: 'Comitê de Política Monetária',
      badge: 'Selo Oficial · Banco Central',
      accentColor: '#0F766E',
      isOfficial: true,
    };
  }

  if (postAsType === 'cps') {
    return {
      imageUrl: UK_ASSETS.crownProsecution,
      title: postAsLabel || 'Promotoria da Coroa',
      subtitle: 'Ministério Público do Reino Unido',
      badge: 'Selo Oficial · Promotoria',
      accentColor: '#9A3412',
      isOfficial: true,
    };
  }

  if (postAsType === 'scotland_yard') {
    return {
      imageUrl: UK_ASSETS.metropolitanPolice,
      title: postAsLabel || 'Polícia Metropolitana',
      subtitle: 'Scotland Yard · Investigação',
      badge: 'Selo Oficial · Polícia',
      accentColor: '#1E40AF',
      isOfficial: true,
    };
  }

  if (postAsType === 'electoral_commission') {
    return {
      imageUrl: UK_ASSETS.electoralCommission,
      title: postAsLabel || 'Comissão Eleitoral do Reino Unido',
      subtitle: 'Autoridade Eleitoral Independente',
      badge: 'Selo Oficial · Eleitoral',
      accentColor: '#6D28D9',
      isOfficial: true,
    };
  }

  if (postAsType === 'audit_office') {
    return {
      imageUrl: UK_ASSETS.nationalAudit,
      title: postAsLabel || 'Tribunal de Contas Nacional',
      subtitle: 'Fiscalização Orçamentária',
      badge: 'Selo Oficial · Contas',
      accentColor: '#B45309',
      isOfficial: true,
    };
  }

  if (postAsType === 'party') {
    const party = getParty(postAsId || authorParty);
    return {
      imageUrl: UK_ASSETS.westminster,
      title: party.name || postAsLabel || 'Direção Partidária',
      subtitle: `Direção Nacional (${party.shortName})`,
      badge: 'Selo Oficial · Partido',
      accentColor: party.color,
      isOfficial: true,
    };
  }

  return null;
}
