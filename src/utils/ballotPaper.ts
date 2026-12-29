import { getNation, isUnaffiliatedParty, type NationId } from '../data/ukData';
import type {
  Citizen,
  Election,
  ElectionCandidate,
  ElectionContestedHouseId,
  PartyEndorsement,
  PartyRecord,
} from '../types/game';
import {
  getElectionContestedHouseIds,
  getHouseIdFromOffice,
  isRegionalHouseId,
} from './electionCalendar';

export const BLANK_VOTE_CANDIDATE_ID = '__BLANK__';

export const BALLOT_HOUSE_ORDER: ElectionContestedHouseId[] = [
  'commons',
  'lords',
  'england',
  'scotland',
  'wales',
  'northern_ireland',
];

/**
 * Returns the houses that must appear on the voter's Unified British Ballot Paper,
 * strictly ordered: Câmara dos Comuns -> Casa dos Lordes -> Regional Assembly/Parliament
 * matching the voter's Civil Registry nation (if active in this election).
 */
export function getEligibleBallotHousesForVoter(
  election: Election,
  voterNation: NationId
): ElectionContestedHouseId[] {
  const contested = new Set(getElectionContestedHouseIds(election));
  const result: ElectionContestedHouseId[] = [];
  if (contested.has('commons')) result.push('commons');
  if (contested.has('lords')) result.push('lords');
  if (contested.has(voterNation)) result.push(voterNation);
  return result;
}

/**
 * Filters approved, party-affiliated candidates for a specific house on the voter's ballot,
 * enforcing the party strategic vote-split rule:
 * - Independent/unaffiliated candidates are NEVER shown.
 * - If voter's party has 2+ approved candidates in this house AND the voter is themselves
 *   one of those approved candidates, AUTOMATICALLY show only their own candidacy from
 *   their party (competing alongside all approved candidates from other parties and Blank Vote),
 *   so the party board does not have to manually assign candidates in the first election.
 * - Otherwise, if party officers manually assigned a specific candidate to this member,
 *   ONLY that assigned candidate from the voter's party is shown (plus ALL approved
 *   candidates from other parties).
 * - If the party has 0 or 1 candidate (or no assignment applies), ALL approved candidates
 *   from all parties are shown freely.
 */
export function getVisibleCandidatesForVoterHouse(
  election: Election,
  houseId: ElectionContestedHouseId,
  voter: Pick<Citizen, 'userId' | 'party'>,
  parties?: Record<string, PartyRecord>
): {
  candidates: ElectionCandidate[];
  strategicAssignedCandidateId: string | null;
  autoSelfAssigned: boolean;
  partyHasZeroCandidates: boolean;
  partyCandidateCount: number;
} {
  const fallbackHouse = getHouseIdFromOffice(election.office);
  const allApproved = (election.candidates || [])
    .filter(
      (c) =>
        (c.houseId || fallbackHouse) === houseId &&
        c.status === 'approved' &&
        !isUnaffiliatedParty(c.party)
    )
    .sort((a, b) => a.politicalName.localeCompare(b.politicalName, 'pt-BR'));

  const isAffiliated = !isUnaffiliatedParty(voter.party);
  if (!isAffiliated) {
    return {
      candidates: allApproved,
      strategicAssignedCandidateId: null,
      autoSelfAssigned: false,
      partyHasZeroCandidates: true,
      partyCandidateCount: 0,
    };
  }

  const ownPartyApproved = allApproved.filter((c) => c.party === voter.party);
  const partyCandidateCount = ownPartyApproved.length;

  if (partyCandidateCount === 0) {
    return {
      candidates: allApproved,
      strategicAssignedCandidateId: null,
      autoSelfAssigned: false,
      partyHasZeroCandidates: true,
      partyCandidateCount: 0,
    };
  }

  if (partyCandidateCount >= 2) {
    const isSelfCandidate = ownPartyApproved.some((c) => c.userId === voter.userId);
    if (isSelfCandidate) {
      const filtered = allApproved.filter(
        (c) => c.party !== voter.party || c.userId === voter.userId
      );
      return {
        candidates: filtered,
        strategicAssignedCandidateId: voter.userId,
        autoSelfAssigned: true,
        partyHasZeroCandidates: false,
        partyCandidateCount,
      };
    }

    const assignedId =
      parties?.[voter.party]?.voteSplits?.[election.id]?.[houseId]?.[voter.userId] || null;
    const assignedValid =
      assignedId && ownPartyApproved.some((c) => c.userId === assignedId) ? assignedId : null;

    if (assignedValid) {
      const filtered = allApproved.filter(
        (c) => c.party !== voter.party || c.userId === assignedValid
      );
      return {
        candidates: filtered,
        strategicAssignedCandidateId: assignedValid,
        autoSelfAssigned: false,
        partyHasZeroCandidates: false,
        partyCandidateCount,
      };
    }
  }

  return {
    candidates: allApproved,
    strategicAssignedCandidateId: null,
    autoSelfAssigned: false,
    partyHasZeroCandidates: false,
    partyCandidateCount,
  };
}

export function getPartyEndorsementForHouse(
  election: Election,
  houseId: ElectionContestedHouseId,
  voterParty: string,
  parties?: Record<string, PartyRecord>
): PartyEndorsement | null {
  if (isUnaffiliatedParty(voterParty)) return null;
  return parties?.[voterParty]?.officialEndorsements?.[election.id]?.[houseId] || null;
}

export function getBallotHouseTitle(houseId: ElectionContestedHouseId): string {
  switch (houseId) {
    case 'commons':
      return 'Câmara dos Comuns';
    case 'lords':
      return 'Casa dos Lordes';
    case 'england':
      return 'Assembleia da Inglaterra';
    case 'scotland':
      return 'Parlamento da Escócia';
    case 'wales':
      return 'Parlamento do País de Gales';
    case 'northern_ireland':
      return 'Assembleia da Irlanda do Norte';
  }
}

export function getBallotHouseSubtitle(houseId: ElectionContestedHouseId): string {
  if (houseId === 'commons') return 'Parlamento da União · Westminster · 7 cadeiras';
  if (houseId === 'lords') return 'Casa Alta · Westminster · 7 cadeiras';
  return `Parlamento / Assembleia Regional · ${getNation(houseId).name} · 7 cadeiras`;
}

export function isVoterEligibleForHouseRegion(
  houseId: ElectionContestedHouseId,
  voterNation: NationId
): boolean {
  if (!isRegionalHouseId(houseId)) return true;
  return voterNation === houseId;
}

export function generateBallotProtocol(nowMs: number = Date.now()): string {
  const year = new Date(nowMs).getUTCFullYear();
  const rand = Math.floor(10000 + Math.random() * 89999);
  return `CE-${year}-${rand}`;
}
