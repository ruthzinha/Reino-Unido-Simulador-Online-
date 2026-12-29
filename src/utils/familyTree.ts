import {
  UK_MINISTRIES,
  REGIONAL_MINISTRIES,
  REGIONAL_PARLIAMENT_IDS,
  getNation,
  hasValidNobilityTitle,
  isMonarchCitizen,
  type DevolvedNationId,
} from '../data/ukData';
import type {
  Citizen,
  Election,
  ElectionContestedHouseId,
  FictionalPerson,
  NotaryDocument,
  WorldState,
} from '../types/game';
import type { GenderType } from './gender';
import { getGenderedMinistryTitle, getGenderedPM, inflectGender } from './gender';
import { resolveOfficialPortraitUrl } from './royalPortraitOverrides';

export interface TrajectoryItem {
  label: string;
  category: 'executivo' | 'legislativo' | 'partidario' | 'institucional';
  count: number;
  isActive: boolean;
}

const HOUSE_LABEL_BY_ID: Record<ElectionContestedHouseId, (g?: GenderType) => string> = {
  commons: (g) =>
    inflectGender(g, 'Deputado da Câmara dos Comuns', 'Deputada da Câmara dos Comuns', 'Membro da Câmara dos Comuns'),
  lords: (g) =>
    inflectGender(g, 'Lorde (Casa dos Lordes)', 'Lady (Casa dos Lordes)', 'Par da Casa dos Lordes'),
  england: () => 'Membro da Assembleia da Inglaterra',
  scotland: () => 'Membro do Parlamento da Escócia',
  wales: () => 'Membro do Parlamento de Gales',
  northern_ireland: () => 'Membro da Assembleia da Irlanda do Norte',
};

function normKey(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function buildCleanFullName(baseName: string, surname?: string): string {
  const cleanBase = (baseName || '').trim().replace(/\s+/g, ' ');
  const cleanSurname = (surname || '').trim().replace(/\s+/g, ' ');
  if (!cleanBase) return cleanSurname;
  if (!cleanSurname) return cleanBase;
  const baseNorm = normKey(cleanBase);
  const surnameNorm = normKey(cleanSurname);
  if (baseNorm.includes(surnameNorm)) return cleanBase;
  const baseTokens = baseNorm.split(' ');
  const surnameTokens = cleanSurname.split(' ').filter((tok) => {
    const tn = normKey(tok);
    return tn && !baseTokens.includes(tn);
  });
  if (surnameTokens.length === 0) return cleanBase;
  return `${cleanBase} ${surnameTokens.join(' ')}`.trim();
}

function isGenericPlaceholderName(name: string): boolean {
  const n = normKey(name);
  if (!n) return true;
  return (
    n === 'perfil ficticio' ||
    n === 'ficticio' ||
    n === 'desconhecido' ||
    n === 'nao informado' ||
    n.startsWith('pai de ') ||
    n.startsWith('mae de ') ||
    n.startsWith('genitor de ')
  );
}

export function buildCitizenTrajectory(
  citizen: Citizen,
  world: WorldState,
  elections: Election[] = []
): TrajectoryItem[] {
  const g = citizen.gender;
  const uid = citizen.userId;
  const map = new Map<string, TrajectoryItem>();

  const register = (
    label: string,
    category: TrajectoryItem['category'],
    isActive: boolean,
    addCount = 1
  ) => {
    const clean = label.trim();
    if (!clean) return;
    const key = normKey(clean);
    const prev = map.get(key);
    if (prev) {
      prev.count += addCount;
      if (isActive) prev.isActive = true;
    } else {
      map.set(key, { label: clean, category, count: addCount, isActive });
    }
  };

  const activeHouses = new Set<ElectionContestedHouseId>();

  if (world.pmUserId === uid) register(getGenderedPM(g), 'executivo', true);
  if (world.deputyPmUserId === uid) {
    register(
      inflectGender(g, 'Vice-Primeiro-Ministro', 'Vice-Primeira-Ministra', 'Vice-Primeiro-Ministro'),
      'executivo',
      true
    );
  }
  if (world.cabinet) {
    for (const m of UK_MINISTRIES) {
      if (world.cabinet[m.id]?.userId === uid) {
        register(getGenderedMinistryTitle(m.id, g), 'executivo', true);
      }
    }
  }

  if (world.speakerCommonsUserId === uid) {
    register(
      inflectGender(g, 'Presidente da Câmara dos Comuns', 'Presidenta da Câmara dos Comuns', 'Presidente da Câmara dos Comuns'),
      'legislativo',
      true
    );
  }
  if (world.lordSpeakerUserId === uid) {
    register(
      inflectGender(g, 'Presidente da Casa dos Lordes', 'Presidenta da Casa dos Lordes', 'Presidente da Casa dos Lordes'),
      'legislativo',
      true
    );
  }
  if ((world.commonsSeats || []).some((s) => s.userId === uid)) {
    activeHouses.add('commons');
    register(HOUSE_LABEL_BY_ID.commons(g), 'legislativo', true);
  }
  if ((world.lordsSeats || []).some((s) => s.userId === uid)) {
    activeHouses.add('lords');
    register(HOUSE_LABEL_BY_ID.lords(g), 'legislativo', true);
  }

  for (const natId of REGIONAL_PARLIAMENT_IDS as DevolvedNationId[]) {
    const nat = world.nations?.[natId];
    const natName = getNation(natId).name;
    if (nat?.firstMinisterId === uid) {
      register(`${getGenderedPM(g)} Regional de ${natName}`, 'executivo', true);
    }
    if (nat?.deputyFirstMinisterId === uid) {
      register(
        `${inflectGender(g, 'Vice-Primeiro-Ministro', 'Vice-Primeira-Ministra', 'Vice-Primeiro-Ministro')} Regional de ${natName}`,
        'executivo',
        true
      );
    }
    if (nat?.presidingOfficerId === uid) {
      register(`Presidente · ${getNation(natId).assemblyName}`, 'legislativo', true);
    }
    if (nat?.vicePresidingOfficerId === uid) {
      register(`Vice-Presidente · ${getNation(natId).assemblyName}`, 'legislativo', true);
    }
    if (nat?.cabinet) {
      for (const rm of REGIONAL_MINISTRIES) {
        if (nat.cabinet[rm.id]?.userId === uid) {
          register(
            `${inflectGender(g, 'Secretário Regional', 'Secretária Regional', 'Secretárie Regional')} de ${rm.shortLabel} (${natName})`,
            'executivo',
            true
          );
        }
      }
    }
    if ((world.devolvedSeats?.[natId] || []).some((s) => s.userId === uid)) {
      activeHouses.add(natId);
      register(HOUSE_LABEL_BY_ID[natId](g), 'legislativo', true);
    }
  }

  if ((world.supremeCourt || []).some((j) => j.userId === uid)) {
    register(
      inflectGender(g, 'Juiz da Suprema Corte', 'Juíza da Suprema Corte', 'Juiz da Suprema Corte'),
      'institucional',
      true
    );
  }
  if ((world.electoralCommission || []).some((m) => m.userId === uid)) {
    register('Comissão Eleitoral do Reino Unido', 'institucional', true);
  }
  if (world.barPresidentId === uid) {
    register('Presidente da Ordem dos Advogados', 'institucional', true);
  }
  if (world.barVicePresidentId === uid) {
    register('Vice-Presidente da Ordem dos Advogados', 'institucional', true);
  }

  if (world.parties) {
    for (const [pCode, pRec] of Object.entries(world.parties)) {
      if (pRec.presidentId === uid) {
        register(`Presidente do Partido ${pCode}`, 'partidario', true);
      }
      if (pRec.vicePresidentId === uid) {
        register(`Vice-Presidente do Partido ${pCode}`, 'partidario', true);
      }
      if (pRec.secretaryGeneralId === uid) {
        register(`Secretário-Geral do Partido ${pCode}`, 'partidario', true);
      }
    }
  }

  const finishedSorted = [...elections]
    .filter((el) => el.status === 'finished')
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

  const consumedActiveHouse = new Set<ElectionContestedHouseId>();
  for (const el of finishedSorted) {
    if (el.winnersByHouse) {
      for (const [hKey, list] of Object.entries(el.winnersByHouse)) {
        const hId = hKey as ElectionContestedHouseId;
        if (!(list || []).some((w) => w.userId === uid)) continue;
        if (activeHouses.has(hId) && !consumedActiveHouse.has(hId)) {
          consumedActiveHouse.add(hId);
          continue;
        }
        const label = HOUSE_LABEL_BY_ID[hId]?.(g) || el.title;
        register(label, 'legislativo', false, 1);
      }
    } else if ((el.winners || []).some((w) => w.userId === uid) || el.winnerId === uid) {
      const hId: ElectionContestedHouseId =
        el.office === 'lords_peers'
          ? 'lords'
          : el.office === 'fm_england'
          ? 'england'
          : el.office === 'fm_scotland'
          ? 'scotland'
          : el.office === 'fm_wales'
          ? 'wales'
          : el.office === 'fm_ni'
          ? 'northern_ireland'
          : 'commons';
      if (activeHouses.has(hId) && !consumedActiveHouse.has(hId)) {
        consumedActiveHouse.add(hId);
        continue;
      }
      const label = HOUSE_LABEL_BY_ID[hId](g);
      register(label, 'legislativo', false, 1);
    }
  }

  if (world.parties) {
    for (const [pCode, pRec] of Object.entries(world.parties)) {
      for (const entry of pRec.history || []) {
        if (entry.type !== 'leadership_election' && entry.type !== 'board_election') continue;
        if (entry.actorId !== uid) continue;
        const txt = (entry.text || '').toLowerCase();
        if (txt.includes('presidente') && !txt.includes('vice')) {
          const isCurrent = pRec.presidentId === uid;
          if (!isCurrent) {
            register(`Presidente do Partido ${pCode}`, 'partidario', false, 1);
          }
        }
      }
    }
  }

  const catWeight: Record<TrajectoryItem['category'], number> = {
    executivo: 0,
    legislativo: 1,
    partidario: 2,
    institucional: 3,
  };

  return Array.from(map.values()).sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    if (b.count !== a.count) return b.count - a.count;
    return catWeight[a.category] - catWeight[b.category];
  });
}

// ============================================================
// ÁRVORE GENEALÓGICA BIDIRECIONAL + SELETOR DE LINHAGEM
// ============================================================

export type RoyalFrameKind = 'monarch' | 'heir' | 'royal_prince' | 'external_noble' | 'civil';

export interface FamilyTreeNode {
  id: string;
  name: string;
  gender: GenderType;
  avatarUrl?: string;
  avatar?: string;
  party?: string;
  royalTitle?: string;
  royalHouseRole?: string;
  isRoyalHouse: boolean;
  isExternalNoble: boolean;
  royalFrame: RoyalFrameKind;
  isFictional: boolean;
  isFocus: boolean;
  relationLabel: string;
  citizen?: Citizen;
}

export interface LineageOption {
  parentId: string;
  parentName: string;
  side: 'materna' | 'paterna' | 'parental';
  label: string;
}

export interface FamilyTreeData {
  model: 'royal' | 'civil';
  royalHouseName: string;
  lineages: LineageOption[];
  activeLineageParentId: string | null;
  focusNode: FamilyTreeNode;
  grandparents: FamilyTreeNode[];
  parents: FamilyTreeNode[];
  unclesAunts: FamilyTreeNode[];
  spousesAndCoParents: FamilyTreeNode[];
  siblings: FamilyTreeNode[];
  children: FamilyTreeNode[];
  totalRelatives: number;
}

function getRoyalFrameKind(
  citizen: Citizen | undefined,
  personId: string,
  personName: string,
  parentsOf: Map<string, Set<string>>,
  childrenOf: Map<string, Set<string>>,
  monarchIds: Set<string>,
  royalMemberIds: Set<string>
): RoyalFrameKind {
  if (citizen && isMonarchCitizen(citizen)) return 'monarch';

  const combined = `${citizen?.royalHouseRole || ''} ${citizen?.royalTitle || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Príncipe / Princesa Herdeiro(a) — explícito ou filho(a) direto(a) do Monarca reinante
  if (
    combined.includes('herdeir') ||
    combined.includes('gales') ||
    combined.includes('wales') ||
    combined.includes('sucessor')
  ) {
    return 'heir';
  }
  const parentSet = parentsOf.get(personId);
  if (parentSet) {
    for (const pid of parentSet) {
      if (monarchIds.has(pid)) {
        return 'heir';
      }
    }
  }

  // Nobreza titulada fora da Coroa (Eduardo VIII, Paula Windsor, Rodrigo Windsor, Duques, etc.)
  const nName = normKey(personName);
  const isRoyalTitled =
    Boolean(citizen && (citizen.isRoyalty || citizen.isRoyalMember || citizen.royalHouseRole)) ||
    Boolean(hasValidNobilityTitle(citizen?.royalTitle)) ||
    /\b(rei|rainha|principe|princesa|duque|duquesa|marques|marquesa|conde|condessa|visconde|viscondessa|barao|baronesa|lorde|lady|viii|vii|vi|iv|iii|ii)\b/.test(nName);
  if (isRoyalTitled) {
    return citizen?.isRoyalMember || citizen?.isRoyalty ? 'royal_prince' : 'external_noble';
  }

  // Pais e irmãos de membros da Casa Real (ex: Paula Windsor, Eduardo VIII, Rodrigo Windsor mesmo sem royalTitle salvo)
  // mas NÃO o co-genitor civil externo (ex: Nicolas Sarkozy)
  const myChildren = childrenOf.get(personId);
  if (myChildren) {
    for (const cid of myChildren) {
      if (monarchIds.has(cid)) return 'external_noble';
    }
  }
  if (parentSet) {
    for (const pid of parentSet) {
      if (royalMemberIds.has(pid)) return 'external_noble';
    }
  }
  const surname = (citizen?.familySurname || '').toLowerCase();
  if (surname.includes('windsor') || nName.includes('windsor')) {
    return 'external_noble';
  }

  // Co-genitor / Civil sem título: círculo fino liso sem ornamentos e sem coroa
  return 'civil';
}

export function getDynamicRoyalHouseName(citizens: Citizen[], world: WorldState): string {
  const monarch = citizens.find((c) => isMonarchCitizen(c));
  if (monarch?.familySurname?.trim()) {
    return monarch.familySurname.trim().toUpperCase();
  }
  const tokens = (world.monarchName || '').trim().split(/\s+/).filter(Boolean);
  if (tokens.length >= 2) {
    const last = tokens[tokens.length - 1].replace(/[^A-Za-zÀ-ÿ-]/g, '');
    if (last && !['i', 'ii', 'iii', 'iv', 'v', 'r'].includes(last.toLowerCase())) {
      return last.toUpperCase();
    }
  }
  return 'WINDSOR';
}

interface InternalPerson {
  id: string;
  name: string;
  surname?: string;
  gender: GenderType;
  citizen?: Citizen;
  fictional?: FictionalPerson;
}

export function buildFamilyTreeData(
  focus: Citizen,
  citizens: Citizen[],
  world: WorldState,
  notaryDocs: NotaryDocument[] = [],
  selectedLineageParentId?: string | null
): FamilyTreeData {
  const people = new Map<string, InternalPerson>();
  const citizenByNormName = new Map<string, Citizen>();
  const citizenById = new Map<string, Citizen>();

  // First pass: register all real citizens and build name lookup
  for (const c of citizens) {
    citizenById.set(c.userId, c);
    const fullName = buildCleanFullName(c.politicalName, c.familySurname);
    const nFull = normKey(fullName);
    const nPol = normKey(c.politicalName);
    if (nFull) citizenByNormName.set(nFull, c);
    if (nPol && !citizenByNormName.has(nPol)) citizenByNormName.set(nPol, c);
    people.set(c.userId, {
      id: c.userId,
      name: fullName,
      surname: c.familySurname,
      gender: c.gender || 'masculino',
      citizen: c,
    });
  }

  // Helper: resolve any id or name to its canonical id (preferring real Citizen if matched!)
  const resolveCanonicalId = (rawId: string | undefined, rawName?: string): string => {
    const id = (rawId || '').trim();
    if (id && citizenById.has(id)) return id;
    if (rawName) {
      const n = normKey(rawName);
      if (n && citizenByNormName.has(n)) return citizenByNormName.get(n)!.userId;
      // Match ignoring titles like "Príncipe ", "Rei ", "Duque ", "Lorde "
      const stripped = n.replace(
        /^(rei|rainha|principe|princesa|duque|duquesa|marques|marquesa|conde|condessa|visconde|viscondessa|barao|baronesa|lorde|lady|sr\.?|sra\.?)\s+/,
        ''
      );
      if (stripped && citizenByNormName.has(stripped)) {
        return citizenByNormName.get(stripped)!.userId;
      }
    }
    return id || (rawName ? `name:${normKey(rawName)}` : '');
  };

  // Second pass: fictional people (only if not resolved to a real citizen)
  for (const f of world.fictionalPeople || []) {
    const fullName = buildCleanFullName(f.name, f.familySurname);
    const canonId = resolveCanonicalId(f.id, fullName);
    if (!canonId) continue;
    const existing = people.get(canonId);
    if (existing) {
      if (!existing.citizen && f.familySurname && !existing.surname) {
        existing.surname = f.familySurname;
        existing.name = buildCleanFullName(existing.name, f.familySurname);
      }
      continue;
    }
    people.set(canonId, {
      id: canonId,
      name: fullName,
      surname: f.familySurname,
      gender: f.gender || 'masculino',
      fictional: f,
    });
  }

  // Ensure person exists and upgrade name if a richer full name with surname is provided
  const upsertPerson = (
    canonId: string,
    candidateName?: string,
    candidateSurname?: string,
    candidateGender?: GenderType
  ) => {
    if (!canonId) return;
    const cleanCand = (candidateName || '').trim();
    const isRealPlaceholder = isGenericPlaceholderName(cleanCand);
    const fullCand = !isRealPlaceholder
      ? buildCleanFullName(cleanCand, candidateSurname)
      : '';

    const existing = people.get(canonId);
    if (existing) {
      // Never overwrite a real citizen's registered full name with a shorter string
      if (existing.citizen) {
        if (!existing.surname && candidateSurname?.trim()) {
          existing.surname = candidateSurname.trim();
          existing.name = buildCleanFullName(existing.name, existing.surname);
        }
        return;
      }
      if (fullCand && (!existing.name || isGenericPlaceholderName(existing.name) || fullCand.length > existing.name.length)) {
        existing.name = fullCand;
      }
      if (candidateSurname && !existing.surname) {
        existing.surname = candidateSurname;
        existing.name = buildCleanFullName(existing.name, candidateSurname);
      }
      if (candidateGender && !existing.gender) existing.gender = candidateGender;
      return;
    }

    people.set(canonId, {
      id: canonId,
      name: fullCand || cleanCand || 'Membro Registrado',
      surname: candidateSurname,
      gender: candidateGender || 'masculino',
    });
  };

  // Enrich married surname from spouse if a citizen is married and doesn't already carry the spouse's surname
  for (const c of citizens) {
    if (c.maritalStatus === 'casado' && c.spouseId) {
      const spouse = citizenById.get(c.spouseId);
      const p = people.get(c.userId);
      if (spouse && p && !c.familySurname?.trim() && spouse.familySurname?.trim()) {
        p.surname = spouse.familySurname.trim();
        p.name = buildCleanFullName(p.name, spouse.familySurname.trim());
      }
    }
  }

  // Bidirectional adjacency sets
  const parentsOf = new Map<string, Set<string>>();
  const childrenOf = new Map<string, Set<string>>();
  const siblingsOf = new Map<string, Set<string>>();
  const partnersOf = new Map<string, Set<string>>();

  const addEdge = (map: Map<string, Set<string>>, a: string, b: string) => {
    if (!a || !b || a === b) return;
    if (!map.has(a)) map.set(a, new Set());
    map.get(a)!.add(b);
  };

  // Edges from citizen profiles & familyLinks
  for (const c of citizens) {
    if (c.spouseId) {
      const sid = resolveCanonicalId(c.spouseId, c.spouseName || undefined);
      if (sid && sid !== c.userId) {
        upsertPerson(sid, c.spouseName || undefined);
        addEdge(partnersOf, c.userId, sid);
        addEdge(partnersOf, sid, c.userId);
      }
    }
    for (const l of c.familyLinks || []) {
      const targetId = resolveCanonicalId(l.targetUserId, l.targetName);
      if (!targetId || targetId === c.userId) continue;
      upsertPerson(targetId, l.targetName, l.adoptedSurname, l.targetGender);
      if (l.relation === 'pai_mae') {
        addEdge(parentsOf, c.userId, targetId);
        addEdge(childrenOf, targetId, c.userId);
      } else if (l.relation === 'filho') {
        addEdge(childrenOf, c.userId, targetId);
        addEdge(parentsOf, targetId, c.userId);
      } else if (l.relation === 'irmao') {
        addEdge(siblingsOf, c.userId, targetId);
        addEdge(siblingsOf, targetId, c.userId);
      }
    }
  }

  // Enrich edges & real full names/surnames from notary documents (birth certificates & marriage certs)
  for (const doc of notaryDocs || []) {
    if ((doc.type === 'nascimento' || doc.type === 'filiacao') && doc.birthDetails) {
      const bd = doc.birthDetails;
      const childId = resolveCanonicalId(bd.childUserId, bd.childName);
      if (childId) {
        upsertPerson(childId, bd.childName, bd.inheritedSurname, bd.childGender);
      }
      const parentCanonIds: string[] = [];
      for (const pRec of bd.parents || []) {
        const pid = resolveCanonicalId(pRec.userId, buildCleanFullName(pRec.name, pRec.familySurname));
        if (!pid) continue;
        upsertPerson(pid, pRec.name, pRec.familySurname, pRec.gender);
        parentCanonIds.push(pid);
        if (childId && pid !== childId) {
          addEdge(parentsOf, childId, pid);
          addEdge(childrenOf, pid, childId);
        }
      }
      // Co-parents registered on the same birth certificate
      for (let i = 0; i < parentCanonIds.length; i++) {
        for (let j = i + 1; j < parentCanonIds.length; j++) {
          addEdge(partnersOf, parentCanonIds[i], parentCanonIds[j]);
          addEdge(partnersOf, parentCanonIds[j], parentCanonIds[i]);
        }
      }
    }
  }

  // Infer co-parents (two people sharing at least one child)
  for (const [, pSet] of parentsOf.entries()) {
    const arr = Array.from(pSet);
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        addEdge(partnersOf, arr[i], arr[j]);
        addEdge(partnersOf, arr[j], arr[i]);
      }
    }
  }

  // Infer siblings (people sharing at least one parent)
  for (const [, cSet] of childrenOf.entries()) {
    const arr = Array.from(cSet);
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        addEdge(siblingsOf, arr[i], arr[j]);
        addEdge(siblingsOf, arr[j], arr[i]);
      }
    }
  }

  const monarchIds = new Set<string>();
  const royalMemberIds = new Set<string>();
  for (const c of citizens) {
    if (isMonarchCitizen(c)) monarchIds.add(c.userId);
    if (c.isRoyalty || c.isRoyalMember) royalMemberIds.add(c.userId);
  }

  const toNode = (id: string, relationLabel: string, isFocus = false): FamilyTreeNode | null => {
    const p = people.get(id);
    if (!p) return null;
    const cit = p.citizen;
    const fullName = buildCleanFullName(p.name, p.surname);
    const isRoyalHouse = Boolean(cit?.isRoyalty || cit?.isRoyalMember);
    const isExternalNoble = !isRoyalHouse && Boolean(hasValidNobilityTitle(cit?.royalTitle));
    return {
      id: p.id,
      name: fullName,
      gender: p.gender,
      avatarUrl: resolveOfficialPortraitUrl(fullName, cit?.avatarUrl),
      avatar: cit?.avatar,
      party: cit?.party,
      royalTitle: cit?.royalTitle,
      royalHouseRole: cit?.royalHouseRole,
      isRoyalHouse,
      isExternalNoble,
      royalFrame: getRoyalFrameKind(
        cit,
        p.id,
        fullName,
        parentsOf,
        childrenOf,
        monarchIds,
        royalMemberIds
      ),
      isFictional: !cit,
      isFocus,
      relationLabel,
      citizen: cit,
    };
  };

  const focusNode = toNode(focus.userId, 'Em foco', true)!;
  const usedIds = new Set<string>([focus.userId]);
  const usedNames = new Set<string>([normKey(focusNode.name)]);

  const registerUniqueNode = (
    list: FamilyTreeNode[],
    id: string,
    relationLabel: string,
    skipNameDedup = false
  ) => {
    if (!id || usedIds.has(id)) return;
    const node = toNode(id, relationLabel);
    if (!node) return;
    const nKey = normKey(node.name);
    if (!skipNameDedup && nKey && usedNames.has(nKey)) return;
    usedIds.add(id);
    if (nKey) usedNames.add(nKey);
    list.push(node);
  };

  // All registered parents (deduplicated)
  const rawParentIds = Array.from(parentsOf.get(focus.userId) || []).filter(
    (pid) => pid !== focus.userId
  );

  // Ordena os genitores priorizando quem pertence à Casa Real / tem mais ancestrais/irmãos registrados
  // (ex.: Camila Windsor vem antes de Nicolas Sarkozy como linhagem principal)
  const scoreLineageParent = (pid: string): number => {
    let score = 0;
    const cit = people.get(pid)?.citizen;
    if (cit && isMonarchCitizen(cit)) score += 100;
    if (cit && (cit.isRoyalty || cit.isRoyalMember)) score += 50;
    if (cit && hasValidNobilityTitle(cit.royalTitle)) score += 20;
    score += (parentsOf.get(pid)?.size || 0) * 10;
    score += (siblingsOf.get(pid)?.size || 0) * 8;
    return score;
  };
  const sortedParentIds = [...rawParentIds].sort((a, b) => scoreLineageParent(b) - scoreLineageParent(a));

  // Build lineage options when focus has 2+ parents
  const lineages: LineageOption[] = [];
  if (sortedParentIds.length >= 2) {
    for (const pid of sortedParentIds) {
      const p = people.get(pid);
      if (!p) continue;
      const side: LineageOption['side'] =
        p.gender === 'feminino' ? 'materna' : p.gender === 'masculino' ? 'paterna' : 'parental';
      const sideWord =
        side === 'materna' ? 'Materna' : side === 'paterna' ? 'Paterna' : 'Familiar';
      const cleanName = buildCleanFullName(p.name, p.surname);
      lineages.push({
        parentId: pid,
        parentName: cleanName,
        side,
        label: `${sideWord} · ${cleanName}`,
      });
    }
  }

  const activeLineageParentId =
    lineages.length >= 2
      ? lineages.some((l) => l.parentId === selectedLineageParentId)
        ? selectedLineageParentId!
        : lineages[0].parentId
      : null;

  // Determine which parent ids feed the ascending branch (grandparents & uncles/aunts)
  const ascendingParentIds = activeLineageParentId
    ? [activeLineageParentId]
    : sortedParentIds;

  // Parents row: sempre com o genitor da linhagem ativa PRIMEIRO (centro) e o co-genitor externo na EXTREMA DIREITA
  const orderedParentsForDisplay = activeLineageParentId
    ? [activeLineageParentId, ...sortedParentIds.filter((pid) => pid !== activeLineageParentId)]
    : sortedParentIds;
  const parents: FamilyTreeNode[] = [];
  for (const pid of orderedParentsForDisplay) {
    const p = people.get(pid);
    if (!p) continue;
    const label = p.gender === 'feminino' ? 'Mãe' : p.gender === 'masculino' ? 'Pai' : 'Genitor(a)';
    registerUniqueNode(parents, pid, label);
  }

  // Grandparents (deduced by parent's gender; filtered to selected lineage when 2+ parents exist)
  const grandparents: FamilyTreeNode[] = [];
  for (const pid of ascendingParentIds) {
    const parentPerson = people.get(pid);
    if (!parentPerson) continue;
    const side =
      parentPerson.gender === 'feminino'
        ? 'm'
        : parentPerson.gender === 'masculino'
        ? 'p'
        : 'n';
    for (const gpid of parentsOf.get(pid) || []) {
      const gp = people.get(gpid);
      if (!gp) continue;
      let label = 'Avô/Avó';
      if (side === 'm') {
        label = gp.gender === 'feminino' ? 'Avó Materna' : gp.gender === 'masculino' ? 'Avô Materno' : 'Avô/Avó Materno(a)';
      } else if (side === 'p') {
        label = gp.gender === 'feminino' ? 'Avó Paterna' : gp.gender === 'masculino' ? 'Avô Paterno' : 'Avô/Avó Paterno(a)';
      } else {
        label = gp.gender === 'feminino' ? 'Avó' : gp.gender === 'masculino' ? 'Avô' : 'Avô/Avó';
      }
      registerUniqueNode(grandparents, gpid, label);
    }
  }

  // Uncles / Aunts (siblings of the selected lineage parent(s), strictly excluding focus & parents)
  const unclesAunts: FamilyTreeNode[] = [];
  for (const pid of ascendingParentIds) {
    const parentPerson = people.get(pid);
    if (!parentPerson) continue;
    const side =
      parentPerson.gender === 'feminino'
        ? 'm'
        : parentPerson.gender === 'masculino'
        ? 'p'
        : 'n';
    for (const uid of siblingsOf.get(pid) || []) {
      const u = people.get(uid);
      if (!u) continue;
      let label = 'Tio/Tia';
      if (side === 'm') {
        label = u.gender === 'feminino' ? 'Tia Materna' : u.gender === 'masculino' ? 'Tio Materno' : 'Tio(a) Materno(a)';
      } else if (side === 'p') {
        label = u.gender === 'feminino' ? 'Tia Paterna' : u.gender === 'masculino' ? 'Tio Paterno' : 'Tio(a) Paterno(a)';
      } else {
        label = u.gender === 'feminino' ? 'Tia' : u.gender === 'masculino' ? 'Tio' : 'Tio(a)';
      }
      registerUniqueNode(unclesAunts, uid, label);
    }
  }

  // Spouses & Co-parents (always keep real registered names/surnames/photos/titles)
  const spousesAndCoParents: FamilyTreeNode[] = [];
  const partnerIds = Array.from(partnersOf.get(focus.userId) || []).filter(
    (sid) => sid !== focus.userId
  );
  for (const sid of partnerIds) {
    const isMarriedSpouse = focus.maritalStatus === 'casado' && focus.spouseId === sid;
    const p = people.get(sid);
    if (!p) continue;
    const label = isMarriedSpouse
      ? p.gender === 'feminino'
        ? 'Esposa'
        : p.gender === 'masculino'
        ? 'Esposo'
        : 'Cônjuge'
      : 'Co-genitor(a)';
    registerUniqueNode(spousesAndCoParents, sid, label);
  }
  if (
    focus.maritalStatus === 'casado' &&
    focus.spouseName &&
    !isGenericPlaceholderName(focus.spouseName) &&
    (!focus.spouseId || !partnerIds.includes(resolveCanonicalId(focus.spouseId, focus.spouseName)))
  ) {
    const spouseNorm = normKey(focus.spouseName);
    if (!usedNames.has(spouseNorm)) {
      usedNames.add(spouseNorm);
      spousesAndCoParents.push({
        id: `spouse_text_${focus.userId}`,
        name: focus.spouseName.trim(),
        gender: 'masculino',
        isRoyalHouse: false,
        isExternalNoble: false,
        royalFrame: 'civil',
        isFictional: true,
        isFocus: false,
        relationLabel: 'Cônjuge',
      });
    }
  }

  // Siblings (strictly excluding focus & already-placed people)
  const siblings: FamilyTreeNode[] = [];
  for (const sid of siblingsOf.get(focus.userId) || []) {
    const p = people.get(sid);
    if (!p) continue;
    const label = p.gender === 'feminino' ? 'Irmã' : p.gender === 'masculino' ? 'Irmão' : 'Irmão/Irmã';
    registerUniqueNode(siblings, sid, label);
  }

  // Children (strictly excluding focus & already-placed people)
  const children: FamilyTreeNode[] = [];
  for (const cid of childrenOf.get(focus.userId) || []) {
    const p = people.get(cid);
    if (!p) continue;
    const label = p.gender === 'feminino' ? 'Filha' : p.gender === 'masculino' ? 'Filho' : 'Filho(a)';
    registerUniqueNode(children, cid, label);
  }

  // Determine Royal House vs Civil model based on focus or active lineage
  const lineageBranchNodes = [...grandparents, ...unclesAunts];
  const hasRoyalHouseConnection =
    focusNode.isRoyalHouse ||
    (activeLineageParentId
      ? Boolean(people.get(activeLineageParentId)?.citizen?.isRoyalty || people.get(activeLineageParentId)?.citizen?.isRoyalMember) ||
        lineageBranchNodes.some((n) => n.isRoyalHouse)
      : parents.some((n) => n.isRoyalHouse) || grandparents.some((n) => n.isRoyalHouse)) ||
    children.some((n) => n.isRoyalHouse) ||
    spousesAndCoParents.some((n) => n.isRoyalHouse) ||
    siblings.some((n) => n.isRoyalHouse);

  return {
    model: hasRoyalHouseConnection ? 'royal' : 'civil',
    royalHouseName: getDynamicRoyalHouseName(citizens, world),
    lineages,
    activeLineageParentId,
    focusNode,
    grandparents,
    parents,
    unclesAunts,
    spousesAndCoParents,
    siblings,
    children,
    totalRelatives:
      grandparents.length +
      parents.length +
      unclesAunts.length +
      spousesAndCoParents.length +
      siblings.length +
      children.length,
  };
}
