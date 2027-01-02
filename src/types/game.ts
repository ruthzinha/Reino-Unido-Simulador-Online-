import type { DevolvedNationId, NationId, RegionalMinistryId, UniversityDiscipline } from '../data/ukData';
import type { GenderType } from '../utils/gender';

export interface SeatHolder {
  userId: string;
  nome: string;
  party: string;
  nation: NationId;
  constituency?: string;
  roleTitle?: string;
  appointedDay: number;
}

export interface CabinetEntry {
  userId: string;
  nome: string;
  party: string;
  appointedDay: number;
}

export interface RegionalCabinetEntry {
  userId: string;
  nome: string;
  party: string;
  appointedDay: number;
  budgetGBP?: number;
}

export interface RegionalSpeakerElection {
  status: 'open' | 'closed';
  candidates: SeatHolder[];
  votes: Record<string, string>;
  startedAt: number;
  closedAt?: number;
}

export interface RegionalMinistryActionLog {
  id: string;
  ministryId: RegionalMinistryId;
  ministryLabel: string;
  actionTitle: string;
  description: string;
  costGBP: number;
  authorId: string;
  authorName: string;
  createdAt: number;
}

export interface RegionalBudgetNominalVote {
  userId: string;
  nome: string;
  party: string;
  approve: boolean;
  votedAt: number;
}

export interface RegionalBudget {
  id: string;
  cycle: number;
  title: string;
  summary: string;
  taxRatePct: number;
  totalGBP: number;
  ministryAllocations: Record<RegionalMinistryId, number>;
  officeSalariesGBP: {
    firstMinister: number;
    presidingOfficer: number;
    secretaries: number;
    members: number;
  };
  authorId: string;
  authorName: string;
  status: 'voting' | 'approved' | 'rejected';
  yesVotes: number;
  noVotes: number;
  votedBy: string[];
  nominalVotes?: RegionalBudgetNominalVote[];
  payrollPaidAt?: number;
  payrollPaidByName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface RegionalSummon {
  id: string;
  ministryId: RegionalMinistryId;
  ministryLabel: string;
  secretaryId?: string | null;
  secretaryName: string;
  subject: string;
  questions: string;
  authorId: string;
  authorName: string;
  authorParty: string;
  status: 'pending' | 'answered' | 'closed';
  responseText?: string;
  respondedByName?: string;
  respondedAt?: number;
  createdAt: number;
}

export interface RegionalCommitteeReport {
  id: string;
  title: string;
  summary: string;
  authorId: string;
  authorName: string;
  createdAt: number;
}

export interface RegionalCommittee {
  id: string;
  name: string;
  theme: string;
  chairId: string;
  chairName: string;
  members: { userId: string; nome: string; party: string }[];
  reports: RegionalCommitteeReport[];
  createdAt: number;
}

export interface RegionalNoConfidenceVote {
  userId: string;
  nome: string;
  party: string;
  support: boolean;
  votedAt: number;
}

export interface RegionalNoConfidenceMotion {
  id: string;
  targetKind: 'first_minister' | 'secretary';
  targetMinistryId?: RegionalMinistryId;
  targetLabel: string;
  targetUserId: string;
  targetUserName: string;
  reason: string;
  authorId: string;
  authorName: string;
  yesVotes: number;
  noVotes: number;
  votedBy: string[];
  nominalVotes: RegionalNoConfidenceVote[];
  status: 'voting' | 'approved' | 'rejected';
  createdAt: number;
  resolvedAt?: number;
}

export interface DevolvedNationState {
  firstMinisterId?: string | null;
  firstMinisterName?: string | null;
  deputyFirstMinisterId?: string | null;
  deputyFirstMinisterName?: string | null;
  presidingOfficerId?: string | null;
  presidingOfficerName?: string | null;
  vicePresidingOfficerId?: string | null;
  vicePresidingOfficerName?: string | null;
  speakerElection?: RegionalSpeakerElection | null;
  treasuryBalance: number;
  taxRate: number;
  propertyTaxGBP?: number;
  regionalServiceFeeGBP?: number;
  cabinet?: Partial<Record<RegionalMinistryId, RegionalCabinetEntry>>;
  departmentActions?: RegionalMinistryActionLog[];
  budgets?: RegionalBudget[];
  summons?: RegionalSummon[];
  committees?: RegionalCommittee[];
  noConfidenceMotions?: RegionalNoConfidenceMotion[];
}

export interface SabatinaEntry {
  id: string;
  userId: string;
  nome: string;
  party: string;
  organ:
    | 'supremeCourt'
    | 'electoralCommission'
    | 'monetaryCommittee'
    | 'cps'
    | 'scotlandYard'
    | 'auditOffice'
    | 'stateCompanyPresident';
  companyId?: string;
  companyName?: string;
  nominatedBy: string;
  yesVotes: number;
  noVotes: number;
  votedBy: string[];
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface LegalInciso {
  id: string;
  text: string;
}

export interface LegalParagraph {
  id: string;
  isUnique?: boolean;
  text: string;
  incisos: LegalInciso[];
}

export interface LegalArticle {
  id: string;
  caput: string;
  incisos: LegalInciso[];
  paragraphs: LegalParagraph[];
}

export interface ElectronicSignature {
  signerId: string;
  signerName: string;
  signerRole: string;
  signedAt: number;
  verificationCode: string;
}

export interface RoyalSealStamp {
  monarchName: string;
  titleLabel: string;
  stampedAt: number;
  actType: 'royal_assent' | 'royal_veto' | 'royal_decree';
  sealCode: string;
}

export interface ExecutiveDecree {
  id: string;
  number: string;
  title: string;
  body: string;
  scope: 'uk' | NationId;
  authorId: string;
  authorName: string;
  isRoyalDecree?: boolean;
  articles?: LegalArticle[];
  formattedText?: string;
  electronicSignature?: ElectronicSignature;
  royalSeal?: RoyalSealStamp;
  revoked?: boolean;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
}

export interface TenderProposal {
  id: string;
  companyId: string;
  companyName: string;
  ownerId: string;
  bidGBP: number;
  note: string;
  createdAt: number;
}

export interface PublicTender {
  id: string;
  title: string;
  description: string;
  budgetGBP: number;
  scope: 'uk' | NationId;
  status: 'open' | 'awarded' | 'closed';
  winnerCompanyId?: string;
  winnerCompanyName?: string;
  proposals: TenderProposal[];
  createdAt: number;
}

export interface MarketFact {
  id: string;
  compId: string;
  ticker: string;
  text: string;
  changePct: number;
  createdAt: number;
}

export interface AppNotification {
  id: string;
  toUserId: string;
  title: string;
  body: string;
  tabTarget?: string;
  readBy: string[];
  createdAt: number;
}

export interface OpenContract {
  id: string;
  title: string;
  companyId: string;
  companyName: string;
  description: string;
  amountGBP: number;
  authorId: string;
  authorName: string;
  createdAt: number;
}

export interface MandateAuditRecord {
  cycle: number;
  startedDay: number;
  endedDay: number;
  initialTreasury: number;
  finalTreasury: number;
  totalSalariesPaidGBP: number;
  totalContractsSignedGBP: number;
  auditedVerdict?: 'favorable' | 'reservations' | 'irregular';
  auditorName?: string;
}

export type LegislativeHouseId =
  | 'commons'
  | 'lords'
  | 'england'
  | 'scotland'
  | 'wales'
  | 'northern_ireland';

export interface LegislativeSessionAttendee {
  userId: string;
  nome: string;
  party: string;
  markedAt: number;
}

export interface LegislativeSession {
  id: string;
  house: LegislativeHouseId;
  houseLabel: string;
  title: string;
  scheduledDate: string;
  scheduledTime: string;
  agendaBillIds: string[];
  agendaNotes?: string;
  quorumRequired: number;
  attendees: LegislativeSessionAttendee[];
  votingOpen: boolean;
  status: 'scheduled' | 'voting' | 'closed';
  presidingId: string;
  presidingName: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  minutesId?: string;
  createdAt: number;
  closedAt?: number;
}

export interface SessionMinutes {
  id: string;
  sessionId: string;
  house: LegislativeHouseId;
  houseLabel: string;
  institutionId?: PlenaryInstitutionId;
  institutionName?: string;
  title: string;
  scheduledDate: string;
  scheduledTime: string;
  openedAt?: number;
  closedAt?: number;
  openedTimeLondon?: string;
  closedTimeLondon?: string;
  presidingName: string;
  presidedByName?: string;
  presidedByRole?: string;
  totalActiveMembers?: number;
  minQuorum?: number;
  attendees: string[];
  attendanceList?: PlenaryAttendanceRecord[];
  agendaSummary: string[];
  deliberations?: PlenaryDeliberationRecord[];
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
}

export type MinutaType =
  | 'bill_draft'
  | 'decree_draft'
  | 'royal_council_order'
  | 'appointment_dismissal'
  | 'public_consultation'
  | 'government_plan'
  | 'budget_finance';

export interface MinisterialMinuta {
  id: string;
  type: MinutaType;
  ministryId: string;
  ministryLabel: string;
  title: string;
  body: string;
  scope?: 'uk' | NationId;
  nationId?: DevolvedNationId;
  targetUserId?: string;
  targetUserName?: string;
  authorId: string;
  authorName: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  status: 'pending_pm' | 'approved' | 'rejected';
  pmNote?: string;
  reviewedByName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface WorldState {
  epoch: number;
  day: number;
  cycle: number;
  monarchName: string;
  crownSpeech?: string;
  treasuryBalance: number;
  bankRate: number;
  gdpGrowth: number;
  inflation: number;
  unemployment: number;
  publicDebtPct: number;
  lotteryJackpotGBP: number;
  lotteryDirectorId?: string | null;
  lotteryDirectorName?: string | null;
  lotteryDirectorSalaryGBP?: number;
  lotteryState?: LotteryState | null;
  companyFoundationFeeGBP: number;
  parliamentDissolved: boolean;
  pmUserId?: string | null;
  pmName?: string | null;
  deputyPmUserId?: string | null;
  deputyPmName?: string | null;
  pmNomination?: {
    userId: string;
    nome: string;
    party: string;
    reason?: string;
    coalitionParties?: string[];
    majoritySeats: number;
    totalSeats: number;
    invitedByCrown: boolean;
    invitedByName?: string;
    invitedAt?: number;
    nominatedAt?: number;
    acceptedAt?: number;
    declinedAt?: number;
    declinedReason?: string;
    createdAt?: number;
    status: 'awaiting_invite' | 'invited' | 'accepted' | 'declined';
  } | null;
  speakerCommonsUserId?: string | null;
  speakerCommonsName?: string | null;
  viceSpeakerCommonsUserId?: string | null;
  viceSpeakerCommonsName?: string | null;
  lordSpeakerUserId?: string | null;
  lordSpeakerName?: string | null;
  viceLordSpeakerUserId?: string | null;
  viceLordSpeakerName?: string | null;
  supremeCourtPresidentId?: string | null;
  supremeCourtPresidentName?: string | null;
  supremeCourtVicePresidentId?: string | null;
  supremeCourtVicePresidentName?: string | null;
  centralBankGovernorId?: string | null;
  centralBankGovernorName?: string | null;
  centralBankViceGovernorId?: string | null;
  centralBankViceGovernorName?: string | null;
  cpsPresidentId?: string | null;
  cpsPresidentName?: string | null;
  cpsVicePresidentId?: string | null;
  cpsVicePresidentName?: string | null;
  scotlandYardPresidentId?: string | null;
  scotlandYardPresidentName?: string | null;
  scotlandYardVicePresidentId?: string | null;
  scotlandYardVicePresidentName?: string | null;
  electoralCommissionPresidentId?: string | null;
  electoralCommissionPresidentName?: string | null;
  electoralCommissionVicePresidentId?: string | null;
  electoralCommissionVicePresidentName?: string | null;
  auditOfficePresidentId?: string | null;
  auditOfficePresidentName?: string | null;
  auditOfficeVicePresidentId?: string | null;
  auditOfficeVicePresidentName?: string | null;
  barPresidentId?: string | null;
  barPresidentName?: string | null;
  barVicePresidentId?: string | null;
  barVicePresidentName?: string | null;
  cabinet?: Record<string, CabinetEntry>;
  commonsSeats: SeatHolder[];
  lordsSeats: SeatHolder[];
  devolvedSeats: Record<NationId, SeatHolder[]>;
  supremeCourt: SeatHolder[];
  cps: SeatHolder[];
  scotlandYard: SeatHolder[];
  auditOffice: SeatHolder[];
  obrOffice?: SeatHolder[];
  electoralCommission?: SeatHolder[];
  monetaryCommittee: SeatHolder[];
  notaryHeadId?: string | null;
  notaryHeadName?: string | null;
  notaryStaff?: SeatHolder[];
  notaryFees?: NotaryFeesConfig;
  taxRates?: TaxRatesConfig;
  organApplicants: Record<string, SeatHolder[]>;
  sabatinas: SabatinaEntry[];
  nations?: Record<NationId, DevolvedNationState>;
  decrees?: ExecutiveDecree[];
  tenders?: PublicTender[];
  marketFacts?: MarketFact[];
  budgets?: GovernmentBudget[];
  legislativeSessions?: LegislativeSession[];
  sessionMinutes?: SessionMinutes[];
  minutas?: MinisterialMinuta[];
  centralBankMinutes?: CentralBankMinute[];
  cpsComplaints?: CpsComplaint[];
  electoralComplaints?: ElectoralComplaint[];
  policeInquiries?: PoliceInquiry[];
  ministerialAppointments?: MinisterialAppointment[];
  mandateDurationDays?: number;
  mandateStartedDay?: number;
  mandateDurations?: MandateDurationsConfig;
  officeMandates?: Record<string, OfficeMandateRecord>;
  fictionalPeople?: FictionalPerson[];
  mandateAudits?: MandateAuditRecord[];
  openContracts?: OpenContract[];
  auditReports?: AuditReport[];
  accountabilityReports?: AccountabilityReport[];
  barEthicsCases?: BarEthicsCase[];
  barNotes?: BarInstitutionalNote[];
  parties?: Record<string, PartyRecord>;
  hungParliament?: HungParliamentState | null;
  pmSuccessionCooldownUntil?: number;
  commonsNoConfidence?: CommonsNoConfidenceMotion | null;
  commonsNoConfidenceHistory?: CommonsNoConfidenceMotion[];
  governmentFormation?: GovernmentFormationWindow | null;
  christmasMode: boolean;
  updatedAt?: number;
}

export interface MandateDurationsConfig {
  unionLegislativeDays: number;
  regionalLegislativeDays: number;
  unionExecutiveDays: number;
  regionalExecutiveDays: number;
  leadershipBoardDays: number;
  electoralCommissionDays: number;
}

export interface OfficeMandateRecord {
  officeKey: string;
  holderId: string;
  holderName?: string;
  startedAt: number;
  endsAt?: number;
  durationDays?: number;
}

export interface FictionalPerson {
  id: string;
  name: string;
  gender: 'masculino' | 'feminino' | 'nao_binario';
  familySurname?: string;
  createdAt: number;
  createdByName?: string;
}

export interface NotaryFeesConfig {
  surnameGBP: number;
  birthCertGBP: number;
  marriageGBP: number;
  divorceGBP: number;
  siblingGBP: number;
  procuracaoGBP: number;
  certidaoGBP: number;
  contratoGBP: number;
}

export interface TaxRatesConfig {
  incomeTaxPct: number;
  corporateTaxPct: number;
  vatPct: number;
  nationalInsurancePct: number;
  propertyTaxGBP: number;
  incorporationFeeGBP: number;
}

export interface PartyBoardElection {
  id: string;
  status: 'open' | 'closed';
  openedById: string;
  openedByName: string;
  startedAt: number;
  endsAt: number;
  candidates: {
    president: { userId: string; nome: string }[];
    vicePresident: { userId: string; nome: string }[];
    secretaryGeneral: { userId: string; nome: string }[];
  };
  votes: {
    president: Record<string, string>;
    vicePresident: Record<string, string>;
    secretaryGeneral: Record<string, string>;
  };
  winners?: {
    presidentId?: string;
    presidentName?: string;
    vicePresidentId?: string;
    vicePresidentName?: string;
    secretaryGeneralId?: string;
    secretaryGeneralName?: string;
  };
}

export interface PartyEndorsement {
  partyCode: string;
  candidateUserId?: string;
  candidateName?: string;
  updatedAt: number;
  updatedByName: string;
}

export interface PartyHistoryEntry {
  id: string;
  type:
    | 'resignation'
    | 'vote_split'
    | 'board_election'
    | 'alliance'
    | 'endorsement'
    | 'rebellion'
    | 'leadership_election';
  text: string;
  actorId: string;
  actorName: string;
  createdAt: number;
}

export interface PartyRebellionMotion {
  id: string;
  partyCode: string;
  targetPmUserId: string;
  targetPmName: string;
  openedById: string;
  openedByName: string;
  reason?: string;
  status: 'open' | 'approved' | 'rejected';
  startedAt: number;
  endsAt: number;
  resolvedAt?: number;
  eligibleMpIds: string[];
  /** votes[mpUserId] = 'yes' | 'no' */
  votes: Record<string, 'yes' | 'no'>;
  yesCount: number;
  noCount: number;
}

export interface PartyLeadershipElection {
  id: string;
  partyCode: string;
  triggeredByMotionId?: string;
  deposedPmUserId?: string;
  deposedPmName?: string;
  status: 'open' | 'closed';
  startedAt: number;
  endsAt: number;
  closedAt?: number;
  candidates: {
    userId: string;
    nome: string;
    party: string;
    registeredAt: number;
  }[];
  /** votes[voterUserId] = candidateUserId */
  votes: Record<string, string>;
  winnerUserId?: string | null;
  winnerName?: string | null;
  resolutionMethod?: 'votes' | 'single_candidate' | 'vice_leader' | 'senior_mp' | 'vacant';
}

export interface CommonsNoConfidenceMotion {
  id: string;
  targetPmUserId: string;
  targetPmName: string;
  targetPmParty?: string;
  openedById: string;
  openedByName: string;
  openedByParty?: string;
  reason?: string;
  status: 'open' | 'approved' | 'rejected';
  startedAt: number;
  endsAt: number;
  resolvedAt?: number;
  eligibleMpIds: string[];
  /** votes[mpUserId] = 'yes' | 'no' */
  votes: Record<string, 'yes' | 'no'>;
  yesCount: number;
  noCount: number;
}

export interface GovernmentFormationInvite {
  id: string;
  fromUserId: string;
  fromName: string;
  fromParty: string;
  toUserId: string;
  toName: string;
  toParty: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
  respondedAt?: number;
}

export interface GovernmentFormationBid {
  leaderUserId: string;
  leaderName: string;
  leaderParty: string;
  supporterIds: string[];
  updatedAt: number;
}

export interface GovernmentFormationWindow {
  id: string;
  triggeredByMotionId?: string;
  previousPmUserId?: string;
  previousPmName?: string;
  status: 'open' | 'formed' | 'dissolved';
  startedAt: number;
  deadlineAt: number;
  resolvedAt?: number;
  majorityNeeded: number;
  eligibleMpIds: string[];
  invites: GovernmentFormationInvite[];
  bids: Record<string, GovernmentFormationBid>;
  winnerUserId?: string | null;
  winnerName?: string | null;
  extraordinaryElectionId?: string | null;
}

export interface PartyChatMessage {
  id: string;
  partyCode: string;
  authorId: string;
  authorName: string;
  authorRoleLabel: string;
  authorAvatar?: string;
  authorAvatarUrl?: string;
  text: string;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface PartyRecord {
  code: string;
  presidentId?: string | null;
  presidentName?: string | null;
  vicePresidentId?: string | null;
  vicePresidentName?: string | null;
  secretaryGeneralId?: string | null;
  secretaryGeneralName?: string | null;
  boardValid?: boolean;
  alliances: string[];
  pendingAlliances?: string[];
  receivedAlliances?: string[];
  boardElection?: PartyBoardElection | null;
  /** voteSplits[electionId][houseId][memberUserId] = assignedCandidateUserId */
  voteSplits?: Record<string, Record<string, Record<string, string>>>;
  /** officialEndorsements[electionId][houseId] = informational endorsement when party has no candidates */
  officialEndorsements?: Record<string, Record<string, PartyEndorsement>>;
  /** Recent institutional log of party resignations, vote splits, and governance events */
  history?: PartyHistoryEntry[];
  rebellionMotion?: PartyRebellionMotion | null;
  leadershipElection?: PartyLeadershipElection | null;
}

export interface GovernmentBudget {
  id: string;
  cycle: number;
  title: string;
  summary: string;
  totalGBP: number;
  taxRatePct?: number;
  allocations: {
    educationGBP: number;
    justiceSecurityGBP: number;
    tradeTechGBP: number;
    devolvedTransfersGBP: number;
    publicDebtServiceGBP: number;
  };
  officeSalariesGBP?: Record<string, number>;
  stateCompanyTransfersGBP?: Record<string, number>;
  payrollPaidAt?: number;
  payrollPaidByName?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  authorId: string;
  authorName: string;
  status: 'voting' | 'approved' | 'rejected';
  yesVotes: number;
  noVotes: number;
  votedBy: string[];
  revision: number;
  auditOpinion?: BudgetAuditOpinion;
  createdAt: number;
  updatedAt: number;
}

export interface BudgetAuditOpinion {
  verdict: 'favorable' | 'reservations' | 'unfavorable';
  summary: string;
  auditorName: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
}

export interface CentralBankMinute {
  id: string;
  title: string;
  ratePct: number;
  inflationPct: number;
  summary: string;
  authorId: string;
  authorName: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
}

export interface CpsComplaint {
  id: string;
  number: string;
  title: string;
  targetUserId?: string;
  targetName: string;
  summary: string;
  status: 'pending' | 'accepted' | 'rejected' | 'sent_to_police' | 'indicted';
  decisionNote?: string;
  decidedByName?: string;
  caseId?: string;
  inquiryId?: string;
  authorId: string;
  authorName: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export type ElectoralViolationType =
  | 'boca_de_urna'
  | 'propaganda_irregular'
  | 'compra_votos_abuso'
  | 'desinformacao_eleitoral';

export type ElectoralComplaintStatus =
  | 'pending'
  | 'archived'
  | 'warning'
  | 'revoked'
  | 'ineligible';

export interface ElectoralComplaint {
  id: string;
  number: string;
  violationType: ElectoralViolationType;
  violationLabel: string;
  electionId?: string;
  electionTitle?: string;
  targetUserId?: string;
  targetName: string;
  summary: string;
  authorId: string;
  authorName: string;
  authorParty?: string;
  status: ElectoralComplaintStatus;
  decisionNote?: string;
  decidedByName?: string;
  decidedAt?: number;
  forwardedToCps?: boolean;
  cpsComplaintId?: string;
  ineligibleDays?: number;
  ineligibleUntilAt?: number;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PoliceInquiryFinding {
  id: string;
  authorName: string;
  text: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
}

export interface PoliceInquiry {
  id: string;
  number: string;
  title: string;
  targetUserId?: string;
  targetName: string;
  summary: string;
  findings: PoliceInquiryFinding[];
  status: 'open' | 'concluded_cps' | 'archived';
  officerId: string;
  officerName: string;
  complaintId?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AuditReport {
  id: string;
  number: string;
  targetType: 'ministry' | 'treasury' | 'budget' | 'tender';
  targetLabel: string;
  ministryId?: string;
  budgetId?: string;
  verdict: 'regular' | 'reservations' | 'irregular';
  summary: string;
  amountAuditedGBP?: number;
  auditorId: string;
  auditorName: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
}

export type AccountabilityJurisdiction = 'uk' | 'scotland' | 'wales' | 'northern_ireland';
export type AccountabilityVerdict = 'pending' | 'approved' | 'reservations' | 'rejected';

export interface AccountabilityReport {
  id: string;
  number: string;
  jurisdiction: AccountabilityJurisdiction;
  jurisdictionLabel: string;
  submittedById: string;
  submittedByName: string;
  submittedByRole: string;
  revenueGBP: number;
  executedExpensesGBP: number;
  transfersGBP: number;
  netBalanceGBP: number;
  budgetReferenceGBP: number;
  justification: string;
  verdict: AccountabilityVerdict;
  rulingNote?: string;
  auditorId?: string;
  auditorName?: string;
  ruledAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type BarEthicsPenalty = 'acquitted' | 'warning' | 'suspended' | 'revoked';

export interface BarEthicsCase {
  id: string;
  number: string;
  targetUserId: string;
  targetName: string;
  targetRegCode?: string;
  infractionTitle: string;
  summary: string;
  penalty: BarEthicsPenalty;
  suspendedDays?: number;
  suspendedUntilAt?: number | null;
  decisionNote: string;
  decidedById: string;
  decidedByName: string;
  createdAt: number;
  updatedAt: number;
}

export interface BarInstitutionalNote {
  id: string;
  number: string;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
}

export interface HungParliamentState {
  electionId: string;
  leadingParty: string;
  leadingSeats: number;
  totalSeats: number;
  majorityNeeded: number;
  deadlineAt: number;
  proposals: {
    id: string;
    fromParty: string;
    toParty: string;
    proposedByName: string;
    status: 'pending' | 'accepted' | 'rejected';
    createdAt: number;
  }[];
  coalitionParties: string[];
  resolved: boolean;
}

export interface FamilyLink {
  id: string;
  type: 'biologico' | 'adotivo' | 'afetivo';
  relation: 'filho' | 'pai_mae' | 'irmao';
  targetUserId: string;
  targetName: string;
  targetGender?: GenderType;
  adoptedSurname?: string;
  createdAt: number;
}

export interface SiblingRequest {
  id: string;
  fromUserId: string;
  fromName: string;
  fromSurname?: string;
  createdAt: number;
}

export interface MarriageProposal {
  id: string;
  fromUserId: string;
  fromName: string;
  fromSurname?: string;
  createdAt: number;
}

export interface UniversityDiploma {
  id: string;
  universityId: string;
  universityName: string;
  courseId: string;
  courseTitle: string;
  area?: UniversityDiscipline;
  durationLabel?: string;
  issuedByName?: string;
  verificationCode?: string;
  graduatedAt: number;
}

export interface Citizen {
  userId: string;
  uid?: string;
  politicalName: string;
  gender?: GenderType;
  ukIdNumber?: string;
  handle?: string;
  email?: string;
  party: string;
  nation: NationId;
  constituency?: string;
  originalNation?: NationId;
  originalConstituency?: string;
  avatar?: string;
  avatarUrl?: string;
  coverUrl?: string;
  coverPosition?: 'top' | 'upper' | 'center';
  slogan?: string;
  bio?: string;
  royalTitle?: string;
  royalHouseRole?: string;
  roleBadge?: string;
  verified?: boolean;
  isRoyalty: boolean;
  isRoyalMember?: boolean;
  approvalStatus: 'approved' | 'pending' | 'rejected';
  followingIds?: string[];
  pinnedPostId?: string;
  brokerageId?: string;
  bankId?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccounts?: BankAccount[];
  savingsAccount?: BankSavingsAccount;
  instantKeys?: BankInstantKey[];
  balanceGBP: number;
  savingsGBP: number;
  loanGBP: number;
  creditScore: number;
  popularity: number;
  approvedBar?: boolean;
  barApprovedAt?: number;
  barLicenseSignedBy?: string;
  barLicenseSignedById?: string;
  barLicenseSignedAt?: number;
  coursesCompleted: string[];
  universityDegree?: string;
  universityDiplomas?: UniversityDiploma[];
  ownedProperties: string[];
  residencePropertyId?: string;
  residencePropertyName?: string;
  lastRentDay?: number;
  lastDailyIncomeAt?: number;
  commercialBonusClaimed?: boolean;
  ultimoAcesso?: number;
  isOnline?: boolean;
  lastSeen?: number;
  suspended: boolean;
  suspenso?: boolean;
  motivoSuspensao?: string;
  suspensoAte?: number;
  suspensoDias?: number;
  familySurname?: string;
  maritalStatus?: 'solteiro' | 'casado' | 'divorciado';
  spouseId?: string | null;
  spouseName?: string | null;
  familyLinks?: FamilyLink[];
  marriageProposals?: MarriageProposal[];
  siblingRequests?: SiblingRequest[];
  imprisoned?: boolean;
  preso?: boolean;
  motivoPrisao?: string;
  presoAte?: number;
  prisonReason?: string;
  prisonUntilDay?: number;
  prisonOrderedBy?: string;
  lordsMandateCycle?: number;
  createdAt?: number;
  updatedAt?: number;
}

export type BillStatus =
  | 'commons_debate'
  | 'lords_review'
  | 'awaiting_royal_assent'
  | 'royal_assent_granted'
  | 'vetoed_by_crown'
  | 'rejected';

export interface BillNominalVote {
  userId: string;
  nome: string;
  party: string;
  choice: 'aye' | 'no' | 'abstain';
  votedAt: number;
}

export interface BillAmendment {
  id: string;
  title: string;
  text: string;
  authorId: string;
  authorName: string;
  authorParty: string;
  status: 'pending' | 'adopted' | 'rejected';
  yesVotes: number;
  noVotes: number;
  votedBy: string[];
  createdAt: number;
}

export interface Bill {
  id: string;
  number: string;
  title: string;
  summary: string;
  category:
    | 'economy'
    | 'budget'
    | 'constitution'
    | 'devolution'
    | 'justice'
    | 'education'
    | 'trade'
    | 'culture'
    | 'infrastructure'
    | 'communications';
  chamber: 'commons' | 'lords' | 'devolved';
  nationScope: 'uk' | NationId;
  authorId: string;
  authorName: string;
  authorParty: string;
  status: BillStatus;
  yesVotes: number;
  noVotes: number;
  abstainVotes: number;
  votedBy?: string[];
  nominalVotes?: BillNominalVote[];
  amendments?: BillAmendment[];
  regionalActionBy?: string;
  vetoReason?: string;
  royalNote?: string;
  articles?: LegalArticle[];
  formattedText?: string;
  electronicSignature?: ElectronicSignature;
  royalSeal?: RoyalSealStamp;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface ParliamentaryCPI {
  id: string;
  title: string;
  target: string;
  reason: string;
  authorId: string;
  authorName: string;
  supporters: string[];
  status: 'collecting' | 'active' | 'closed';
  createdAt: number;
}

export type ElectionOffice =
  | 'pm_commons'
  | 'commons_mps'
  | 'lords_peers'
  | 'fm_england'
  | 'fm_scotland'
  | 'fm_wales'
  | 'fm_ni'
  | 'mayor_london';

export interface ElectionCandidate {
  id?: string;
  electionId?: string;
  houseId?: ElectionContestedHouseId;
  userId: string;
  politicalName: string;
  party: string;
  nation: NationId;
  constituency: string;
  manifesto?: string;
  votesCount: number;
  status?: 'pending' | 'approved' | 'rejected' | 'revoked';
  judgmentReason?: string;
  judgedBy?: string;
  judgedAt?: number;
  createdAt?: number;
}

export type ElectionContestedHouseId =
  | 'commons'
  | 'lords'
  | 'england'
  | 'scotland'
  | 'wales'
  | 'northern_ireland';

export interface ElectionWinner {
  userId: string;
  politicalName: string;
  party: string;
  votesCount: number;
  houseId?: ElectionContestedHouseId;
  tieBreakReason?: string;
}

export interface HouseTallyRelease {
  released: boolean;
  /** Brasília datetime-local string "YYYY-MM-DDTHH:mm" scheduled by the Electoral Commission */
  releaseAt?: string;
  releasedAtMs?: number;
  releasedBy?: string;
}

export interface Election {
  id: string;
  title: string;
  office: ElectionOffice;
  seatsCount: number;
  nationScope: 'uk' | NationId;
  contestedHouses?: ElectionContestedHouseId[];
  round?: number;
  status: 'candidacy' | 'campaign' | 'voting' | 'finished';
  candidacyStart?: string;
  candidacyEnd?: string;
  judgmentStart?: string;
  judgmentEnd?: string;
  campaignStart?: string;
  campaignEnd?: string;
  votingStart?: string;
  votingEnd?: string;
  winnerId?: string;
  winnerName?: string;
  winnerParty?: string;
  winners?: ElectionWinner[];
  winnersByHouse?: Partial<Record<ElectionContestedHouseId, ElectionWinner[]>>;
  tallyReleaseByHouse?: Partial<Record<ElectionContestedHouseId, HouseTallyRelease>>;
  createdBy: string;
  candidates?: ElectionCandidate[];
  votesByHouse?: Partial<Record<ElectionContestedHouseId, Record<string, number>>>;
  totalVotesByHouse?: Partial<Record<ElectionContestedHouseId, number>>;
  blankVotesByHouse?: Partial<Record<ElectionContestedHouseId, number>>;
  votesByNation?: Partial<Record<NationId, Record<string, number>>>;
  hasVoted?: boolean;
  votedHouses?: ElectionContestedHouseId[];
  createdAt?: number;
  updatedAt?: number;
}

export type ConstitutionalInstrumentType =
  | 'seals_of_office'
  | 'letters_patent'
  | 'royal_warrant';

export type MinisterialAppointmentStatus =
  | 'awaiting_deputy_signature'
  | 'awaiting_royal_assent'
  | 'sanctioned'
  | 'revision_requested';

export interface MinisterialAppointment {
  id: string;
  scope: 'uk' | NationId;
  ministryId: string;
  ministryTitle: string;
  ministryDepartment: string;
  nomineeUserId: string;
  nomineeName: string;
  nomineeParty: string;
  recommenderUserId: string;
  recommenderName: string;
  recommenderRole: string;
  holyroodConsent?: boolean;
  dhondtParty?: string;
  dhondtQuota?: number;
  fmSignedByUserId?: string | null;
  fmSignedByName?: string | null;
  fmSignedAt?: number | null;
  dfmSignedByUserId?: string | null;
  dfmSignedByName?: string | null;
  dfmSignedAt?: number | null;
  instrumentType: ConstitutionalInstrumentType;
  status: MinisterialAppointmentStatus;
  revisionNote?: string;
  sanctionedByUserId?: string | null;
  sanctionedByName?: string | null;
  sanctionedByGender?: 'masculino' | 'feminino' | 'nao_binario';
  sanctionedAt?: number | null;
  gazetteEntryId?: string | null;
  gameDateLabel: string;
  createdAt: number;
  updatedAt: number;
}

export interface GazetteEntry {
  id: string;
  type:
    | 'royal_proclamation'
    | 'royal_assent'
    | 'act_of_parliament'
    | 'downing_street'
    | 'regional_gazette'
    | 'supreme_court'
    | 'bar_association'
    | 'electoral_commission';
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  nationScope?: 'uk' | NationId;
  isMinisterialAppointment?: boolean;
  appointmentId?: string;
  appointmentScope?: 'uk' | NationId;
  instrumentType?: ConstitutionalInstrumentType;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt?: number;
}

export interface PostComment {
  id: string;
  authorId: string;
  authorName: string;
  authorParty: string;
  authorTitle?: string;
  authorAvatar?: string;
  authorAvatarUrl?: string;
  text: string;
  createdAt: number;
}

export type PostAuthorProfileType =
  | 'personal'
  | 'government'
  | 'ministry'
  | 'crown'
  | 'supreme_court'
  | 'speaker_commons'
  | 'speaker_lords'
  | 'regional_gov'
  | 'regional_ministry'
  | 'regional_parliament'
  | 'central_bank'
  | 'cps'
  | 'scotland_yard'
  | 'electoral_commission'
  | 'audit_office'
  | 'bar_association'
  | 'notary'
  | 'party'
  | 'journal';

export type JournalCategory = 'materia' | 'opiniao' | 'urgente';

export interface AgoraPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle?: string;
  authorParty: string;
  authorTitle?: string;
  authorAvatar?: string;
  authorAvatarUrl?: string;
  authorVerified?: boolean;
  postAsType?: PostAuthorProfileType;
  postAsId?: string;
  postAsLabel?: string;
  postAsBadge?: string;
  journalCompanyId?: string;
  journalName?: string;
  journalCategory?: JournalCategory;
  repostOfId?: string;
  repostAuthorName?: string;
  repostContent?: string;
  boostedUntil?: number;
  content: string;
  imageUrl?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  tag: 'debate' | 'campanha' | 'economia' | 'coroa' | 'imprensa';
  likesCount: number;
  likedBy?: string[];
  comments?: PostComment[];
  createdAt?: number;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorParty: string;
  authorTitle?: string;
  text: string;
  createdAt?: number;
}

export interface CourtCase {
  id: string;
  number: string;
  title: string;
  type: 'judicial_review' | 'criminal_cps' | 'police_inquiry' | 'electoral_dispute' | 'crown_petition' | 'habeas_corpus';
  plaintiffId: string;
  plaintiffName: string;
  defendantName: string;
  targetUserId?: string;
  lawyerId?: string;
  lawyerName?: string;
  defenseLawyerId?: string;
  defenseLawyerName?: string;
  defenseBrief?: string;
  prisonDays?: number;
  isHabeasCorpus?: boolean;
  summary: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  status: 'filed' | 'hearing' | 'ruled';
  ruling?: string;
  rulingDocUrl?: string;
  rulingPdfName?: string;
  rulingPdfDataUrl?: string;
  judgeName?: string;
  createdAt?: number;
  updatedAt?: number;
}

export type CompanySector =
  | 'real_estate'
  | 'bank'
  | 'law_firm'
  | 'polling'
  | 'media'
  | 'education'
  | 'finance'
  | 'brokerage'
  | 'tech';

export interface CompanyEmployee {
  userId: string;
  nome: string;
  role: string;
  salaryGBP: number;
}

export interface UniversityCourse {
  id: string;
  title: string;
  area?: UniversityDiscipline;
  durationHours?: number;
  durationLabel: string;
  enrollmentFeeGBP: number;
  tuitionFeeGBP: number;
  costGBP: number;
  bonusPopularity: number;
  createdById: string;
  createdByName: string;
  enrolledUserIds: string[];
  studentGrades?: Record<string, 'cursando' | 'aprovado' | 'reprovado'>;
  endsAt?: number;
  finalized?: boolean;
  createdAt: number;
}

export interface CompanyServiceLog {
  id: string;
  actorId: string;
  actorName: string;
  title: string;
  amountGBP: number;
  createdAt: number;
}

export interface BankLoanRequest {
  id: string;
  bankId: string;
  bankName: string;
  borrowerId: string;
  borrowerName: string;
  borrowerType?: 'citizen' | 'company';
  borrowerCompanyId?: string;
  borrowerCreditScore: number;
  amountGBP: number;
  interestRatePct: number;
  remainingDebtGBP?: number;
  paidAmountGBP?: number;
  termDays?: number;
  dueAt?: number;
  collateralPropertyId?: string | null;
  collateralPropertyName?: string | null;
  collateralValueGBP?: number | null;
  collateralListingId?: string | null;
  collateralStatus?: 'none' | 'pledged' | 'released' | 'seized';
  loanLifecycleStatus?: 'pending' | 'active' | 'paid' | 'seized' | 'rejected';
  seizedAt?: number;
  seizedByName?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: number;
  respondedAt?: number;
  respondedByName?: string;
  rejectionReason?: string;
}

export type CompanyLegalType = 'ltda' | 'sa';

export interface CompanyPartner {
  userId: string;
  name: string;
  percentage: number;
}

export interface CompanyInvoice {
  id: string;
  number: string;
  description: string;
  buyerName?: string;
  amountGBP: number;
  taxRatePct: number;
  taxGBP: number;
  netGBP: number;
  issuedById: string;
  issuedByName: string;
  createdAt: number;
}

export interface CompanyRoleTemplate {
  id: string;
  title: string;
  defaultSalaryGBP: number;
}

export interface Company {
  id: string;
  companyNumber: string;
  name: string;
  sector: CompanySector;
  legalType?: CompanyLegalType;
  partners?: CompanyPartner[];
  ownerId: string;
  ownerName: string;
  isStateOwned?: boolean;
  isPublicUniversity?: boolean;
  isPublicSavingsInstitution?: boolean;
  logoUrl?: string;
  coverUrl?: string;
  presidentId?: string | null;
  presidentName?: string | null;
  authorized: boolean;
  rejected?: boolean;
  cashGBP: number;
  capitalGBP: number;
  bankId?: string;
  bankName?: string;
  fiscalStatus?: 'regular' | 'pendente';
  taxPaidGBP?: number;
  taxDebtGBP?: number;
  loanDebtGBP?: number;
  govPlantId?: string;
  govPlantTitle?: string;
  invoices?: CompanyInvoice[];
  customRoles?: CompanyRoleTemplate[];
  ticker?: string;
  ipoActive?: boolean;
  totalShares: number;
  availableShares: number;
  sharePriceGBP: number;
  shareholders?: Record<string, number>;
  costBasis?: Record<string, number>;
  priceHistory?: { day: number; price: number; ts: number }[];
  commissionPct?: number;
  openingFeeGBP?: number;
  loanInterestRatePct?: number;
  savingsInterestRatePct?: number;
  transferFeeGBP?: number;
  loanRequests?: BankLoanRequest[];
  bankLicenseStatus?: 'licensed' | 'suspended' | 'pending';
  bankAuditNotes?: string;
  bankAuditedAt?: number;
  universityEnrollmentFeeGBP?: number;
  defaultCourseFeeGBP?: number;
  enrolledStudentIds?: string[];
  regulationMinuta?: string;
  regulationUpdatedAt?: number;
  regulationUpdatedBy?: string;
  clients?: string[];
  totalClientes?: number;
  employees?: CompanyEmployee[];
  courses?: UniversityCourse[];
  serviceLogs?: CompanyServiceLog[];
  forSalePriceGBP?: number | null;
  lastDividendDay?: number;
  windsorCash5000Applied?: boolean;
  nation: NationId;
  createdAt?: number;
  updatedAt?: number;
}

export interface BankTransaction {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amountGBP: number;
  category:
    | 'transfer'
    | 'salary'
    | 'tax'
    | 'royal_grant'
    | 'christmas_gift'
    | 'company'
    | 'stock'
    | 'dividend'
    | 'brokerage'
    | 'property'
    | 'lottery'
    | 'gilts'
    | 'savings'
    | 'savings_yield'
    | 'loan';
  description: string;
  claimed: boolean;
  createdAt?: number;
}

export interface BirthCertificateParentRecord {
  userId: string;
  name: string;
  gender?: GenderType;
  relationType: 'biologico' | 'adotivo';
  familySurname?: string;
}

export interface BirthCertificateMetadata {
  childUserId: string;
  childName: string;
  childGender?: GenderType;
  birthDay?: number;
  birthMonth?: string;
  birthDayMonth?: string;
  inheritedSurname?: string;
  parents: BirthCertificateParentRecord[];
}

export interface NotaryDocument {
  id: string;
  protocol: string;
  crownNumber?: string;
  type:
    | 'contrato'
    | 'procuracao'
    | 'certidao'
    | 'casamento'
    | 'divorcio'
    | 'filiacao'
    | 'nascimento'
    | 'irmandade'
    | 'identidade_eleitoral'
    | 'passaporte';
  title: string;
  parties: string;
  body: string;
  holderUserId?: string;
  involvedUserIds?: string[];
  feePaidGBP?: number;
  birthDetails?: BirthCertificateMetadata;
  signatureStatus?: 'pending_royal' | 'signed';
  royalSignedBy?: string;
  royalSignedAt?: number;
  royalSealCode?: string;
  notarySignatureStatus?: 'pending' | 'signed';
  notarySignedBy?: string;
  notarySignedAt?: number;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  authorId: string;
  authorName: string;
  createdAt: number;
}

export interface ApprovalRating {
  userId: string;
  stance?: 'aprovo' | 'reprovo' | 'abstenho';
  stars: number;
  comment?: string;
  createdAt: number;
}

export interface OpinionPollQuestion {
  id: string;
  prompt: string;
  options: string[];
  votes: Record<string, number>;
}

export interface OpinionPoll {
  id: string;
  title?: string;
  question: string;
  options: string[];
  votes: Record<string, number>;
  questions?: OpinionPollQuestion[];
  companyId?: string;
  companyName?: string;
  votedBy: string[];
  authorName: string;
  createdAt: number;
}

export interface LotteryWinnerEntry {
  userId: string;
  playerName: string;
  username?: string;
  ticketId: string;
  ticketNumber: string;
  sealHash: string;
  numbers: number[];
  matchedCount: number;
  prizeTier: 1 | 2;
  prizeGBP: number;
  bankName?: string;
}

export interface LotteryDrawRecord {
  editionId: string;
  editionTitle: string;
  mode: 'new_year_2027' | 'regular';
  winningNumbers: number[];
  firstPrizeGBP: number;
  secondPrizeGBP: number;
  totalTickets: number;
  guaranteedSpecialPayout?: boolean;
  firstWinners: LotteryWinnerEntry[];
  secondWinners: LotteryWinnerEntry[];
  drawnById: string;
  drawnByName: string;
  drawnAt: number;
}

export interface LotteryState {
  editionId: string;
  editionTitle: string;
  badgeLabel: string;
  mode: 'new_year_2027' | 'regular';
  status: 'open' | 'drawn';
  firstPrizeGBP: number;
  secondPrizeGBP: number;
  ticketPriceGBP: number;
  isFree: boolean;
  drawDateLabel: string;
  maxTicketsPerMandate: number;
  mandateCycle: number;
  sealed: boolean;
  allowCustomNumbers?: boolean;
  totalTicketsIssued?: number;
  nextSequence?: number;
  winningNumbers?: number[];
  lastDraw?: LotteryDrawRecord | null;
  history?: LotteryDrawRecord[];
}

export interface LotteryTicket {
  id: string;
  userId: string;
  playerName: string;
  username?: string;
  ticketNumber: string;
  sealHash: string;
  editionId: string;
  editionTitle?: string;
  numbers: number[];
  isFree?: boolean;
  pricePaidGBP?: number;
  day: number;
  createdAt: number;
}

export interface ChristmasClaim {
  userId: string;
  day: number;
  giftKey: string;
  locationName: string;
  rewardGBP: number;
  createdAt?: number;
}

export interface IncorporationCertificate {
  id: string;
  crn: string;
  userId: string;
  userName: string;
  sector: CompanySector;
  legalType?: CompanyLegalType;
  status: 'pending' | 'approved' | 'rejected' | 'used';
  approvedBy?: string;
  approvedAt?: number;
  companyId?: string;
  companyName?: string;
  createdAt: number;
}

export type BankInstantKeyType = 'handle' | 'citizen_id' | 'random';

export interface BankInstantKey {
  id: string;
  type: BankInstantKeyType;
  value: string;
  createdAt: number;
}

export interface BankAccount {
  id: string;
  bankId: string;
  bankName: string;
  branchCode?: string;
  accountNumber: string;
  isPrimary: boolean;
  openedAt: number;
}

export interface BankSavingsAccount {
  opened: boolean;
  bankId: string;
  bankName: string;
  branchCode?: string;
  accountNumber: string;
  balanceGBP: number;
  totalYieldGBP: number;
  interestRatePct: number;
  openedAt: number;
  lastYieldAt: number;
  lastYieldAmountGBP?: number;
}

export interface PropertyRentalListing {
  id: string;
  propertyId: string;
  propertyName: string;
  location: string;
  city?: string;
  address?: string;
  nation: NationId;
  tier: string;
  projectId?: string;
  constructionCostGBP?: number;
  estimatedValueGBP?: number;
  ownerId: string;
  ownerName: string;
  ownerCompanyId?: string | null;
  ownerCompanyName?: string | null;
  isCompanyBuilt?: boolean;
  forRent: boolean;
  rentPriceGBP: number;
  rentIntervalDays?: number;
  tenantId?: string | null;
  tenantName?: string | null;
  rentedAt?: number | null;
  lastRentChargedAt?: number | null;
  forSale?: boolean;
  salePriceGBP?: number;
  mortgagedLoanId?: string | null;
  mortgagedBankId?: string | null;
  mortgagedBankName?: string | null;
  seizedFromUserId?: string | null;
  seizedFromName?: string | null;
  seizedAt?: number | null;
  updatedAt: number;
}

export interface GameSnapshot {
  adminClaimed: boolean;
  currentUser: Citizen | null;
  world: WorldState;
  citizensCount?: number;
  citizens?: Citizen[];
  bills?: Bill[];
  cpis?: ParliamentaryCPI[];
  elections?: Election[];
  internalElections?: InternalElection[];
  gazette?: GazetteEntry[];
  posts?: AgoraPost[];
  chats?: Record<string, ChatMessage[]>;
  courtCases?: CourtCase[];
  companies?: Company[];
  incorporationCertificates?: IncorporationCertificate[];
  transactions?: BankTransaction[];
  treasuryTransactions?: BankTransaction[];
  notaryDocs?: NotaryDocument[];
  propertyRentals?: PropertyRentalListing[];
  openContracts?: OpenContract[];
  mandateAudits?: MandateAuditRecord[];
  approvals?: ApprovalRating[];
  polls?: OpinionPoll[];
  lotteryTickets?: LotteryTicket[];
  claims?: ChristmasClaim[];
  notifications?: AppNotification[];
  barExams?: BarExam[];
  livePlenarySessions?: Partial<Record<PlenaryInstitutionId, LivePlenarySession>>;
  sessionToken?: string;
  recoveryCode?: string;
}

export interface BarExamQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

export interface BarExamAttempt {
  userId: string;
  politicalName: string;
  answers: number[];
  correctCount: number;
  totalQuestions: number;
  scorePct: number;
  passed: boolean;
  submittedAt: number;
}

export interface BarExam {
  id: string;
  title: string;
  description?: string;
  minScorePct: number;
  deadlineAt?: number | null;
  status: 'open' | 'closed';
  questions: BarExamQuestion[];
  attempts: BarExamAttempt[];
  createdBy: string;
  createdByName: string;
  createdAt: number;
  closedAt?: number | null;
}

export type PlenaryInstitutionId =
  | 'commons'
  | 'lords'
  | 'scotland'
  | 'wales'
  | 'northern_ireland'
  | 'supreme_court'
  | 'electoral_commission';

export interface PlenarySpeaker {
  slot: number; // 1 to 4
  userId: string;
  name: string;
  role: string;
  avatarUrl?: string;
  avatar?: string;
  joinedAt: number;
  isMuted?: boolean;
}

export interface PlenaryQueueItem {
  id: string;
  userId: string;
  name: string;
  role: string;
  avatarUrl?: string;
  avatar?: string;
  requestedAt: number;
}

export interface PlenaryMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  avatarUrl?: string;
  avatar?: string;
  text: string;
  createdAt: number;
}

export interface PlenaryMember {
  userId: string;
  name: string;
  role: string;
  party?: string;
}

export interface PlenaryAttendanceRecord {
  userId: string;
  name: string;
  role: string;
  party?: string;
  registeredAt: number;
}

export type PlenaryVoteChoice = 'yes' | 'no' | 'abstain' | 'grant' | 'deny';

export interface PlenaryNominalVoteRecord {
  userId: string;
  name: string;
  role: string;
  party?: string;
  choice: PlenaryVoteChoice;
  votedAt: number;
}

export type PlenaryAgendaItemType = 'bill' | 'court_case' | 'election_candidate' | 'custom';

export interface PlenaryActiveVote {
  id: string;
  itemType: PlenaryAgendaItemType;
  itemId?: string;
  electionId?: string;
  candidateUserId?: string;
  itemNumber?: string;
  title: string;
  summary?: string;
  mode: 'legislative' | 'judicial';
  openedAt: number;
  openedById: string;
  openedByName: string;
  votes: PlenaryNominalVoteRecord[];
}

export interface PlenaryDeliberationRecord {
  id: string;
  itemType: PlenaryAgendaItemType;
  itemId?: string;
  itemNumber?: string;
  title: string;
  mode: 'legislative' | 'judicial';
  yesOrGrantCount: number;
  noOrDenyCount: number;
  abstainCount: number;
  resultLabel: string;
  approved: boolean;
  nominalVotes: PlenaryNominalVoteRecord[];
  closedAt: number;
}

export interface LivePlenarySession {
  institutionId: PlenaryInstitutionId;
  title: string;
  customName?: string;
  isOpen: boolean;
  activeTopic?: string;
  openedAt?: number;
  presidedById?: string;
  presidedByName?: string;
  presidedByRole?: string;
  attendance?: PlenaryAttendanceRecord[];
  activeVote?: PlenaryActiveVote | null;
  deliberations?: PlenaryDeliberationRecord[];
  speakers: PlenarySpeaker[];
  queue: PlenaryQueueItem[];
  messages: PlenaryMessage[];
  updatedAt: number;
}

export type InternalElectionInstitutionKey =
  | 'commons_leadership'
  | 'union_pm'
  | 'lords_leadership'
  | 'supreme_court_leadership'
  | 'bar_association_leadership'
  | 'scotland_leadership'
  | 'scotland_fm'
  | 'wales_leadership'
  | 'wales_fm'
  | 'northern_ireland_leadership'
  | 'northern_ireland_fm';

export type InternalElectionTargetRole = 'president' | 'vice' | 'pm' | 'fm';

export type InternalElectionPhase = 'candidacy' | 'voting' | 'simultaneous' | 'finished';

export interface InternalElectionCandidate {
  id: string;
  userId: string;
  politicalName: string;
  party: string;
  avatar?: string;
  avatarUrl?: string;
  targetRole: InternalElectionTargetRole;
  manifesto?: string;
  votesCount: number;
  registeredAt: number;
}

export interface InternalElectionBallot {
  userId: string;
  voterName: string;
  targetRole: InternalElectionTargetRole;
  candidateId: string;
  votedAt: number;
}

export interface InternalElection {
  id: string;
  institutionKey: InternalElectionInstitutionKey;
  institutionName: string;
  title: string;
  notes?: string;
  roles: InternalElectionTargetRole[];
  phase: InternalElectionPhase;
  openedById: string;
  openedByName: string;
  candidates: InternalElectionCandidate[];
  ballots: InternalElectionBallot[];
  winners?: Partial<
    Record<
      InternalElectionTargetRole,
      {
        userId: string;
        politicalName: string;
        party: string;
        votesCount: number;
      }
    >
  >;
  createdAt: number;
  closedAt?: number;
  updatedAt: number;
}

