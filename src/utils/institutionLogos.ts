import type { Company } from '../types/game';
import { NSI_OFFICIAL_LOGO_URL, isNsICompany } from './banking';

export type InstitutionCrestKey =
  | 'oxford'
  | 'cambridge'
  | 'lse'
  | 'edinburgh'
  | 'lse_exchange';

export interface OfficialInstitutionLogoSpec {
  key: InstitutionCrestKey;
  url: string;
  label: string;
  /** Light parchment background so dark heraldic details stand out cleanly */
  bgClass: string;
}

const WIKI_FILE = (fileName: string) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}?width=256`;

export const OFFICIAL_INSTITUTION_LOGOS: Record<InstitutionCrestKey, OfficialInstitutionLogoSpec> = {
  oxford: {
    key: 'oxford',
    url: WIKI_FILE('Coat_of_arms_of_the_University_of_Oxford.svg'),
    label: 'Brasão oficial da Universidade de Oxford',
    bgClass: 'bg-[#f8f5ec]',
  },
  cambridge: {
    key: 'cambridge',
    url: WIKI_FILE('Coat_of_Arms_of_the_University_of_Cambridge.svg'),
    label: 'Brasão oficial da Universidade de Cambridge',
    bgClass: 'bg-[#f8f5ec]',
  },
  lse: {
    key: 'lse',
    url: WIKI_FILE('London_School_of_Economics_Coat_of_Arms.svg'),
    label: 'Brasão oficial da Escola de Economia de Londres (LSE)',
    bgClass: 'bg-white',
  },
  edinburgh: {
    key: 'edinburgh',
    url: WIKI_FILE('University_of_Edinburgh_arms.svg'),
    label: 'Brasão oficial da Universidade de Edimburgo',
    bgClass: 'bg-[#f8f5ec]',
  },
  lse_exchange: {
    key: 'lse_exchange',
    url: WIKI_FILE('Coat_of_arms_of_the_London_Stock_Exchange.svg'),
    label: 'Brasão oficial da Bolsa de Valores de Londres / City of London',
    bgClass: 'bg-[#f8f5ec]',
  },
};

export function matchOfficialInstitutionKey(
  company: Pick<Company, 'id' | 'companyNumber' | 'name' | 'sector'>
): InstitutionCrestKey | null {
  const num = (company.companyNumber || '').trim().toUpperCase();
  const id = (company.id || '').trim().toLowerCase();
  const name = (company.name || '').trim().toLowerCase();

  if (num === 'UNI-PUB-OXF' || id === 'univ_oxford' || /\boxford\b/.test(name)) {
    return 'oxford';
  }
  if (num === 'UNI-PUB-CAM' || id === 'univ_cambridge' || /\bcambridge\b/.test(name)) {
    return 'cambridge';
  }
  if (
    num === 'UNI-PUB-LSE' ||
    id === 'univ_lse' ||
    /escola de economia de londres|london school of economics/.test(name) ||
    (company.sector === 'education' && /\blse\b/.test(name))
  ) {
    return 'lse';
  }
  if (num === 'UNI-PUB-EDI' || id === 'univ_edinburgh' || /\bedimburgo\b|\bedinburgh\b/.test(name)) {
    return 'edinburgh';
  }
  if (
    num === 'UK-0001001' ||
    /corretora real da city|london stock exchange|city of london/.test(name) ||
    ((company.sector === 'brokerage' || company.sector === 'finance') && /\blse\b/.test(name))
  ) {
    return 'lse_exchange';
  }
  return null;
}

export function resolveInstitutionLogo(
  company: Pick<Company, 'id' | 'companyNumber' | 'name' | 'sector' | 'logoUrl' | 'isPublicSavingsInstitution'>
): {
  url?: string;
  crestKey: InstitutionCrestKey | null;
  isOfficialCrest: boolean;
  bgClass: string;
} {
  const customUrl = company.logoUrl?.trim();
  const crestKey = matchOfficialInstitutionKey(company);

  if (customUrl) {
    return {
      url: customUrl,
      crestKey,
      isOfficialCrest: Boolean(crestKey),
      bgClass: crestKey ? OFFICIAL_INSTITUTION_LOGOS[crestKey].bgClass : 'bg-[#121F46]',
    };
  }

  if (isNsICompany(company)) {
    return {
      url: NSI_OFFICIAL_LOGO_URL,
      crestKey: null,
      isOfficialCrest: true,
      bgClass: 'bg-white',
    };
  }

  if (crestKey) {
    const spec = OFFICIAL_INSTITUTION_LOGOS[crestKey];
    return {
      url: spec.url,
      crestKey,
      isOfficialCrest: true,
      bgClass: spec.bgClass,
    };
  }

  return {
    url: undefined,
    crestKey: null,
    isOfficialCrest: false,
    bgClass: 'bg-gradient-to-br from-[#13295b] to-[#121F46]',
  };
}
