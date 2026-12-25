export type GenderType = 'masculino' | 'feminino' | 'nao_binario';

export const GENDER_OPTIONS: { value: GenderType; label: string; short: string }[] = [
  { value: 'masculino', label: 'Masculino', short: 'Masculino' },
  { value: 'feminino', label: 'Feminino', short: 'Feminino' },
  { value: 'nao_binario', label: 'Não-Binário / Neutro', short: 'Não-Binário' },
];

export function normalizeGender(raw?: string | null): GenderType {
  if (raw === 'feminino' || raw === 'masculino' || raw === 'nao_binario') return raw;
  return 'masculino';
}

export function getGenderLabel(gender?: string | null): string {
  const g = normalizeGender(gender);
  return GENDER_OPTIONS.find((o) => o.value === g)?.label || 'Masculino';
}

export function inflectGender(
  gender: GenderType | string | undefined | null,
  masculino: string,
  feminino: string,
  naoBinario?: string
): string {
  const g = normalizeGender(gender);
  if (g === 'feminino') return feminino;
  if (g === 'nao_binario') return naoBinario || `${masculino}(a)`;
  return masculino;
}

export function getGenderedMaritalStatus(
  status?: 'solteiro' | 'casado' | 'divorciado',
  gender?: string | null,
  spouseName?: string | null
): string {
  if (status === 'casado') {
    const base = inflectGender(gender, 'Casado', 'Casada', 'Casade');
    return spouseName ? `${base} com ${spouseName}` : base;
  }
  if (status === 'divorciado') {
    return inflectGender(gender, 'Divorciado', 'Divorciada', 'Divorciade');
  }
  return inflectGender(gender, 'Solteiro', 'Solteira', 'Solteire');
}

export function getGenderedFamilyRole(
  relation: 'filho' | 'pai_mae' | 'irmao',
  targetGender?: string | null
): string {
  if (relation === 'filho') {
    return inflectGender(targetGender, 'Filho', 'Filha', 'Filhe');
  }
  if (relation === 'irmao') {
    return inflectGender(targetGender, 'Irmão', 'Irmã', 'Irmã(o)');
  }
  return inflectGender(targetGender, 'Pai', 'Mãe', 'Responsável');
}

interface ResolvableFamilyLink {
  relation: 'filho' | 'pai_mae' | 'irmao';
  targetUserId: string;
  targetName: string;
  targetGender?: string;
}

interface ResolvableCitizen {
  userId: string;
  politicalName: string;
  gender?: string | null;
}

interface ResolvableFictionalPerson {
  id: string;
  name: string;
  gender?: string | null;
}

interface ResolvableNotaryDoc {
  type: string;
  birthDetails?: {
    childUserId?: string;
    childGender?: string;
    parents?: Array<{
      userId?: string;
      name?: string;
      gender?: string;
      roleLabel?: string;
    }>;
  };
}

function normName(s?: string | null): string {
  return (s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function resolveFamilyRoleLabel(
  link: ResolvableFamilyLink,
  ownerCitizen?: { userId: string } | null,
  citizens: ResolvableCitizen[] = [],
  fictionalPeople: ResolvableFictionalPerson[] = [],
  notaryDocs: ResolvableNotaryDoc[] = []
): string {
  let resolvedGender: string | null | undefined = undefined;

  const targetCit = citizens.find((c) => c.userId === link.targetUserId);
  if (targetCit?.gender) {
    resolvedGender = targetCit.gender;
  }

  if (!resolvedGender) {
    const fic = fictionalPeople.find(
      (f) => f.id === link.targetUserId || (link.targetName && normName(f.name) === normName(link.targetName))
    );
    if (fic?.gender) {
      resolvedGender = fic.gender;
    }
  }

  if (!resolvedGender && notaryDocs.length > 0) {
    const targetNameNorm = normName(link.targetName);
    const relevantBirthDocs = notaryDocs.filter(
      (d) =>
        d.type === 'nascimento' &&
        d.birthDetails &&
        (!ownerCitizen ||
          d.birthDetails.childUserId === ownerCitizen.userId ||
          (d.birthDetails.parents || []).some((p) => p.userId === ownerCitizen.userId))
    );
    for (const doc of relevantBirthDocs) {
      const bd = doc.birthDetails;
      if (!bd) continue;
      if (link.relation === 'pai_mae') {
        const matchedParent = (bd.parents || []).find(
          (p) =>
            (p.userId && p.userId === link.targetUserId) ||
            (targetNameNorm && p.name && normName(p.name) === targetNameNorm) ||
            (targetNameNorm && p.name && normName(p.name).startsWith(targetNameNorm))
        );
        if (matchedParent) {
          if (matchedParent.gender === 'feminino' || /mãe|mae/i.test(matchedParent.roleLabel || '')) {
            resolvedGender = 'feminino';
            break;
          }
          if (matchedParent.gender === 'masculino' || /\bpai\b/i.test(matchedParent.roleLabel || '')) {
            resolvedGender = 'masculino';
            break;
          }
          if (matchedParent.gender) {
            resolvedGender = matchedParent.gender;
            break;
          }
        }
      } else if (link.relation === 'filho' && bd.childUserId === link.targetUserId && bd.childGender) {
        resolvedGender = bd.childGender;
        break;
      }
    }
  }

  if (!resolvedGender && link.targetGender) {
    resolvedGender = link.targetGender;
  }

  return getGenderedFamilyRole(link.relation, resolvedGender);
}

export function getGenderedCitizenNoun(gender?: string | null): string {
  return inflectGender(gender, 'Cidadão', 'Cidadã', 'Cidadã(o)');
}

export function getGenderedPM(gender?: string | null): string {
  return inflectGender(gender, 'Primeiro-Ministro', 'Primeira-Ministra', 'Chefe de Governo');
}

export function getGenderedDeputyPM(gender?: string | null): string {
  return inflectGender(gender, 'Vice-Primeiro-Ministro', 'Vice-Primeira-Ministra', 'Vice-Chefe de Governo');
}

export function getGenderedSecretary(ministryDepartment: string, gender?: string | null): string {
  const prefix = inflectGender(
    gender,
    'Secretário de Estado',
    'Secretária de Estado',
    'Secretárie de Estado'
  );
  return `${prefix} da ${ministryDepartment.replace(/^Secretaria (de |da |do )?/i, '')}`;
}

export function getGenderedMinistryTitle(ministryId: string, gender?: string | null): string {
  const sec = inflectGender(gender, 'Secretário de Estado', 'Secretária de Estado', 'Secretárie de Estado');
  const minFin = inflectGender(
    gender,
    'Ministro das Finanças (Chanceler do Erário)',
    'Ministra das Finanças (Chanceler do Erário)',
    'Ministre das Finanças (Chanceler do Erário)'
  );
  switch (ministryId) {
    case 'treasury':
      return minFin;
    case 'home':
      return `${sec} do Interior & Segurança`;
    case 'justice':
      return `${sec} da Justiça (Lorde Chanceler)`;
    case 'education':
      return `${sec} da Educação`;
    case 'trade':
      return `${sec} de Negócios, Comércio & Habitação`;
    default:
      return `${sec} de Estado`;
  }
}

export function getGenderedOfficeString(rawTitle: string, gender?: string | null): string {
  const g = normalizeGender(gender);
  if (!rawTitle) return rawTitle;

  return rawTitle
    .replace(/Primeiro-Ministro\(a\)|Primeiro-Ministro/g, getGenderedPM(g))
    .replace(/Vice-Primeiro-Ministro\(a\)|Vice-Primeiro-Ministro/g, getGenderedDeputyPM(g))
    .replace(/Secretário\(a\) de Estado|Secretário de Estado/g, inflectGender(g, 'Secretário de Estado', 'Secretária de Estado', 'Secretárie de Estado'))
    .replace(/Juiz\(a\)/g, inflectGender(g, 'Juiz', 'Juíza', 'Juíze'))
    .replace(/Deputado\(a\)/g, inflectGender(g, 'Deputado', 'Deputada', 'Deputade'))
    .replace(/Promotor\(a\)/g, inflectGender(g, 'Promotor', 'Promotora', 'Promotore'))
    .replace(/Comissário\(a\)/g, inflectGender(g, 'Comissário', 'Comissária', 'Comissárie'))
    .replace(/Auditor\(a\)/g, inflectGender(g, 'Auditor', 'Auditora', 'Auditore'))
    .replace(/Conselheiro\(a\)/g, inflectGender(g, 'Conselheiro', 'Conselheira', 'Conselheire'))
    .replace(/Presidente do Banco Central/g, inflectGender(g, 'Governador do Banco da Inglaterra', 'Governadora do Banco da Inglaterra', 'Governador(a) do Banco da Inglaterra'))
    .replace(/Vice-Presidente do Banco Central/g, inflectGender(g, 'Vice-Governador do Banco da Inglaterra', 'Vice-Governadora do Banco da Inglaterra', 'Vice-Governador(a) do Banco da Inglaterra'))
    .replace(/Ministro da Suprema Corte|Ministra da Suprema Corte/g, inflectGender(g, 'Juiz da Suprema Corte', 'Juíza da Suprema Corte', 'Juiz(a) da Suprema Corte'))
    .replace(/Presidente do Tribunal de Contas Nacional/g, inflectGender(g, 'Controlador e Auditor-Geral', 'Controladora e Auditora-Geral', 'Controlador(a) e Auditor-Geral'))
    .replace(/Vice-Presidente do Tribunal de Contas Nacional/g, inflectGender(g, 'Vice-Controlador e Auditor-Geral', 'Vice-Controladora e Auditora-Geral', 'Vice-Controlador(a) e Auditor-Geral'))
    .replace(/Detento\(a\)/g, inflectGender(g, 'Detento', 'Detenta', 'Detente'))
    .replace(/Cidadão\(ã\) Eleitor\(a\)|Cidadão Eleitor/g, `${getGenderedCitizenNoun(g)} ${inflectGender(g, 'Eleitor', 'Eleitora', 'Eleitore')}`)
    .replace(/Filho\(a\) da Coroa/g, `${inflectGender(g, 'Filho', 'Filha', 'Filhe')} da Coroa`)
    .replace(/Príncipe \/ Princesa Real/g, inflectGender(g, 'Príncipe Real', 'Princesa Real', 'Alteza Real'))
    .replace(/Lady \/ Lorde da Casa Real/g, inflectGender(g, 'Lorde da Casa Real', 'Lady da Casa Real', 'Lady / Lorde da Casa Real'))
    .replace(/Par do Reino \(Barão\/Baronesa\)/g, inflectGender(g, 'Par do Reino (Barão)', 'Par do Reino (Baronesa)', 'Par do Reino'))
    .replace(/Barão \/ Baronesa|Barão\/Baronesa/g, inflectGender(g, 'Barão', 'Baronesa', 'Par do Reino'))
    .replace(/Visconde \/ Viscondessa|Visconde\/Viscondessa/g, inflectGender(g, 'Visconde', 'Viscondessa', 'Visconde(ssa)'))
    .replace(/Conde \/ Condessa|Conde\/Condessa/g, inflectGender(g, 'Conde', 'Condessa', 'Conde(ssa)'))
    .replace(/Marquês \/ Marquesa|Marquês\/Marquesa/g, inflectGender(g, 'Marquês', 'Marquesa', 'Marquês(a)'))
    .replace(/Duque \/ Duquesa|Duque\/Duquesa/g, inflectGender(g, 'Duque', 'Duquesa', 'Duque(sa)'))
    .replace(/Cavaleiro\/Dama \(Sir\/Dame\)/g, inflectGender(g, 'Cavaleiro (Sir)', 'Dama (Dame)', 'Cavaleiro / Dama'))
    .replace(/Cavaleiro \/ Dama/g, inflectGender(g, 'Cavaleiro', 'Dama', 'Cavaleiro / Dama'));
}

export function formatUkIdNumber(userId: string, createdAt?: number): string {
  const year = createdAt ? new Date(createdAt).getFullYear() : 2026;
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  const code = String(hash % 1_000_000).padStart(6, '0');
  return `RU-${year}-${code}`;
}

export function getGenderShortCode(gender?: string | null): 'M' | 'F' | 'X' {
  const g = normalizeGender(gender);
  if (g === 'feminino') return 'F';
  if (g === 'nao_binario') return 'X';
  return 'M';
}

function matchCase(source: string, target: string): string {
  if (!source) return target;
  if (source === source.toUpperCase() && source !== source.toLowerCase()) {
    return target.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target;
}

/**
 * Atualiza dinamicamente termos de gênero em textos de documentos/certidões
 * para refletir sempre o gênero atual do perfil do cidadão titular.
 */
export function applyGenderInflectionToDocumentText(
  text: string,
  gender?: string | null
): string {
  if (!text) return text;
  const g = normalizeGender(gender);

  const pairs: Array<[RegExp, string, string, string]> = [
    [/\bcidad[aã]o\s+brit[aâ]nico\b|\bcidad[aã]\s+brit[aâ]nica\b|\bcidad[aã]e\s+brit[aâ]nique\b/gi, 'cidadão britânico', 'cidadã britânica', 'cidadãe britânique'],
    [/\bcidad[aã]o\(ã\)|\bcidad[aã]o\b|\bcidad[aã]\b/gi, 'cidadão', 'cidadã', 'cidadã(o)'],
    [/\bfilho\(a\)|\bfilho\b|\bfilha\b/gi, 'filho', 'filha', 'filhe'],
    [/\bnascido\(a\)|\bnascido\b|\bnascida\b/gi, 'nascido', 'nascida', 'nascide'],
    [/\bregistrado\(a\)|\bregistrado\b|\bregistrada\b/gi, 'registrado', 'registrada', 'registrade'],
    [/\bhabilitado\(a\)|\bhabilitado\b|\bhabilitada\b/gi, 'habilitado', 'habilitada', 'habilitade'],
    [/\bportador\(a\)|\bportador\b|\bportadora\b/gi, 'portador', 'portadora', 'portadore'],
    [/\badvogado\(a\)|\badvogado\b|\badvogada\b/gi, 'advogado', 'advogada', 'advogade'],
    [/\bgraduando\(a\)|\bgraduando\b|\bgraduanda\b/gi, 'graduando', 'graduanda', 'graduande'],
    [/\bdiplomado\(a\)|\bdiplomado\b|\bdiplomada\b/gi, 'diplomado', 'diplomada', 'diplomade'],
    [/\bcasado\(a\)|\bcasado\b|\bcasada\b/gi, 'casado', 'casada', 'casade'],
    [/\bdivorciado\(a\)|\bdivorciado\b|\bdivorciada\b/gi, 'divorciado', 'divorciada', 'divorciade'],
    [/\birm[aã]o\(ã\)|\birm[aã]o\b|\birm[aã]\b/gi, 'irmão', 'irmã', 'irmã(o)'],
  ];

  let result = text;
  for (const [regex, masc, fem, nb] of pairs) {
    const replacement = g === 'feminino' ? fem : g === 'nao_binario' ? nb : masc;
    result = result.replace(regex, (m) => matchCase(m, replacement));
  }
  return result;
}

