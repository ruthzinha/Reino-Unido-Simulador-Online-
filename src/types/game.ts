import type { NationId, UniversityDiscipline } from '../data/ukData';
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

export interface DevolvedNationState {
  firstMinisterId?: string | null;
  firstMinisterName?: string | null;
  treasuryBalance: number;
  taxRate: number;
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
  title: string;
  scheduledDate: string;
  scheduledTime: string;
  presidingName: string;
  attendees: string[];
  agendaSummary: string[];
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
  companyFoundationFeeGBP: number;
  parliamentDissolved: boolean;
  pmUserId?: string | null;
  pmName?: string | null;
  deputyPmUserId?: string | null;
  deputyPmName?: string | null;
  speakerCommonsUserId?: string | null;
  speakerCommonsName?: string | null;
  lordSpeakerUserId?: string | null;
  lordSpeakerName?: string | null;
  supremeCourtPresidentId?: string | null;
  supremeCourtPresidentName?: string | null;
  centralBankGovernorId?: string | null;
  centralBankGovernorName?: string | null;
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
  policeInquiries?: PoliceInquiry[];
  mandateDurationDays?: number;
  mandateStartedDay?: number;
  mandateAudits?: MandateAuditRecord[];
  openContracts?: OpenContract[];
  auditReports?: AuditReport[];
  parties?: Record<string, PartyRecord>;
  hungParliament?: HungParliamentState | null;
  christmasMode: boolean;
  updatedAt?: number;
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
  boardElection?: PartyBoardElection | null;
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
  avatar?: string;
  avatarUrl?: string;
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
  balanceGBP: number;
  savingsGBP: number;
  loanGBP: number;
  creditScore: number;
  popularity: number;
  approvedBar?: boolean;
  coursesCompleted: string[];
  universityDegree?: string;
  universityDiplomas?: UniversityDiploma[];
  ownedProperties: string[];
  residencePropertyId?: string;
  residencePropertyName?: string;
  lastRentDay?: number;
  suspended: boolean;
  familySurname?: string;
  maritalStatus?: 'solteiro' | 'casado' | 'divorciado';
  spouseId?: string | null;
  spouseName?: string | null;
  familyLinks?: FamilyLink[];
  marriageProposals?: MarriageProposal[];
  siblingRequests?: SiblingRequest[];
  imprisoned?: boolean;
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

export interface Bill {
  id: string;
  number: string;
  title: string;
  summary: string;
  category: 'economy' | 'budget' | 'constitution' | 'devolution' | 'justice' | 'education' | 'trade';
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
  | 'fm_scotland'
  | 'fm_wales'
  | 'fm_ni'
  | 'mayor_london';

export interface ElectionCandidate {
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

export interface Election {
  id: string;
  title: string;
  office: ElectionOffice;
  seatsCount: number;
  nationScope: 'uk' | NationId;
  status: 'candidacy' | 'campaign' | 'voting' | 'finished';
  candidacyStart?: string;
  candidacyEnd?: string;
  campaignStart?: string;
  campaignEnd?: string;
  votingStart?: string;
  votingEnd?: string;
  winnerId?: string;
  winnerName?: string;
  winnerParty?: string;
  winners?: { userId: string; politicalName: string; party: string; votesCount: number }[];
  createdBy: string;
  candidates?: ElectionCandidate[];
  votesByNation?: Partial<Record<NationId, Record<string, number>>>;
  hasVoted?: boolean;
  createdAt?: number;
  updatedAt?: number;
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
    | 'electoral_commission';
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  nationScope?: 'uk' | NationId;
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
  | 'central_bank'
  | 'cps'
  | 'scotland_yard'
  | 'electoral_commission'
  | 'audit_office'
  | 'party'
  | 'journal';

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

export interface Company {
  id: string;
  companyNumber: string;
  name: string;
  sector: CompanySector;
  ownerId: string;
  ownerName: string;
  isStateOwned?: boolean;
  isPublicUniversity?: boolean;
  presidentId?: string | null;
  presidentName?: string | null;
  authorized: boolean;
  rejected?: boolean;
  cashGBP: number;
  capitalGBP: number;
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
  universityEnrollmentFeeGBP?: number;
  defaultCourseFeeGBP?: number;
  enrolledStudentIds?: string[];
  regulationMinuta?: string;
  regulationUpdatedAt?: number;
  regulationUpdatedBy?: string;
  clients?: string[];
  employees?: CompanyEmployee[];
  courses?: UniversityCourse[];
  serviceLogs?: CompanyServiceLog[];
  forSalePriceGBP?: number | null;
  lastDividendDay?: number;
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
    | 'lottery';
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
  inheritedSurname?: string;
  parents: BirthCertificateParentRecord[];
}

export interface NotaryDocument {
  id: string;
  protocol: string;
  type: 'contrato' | 'procuracao' | 'certidao' | 'casamento' | 'divorcio' | 'filiacao' | 'nascimento' | 'irmandade';
  title: string;
  parties: string;
  body: string;
  involvedUserIds?: string[];
  feePaidGBP?: number;
  birthDetails?: BirthCertificateMetadata;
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

export interface OpinionPoll {
  id: string;
  question: string;
  options: string[];
  votes: Record<string, number>;
  votedBy: string[];
  authorName: string;
  createdAt: number;
}

export interface LotteryTicket {
  id: string;
  userId: string;
  playerName: string;
  numbers: number[];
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
  status: 'pending' | 'approved' | 'rejected' | 'used';
  approvedBy?: string;
  approvedAt?: number;
  companyId?: string;
  companyName?: string;
  createdAt: number;
}

export interface BankAccount {
  id: string;
  bankId: string;
  bankName: string;
  accountNumber: string;
  isPrimary: boolean;
  openedAt: number;
}

export interface PropertyRentalListing {
  id: string;
  propertyId: string;
  propertyName: string;
  location: string;
  nation: NationId;
  tier: string;
  ownerId: string;
  ownerName: string;
  forRent: boolean;
  rentPriceGBP: number;
  tenantId?: string | null;
  tenantName?: string | null;
  rentedAt?: number;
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
  gazette?: GazetteEntry[];
  posts?: AgoraPost[];
  chats?: Record<string, ChatMessage[]>;
  courtCases?: CourtCase[];
  companies?: Company[];
  incorporationCertificates?: IncorporationCertificate[];
  transactions?: BankTransaction[];
  notaryDocs?: NotaryDocument[];
  propertyRentals?: PropertyRentalListing[];
  openContracts?: OpenContract[];
  mandateAudits?: MandateAuditRecord[];
  approvals?: ApprovalRating[];
  polls?: OpinionPoll[];
  lotteryTickets?: LotteryTicket[];
  claims?: ChristmasClaim[];
  notifications?: AppNotification[];
  sessionToken?: string;
  recoveryCode?: string;
}
