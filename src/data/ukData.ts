export type NationId = 'england' | 'scotland' | 'wales' | 'northern_ireland';

export const COMMONS_SEATS_CAPACITY = 7;
export const LORDS_SEATS_CAPACITY = 7;
export const DEVOLVED_SEATS_CAPACITY = 7;

export const INSTITUTION_CAPACITIES = {
  commons: COMMONS_SEATS_CAPACITY,
  lords: LORDS_SEATS_CAPACITY,
  devolved: DEVOLVED_SEATS_CAPACITY,
  supremeCourt: 5,
  cps: 3,
  scotlandYard: 3,
  auditOffice: 3,
  electoralCommission: 3,
  monetaryCommittee: 3,
  notary: 4,
} as const;

export type PartyScope = 'union' | 'regional' | 'neutral';

export interface UKParty {
  code: string;
  name: string;
  shortName: string;
  color: string;
  ideology: string;
  scope: PartyScope;
  nationScope?: NationId;
}

export const UK_PARTIES: UKParty[] = [
  { code: 'LAB', name: 'Partido Trabalhista Britânico', shortName: 'Trabalhista', color: '#D72638', ideology: 'Centro-esquerda', scope: 'union' },
  { code: 'CON', name: 'Partido Conservador Unionista', shortName: 'Conservador', color: '#0057B8', ideology: 'Centro-direita', scope: 'union' },
  { code: 'LD', name: 'Partido Liberal Democrata', shortName: 'Liberais Democratas', color: '#E89200', ideology: 'Centro / Liberal', scope: 'union' },
  { code: 'REF', name: 'Partido Reforma do Reino Unido', shortName: 'Reforma Reino Unido', color: '#0AA5C2', ideology: 'Direita Populista', scope: 'union' },
  { code: 'GRN', name: 'Partido Verde Britânico', shortName: 'Verdes', color: '#16A34A', ideology: 'Ecologista', scope: 'union' },
  { code: 'SNP', name: 'Partido Nacional Escocês', shortName: 'Nacional Escocês', color: '#D4AF00', ideology: 'Regional Escocês', scope: 'regional', nationScope: 'scotland' },
  { code: 'PC', name: 'Partido Galês (Gales Livre)', shortName: 'Partido Galês', color: '#007A6E', ideology: 'Regional Galês', scope: 'regional', nationScope: 'wales' },
  { code: 'DUP', name: 'Partido Unionista Democrático', shortName: 'Unionista Democrático', color: '#C2410C', ideology: 'Regional Irlanda do Norte', scope: 'regional', nationScope: 'northern_ireland' },
  { code: 'SF', name: 'Partido Republicano Norte-Irlandês', shortName: 'Republicano Norte-Irlandês', color: '#15803D', ideology: 'Regional Irlanda do Norte', scope: 'regional', nationScope: 'northern_ireland' },
  { code: 'IND', name: 'Sem Partido', shortName: 'Sem Partido', color: '#64748B', ideology: 'Sem filiação partidária', scope: 'neutral' },
];

export function getParty(code?: string): UKParty {
  return UK_PARTIES.find((p) => p.code === code) || UK_PARTIES[UK_PARTIES.length - 1];
}

export function isUnaffiliatedParty(code?: string | null): boolean {
  return !code || code === 'IND';
}

export function getPartyDisplayLabel(code?: string | null): string {
  return isUnaffiliatedParty(code) ? 'Sem partido' : getParty(code!).shortName;
}

export function getPartyCodeOrLabel(code?: string | null): string {
  return isUnaffiliatedParty(code) ? 'Sem partido' : String(code);
}

export function isMonarchCitizen(
  citizen?: {
    isRoyalty?: boolean;
    royalHouseRole?: string | null;
    royalTitle?: string | null;
  } | null
): boolean {
  if (!citizen?.isRoyalty) return false;
  const role = (citizen.royalHouseRole || '').toLowerCase();
  if (
    role &&
    !role.includes('monarca') &&
    !role.includes('soberan') &&
    !role.includes('rei') &&
    !role.includes('rainha') &&
    !role.includes('regente')
  ) {
    return false;
  }
  return true;
}

export function canPartyRunInScope(
  _partyCode: string | undefined,
  _nationScope: 'uk' | NationId
): { ok: boolean; reason?: string } {
  // Partidos Regionais podem disputar eleições da União (Câmara dos Comuns e Casa dos Lordes)
  // e Partidos da União (Nacionais) podem disputar eleições regionais (Escócia, Gales, Irlanda do Norte e Inglaterra).
  // A elegibilidade regional é controlada pela residência + Registro Civil do candidato/eleitor.
  return { ok: true };
}

export const LEGACY_REMOVED_NOTARY_TYPES = new Set<string>([
  'identidade',
  'cidadania',
  'titulo_eleitoral',
]);

export function isLegacyRemovedNotaryDoc(doc?: { type?: string | null } | null): boolean {
  if (!doc?.type) return false;
  return LEGACY_REMOVED_NOTARY_TYPES.has(String(doc.type));
}

export const LEGACY_REMOVED_COURT_CASE_NUMBERS = new Set<string>([
  'UKSC-001',
  'UKSC-002',
  'UKSC-003',
]);

export function isLegacyRemovedCourtCase(
  courtCase?: { id?: string | null; number?: string | null } | null
): boolean {
  if (!courtCase) return false;
  const num = String(courtCase.number || '').trim().toUpperCase();
  const id = String(courtCase.id || '').trim().toUpperCase();
  if (LEGACY_REMOVED_COURT_CASE_NUMBERS.has(num)) return true;
  if (LEGACY_REMOVED_COURT_CASE_NUMBERS.has(id)) return true;
  return (
    num.startsWith('UKSC-001') ||
    num.startsWith('UKSC-002') ||
    num.startsWith('UKSC-003')
  );
}

export function getCitizenUnifiedIdentityDoc<
  T extends {
    type?: string | null;
    holderUserId?: string | null;
    involvedUserIds?: string[] | null;
    authorId?: string | null;
    createdAt?: number | null;
  }
>(citizen?: { userId?: string | null } | null, notaryDocs?: T[] | null): T | null {
  if (!citizen?.userId || !Array.isArray(notaryDocs)) return null;
  const uid = citizen.userId;
  const matches = notaryDocs.filter(
    (d) =>
      d?.type === 'identidade_eleitoral' &&
      (d.holderUserId === uid ||
        (!d.holderUserId && (d.involvedUserIds?.includes(uid) || d.authorId === uid)))
  );
  if (matches.length === 0) return null;
  matches.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return matches[0];
}

export function hasUnifiedIdentityDoc<
  T extends {
    type?: string | null;
    holderUserId?: string | null;
    involvedUserIds?: string[] | null;
    authorId?: string | null;
    createdAt?: number | null;
  }
>(citizen?: { userId?: string | null } | null, notaryDocs?: T[] | null): boolean {
  return Boolean(getCitizenUnifiedIdentityDoc(citizen, notaryDocs));
}

export function hasActiveCivilRegistry<
  T extends {
    type?: string | null;
    holderUserId?: string | null;
    involvedUserIds?: string[] | null;
    authorId?: string | null;
    createdAt?: number | null;
  }
>(citizen?: { userId?: string | null; ukIdNumber?: string | null } | null, notaryDocs?: T[] | null): boolean {
  if (!citizen?.userId) return false;
  if (Array.isArray(notaryDocs)) {
    return hasUnifiedIdentityDoc(citizen, notaryDocs);
  }
  return Boolean(citizen.ukIdNumber && citizen.ukIdNumber.trim().length > 0);
}

export const UK_ASSETS = {
  christmasLoadingHero: '/src/assets/images/uk_christmas_loading_hero_1797075355978.jpg',
  royalCrest: '/src/assets/images/uk_royal_crest_1797039865158.jpg',
  westminster: '/src/assets/images/uk_palace_westminster_1797039866374.jpg',
  downingStreet: '/src/assets/images/uk_downing_street_1797039867134.jpg',
  buckingham: '/src/assets/images/uk_buckingham_crown_1797039867516.jpg',
  supremeCourt: '/src/assets/images/uk_supreme_court_1797039866697.jpg',
  crownProsecution: '/src/assets/images/uk_crown_prosecution_1797249873946.jpg',
  metropolitanPolice: '/src/assets/images/uk_metropolitan_police_1797249873168.jpg',
  electoralCommission: '/src/assets/images/uk_electoral_commission_1797249872889.jpg',
  nationalAudit: '/src/assets/images/uk_national_audit_1797249871951.jpg',
  hmTreasury: '/src/assets/images/uk_hm_treasury_1797254249614.jpg',
  bankEngland: '/src/assets/images/uk_bank_england_1797254249515.jpg',
  royalCourts: '/src/assets/images/uk_royal_courts_1797254247794.jpg',
  pressCrest: '/src/assets/images/uk_press_crest_1797254248155.jpg',
  scotlandHolyrood: '/src/assets/images/scotland_holyrood_parliament_1797326713571.jpg',
  scotlandButeHouse: '/src/assets/images/scotland_bute_house_1797326713474.jpg',
  walesSenedd: '/src/assets/images/wales_senedd_parliament_1797326713345.jpg',
  walesCrownBuildings: '/src/assets/images/wales_crown_buildings_1797326713913.jpg',
  niStormontAssembly: '/src/assets/images/ni_stormont_assembly_1797326714052.jpg',
  niStormontCastle: '/src/assets/images/ni_stormont_castle_1797326716007.jpg',
  barAssociation: '/src/assets/images/bar_association_uk_banner_1797501924167.jpg',
};

export interface UKNation {
  id: NationId;
  name: string;
  capital: string;
  assemblyName: string;
  legislatureName: string;
  legislatureSeat: string;
  legislatureBanner: string;
  executiveName: string;
  executiveSeat: string;
  executiveBanner: string;
  defaultConstituencies: string[];
  symbol: string;
  color: string;
}

export const UK_NATIONS: UKNation[] = [
  {
    id: 'england',
    name: 'Inglaterra',
    capital: 'Londres',
    assemblyName: 'Jurisdição Direta da União (Westminster)',
    legislatureName: 'Parlamento da União (Westminster)',
    legislatureSeat: 'Londres · Palácio de Westminster',
    legislatureBanner: UK_ASSETS.westminster,
    executiveName: 'Governo da União (10 Downing Street)',
    executiveSeat: '10 Downing Street · Westminster, Londres',
    executiveBanner: UK_ASSETS.downingStreet,
    defaultConstituencies: ['Westminster & Londres', 'Manchester Central', 'Birmingham Sul', 'Oxford Leste', 'Liverpool'],
    symbol: 'Rosa Inglesa',
    color: '#C8102E',
  },
  {
    id: 'scotland',
    name: 'Escócia',
    capital: 'Edimburgo',
    assemblyName: 'Parlamento Escocês',
    legislatureName: 'Parlamento Escocês',
    legislatureSeat: 'Holyrood, Edimburgo',
    legislatureBanner: UK_ASSETS.scotlandHolyrood,
    executiveName: 'Governo Escocês',
    executiveSeat: 'Bute House, Edimburgo',
    executiveBanner: UK_ASSETS.scotlandButeHouse,
    defaultConstituencies: ['Edimburgo Central', 'Glasgow Norte', 'Aberdeen', 'Terras Altas'],
    symbol: 'Cardo Escocês',
    color: '#005EB8',
  },
  {
    id: 'wales',
    name: 'País de Gales',
    capital: 'Cardiff',
    assemblyName: 'Parlamento Galês',
    legislatureName: 'Parlamento Galês',
    legislatureSeat: 'Senedd, Cardiff',
    legislatureBanner: UK_ASSETS.walesSenedd,
    executiveName: 'Governo Galês',
    executiveSeat: 'Tŷ Hywel · Cardiff',
    executiveBanner: UK_ASSETS.walesCrownBuildings,
    defaultConstituencies: ['Cardiff Central', 'Swansea Oeste', 'Bangor', 'Newport'],
    symbol: 'Dragão Vermelho',
    color: '#00843D',
  },
  {
    id: 'northern_ireland',
    name: 'Irlanda do Norte',
    capital: 'Belfast',
    assemblyName: 'Assembleia da Irlanda do Norte',
    legislatureName: 'Assembleia da Irlanda do Norte',
    legislatureSeat: 'Stormont, Belfast',
    legislatureBanner: UK_ASSETS.niStormontAssembly,
    executiveName: 'Executivo da Irlanda do Norte',
    executiveSeat: 'Castelo de Stormont, Belfast',
    executiveBanner: UK_ASSETS.niStormontCastle,
    defaultConstituencies: ['Belfast Sul', 'Derry Norte', 'Vale do Lagan', 'Antrim Norte'],
    symbol: 'Trevo Real',
    color: '#0D9488',
  },
];

export const REGIONAL_PARLIAMENT_NATIONS = UK_NATIONS.filter((n) => n.id !== 'england');
export const REGIONAL_PARLIAMENT_IDS: NationId[] = ['scotland', 'wales', 'northern_ireland'];

export type DevolvedNationId = 'scotland' | 'wales' | 'northern_ireland';

export function isDevolvedNationId(id?: string | null): id is DevolvedNationId {
  return id === 'scotland' || id === 'wales' || id === 'northern_ireland';
}

export function getNation(id?: string): UKNation {
  return UK_NATIONS.find((n) => n.id === id) || UK_NATIONS[0];
}

export interface UKMinistry {
  id: string;
  title: string;
  department: string;
  color: string;
}

export const UK_MINISTRIES: UKMinistry[] = [
  { id: 'treasury', title: 'Ministro(a) das Finanças (Chanceler do Erário)', department: 'Tesouro de Sua Majestade / Finanças', color: '#1D4ED8' },
  { id: 'home', title: 'Secretário(a) de Estado do Interior & Segurança', department: 'Secretaria de Estado do Interior', color: '#B91C1C' },
  { id: 'justice', title: 'Secretário(a) de Estado da Justiça (Lorde Chanceler)', department: 'Secretaria de Estado da Justiça', color: '#7C2D12' },
  { id: 'education', title: 'Secretário(a) de Estado da Educação', department: 'Secretaria de Estado da Educação', color: '#D97706' },
  { id: 'trade', title: 'Secretário(a) de Estado de Negócios, Comércio & Habitação', department: 'Secretaria de Estado de Negócios & Comércio', color: '#0F766E' },
];

export type RegionalMinistryId =
  | 'cabinet_affairs'
  | 'finance'
  | 'education'
  | 'communications'
  | 'culture'
  | 'infrastructure_housing';

export interface RegionalMinistryActionPreset {
  id: string;
  label: string;
  description: string;
  defaultCostGBP: number;
}

export interface RegionalMinistryMeta {
  id: RegionalMinistryId;
  title: string;
  department: string;
  shortLabel: string;
  color: string;
  actions: RegionalMinistryActionPreset[];
}

export const REGIONAL_MINISTRIES: RegionalMinistryMeta[] = [
  {
    id: 'cabinet_affairs',
    title: 'Secretário(a) Regional de Gabinete e Assuntos Governamentais',
    department: 'Secretaria Regional de Gabinete e Assuntos Governamentais',
    shortLabel: 'Gabinete & Assuntos Gov.',
    color: '#1E3A8A',
    actions: [
      { id: 'intergov_council', label: 'Mesa de Coordenação Executiva', description: 'Convocar coordenação administrativa entre as Secretarias Regionais e publicar diretriz.', defaultCostGBP: 15000 },
      { id: 'civil_service_modern', label: 'Modernização do Serviço Civil Regional', description: 'Programa de eficiência e digitalização administrativa dos serviços públicos devolvidos.', defaultCostGBP: 45000 },
    ],
  },
  {
    id: 'finance',
    title: 'Secretário(a) Regional de Finanças e Economia',
    department: 'Secretaria Regional de Finanças e Economia',
    shortLabel: 'Finanças & Economia',
    color: '#047857',
    actions: [
      { id: 'sme_credit', label: 'Fomento a Pequenas Empresas Regionais', description: 'Linha regional de crédito produtivo e apoio fiscal ao comércio local.', defaultCostGBP: 80000 },
      { id: 'fiscal_transparency', label: 'Relatório de Execução Fiscal Regional', description: 'Auditoria interna das contas do Tesouro Regional com divulgação na Gazeta.', defaultCostGBP: 10000 },
    ],
  },
  {
    id: 'education',
    title: 'Secretário(a) Regional de Educação',
    department: 'Secretaria Regional de Educação',
    shortLabel: 'Educação',
    color: '#D97706',
    actions: [
      { id: 'regional_scholarships', label: 'Programa de Bolsas Escolares & Técnicas', description: 'Concessão de bolsas de estudo regionais e modernização de bibliotecas.', defaultCostGBP: 60000 },
      { id: 'curriculum_reform', label: 'Atualização Curricular Regional', description: 'Implementação de diretrizes pedagógicas e capacitação docente na nação.', defaultCostGBP: 35000 },
    ],
  },
  {
    id: 'communications',
    title: 'Secretário(a) Regional de Comunicação e Imprensa',
    department: 'Secretaria Regional de Comunicação e Imprensa',
    shortLabel: 'Comunicação & Imprensa',
    color: '#0284C7',
    actions: [
      { id: 'official_briefing', label: 'Coletiva & Boletim Oficial do Governo Regional', description: 'Publicação de boletim institucional de transparência na Gazeta Regional.', defaultCostGBP: 12000 },
      { id: 'regional_broadband', label: 'Conectividade & Imprensa Regional', description: 'Fundo de incentivo à radiodifusão pública regional e veículos locais.', defaultCostGBP: 40000 },
    ],
  },
  {
    id: 'culture',
    title: 'Secretário(a) Regional de Cultura',
    department: 'Secretaria Regional de Cultura',
    shortLabel: 'Cultura',
    color: '#7C3AED',
    actions: [
      { id: 'heritage_fund', label: 'Preservação do Patrimônio & Línguas Regionais', description: 'Restauro de monumentos históricos, museus e fomento às tradições nacionais.', defaultCostGBP: 55000 },
      { id: 'arts_festival', label: 'Festival Nacional de Artes & Música', description: 'Edital público para companhias teatrais, literatura e festivais culturais.', defaultCostGBP: 30000 },
    ],
  },
  {
    id: 'infrastructure_housing',
    title: 'Secretário(a) Regional de Infraestrutura e Habitação',
    department: 'Secretaria Regional de Infraestrutura e Habitação',
    shortLabel: 'Infraestrutura & Habitação',
    color: '#0F766E',
    actions: [
      { id: 'housing_program', label: 'Plano Regional de Moradia Social', description: 'Construção e reabilitação habitacional para famílias e servidores na nação.', defaultCostGBP: 120000 },
      { id: 'urban_renewal', label: 'Requalificação Urbana & Saneamento', description: 'Obras civis de infraestrutura urbana, energia predial e espaços públicos.', defaultCostGBP: 90000 },
    ],
  },
];

export const REGIONAL_BILL_CATEGORIES = [
  { id: 'economy', label: 'Economia & Finanças Regionais' },
  { id: 'budget', label: 'Orçamento & Tributos Regionais' },
  { id: 'education', label: 'Educação Regional' },
  { id: 'communications', label: 'Comunicação & Imprensa' },
  { id: 'culture', label: 'Cultura & Patrimônio' },
  { id: 'infrastructure', label: 'Infraestrutura & Habitação' },
  { id: 'trade', label: 'Comércio & Fomento Local' },
  { id: 'devolution', label: 'Assuntos Institucionais & Autonomia' },
] as const;

export interface CrownTitleOption {
  title: string;
  category: 'royal_family' | 'general_nobility' | 'temporary_lords';
  successionOrder?: number;
  successionLabel?: string;
  description: string;
}

export const ROYAL_FAMILY_EXCLUSIVE_TITLES: CrownTitleOption[] = [
  {
    title: 'Príncipe Consorte & Duque de Edimburgo',
    category: 'royal_family',
    successionLabel: 'Consorte Real',
    description: 'Título exclusivo concedido pelo Monarca ao Consorte da Coroa.',
  },
  {
    title: 'Príncipe de Gales & Duque da Cornualha',
    category: 'royal_family',
    successionOrder: 1,
    successionLabel: '1º na Linha de Sucessão',
    description: 'Herdeiro(a) imediato(a) ao Trono Britânico.',
  },
  {
    title: 'Príncipe & Duque de York',
    category: 'royal_family',
    successionOrder: 2,
    successionLabel: '2º na Linha de Sucessão',
    description: 'Segundo lugar na Linha de Sucessão Oficial da Coroa.',
  },
  {
    title: 'Príncipe & Duque de Sussex',
    category: 'royal_family',
    successionOrder: 3,
    successionLabel: '3º na Linha de Sucessão',
    description: 'Terceiro lugar na Linha de Sucessão Oficial da Coroa.',
  },
  {
    title: 'Duque de Windsor',
    category: 'royal_family',
    successionLabel: 'Título Paterno Real',
    description: 'Título dinástico reservado ao Patriarca / Pai Real.',
  },
  {
    title: 'Duque de York',
    category: 'royal_family',
    successionLabel: 'Duque Real · Pais/Irmãos da Rainha',
    description: 'Título de Duque Real reservado aos pais e irmãos da Rainha.',
  },
  {
    title: 'Duque de Gloucester',
    category: 'royal_family',
    successionLabel: 'Duque Real · Pais/Irmãos da Rainha',
    description: 'Título de Duque Real reservado aos pais e irmãos da Rainha.',
  },
  {
    title: 'Duque de Kent',
    category: 'royal_family',
    successionLabel: 'Duque Real · Pais/Irmãos da Rainha',
    description: 'Título de Duque Real reservado aos pais e irmãos da Rainha.',
  },
  {
    title: 'Príncipe e Duque de Edimburgo',
    category: 'royal_family',
    successionLabel: 'Príncipe Real · Filho da Rainha',
    description: 'Título principesco concedido ao filho da Soberana.',
  },
  {
    title: 'Príncipe e Duque de Cambridge',
    category: 'royal_family',
    successionLabel: 'Príncipe Real · Filho da Rainha',
    description: 'Título principesco concedido ao filho da Soberana.',
  },
  {
    title: 'Príncipe e Conde de Wessex',
    category: 'royal_family',
    successionLabel: 'Príncipe Real · Filho da Rainha',
    description: 'Título principesco concedido ao filho da Soberana.',
  },
  {
    title: 'Lady / Lorde da Casa Real',
    category: 'royal_family',
    successionLabel: 'Filhos Adotivos / Nobreza Real',
    description: 'Título da Família Real destinado a Filhos Adotivos e membros da Casa Real.',
  },
];

export const GENERAL_NOBILITY_TITLES: CrownTitleOption[] = [
  {
    title: 'Duque/Duquesa',
    category: 'general_nobility',
    description: 'Mais alta dignidade honorífica da nobreza britânica geral.',
  },
  {
    title: 'Marquês/Marquesa',
    category: 'general_nobility',
    description: 'Título honorífico de Marquesado do Reino Unido.',
  },
  {
    title: 'Conde/Condessa',
    category: 'general_nobility',
    description: 'Título honorífico de Condado Britânico.',
  },
  {
    title: 'Visconde/Viscondessa',
    category: 'general_nobility',
    description: 'Título honorífico de Viscondado.',
  },
  {
    title: 'Cavaleiro/Dama (Sir/Dame)',
    category: 'general_nobility',
    description: 'Honraria da Ordem do Império Britânico (Sir/Dame).',
  },
];

export const TEMPORARY_LORDS_TITLE = 'Par do Reino (Barão/Baronesa)';

export const TEMPORARY_LORDS_OPTION: CrownTitleOption = {
  title: TEMPORARY_LORDS_TITLE,
  category: 'temporary_lords',
  description:
    'Título temporário para disputar a Casa dos Lordes. Desaparece automaticamente ao perder a eleição ou ao fim do mandato nos Lordes.',
};

export const ALL_CROWN_TITLE_OPTIONS: CrownTitleOption[] = [
  ...ROYAL_FAMILY_EXCLUSIVE_TITLES,
  ...GENERAL_NOBILITY_TITLES,
  TEMPORARY_LORDS_OPTION,
];

export const ROYAL_TITLES = [
  '',
  ...ALL_CROWN_TITLE_OPTIONS.map((t) => t.title),
];

export function isRoyalExclusiveTitle(title?: string): boolean {
  if (!title) return false;
  return ROYAL_FAMILY_EXCLUSIVE_TITLES.some((t) => t.title === title);
}

export function isTemporaryLordsPeerageTitle(title?: string): boolean {
  if (!title || isRoyalExclusiveTitle(title)) return false;
  return /Par do Reino|Barão|Baronesa/i.test(title);
}

export function isPeerageTitle(title?: string): boolean {
  return isTemporaryLordsPeerageTitle(title);
}

/**
 * Checks whether a citizen holds ANY valid nobility or peerage title
 * (temporary peerage, general nobility, or royal peerage) eligible to run for the House of Lords.
 */
export function hasValidNobilityTitle(title?: string | null): boolean {
  const clean = (title || '').trim();
  if (!clean) return false;
  if (ALL_CROWN_TITLE_OPTIONS.some((t) => t.title === clean)) return true;
  return /Duque|Duquesa|Marquês|Marquesa|Conde|Condessa|Visconde|Viscondessa|Barão|Baronesa|Par do Reino|Lorde|Lady|Cavaleiro|Dama|\bSir\b|\bDame\b|Príncipe|Princesa/i.test(
    clean
  );
}

export function getCrownTitleMeta(title?: string): CrownTitleOption | undefined {
  if (!title) return undefined;
  return ALL_CROWN_TITLE_OPTIONS.find((t) => t.title === title);
}

export const ROYAL_HOUSE_ROLES = [
  '',
  ...ROYAL_FAMILY_EXCLUSIVE_TITLES.map((t) => t.title),
];

export const MINUTA_TYPES = [
  { id: 'bill_draft', label: 'Minuta de Projeto de Lei do Governo', onlyTreasury: false },
  { id: 'decree_draft', label: 'Minuta de Decreto Executivo', onlyTreasury: false },
  { id: 'royal_council_order', label: 'Minuta de Ordem do Conselho Real', onlyTreasury: false },
  { id: 'appointment_dismissal', label: 'Minuta de Nomeação ou Exoneração', onlyTreasury: false },
  { id: 'public_consultation', label: 'Documento de Consulta Pública', onlyTreasury: false },
  { id: 'government_plan', label: 'Plano Oficial de Governo', onlyTreasury: false },
  { id: 'budget_finance', label: 'Minuta de Orçamento e Finanças', onlyTreasury: true },
] as const;

export const SOCIAL_NETWORK_NAME = 'Rede Britânia';

export const UK_AVATARS = ['crown', 'shield', 'landmark', 'scale', 'award', 'scroll', 'compass', 'user'];

export function formatRealAccessDate(date: Date = new Date()): string {
  try {
    const day = new Intl.DateTimeFormat('pt-BR', { day: '2-digit' }).format(date);
    const monthRaw = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(date);
    const monthCap = monthRaw.charAt(0).toUpperCase() + monthRaw.slice(1);
    const year = new Intl.DateTimeFormat('pt-BR', { year: 'numeric' }).format(date);
    return `${day} de ${monthCap} de ${year}`;
  } catch {
    return date.toLocaleDateString('pt-BR');
  }
}

export function formatRealAccessShortDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString('pt-BR');
  }
}

export const UK_TRIVIA = [
  'Na Câmara dos Comuns são debatidas e votadas as propostas de lei; em seguida, a Casa dos Lordes revisa cada matéria antes da Sanção Real.',
  'O Discurso do Trono abre oficialmente a sessão do Parlamento em Westminster, definindo as prioridades legislativas do Governo.',
  'O Primeiro-Ministro governa a partir de Downing Street e só se mantém com maioria na Câmara dos Comuns.',
  'O titular do Tesouro de Sua Majestade elabora o Orçamento e aciona o pagamento manual da folha e repasses às estatais.',
  'Escócia, País de Gales e Irlanda do Norte possuem parlamentos próprios em Edimburgo, Cardiff e Belfast com autonomia regional.',
  'Cada Poder do Reino Unido publica seus atos, convocações e atas oficiais na Gazeta Oficial do Reino Unido.',
];

export interface UKProperty {
  id: string;
  name: string;
  location: string;
  nation: NationId;
  priceGBP: number;
  tier: string;
}

export const UK_PROPERTIES_CATALOG: UKProperty[] = [
  { id: 'prop_soho', name: 'Apartamento em Soho', location: 'Londres · Inglaterra', nation: 'england', priceGBP: 1200, tier: 'Urbano' },
  { id: 'prop_edinburgh', name: 'Casa Georgiana no Centro Novo', location: 'Edimburgo · Escócia', nation: 'scotland', priceGBP: 2200, tier: 'Histórico' },
  { id: 'prop_cardiff', name: 'Residência da Baía de Cardiff', location: 'Cardiff · País de Gales', nation: 'wales', priceGBP: 1800, tier: 'Costeiro' },
  { id: 'prop_belfast', name: 'Sobrado no Bairro da Catedral', location: 'Belfast · Irlanda do Norte', nation: 'northern_ireland', priceGBP: 1600, tier: 'Executivo' },
  { id: 'prop_kensington', name: 'Mansão em Kensington', location: 'Londres · Inglaterra', nation: 'england', priceGBP: 5500, tier: 'Nobreza' },
  { id: 'prop_highlands', name: 'Castelo das Terras Altas', location: 'Inverness · Escócia', nation: 'scotland', priceGBP: 9500, tier: 'Real' },
];

export interface ResidentialProject {
  id: string;
  name: string;
  tier: string;
  constructionCostGBP: number;
  estimatedMarketValueGBP: number;
  suggestedRentGBP: number;
  description: string;
}

export const RESIDENTIAL_PROJECTS_CATALOG: ResidentialProject[] = [
  {
    id: 'house_terraced',
    name: 'Casa Geminada Padrão',
    tier: 'Padrão',
    constructionCostGBP: 900,
    estimatedMarketValueGBP: 1450,
    suggestedRentGBP: 85,
    description: 'Moradia urbana tradicional em alvenaria britânica com 2 quartos e jardim compacto.',
  },
  {
    id: 'house_apartment',
    name: 'Apartamento Urbano',
    tier: 'Urbano',
    constructionCostGBP: 1100,
    estimatedMarketValueGBP: 1750,
    suggestedRentGBP: 105,
    description: 'Unidade residencial moderna em área central, ideal para locação rápida a cidadãos.',
  },
  {
    id: 'house_suburban',
    name: 'Residência Suburbana',
    tier: 'Suburbano',
    constructionCostGBP: 1800,
    estimatedMarketValueGBP: 2800,
    suggestedRentGBP: 160,
    description: 'Casa ampla com garagem, quintal privativo e excelente potencial de valorização.',
  },
  {
    id: 'house_mansion',
    name: 'Mansão / Propriedade de Luxo',
    tier: 'Luxo',
    constructionCostGBP: 3800,
    estimatedMarketValueGBP: 6000,
    suggestedRentGBP: 340,
    description: 'Residência de alto padrão com arquitetura clássica, suítes e terreno exclusivo.',
  },
];

export const UK_CITY_STREETS: Record<string, string[]> = {
  // Inglaterra
  'Westminster & Londres': [
    'Baker Street',
    'Abbey Road',
    "King's Road",
    'Kensington High Street',
    'Victoria Street',
    'Whitehall Gardens',
  ],
  'Manchester Central': [
    'Deansgate',
    'Market Street',
    'King Street',
    'Oxford Road',
    'Portland Street',
  ],
  'Birmingham Sul': [
    'Broad Street',
    'New Street',
    'Colmore Row',
    'Hagley Road',
    'Corporation Street',
  ],
  'Oxford Leste': [
    'High Street',
    'Broad Street',
    'Cowley Road',
    "St Giles'",
    'Banbury Road',
  ],
  Liverpool: [
    'Bold Street',
    'Penny Lane',
    'Hope Street',
    'Albert Dock Promenade',
    'Castle Street',
  ],
  // Escócia
  'Edimburgo Central': [
    'Royal Mile',
    'Princes Street',
    'George Street',
    'Queen Street',
    'Victoria Street',
  ],
  'Glasgow Norte': [
    'Buchanan Street',
    'Sauchiehall Street',
    'Byres Road',
    'Merchant Square',
    'Bath Street',
  ],
  Aberdeen: [
    'Union Street',
    'King Street',
    'Rosemount Viaduct',
    'Albyn Place',
    'Belmont Street',
  ],
  'Terras Altas': [
    'High Street',
    'Ness Walk',
    'Bridge Street',
    'Lochside Road',
    'Glenurquhart Road',
  ],
  // País de Gales
  'Cardiff Central': [
    'Queen Street',
    'St Mary Street',
    'Bute Street',
    'Cathedral Road',
    'Mermaid Quay',
  ],
  'Swansea Oeste': [
    'Oxford Street',
    'Wind Street',
    'Mumbles Road',
    'Walter Road',
    'Uplands Crescent',
  ],
  Bangor: [
    'High Street',
    'Garth Road',
    'Deiniol Road',
    'Menai Avenue',
    'Ffriddoedd Road',
  ],
  Newport: [
    'Commercial Street',
    'High Street',
    'Chepstow Road',
    'Caerleon Road',
    'Stow Hill',
  ],
  // Irlanda do Norte
  'Belfast Sul': [
    'Lisburn Road',
    'Botanic Avenue',
    'University Road',
    'Ormeau Road',
    'Malone Road',
  ],
  'Derry Norte': [
    'Shipquay Street',
    'Strand Road',
    'Foyle Street',
    'Clarendon Street',
    'Carlisle Road',
  ],
  'Vale do Lagan': [
    'Bow Street',
    'Laganbank Road',
    'Hillsborough Road',
    'Saintfield Road',
    'Knockmore Road',
  ],
  'Antrim Norte': [
    'Castle Street',
    'Main Street',
    'Coleraine Road',
    'High Street',
    'Portrush Road',
  ],
};

export function getCitiesForNation(nationId: NationId): string[] {
  return getNation(nationId).defaultConstituencies;
}

export function getStreetsForCity(city: string): string[] {
  return UK_CITY_STREETS[city] || ['High Street', 'Queen Street', 'King Street', 'Station Road', 'Victoria Avenue'];
}

export function formatUkPropertyLocation(address: string, city: string, nationId: NationId): string {
  const nationName = getNation(nationId).name;
  const cleanAddr = address.trim();
  const cleanCity = city.trim();
  if (cleanAddr && cleanCity) return `${cleanAddr}, ${cleanCity} · ${nationName}`;
  if (cleanCity) return `${cleanCity} · ${nationName}`;
  return nationName;
}

export function isRealEstateSector(sector?: string | null): boolean {
  return sector === 'real_estate';
}

export type UniversityDiscipline =
  | 'direito'
  | 'economia'
  | 'ciencias_politicas'
  | 'administracao'
  | 'financas'
  | 'comunicacao'
  | 'geral';

export const UNIVERSITY_DISCIPLINES: {
  id: UniversityDiscipline;
  label: string;
  unlocks: string;
}[] = [
  { id: 'direito', label: 'Direito', unlocks: 'Judiciário (Suprema Corte & Promotoria) e Tribunal de Contas' },
  { id: 'economia', label: 'Economia', unlocks: 'Banco Central (Comitê Monetário) e Tribunal de Contas' },
  { id: 'financas', label: 'Finanças Públicas & Contabilidade', unlocks: 'Banco Central (Comitê Monetário) e Tribunal de Contas' },
  { id: 'ciencias_politicas', label: 'Ciências Políticas & Governança', unlocks: 'Tribunal de Contas e Carreira Pública' },
  { id: 'administracao', label: 'Administração Pública & Gestão', unlocks: 'Tribunal de Contas e Gestão Executiva' },
  { id: 'comunicacao', label: 'Comunicação & Imprensa', unlocks: 'Carreira Jornalística e Imprensa' },
  { id: 'geral', label: 'Formação Geral', unlocks: 'Formação Acadêmica Geral' },
];

export function getUniversityDisciplineLabel(area?: string): string {
  return UNIVERSITY_DISCIPLINES.find((d) => d.id === area)?.label || 'Formação Geral';
}

export interface PublicUniversityUK {
  id: string;
  companyId: string;
  companyNumber: string;
  name: string;
  city: string;
  nation: NationId;
  prestige: string;
  defaultEnrollmentFeeGBP: number;
  defaultCourseFeeGBP: number;
}

export const PUBLIC_UNIVERSITIES_UK: PublicUniversityUK[] = [
  {
    id: 'oxford',
    companyId: 'univ_oxford',
    companyNumber: 'UNI-PUB-OXF',
    name: 'Universidade de Oxford',
    city: 'Oxford',
    nation: 'england',
    prestige: 'Política, Filosofia, Economia e Direito',
    defaultEnrollmentFeeGBP: 100,
    defaultCourseFeeGBP: 250,
  },
  {
    id: 'cambridge',
    companyId: 'univ_cambridge',
    companyNumber: 'UNI-PUB-CAM',
    name: 'Universidade de Cambridge',
    city: 'Cambridge',
    nation: 'england',
    prestige: 'Finanças Públicas, Economia & Administração',
    defaultEnrollmentFeeGBP: 100,
    defaultCourseFeeGBP: 300,
  },
  {
    id: 'lse',
    companyId: 'univ_lse',
    companyNumber: 'UNI-PUB-LSE',
    name: 'Escola de Economia de Londres',
    city: 'Londres',
    nation: 'england',
    prestige: 'Economia, Ciências Políticas & Imprensa',
    defaultEnrollmentFeeGBP: 80,
    defaultCourseFeeGBP: 200,
  },
  {
    id: 'edinburgh',
    companyId: 'univ_edinburgh',
    companyNumber: 'UNI-PUB-EDI',
    name: 'Universidade de Edimburgo',
    city: 'Edimburgo',
    nation: 'scotland',
    prestige: 'Direito Escocês, Ciências Políticas & Governança',
    defaultEnrollmentFeeGBP: 80,
    defaultCourseFeeGBP: 220,
  },
];

export const OXFORD_COURSES: {
  id: string;
  universityId: string;
  universityName: string;
  title: string;
  area: UniversityDiscipline;
  durationHours: number;
  durationLabel: string;
  costGBP: number;
  bonusPopularity: number;
}[] = [
  { id: 'ppe', universityId: 'oxford', universityName: 'Universidade de Oxford', title: 'Política, Filosofia e Economia', area: 'economia', durationHours: 24, durationLabel: '24 horas · Formação Superior', costGBP: 250, bonusPopularity: 25 },
  { id: 'law', universityId: 'oxford', universityName: 'Universidade de Oxford', title: 'Direito Constitucional Britânico', area: 'direito', durationHours: 48, durationLabel: '48 horas · Bacharelado em Direito', costGBP: 300, bonusPopularity: 25 },
  { id: 'finance', universityId: 'cambridge', universityName: 'Universidade de Cambridge', title: 'Finanças Públicas & Economia Monetária', area: 'financas', durationHours: 36, durationLabel: '36 horas · Pós-Graduação', costGBP: 350, bonusPopularity: 30 },
  { id: 'admin_cam', universityId: 'cambridge', universityName: 'Universidade de Cambridge', title: 'Administração Pública & Auditoria', area: 'administracao', durationHours: 24, durationLabel: '24 horas · Formação Superior', costGBP: 260, bonusPopularity: 20 },
  { id: 'journalism', universityId: 'lse', universityName: 'Escola de Economia de Londres', title: 'Comunicação Política & Imprensa Livre', area: 'comunicacao', durationHours: 24, durationLabel: '24 horas · Especialização', costGBP: 200, bonusPopularity: 15 },
  { id: 'devolution', universityId: 'edinburgh', universityName: 'Universidade de Edimburgo', title: 'Ciências Políticas & Governança Regional', area: 'ciencias_politicas', durationHours: 24, durationLabel: '24 horas · Mestrado Executivo', costGBP: 240, bonusPopularity: 20 },
];

export const BAR_EXAM_QUESTIONS = [
  {
    q: 'Qual instituição britânica concede a Sanção Real para que um projeto aprovado pelo Parlamento se torne lei?',
    options: ['A Câmara dos Comuns', 'A Coroa / Família Real', 'O Banco Central do Reino Unido'],
    answerIndex: 1,
  },
  {
    q: 'Onde fica a residência oficial e sede do Governo do Primeiro-Ministro do Reino Unido?',
    options: ['10 Downing Street (Londres)', 'Palácio de Edimburgo', 'Torre de Londres'],
    answerIndex: 0,
  },
  {
    q: 'Qual tribunal é a mais alta instância judicial do Reino Unido?',
    options: ['Comissão Eleitoral', 'Suprema Corte do Reino Unido', 'Câmara dos Comuns'],
    answerIndex: 1,
  },
];

export type SeasonalPreviewMode = 'auto' | 'christmas' | 'new_year';
export type UkSeasonMode = 'christmas' | 'new_year' | 'regular';

export const DEFAULT_LOADING_DURATION_MS = 25000;
export const NEW_YEAR_EVE_LOADING_DURATION_MS = 80000;

/**
 * Returns 25,000ms (25s) by default, expanding automatically to 80,000ms (full Big Ben NYE show)
 * only on December 31 (Europe/London game clock).
 */
export function getLoadingDurationMs(now = new Date()): number {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      month: 'numeric',
      day: 'numeric',
    });
    const parts = formatter.formatToParts(now);
    const month = Number(parts.find((p) => p.type === 'month')?.value || 1);
    const day = Number(parts.find((p) => p.type === 'day')?.value || 1);
    if (month === 12 && day === 31) {
      return NEW_YEAR_EVE_LOADING_DURATION_MS;
    }
  } catch {}
  return DEFAULT_LOADING_DURATION_MS;
}

export function getEffectiveSeasonMode(_previewMode: SeasonalPreviewMode = 'auto', _now = new Date()): UkSeasonMode {
  return 'new_year';
}

export function getUkSeasonMode(_christmasMode?: boolean, _now = new Date()): UkSeasonMode {
  return 'new_year';
}

/**
 * Returns true on Dec 31 (Europe/London game clock).
 */
export function isNewYearMinuteLoadingWindow(now = new Date()): boolean {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      month: 'numeric',
      day: 'numeric',
    });
    const parts = formatter.formatToParts(now);
    const month = Number(parts.find((p) => p.type === 'month')?.value || 1);
    const day = Number(parts.find((p) => p.type === 'day')?.value || 1);
    return month === 12 && day === 31;
  } catch {}
  return false;
}

export interface NewYearCountdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

export function getNewYearCountdown(now: Date = new Date(), targetYear = 2027): NewYearCountdown {
  // UK (Europe/London) is GMT (UTC+0) on Jan 1
  const targetUtcMs = Date.UTC(targetYear, 0, 1, 0, 0, 0);
  const diffMs = targetUtcMs - now.getTime();
  if (diffMs <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
  }
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, isPast: false };
}

export function formatSeasonalDateString(date: Date = new Date(), _previewMode: SeasonalPreviewMode = 'auto'): string {
  const baseDate = formatRealAccessDate(date);
  return `${baseDate} · Feliz 2027 · Reino Unido`;
}

export interface ChristmasGiftSpot {
  key: string;
  label: string;
  tabTarget: 'home' | 'powers' | 'elections' | 'comms' | 'more';
  subTarget?: string;
  rewardGBP: number;
}

export const CHRISTMAS_GIFTS_UK: ChristmasGiftSpot[] = [
  { key: 'buckingham', label: 'Portões de Buckingham', tabTarget: 'powers', subTarget: 'crown', rewardGBP: 350 },
  { key: 'downing10', label: 'Sede do Governo (Downing Street)', tabTarget: 'powers', subTarget: 'executive', rewardGBP: 250 },
  { key: 'westminster', label: 'Torre do Relógio (Comuns)', tabTarget: 'powers', subTarget: 'commons', rewardGBP: 300 },
  { key: 'supremecourt', label: 'Suprema Corte do Reino Unido', tabTarget: 'powers', subTarget: 'judiciary', rewardGBP: 200 },
  { key: 'urna_uk', label: 'Comissão Eleitoral', tabTarget: 'elections', rewardGBP: 250 },
  { key: 'gazette', label: 'Gazeta Oficial do Reino Unido', tabTarget: 'comms', subTarget: 'gazette', rewardGBP: 200 },
  { key: 'boe', label: 'Banco Central do Reino Unido', tabTarget: 'more', subTarget: 'bank', rewardGBP: 450 },
  { key: 'companies', label: 'Registro Comercial (Empresas)', tabTarget: 'more', subTarget: 'companies', rewardGBP: 250 },
];

export const NEW_YEAR_GIFTS_UK: ChristmasGiftSpot[] = [
  { key: 'london_eye', label: 'Noite de Ano Novo no Tâmisa (Londres)', tabTarget: 'elections', subTarget: 'map', rewardGBP: 400 },
  { key: 'big_ben_midnight', label: 'Badaladas da Meia-Noite no Parlamento', tabTarget: 'powers', subTarget: 'commons', rewardGBP: 350 },
  { key: 'buckingham_ny', label: 'Brinde Real em Buckingham', tabTarget: 'powers', subTarget: 'crown', rewardGBP: 350 },
  { key: 'downing10_ny', label: 'Mensagem de Ano Novo do Governo', tabTarget: 'powers', subTarget: 'executive', rewardGBP: 250 },
  { key: 'edinburgh_hogmanay', label: 'Festival de Ano Novo em Edimburgo', tabTarget: 'powers', subTarget: 'devolved', rewardGBP: 300 },
  { key: 'gazette_ny', label: 'Gazeta Oficial · Edição de Ano Novo', tabTarget: 'comms', subTarget: 'gazette', rewardGBP: 200 },
  { key: 'boe_ny', label: 'Banco Central & Tesouro Real', tabTarget: 'more', subTarget: 'bank', rewardGBP: 450 },
  { key: 'universities_ny', label: 'Bolsas de Ano Novo · Universidades', tabTarget: 'more', subTarget: 'education', rewardGBP: 250 },
];

export function getSeasonalGifts(_seasonMode: UkSeasonMode): ChristmasGiftSpot[] {
  return NEW_YEAR_GIFTS_UK;
}

export const OFFICIAL_JOURNAL_POWERS = [
  { id: 'royal_proclamation', label: 'Gazeta Oficial · Família Real', short: 'Família Real', badge: 'Coroa Real' },
  { id: 'downing_street', label: 'Gazeta Oficial · Governo & Secretarias', short: 'Governo & Secretarias', badge: 'Executivo da União' },
  { id: 'act_of_parliament', label: 'Gazeta Oficial · Parlamento (Westminster)', short: 'Parlamento', badge: 'Legislativo da União' },
  { id: 'regional_gazette', label: 'Gazeta Oficial · Parlamentos Regionais', short: 'Parlamentos Regionais', badge: 'Poder Regional' },
  { id: 'supreme_court', label: 'Gazeta Oficial · Suprema Corte', short: 'Suprema Corte', badge: 'Judiciário' },
  { id: 'bar_association', label: 'Gazeta Oficial · Ordem dos Advogados', short: 'Ordem dos Advogados', badge: 'Ordem dos Advogados' },
  { id: 'electoral_commission', label: 'Gazeta Oficial · Comissão Eleitoral', short: 'Comissão Eleitoral', badge: 'Comissão Eleitoral' },
] as const;

export function formatGBP(amount: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0,
  }).format(amount);
}

export const COMPANY_SECTORS = [
  { id: 'real_estate', label: 'Imobiliária & Incorporação', short: 'Imobiliária' },
  { id: 'bank', label: 'Banco Comercial', short: 'Banco Comercial' },
  { id: 'brokerage', label: 'Corretora de Valores & Investimentos', short: 'Corretora' },
  { id: 'law_firm', label: 'Escritório de Advocacia', short: 'Advocacia' },
  { id: 'polling', label: 'Instituto de Pesquisas Políticas', short: 'Pesquisas' },
  { id: 'media', label: 'Jornal & Imprensa Independente', short: 'Jornal' },
  { id: 'education', label: 'Universidade Privada', short: 'Universidade' },
] as const;

export function getSectorLabel(sector: string): string {
  const found = COMPANY_SECTORS.find((s) => s.id === sector);
  if (found) return found.label;
  if (sector === 'finance' || sector === 'brokerage') return 'Corretora de Valores & Investimentos';
  if (sector === 'tech') return 'Empresa Comercial';
  return 'Empresa';
}

export function londonTimeNow(): string {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Europe/London',
  }).format(now);
  const timeStr = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Europe/London',
  }).format(now);
  return `${dateStr} ${timeStr} Londres`;
}

export const DEFAULT_NOTARY_FEES = {
  surnameGBP: 40,
  birthCertGBP: 35,
  marriageGBP: 100,
  divorceGBP: 120,
  siblingGBP: 30,
  procuracaoGBP: 50,
  certidaoGBP: 40,
  contratoGBP: 60,
} as const;

export function parseFlexibleDecimal(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (raw == null) return NaN;
  const cleaned = String(raw)
    .trim()
    .replace(/\s+/g, '')
    .replace(/£|%/g, '');
  if (!cleaned) return NaN;
  const normalized =
    cleaned.includes(',') && cleaned.includes('.')
      ? cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '')
      : cleaned.replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

export function getNotaryFees(raw?: Partial<Record<keyof typeof DEFAULT_NOTARY_FEES, number>> | null) {
  const cleanFee = (v: unknown, fallback: number) => {
    const n = parseFlexibleDecimal(v as number | string | null | undefined);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : fallback;
  };
  return {
    surnameGBP: cleanFee(raw?.surnameGBP, DEFAULT_NOTARY_FEES.surnameGBP),
    birthCertGBP: cleanFee(raw?.birthCertGBP, DEFAULT_NOTARY_FEES.birthCertGBP),
    marriageGBP: cleanFee(raw?.marriageGBP, DEFAULT_NOTARY_FEES.marriageGBP),
    divorceGBP: cleanFee(raw?.divorceGBP, DEFAULT_NOTARY_FEES.divorceGBP),
    siblingGBP: cleanFee(raw?.siblingGBP, DEFAULT_NOTARY_FEES.siblingGBP),
    procuracaoGBP: cleanFee(raw?.procuracaoGBP, DEFAULT_NOTARY_FEES.procuracaoGBP),
    certidaoGBP: cleanFee(raw?.certidaoGBP, DEFAULT_NOTARY_FEES.certidaoGBP),
    contratoGBP: cleanFee(raw?.contratoGBP, DEFAULT_NOTARY_FEES.contratoGBP),
  };
}

export const DEFAULT_TAX_RATES = {
  incomeTaxPct: 20,
  corporateTaxPct: 19,
  vatPct: 20,
  nationalInsurancePct: 8,
  propertyTaxGBP: 50,
  incorporationFeeGBP: 150,
} as const;

export function getTaxRates(raw?: Partial<Record<keyof typeof DEFAULT_TAX_RATES, number>> | null) {
  const cleanPct = (v: unknown, fallback: number) => {
    const n = parseFlexibleDecimal(v as number | string | null | undefined);
    return Number.isFinite(n) ? Math.min(60, Math.max(0, Math.round(n * 100) / 100)) : fallback;
  };
  const cleanGBP = (v: unknown, fallback: number) => {
    const n = parseFlexibleDecimal(v as number | string | null | undefined);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : fallback;
  };
  return {
    incomeTaxPct: cleanPct(raw?.incomeTaxPct, DEFAULT_TAX_RATES.incomeTaxPct),
    corporateTaxPct: cleanPct(raw?.corporateTaxPct, DEFAULT_TAX_RATES.corporateTaxPct),
    vatPct: cleanPct(raw?.vatPct, DEFAULT_TAX_RATES.vatPct),
    nationalInsurancePct: cleanPct(raw?.nationalInsurancePct, DEFAULT_TAX_RATES.nationalInsurancePct),
    propertyTaxGBP: cleanGBP(raw?.propertyTaxGBP, DEFAULT_TAX_RATES.propertyTaxGBP),
    incorporationFeeGBP: cleanGBP(raw?.incorporationFeeGBP, DEFAULT_TAX_RATES.incorporationFeeGBP),
  };
}

export function randomId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}
