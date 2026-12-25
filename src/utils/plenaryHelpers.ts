import type {
  Bill,
  Citizen,
  CourtCase,
  Election,
  PlenaryActiveVote,
  PlenaryDeliberationRecord,
  PlenaryInstitutionId,
  PlenaryMember,
  PlenaryVoteChoice,
  SessionMinutes,
  WorldState,
} from '../types/game';
import type { DevolvedNationId } from '../data/ukData';

export interface PlenaryInstitutionMeta {
  id: PlenaryInstitutionId;
  label: string;
  shortLabel: string;
  category: 'legislative_union' | 'legislative_regional' | 'judiciary';
  mode: 'legislative' | 'judicial';
}

export const PLENARY_INSTITUTIONS: PlenaryInstitutionMeta[] = [
  {
    id: 'commons',
    label: 'Câmara dos Comuns',
    shortLabel: 'Comuns',
    category: 'legislative_union',
    mode: 'legislative',
  },
  {
    id: 'lords',
    label: 'Casa dos Lordes',
    shortLabel: 'Lordes',
    category: 'legislative_union',
    mode: 'legislative',
  },
  {
    id: 'scotland',
    label: 'Parlamento da Escócia',
    shortLabel: 'Escócia',
    category: 'legislative_regional',
    mode: 'legislative',
  },
  {
    id: 'wales',
    label: 'Parlamento do País de Gales (Senedd)',
    shortLabel: 'Gales',
    category: 'legislative_regional',
    mode: 'legislative',
  },
  {
    id: 'northern_ireland',
    label: 'Assembleia da Irlanda do Norte (Stormont)',
    shortLabel: 'Irlanda do Norte',
    category: 'legislative_regional',
    mode: 'legislative',
  },
  {
    id: 'supreme_court',
    label: 'Suprema Corte do Reino Unido',
    shortLabel: 'Suprema Corte',
    category: 'judiciary',
    mode: 'judicial',
  },
  {
    id: 'electoral_commission',
    label: 'Comissão Eleitoral do Reino Unido',
    shortLabel: 'Comissão Eleitoral',
    category: 'judiciary',
    mode: 'judicial',
  },
];

export function getPlenaryInstitutionMeta(id: PlenaryInstitutionId): PlenaryInstitutionMeta {
  return (
    PLENARY_INSTITUTIONS.find((item) => item.id === id) || PLENARY_INSTITUTIONS[0]
  );
}

export function isJudicialPlenary(id: PlenaryInstitutionId): boolean {
  return id === 'supreme_court' || id === 'electoral_commission';
}

export function getPlenaryInstitutionLabel(id: PlenaryInstitutionId): string {
  return getPlenaryInstitutionMeta(id).label;
}

export function resolveMinutesInstitutionId(m: SessionMinutes): PlenaryInstitutionId | null {
  if (m.institutionId) return m.institutionId;
  switch (m.house) {
    case 'commons':
      return 'commons';
    case 'lords':
      return 'lords';
    case 'scotland':
      return 'scotland';
    case 'wales':
      return 'wales';
    case 'northern_ireland':
      return 'northern_ireland';
    default:
      return null;
  }
}

export function computeMinQuorum(totalActiveMembers: number): number {
  if (totalActiveMembers <= 0) return 1;
  return Math.floor(totalActiveMembers / 2) + 1;
}

export function formatLondonDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'Europe/London',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString('pt-BR');
  }
}

export function formatLondonTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'Europe/London',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
}

export function getActiveInstitutionMembers(
  institutionId: PlenaryInstitutionId,
  world: WorldState,
  citizens: Citizen[]
): PlenaryMember[] {
  const map = new Map<string, PlenaryMember>();
  const findCit = (uid: string) => citizens.find((c) => c.userId === uid);

  const upsert = (userId: string | null | undefined, fallbackName: string | null | undefined, role: string, party?: string) => {
    if (!userId) return;
    const cit = findCit(userId);
    const existing = map.get(userId);
    if (existing) {
      // Keep higher-priority leadership role if already added later
      if (role.includes('Presidente') || role.includes('Lorde Presidente')) {
        map.set(userId, { ...existing, role });
      }
      return;
    }
    map.set(userId, {
      userId,
      name: cit?.politicalName || fallbackName || 'Membro',
      role,
      party: cit?.party || party,
    });
  };

  if (institutionId === 'commons') {
    for (const s of world.commonsSeats || []) {
      upsert(s.userId, s.nome, 'Deputado', s.party);
    }
    upsert(world.speakerCommonsUserId, world.speakerCommonsName, 'Presidente da Casa Baixa');
    upsert(world.viceSpeakerCommonsUserId, world.viceSpeakerCommonsName, 'Vice-Presidente da Casa Baixa');
  } else if (institutionId === 'lords') {
    for (const s of world.lordsSeats || []) {
      upsert(s.userId, s.nome, 'Lorde', s.party);
    }
    upsert(world.lordSpeakerUserId, world.lordSpeakerName, 'Lorde Presidente');
    upsert(world.viceLordSpeakerUserId, world.viceLordSpeakerName, 'Vice-Lorde Presidente');
  } else if (
    institutionId === 'scotland' ||
    institutionId === 'wales' ||
    institutionId === 'northern_ireland'
  ) {
    const devId = institutionId as DevolvedNationId;
    for (const s of world.devolvedSeats?.[devId] || []) {
      upsert(s.userId, s.nome, 'Parlamentar Regional', s.party);
    }
    const natState = world.nations?.[devId];
    upsert(natState?.presidingOfficerId, natState?.presidingOfficerName, 'Presidente da Casa');
    upsert(natState?.vicePresidingOfficerId, natState?.vicePresidingOfficerName, 'Vice-Presidente da Casa');
  } else if (institutionId === 'supreme_court') {
    for (const s of world.supremeCourt || []) {
      upsert(s.userId, s.nome, 'Juiz da Suprema Corte', s.party);
    }
    upsert(world.supremeCourtPresidentId, world.supremeCourtPresidentName, 'Presidente da Suprema Corte');
    upsert(world.supremeCourtVicePresidentId, world.supremeCourtVicePresidentName, 'Vice-Presidente da Suprema Corte');
  } else if (institutionId === 'electoral_commission') {
    for (const s of world.electoralCommission || []) {
      upsert(s.userId, s.nome, 'Conselheiro Eleitoral', s.party);
    }
    upsert(world.electoralCommissionPresidentId, world.electoralCommissionPresidentName, 'Presidente da Comissão Eleitoral');
    upsert(world.electoralCommissionVicePresidentId, world.electoralCommissionVicePresidentName, 'Vice-Presidente da Comissão Eleitoral');
  }

  return Array.from(map.values());
}

export function getEligibleBillsForHouse(
  institutionId: PlenaryInstitutionId,
  bills: Bill[]
): Bill[] {
  if (isJudicialPlenary(institutionId)) return [];
  if (institutionId === 'commons') {
    return bills.filter(
      (b) => b.status === 'commons_debate' && (b.nationScope === 'uk' || b.nationScope === 'england')
    );
  }
  if (institutionId === 'lords') {
    return bills.filter(
      (b) => b.status === 'lords_review' && (b.nationScope === 'uk' || b.nationScope === 'england')
    );
  }
  return bills.filter(
    (b) => b.status === 'commons_debate' && b.nationScope === institutionId
  );
}

export interface EligibleJudicialAgendaItem {
  key: string;
  itemType: 'court_case' | 'election_candidate';
  itemId: string;
  electionId?: string;
  candidateUserId?: string;
  itemNumber: string;
  title: string;
  summary: string;
  categoryLabel: string;
}

const COURT_CASE_TYPE_LABELS: Record<CourtCase['type'], string> = {
  judicial_review: 'Revisão Judicial / Constitucional',
  criminal_cps: 'Ação Penal (Promotoria)',
  police_inquiry: 'Inquérito Policial',
  electoral_dispute: 'Impugnação / Litígio Eleitoral',
  crown_petition: 'Petição à Coroa',
  habeas_corpus: 'Habeas Corpus',
};

export function getEligibleJudicialItems(
  institutionId: PlenaryInstitutionId,
  courtCases: CourtCase[],
  elections: Election[]
): EligibleJudicialAgendaItem[] {
  if (!isJudicialPlenary(institutionId)) return [];
  const items: EligibleJudicialAgendaItem[] = [];

  if (institutionId === 'supreme_court') {
    for (const c of courtCases) {
      if (c.status === 'ruled') continue;
      items.push({
        key: `case_${c.id}`,
        itemType: 'court_case',
        itemId: c.id,
        itemNumber: c.number,
        title: c.title,
        summary: `${c.plaintiffName} × ${c.defendantName} — ${c.summary}`,
        categoryLabel: COURT_CASE_TYPE_LABELS[c.type] || 'Processo Judicial',
      });
    }
  } else if (institutionId === 'electoral_commission') {
    for (const c of courtCases) {
      if (c.status === 'ruled' || c.type !== 'electoral_dispute') continue;
      items.push({
        key: `case_${c.id}`,
        itemType: 'court_case',
        itemId: c.id,
        itemNumber: c.number,
        title: c.title,
        summary: `${c.plaintiffName} × ${c.defendantName} — ${c.summary}`,
        categoryLabel: 'Impugnação / Litígio Eleitoral',
      });
    }
    for (const el of elections) {
      for (const cand of el.candidates || []) {
        if (cand.status !== 'pending' && cand.status !== undefined) continue;
        items.push({
          key: `cand_${el.id}_${cand.userId}`,
          itemType: 'election_candidate',
          itemId: `${el.id}:${cand.userId}`,
          electionId: el.id,
          candidateUserId: cand.userId,
          itemNumber: 'REGISTRO',
          title: `Registro de Candidatura: ${cand.politicalName} (${cand.party})`,
          summary: `${el.title} · Círculo: ${cand.constituency}`,
          categoryLabel: 'Registro Eleitoral',
        });
      }
    }
  }

  return items;
}

export function formatVoteChoiceLabel(
  choice: PlenaryVoteChoice,
  mode: 'legislative' | 'judicial'
): string {
  if (mode === 'legislative') {
    if (choice === 'yes' || choice === 'grant') return 'Sim (Aprovar)';
    if (choice === 'no' || choice === 'deny') return 'Não (Rejeitar)';
    return 'Abster-se';
  }
  if (choice === 'grant' || choice === 'yes') return 'Deferir / Procedente';
  if (choice === 'deny' || choice === 'no') return 'Indeferir / Improcedente';
  return 'Abster-se / Impedido';
}

export function computeDeliberationOutcome(
  activeVote: PlenaryActiveVote
): Omit<PlenaryDeliberationRecord, 'id' | 'itemType' | 'itemId' | 'itemNumber' | 'title' | 'mode' | 'nominalVotes' | 'closedAt'> {
  let yesOrGrantCount = 0;
  let noOrDenyCount = 0;
  let abstainCount = 0;

  for (const v of activeVote.votes) {
    if (v.choice === 'yes' || v.choice === 'grant') yesOrGrantCount += 1;
    else if (v.choice === 'no' || v.choice === 'deny') noOrDenyCount += 1;
    else abstainCount += 1;
  }

  if (activeVote.mode === 'legislative') {
    const approved = yesOrGrantCount > noOrDenyCount;
    const resultLabel =
      yesOrGrantCount === noOrDenyCount && yesOrGrantCount === 0
        ? 'Sem votos válidos — Rejeitado'
        : approved
        ? 'Aprovado'
        : 'Rejeitado';
    return { yesOrGrantCount, noOrDenyCount, abstainCount, resultLabel, approved };
  }

  const approved = yesOrGrantCount > noOrDenyCount;
  const resultLabel =
    yesOrGrantCount === noOrDenyCount
      ? 'Empate — Mantido para Nova Deliberação'
      : approved
      ? 'Deferido / Procedente'
      : 'Indeferido / Improcedente';
  return { yesOrGrantCount, noOrDenyCount, abstainCount, resultLabel, approved };
}
