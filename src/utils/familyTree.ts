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
  WorldState,
} from '../types/game';
import type { GenderType } from './gender';
import { getGenderedMinistryTitle, getGenderedPM, inflectGender } from './gender';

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
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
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

  // Track which houses already have an active seat so the latest finished win doesn't double-count
  const activeHouses = new Set<ElectionContestedHouseId>();

  // 1. Executivo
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

  // 2. Legislativo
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

  // Regional executives & legislatures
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

  // 3. Institucional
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

  // 4. Partidário (active board roles)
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

  // 5. Historical finished elections (real wins only)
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
          continue; // Already counted as the active mandate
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

  // 6. Party leadership election history logs (if citizen won prior elections not already active)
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
// ÁRVORE GENEALÓGICA BIDIRECIONAL (MODELO A: CASA REAL | MODELO B: CIVIL)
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

export interface FamilyTreeData {
  model: 'royal' | 'civil';
  royalHouseName: string;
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
  _world: WorldState
): RoyalFrameKind {
  if (!citizen) return 'civil';
  if (isMonarchCitizen(citizen)) return 'monarch';

  const combined = `${citizen.royalHouseRole || ''} ${citizen.royalTitle || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const inRoyalHouse = Boolean(citizen.isRoyalty || citizen.isRoyalMember);
  if (inRoyalHouse) {
    if (
      combined.includes('herdeir') ||
      combined.includes('gales') ||
      combined.includes('wales') ||
      combined.includes('sucessor')
    ) {
      return 'heir';
    }
    return 'royal_prince';
  }
  if (hasValidNobilityTitle(citizen.royalTitle)) {
    return 'external_noble';
  }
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
  gender: GenderType;
  citizen?: Citizen;
  fictional?: FictionalPerson;
}

export function buildFamilyTreeData(
  focus: Citizen,
  citizens: Citizen[],
  world: WorldState
): FamilyTreeData {
  const people = new Map<string, InternalPerson>();
  for (const c of citizens) {
    people.set(c.userId, {
      id: c.userId,
      name: `${c.politicalName}${c.familySurname ? ` ${c.familySurname}` : ''}`.trim(),
      gender: c.gender || 'masculino',
      citizen: c,
    });
  }
  for (const f of world.fictionalPeople || []) {
    if (!people.has(f.id)) {
      people.set(f.id, {
        id: f.id,
        name: `${f.name}${f.familySurname ? ` ${f.familySurname}` : ''}`.trim(),
        gender: f.gender || 'masculino',
        fictional: f,
      });
    }
  }

  // Build bidirectional adjacency sets
  const parentsOf = new Map<string, Set<string>>();
  const childrenOf = new Map<string, Set<string>>();
  const siblingsOf = new Map<string, Set<string>>();
  const partnersOf = new Map<string, Set<string>>();

  const addEdge = (map: Map<string, Set<string>>, a: string, b: string) => {
    if (!a || !b || a === b) return;
    if (!map.has(a)) map.set(a, new Set());
    map.get(a)!.add(b);
  };

  for (const c of citizens) {
    if (c.spouseId && people.has(c.spouseId)) {
      addEdge(partnersOf, c.userId, c.spouseId);
      addEdge(partnersOf, c.spouseId, c.userId);
    }
    for (const l of c.familyLinks || []) {
      const targetId = l.targetUserId;
      if (!targetId) continue;
      // Ensure fictional/unlisted target still shows up
      if (!people.has(targetId)) {
        people.set(targetId, {
          id: targetId,
          name: l.targetName,
          gender: l.targetGender || 'masculino',
        });
      }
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

  const toNode = (id: string, relationLabel: string, isFocus = false): FamilyTreeNode | null => {
    const p = people.get(id);
    if (!p) return null;
    const cit = p.citizen;
    const isRoyalHouse = Boolean(cit?.isRoyalty || cit?.isRoyalMember);
    const isExternalNoble = !isRoyalHouse && Boolean(hasValidNobilityTitle(cit?.royalTitle));
    return {
      id: p.id,
      name: p.name,
      gender: p.gender,
      avatarUrl: cit?.avatarUrl,
      avatar: cit?.avatar,
      party: cit?.party,
      royalTitle: cit?.royalTitle,
      royalHouseRole: cit?.royalHouseRole,
      isRoyalHouse,
      isExternalNoble,
      royalFrame: getRoyalFrameKind(cit, world),
      isFictional: !cit,
      isFocus,
      relationLabel,
      citizen: cit,
    };
  };

  const focusNode = toNode(focus.userId, 'Em foco', true)!;

  // Parents
  const parentIds = Array.from(parentsOf.get(focus.userId) || []);
  const parents: FamilyTreeNode[] = [];
  for (const pid of parentIds) {
    const p = people.get(pid);
    if (!p) continue;
    const label = p.gender === 'feminino' ? 'Mãe' : p.gender === 'masculino' ? 'Pai' : 'Genitor(a)';
    const n = toNode(pid, label);
    if (n) parents.push(n);
  }

  // Grandparents (deduced by parent's gender!)
  const gpSeen = new Set<string>();
  const grandparents: FamilyTreeNode[] = [];
  for (const pid of parentIds) {
    const parentPerson = people.get(pid);
    if (!parentPerson) continue;
    const side =
      parentPerson.gender === 'feminino'
        ? 'm'
        : parentPerson.gender === 'masculino'
        ? 'p'
        : 'n';
    for (const gpid of parentsOf.get(pid) || []) {
      if (gpid === focus.userId || gpSeen.has(gpid)) continue;
      gpSeen.add(gpid);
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
      const n = toNode(gpid, label);
      if (n) grandparents.push(n);
    }
  }

  // Uncles / Aunts (siblings of each parent, deduced by parent's gender!)
  const uncleSeen = new Set<string>([...parentIds, focus.userId]);
  const unclesAunts: FamilyTreeNode[] = [];
  for (const pid of parentIds) {
    const parentPerson = people.get(pid);
    if (!parentPerson) continue;
    const side =
      parentPerson.gender === 'feminino'
        ? 'm'
        : parentPerson.gender === 'masculino'
        ? 'p'
        : 'n';
    for (const uid of siblingsOf.get(pid) || []) {
      if (uncleSeen.has(uid)) continue;
      uncleSeen.add(uid);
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
      const n = toNode(uid, label);
      if (n) unclesAunts.push(n);
    }
  }

  // Spouses & Co-parents
  const partnerIds = Array.from(partnersOf.get(focus.userId) || []);
  const spousesAndCoParents: FamilyTreeNode[] = [];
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
    const n = toNode(sid, label);
    if (n) spousesAndCoParents.push(n);
  }
  // If married with spouseName but no matching citizenId
  if (
    focus.maritalStatus === 'casado' &&
    focus.spouseName &&
    (!focus.spouseId || !partnerIds.includes(focus.spouseId))
  ) {
    spousesAndCoParents.push({
      id: `spouse_text_${focus.userId}`,
      name: focus.spouseName,
      gender: 'masculino',
      isRoyalHouse: false,
      isExternalNoble: false,
      royalFrame: 'civil',
      isFictional: true,
      isFocus: false,
      relationLabel: 'Cônjuge',
    });
  }

  // Siblings
  const siblingIds = Array.from(siblingsOf.get(focus.userId) || []).filter(
    (id) => id !== focus.userId
  );
  const siblings: FamilyTreeNode[] = [];
  for (const sid of siblingIds) {
    const p = people.get(sid);
    if (!p) continue;
    const label = p.gender === 'feminino' ? 'Irmã' : p.gender === 'masculino' ? 'Irmão' : 'Irmão/Irmã';
    const n = toNode(sid, label);
    if (n) siblings.push(n);
  }

  // Children
  const childIds = Array.from(childrenOf.get(focus.userId) || []);
  const children: FamilyTreeNode[] = [];
  for (const cid of childIds) {
    const p = people.get(cid);
    if (!p) continue;
    const label = p.gender === 'feminino' ? 'Filha' : p.gender === 'masculino' ? 'Filho' : 'Filho(a)';
    const n = toNode(cid, label);
    if (n) children.push(n);
  }

  const allNodes = [
    focusNode,
    ...grandparents,
    ...parents,
    ...unclesAunts,
    ...spousesAndCoParents,
    ...siblings,
    ...children,
  ];
  const hasRoyalHouseConnection =
    focusNode.isRoyalHouse ||
    parents.some((n) => n.isRoyalHouse) ||
    children.some((n) => n.isRoyalHouse) ||
    spousesAndCoParents.some((n) => n.isRoyalHouse) ||
    siblings.some((n) => n.isRoyalHouse) ||
    grandparents.some((n) => n.isRoyalHouse);

  return {
    model: hasRoyalHouseConnection ? 'royal' : 'civil',
    royalHouseName: getDynamicRoyalHouseName(citizens, world),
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
