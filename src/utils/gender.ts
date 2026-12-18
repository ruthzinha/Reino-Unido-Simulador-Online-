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
