import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.resolve(DATA_DIR, 'reino_unido_state.json');
const FIREBASE_CONFIG_FILE = path.resolve(DATA_DIR, 'firebase_runtime_config.json');
const SECRET_FILE = path.resolve(DATA_DIR, '.session_secret');

function getOrCreateSessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(SECRET_FILE)) {
      const s = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (s.length >= 32) return s;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, 'utf8');
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = getOrCreateSessionSecret();
const COOKIE_NAME = 'reino_unido_sid';

type NationId = 'england' | 'scotland' | 'wales' | 'northern_ireland';

const COMMONS_CAP = 7;
const LORDS_CAP = 7;
const DEVOLVED_CAP = 7;

const ORGAN_CAPS: Record<string, number> = {
  supremeCourt: 5,
  cps: 3,
  scotlandYard: 3,
  auditOffice: 3,
  electoralCommission: 3,
  monetaryCommittee: 3,
};

type GenderType = 'masculino' | 'feminino' | 'nao_binario';
type LegislativeHouseId = 'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland';
type MinutaType =
  | 'bill_draft'
  | 'decree_draft'
  | 'royal_council_order'
  | 'appointment_dismissal'
  | 'public_consultation'
  | 'government_plan'
  | 'budget_finance';

const VALID_MINISTRIES = [
  { id: 'treasury', department: 'Tesouro de Sua Majestade' },
  { id: 'home', department: 'Ministério do Interior & Segurança' },
  { id: 'justice', department: 'Ministério da Justiça' },
  { id: 'education', department: 'Educação' },
  { id: 'trade', department: 'Secretaria de Negócios, Comércio & Habitação' },
];

const MINUTA_TYPE_LABELS: Record<MinutaType, string> = {
  bill_draft: 'Minuta de Projeto de Lei do Governo',
  decree_draft: 'Minuta de Decreto Executivo',
  royal_council_order: 'Minuta de Ordem do Conselho Real',
  appointment_dismissal: 'Minuta de Nomeação ou Exoneração',
  public_consultation: 'Documento de Consulta Pública',
  government_plan: 'Plano Oficial de Governo',
  budget_finance: 'Minuta de Orçamento e Finanças',
};

interface SeatHolder {
  userId: string;
  nome: string;
  party: string;
  nation: NationId;
  constituency?: string;
  roleTitle?: string;
  appointedDay: number;
}

interface SabatinaEntry {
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

interface StoredLegislativeSession {
  id: string;
  house: LegislativeHouseId;
  houseLabel: string;
  title: string;
  scheduledDate: string;
  scheduledTime: string;
  agendaBillIds: string[];
  agendaNotes?: string;
  quorumRequired: number;
  attendees: { userId: string; nome: string; party: string; markedAt: number }[];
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

interface StoredSessionMinutes {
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

interface StoredMinisterialMinuta {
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

interface StoredCitizen {
  userId: string;
  politicalName: string;
  gender?: GenderType;
  ukIdNumber?: string;
  handle?: string;
  email?: string;
  party: string;
  nation: NationId;
  constituency: string;
  originalNation?: NationId;
  originalConstituency?: string;
  avatar: string;
  avatarUrl?: string;
  coverUrl?: string;
  coverPosition?: 'top' | 'upper' | 'center';
  slogan: string;
  bio: string;
  royalTitle: string;
  royalHouseRole?: string;
  roleBadge: string;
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
  bankAccounts?: {
    id: string;
    bankId: string;
    bankName: string;
    accountNumber: string;
    isPrimary: boolean;
    openedAt: number;
  }[];
  savingsAccount?: {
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
  };
  balanceGBP: number;
  commercialBonusClaimed?: boolean;
  savingsGBP: number;
  loanGBP: number;
  creditScore: number;
  popularity: number;
  approvedBar: boolean;
  barApprovedAt?: number;
  barLicenseSignedBy?: string;
  barLicenseSignedById?: string;
  barLicenseSignedAt?: number;
  coursesCompleted: string[];
  universityDegree: string;
  universityDiplomas?: {
    id: string;
    universityId: string;
    universityName: string;
    courseId: string;
    courseTitle: string;
    area?: string;
    durationLabel?: string;
    issuedByName?: string;
    verificationCode?: string;
    graduatedAt: number;
  }[];
  ownedProperties: string[];
  residencePropertyId?: string;
  residencePropertyName?: string;
  lastRentDay: number;
  suspended: boolean;
  familySurname?: string;
  maritalStatus?: 'solteiro' | 'casado' | 'divorciado';
  spouseId?: string | null;
  spouseName?: string | null;
  familyLinks?: {
    id: string;
    type: 'biologico' | 'adotivo' | 'afetivo';
    relation: 'filho' | 'pai_mae' | 'irmao';
    targetUserId: string;
    targetName: string;
    adoptedSurname?: string;
    createdAt: number;
  }[];
  marriageProposals?: {
    id: string;
    fromUserId: string;
    fromName: string;
    fromSurname?: string;
    createdAt: number;
  }[];
  siblingRequests?: {
    id: string;
    fromUserId: string;
    fromName: string;
    fromSurname?: string;
    createdAt: number;
  }[];
  imprisoned?: boolean;
  preso?: boolean;
  motivoPrisao?: string;
  prisonReason?: string;
  presoAte?: number;
  prisonUntilDay?: number;
  prisonOrderedBy?: string;
  lordsMandateCycle?: number;
  createdAt: number;
  updatedAt: number;
}

interface StoredLegalArticle {
  id: string;
  caput: string;
  incisos: { id: string; text: string }[];
  paragraphs: { id: string; isUnique?: boolean; text: string; incisos: { id: string; text: string }[] }[];
}

interface StoredElectronicSignature {
  signerId: string;
  signerName: string;
  signerRole: string;
  signedAt: number;
  verificationCode: string;
}

interface StoredRoyalSeal {
  monarchName: string;
  titleLabel: string;
  stampedAt: number;
  actType: 'royal_assent' | 'royal_veto' | 'royal_decree';
  sealCode: string;
}

interface StoredBill {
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
  status: 'commons_debate' | 'lords_review' | 'awaiting_royal_assent' | 'royal_assent_granted' | 'vetoed_by_crown' | 'rejected';
  yesVotes: number;
  noVotes: number;
  abstainVotes: number;
  royalNote?: string;
  articles?: StoredLegalArticle[];
  formattedText?: string;
  electronicSignature?: StoredElectronicSignature;
  royalSeal?: StoredRoyalSeal;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

interface StoredCPI {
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

interface StoredElectionCandidate {
  userId: string;
  politicalName: string;
  party: string;
  nation: NationId;
  constituency: string;
  manifesto: string;
  votesCount: number;
  status?: 'pending' | 'approved' | 'rejected' | 'revoked';
  judgmentReason?: string;
  judgedBy?: string;
  judgedAt?: number;
  createdAt: number;
}

interface StoredElection {
  id: string;
  title: string;
  office: 'commons_mps' | 'lords_peers' | 'fm_england' | 'fm_scotland' | 'fm_wales' | 'fm_ni' | 'mayor_london';
  seatsCount: number;
  nationScope: 'uk' | NationId;
  contestedHouses?: ('commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland')[];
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
  winners?: { userId: string; politicalName: string; party: string; votesCount: number }[];
  createdBy: string;
  candidates: StoredElectionCandidate[];
  ballots: Record<string, string>;
  createdAt: number;
  updatedAt: number;
}

interface StoredGazette {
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
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
}

interface StoredPostComment {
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

interface StoredPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle?: string;
  authorParty: string;
  authorTitle?: string;
  authorAvatar?: string;
  authorAvatarUrl?: string;
  authorVerified?: boolean;
  postAsType?:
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
  postAsId?: string;
  postAsLabel?: string;
  postAsBadge?: string;
  journalCompanyId?: string;
  journalName?: string;
  journalCategory?: 'materia' | 'opiniao' | 'urgente';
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
  likedBy: string[];
  comments?: StoredPostComment[];
  createdAt: number;
}

interface StoredChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorParty: string;
  authorTitle?: string;
  text: string;
  createdAt: number;
}

interface StoredCourtCase {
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
  createdAt: number;
  updatedAt: number;
}

type CompanySector =
  | 'real_estate'
  | 'bank'
  | 'law_firm'
  | 'polling'
  | 'media'
  | 'education'
  | 'finance'
  | 'brokerage'
  | 'tech';

interface StoredUniversityCourse {
  id: string;
  title: string;
  area?: string;
  durationHours?: number;
  durationLabel: string;
  enrollmentFeeGBP?: number;
  tuitionFeeGBP?: number;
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

interface StoredCompanyServiceLog {
  id: string;
  actorId: string;
  actorName: string;
  title: string;
  amountGBP: number;
  createdAt: number;
}

interface StoredCompany {
  id: string;
  companyNumber: string;
  name: string;
  sector: CompanySector;
  ownerId: string;
  ownerName: string;
  isStateOwned?: boolean;
  isPublicSavingsInstitution?: boolean;
  totalClientes?: number;
  logoUrl?: string;
  bankLicenseStatus?: 'licensed' | 'suspended';
  isPublicUniversity?: boolean;
  presidentId?: string | null;
  presidentName?: string | null;
  authorized?: boolean;
  rejected?: boolean;
  cashGBP?: number;
  capitalGBP: number;
  ticker?: string;
  ipoActive?: boolean;
  totalShares?: number;
  availableShares?: number;
  sharePriceGBP: number;
  shareholders: Record<string, number>;
  costBasis?: Record<string, number>;
  priceHistory?: { day: number; price: number; ts: number }[];
  commissionPct?: number;
  openingFeeGBP?: number;
  transferFeeGBP?: number;
  loanInterestRatePct?: number;
  savingsInterestRatePct?: number;
  windsorCash5000Applied?: boolean;
  universityEnrollmentFeeGBP?: number;
  defaultCourseFeeGBP?: number;
  enrolledStudentIds?: string[];
  regulationMinuta?: string;
  regulationUpdatedAt?: number;
  regulationUpdatedBy?: string;
  clients?: string[];
  employees?: { userId: string; nome: string; role: string; salaryGBP: number }[];
  courses?: StoredUniversityCourse[];
  serviceLogs?: StoredCompanyServiceLog[];
  forSalePriceGBP?: number | null;
  lastDividendDay?: number;
  nation: NationId;
  createdAt: number;
  updatedAt: number;
}

interface StoredTransaction {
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
    | 'savings'
    | 'savings_yield';
  description: string;
  claimed: boolean;
  createdAt: number;
}

interface StoredNotaryDoc {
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
    | 'identidade'
    | 'cidadania'
    | 'titulo_eleitoral'
    | 'passaporte';
  title: string;
  parties: string;
  body: string;
  holderUserId?: string;
  involvedUserIds?: string[];
  signatureStatus?: 'pending_royal' | 'signed';
  royalSignedBy?: string;
  royalSignedAt?: number;
  royalSealCode?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  authorId: string;
  authorName: string;
  createdAt: number;
}

interface StoredApproval {
  userId: string;
  stance?: 'aprovo' | 'reprovo' | 'abstenho';
  stars: number;
  comment?: string;
  createdAt: number;
}

interface StoredPoll {
  id: string;
  question: string;
  options: string[];
  votes: Record<string, number>;
  votedBy: string[];
  authorName: string;
  createdAt: number;
}

interface StoredLotteryTicket {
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

interface StoredChristmasClaim {
  userId: string;
  day: number;
  giftKey: string;
  locationName: string;
  rewardGBP: number;
  createdAt: number;
}

interface StoredDecree {
  id: string;
  number: string;
  title: string;
  body: string;
  scope: 'uk' | NationId;
  authorId: string;
  authorName: string;
  isRoyalDecree?: boolean;
  articles?: StoredLegalArticle[];
  formattedText?: string;
  electronicSignature?: StoredElectronicSignature;
  royalSeal?: StoredRoyalSeal;
  revoked?: boolean;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
  createdAt: number;
}

interface StoredPublicTender {
  id: string;
  title: string;
  description: string;
  budgetGBP: number;
  scope: 'uk' | NationId;
  status: 'open' | 'awarded' | 'closed';
  winnerCompanyId?: string;
  winnerCompanyName?: string;
  proposals: {
    id: string;
    companyId: string;
    companyName: string;
    ownerId: string;
    bidGBP: number;
    note: string;
    createdAt: number;
  }[];
  createdAt: number;
}

interface StoredMarketFact {
  id: string;
  compId: string;
  ticker: string;
  text: string;
  changePct: number;
  createdAt: number;
}

interface StoredNotification {
  id: string;
  toUserId: string;
  title: string;
  body: string;
  tabTarget?: string;
  readBy: string[];
  createdAt: number;
}

interface StoredPartyBoardElection {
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

interface StoredPartyRecord {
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
  boardElection?: StoredPartyBoardElection | null;
}

interface StoredGovernmentBudget {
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
  auditOpinion?: {
    verdict: 'favorable' | 'reservations' | 'unfavorable';
    summary: string;
    auditorName: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
    createdAt: number;
  };
  createdAt: number;
  updatedAt: number;
}

interface StoredHungParliament {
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

interface StoredWorld {
  epoch: number;
  day: number;
  cycle: number;
  monarchName: string;
  crownSpeech: string;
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
  lotteryState?: {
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
    lastDraw?: any;
    history?: any[];
  } | null;
  companyFoundationFeeGBP: number;
  parliamentDissolved: boolean;
  pmUserId: string;
  pmName: string;
  deputyPmUserId: string;
  deputyPmName: string;
  speakerCommonsUserId: string;
  speakerCommonsName: string;
  lordSpeakerUserId: string;
  lordSpeakerName: string;
  supremeCourtPresidentId: string;
  supremeCourtPresidentName: string;
  supremeCourtVicePresidentId?: string | null;
  scotlandYardPresidentId?: string | null;
  scotlandYardVicePresidentId?: string | null;
  centralBankGovernorId?: string;
  centralBankGovernorName?: string;
  barPresidentId?: string;
  barPresidentName?: string;
  barVicePresidentId?: string;
  barVicePresidentName?: string;
  cabinet: Record<string, { userId: string; nome: string; party: string; appointedDay: number }>;
  commonsSeats: SeatHolder[];
  lordsSeats: SeatHolder[];
  devolvedSeats: Record<NationId, SeatHolder[]>;
  supremeCourt: SeatHolder[];
  cps: SeatHolder[];
  scotlandYard: SeatHolder[];
  auditOffice: SeatHolder[];
  obrOffice?: SeatHolder[];
  electoralCommission: SeatHolder[];
  monetaryCommittee: SeatHolder[];
  organApplicants: Record<string, SeatHolder[]>;
  sabatinas: SabatinaEntry[];
  nations: Record<NationId, { firstMinisterId: string; firstMinisterName: string; treasuryBalance: number; taxRate: number }>;
  decrees?: StoredDecree[];
  tenders?: StoredPublicTender[];
  marketFacts?: StoredMarketFact[];
  budgets?: StoredGovernmentBudget[];
  legislativeSessions?: StoredLegislativeSession[];
  sessionMinutes?: StoredSessionMinutes[];
  minutas?: StoredMinisterialMinuta[];
  centralBankMinutes?: any[];
  cpsComplaints?: any[];
  electoralComplaints?: any[];
  policeInquiries?: any[];
  auditReports?: any[];
  barEthicsCases?: any[];
  barNotes?: any[];
  parties?: Record<string, StoredPartyRecord>;
  hungParliament?: StoredHungParliament | null;
  christmasMode: boolean;
  updatedAt: number;
}

const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'ruthzinha2002@gmail.com').trim().toLowerCase();

interface GameDatabase {
  adminClaimed: boolean;
  adminUserId: string;
  adminEmail: string;
  adminRecoveryHash: string;
  registeredDevices?: Record<
    string,
    { deviceId: string; userId: string; email?: string; politicalName?: string; createdAt: number }
  >;
  world: StoredWorld;
  citizens: Record<string, StoredCitizen>;
  bills: StoredBill[];
  billVotes: Record<string, Record<string, string>>;
  cpis: StoredCPI[];
  elections: StoredElection[];
  gazette: StoredGazette[];
  posts: StoredPost[];
  chats: Record<string, StoredChatMessage[]>;
  courtCases: StoredCourtCase[];
  companies: StoredCompany[];
  incorporationCertificates?: Array<{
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
  }>;
  transactions: StoredTransaction[];
  notaryDocs: StoredNotaryDoc[];
  propertyRentals?: {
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
    rentIntervalDays?: number;
    tenantId?: string | null;
    tenantName?: string | null;
    rentedAt?: number | null;
    lastRentChargedAt?: number | null;
    forSale?: boolean;
    salePriceGBP?: number;
    updatedAt: number;
  }[];
  approvals: StoredApproval[];
  polls: StoredPoll[];
  lotteryTickets: StoredLotteryTicket[];
  christmasClaims: StoredChristmasClaim[];
  notifications?: StoredNotification[];
  barExams?: any[];
}

function buildDefaultPublicUniversitiesServer(now = Date.now()): StoredCompany[] {
  const defs: {
    id: string;
    num: string;
    name: string;
    nation: NationId;
    enrollFee: number;
    courseFee: number;
    starter: { id: string; title: string; area: string; hours: number; label: string; cost: number; pop: number }[];
  }[] = [
    {
      id: 'univ_oxford',
      num: 'UNI-PUB-OXF',
      name: 'Universidade de Oxford',
      nation: 'england',
      enrollFee: 100,
      courseFee: 250,
      starter: [
        { id: 'pub_ppe', title: 'Política, Filosofia e Economia', area: 'economia', hours: 24, label: '24 horas · Formação Superior', cost: 250, pop: 25 },
        { id: 'pub_law', title: 'Direito Constitucional Britânico', area: 'direito', hours: 48, label: '48 horas · Bacharelado em Direito', cost: 300, pop: 25 },
      ],
    },
    {
      id: 'univ_cambridge',
      num: 'UNI-PUB-CAM',
      name: 'Universidade de Cambridge',
      nation: 'england',
      enrollFee: 100,
      courseFee: 300,
      starter: [
        { id: 'pub_finance', title: 'Finanças Públicas & Economia Monetária', area: 'financas', hours: 36, label: '36 horas · Pós-Graduação', cost: 350, pop: 30 },
        { id: 'pub_admin_cam', title: 'Administração Pública & Auditoria', area: 'administracao', hours: 24, label: '24 horas · Formação Superior', cost: 260, pop: 20 },
      ],
    },
    {
      id: 'univ_lse',
      num: 'UNI-PUB-LSE',
      name: 'Escola de Economia de Londres',
      nation: 'england',
      enrollFee: 80,
      courseFee: 200,
      starter: [
        { id: 'pub_journalism', title: 'Comunicação Política & Imprensa Livre', area: 'comunicacao', hours: 24, label: '24 horas · Especialização', cost: 200, pop: 15 },
      ],
    },
    {
      id: 'univ_edinburgh',
      num: 'UNI-PUB-EDI',
      name: 'Universidade de Edimburgo',
      nation: 'scotland',
      enrollFee: 80,
      courseFee: 220,
      starter: [
        { id: 'pub_devolution', title: 'Ciências Políticas & Governança Regional', area: 'ciencias_politicas', hours: 24, label: '24 horas · Mestrado Executivo', cost: 240, pop: 20 },
      ],
    },
  ];
  return defs.map((u) => ({
    id: u.id,
    companyNumber: u.num,
    name: u.name,
    sector: 'education',
    ownerId: 'system',
    ownerName: 'Coroa & Ministério da Educação',
    isStateOwned: true,
    isPublicUniversity: true,
    presidentId: null,
    presidentName: null,
    authorized: true,
    cashGBP: 15000,
    capitalGBP: 15000,
    totalShares: 1000,
    availableShares: 0,
    sharePriceGBP: 15,
    shareholders: { system: 1000 },
    universityEnrollmentFeeGBP: u.enrollFee,
    defaultCourseFeeGBP: u.courseFee,
    enrolledStudentIds: [],
    regulationMinuta: `Estatuto e Minuta Acadêmica da ${u.name}: o ingresso exige pagamento da Taxa de Matrícula/Entrada institucional e inscrição nos cursos ofertados pela Reitoria e Corpo Docente.`,
    employees: [],
    courses: u.starter.map((s) => ({
      id: s.id,
      title: s.title,
      area: s.area,
      durationHours: s.hours,
      durationLabel: s.label,
      enrollmentFeeGBP: 0,
      tuitionFeeGBP: s.cost,
      costGBP: s.cost,
      bonusPopularity: s.pop,
      createdById: 'system',
      createdByName: `Reitoria · ${u.name}`,
      enrolledUserIds: [],
      studentGrades: {},
      endsAt: now + s.hours * 3600 * 1000,
      finalized: false,
      createdAt: now,
    })),
    serviceLogs: [],
    nation: u.nation,
    createdAt: now,
    updatedAt: now,
  }));
}

const NSI_COMPANY_ID_SERVER = 'comp_nsi_public_savings';
const NSI_OFFICIAL_NAME_SERVER = 'Poupança e Investimentos Nacionais (NS&I)';
const NSI_OFFICIAL_LOGO_SERVER = '/assets/aistudio/image_7a9e07ca_56c9a566.jpg';

function buildNsiStateInstitutionServer(): StoredCompany {
  const now = Date.now();
  return {
    id: NSI_COMPANY_ID_SERVER,
    name: NSI_OFFICIAL_NAME_SERVER,
    sector: 'bank',
    nation: 'england',
    ownerId: 'system_uk_treasury',
    ownerName: 'Tesouro Nacional',
    isStateOwned: true,
    isPublicSavingsInstitution: true,
    logoUrl: NSI_OFFICIAL_LOGO_SERVER,
    companyNumber: 'CRN-NSI-0001',
    authorized: true,
    ticker: '',
    cashGBP: 50000,
    capitalGBP: 50000,
    totalShares: 0,
    availableShares: 0,
    sharePriceGBP: 0,
    ipoActive: false,
    bankLicenseStatus: 'licensed',
    savingsInterestRatePct: 4.25,
    openingFeeGBP: 0,
    transferFeeGBP: 0,
    loanInterestRatePct: 0,
    clients: [],
    totalClientes: 0,
    shareholders: {},
    priceHistory: [],
    employees: [],
    createdAt: now,
    updatedAt: now,
  };
}

function ensurePublicUniversitiesServer(companies: StoredCompany[]): StoredCompany[] {
  const defs = buildDefaultPublicUniversitiesServer();
  const nsiDef = buildNsiStateInstitutionServer();
  const byId = new Map(companies.map((c) => [c.id, c]));
  const next = companies.map((c) => {
    if (c.id === NSI_COMPANY_ID_SERVER || c.isPublicSavingsInstitution) {
      return {
        ...nsiDef,
        ...c,
        id: NSI_COMPANY_ID_SERVER,
        name: NSI_OFFICIAL_NAME_SERVER,
        ownerName: 'Tesouro Nacional',
        isStateOwned: true,
        isPublicSavingsInstitution: true,
        authorized: true,
        logoUrl: c.logoUrl || NSI_OFFICIAL_LOGO_SERVER,
        ipoActive: false,
        totalShares: 0,
        availableShares: 0,
        sharePriceGBP: 0,
        savingsInterestRatePct:
          typeof c.savingsInterestRatePct === 'number' && c.savingsInterestRatePct > 0
            ? c.savingsInterestRatePct
            : 4.25,
        totalClientes: Math.max(0, Number(c.totalClientes ?? (c.clients || []).length) || 0),
        clients: Array.isArray(c.clients) ? c.clients : [],
        employees: Array.isArray(c.employees) ? c.employees : [],
      };
    }
    const def = defs.find((d) => d.id === c.id);
    if (!def) return c;
    return {
      ...def,
      ...c,
      isStateOwned: true,
      isPublicUniversity: true,
      authorized: true,
      universityEnrollmentFeeGBP: c.universityEnrollmentFeeGBP ?? def.universityEnrollmentFeeGBP,
      defaultCourseFeeGBP: c.defaultCourseFeeGBP ?? def.defaultCourseFeeGBP,
      enrolledStudentIds: Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [],
      regulationMinuta: c.regulationMinuta ?? def.regulationMinuta,
      courses: Array.isArray(c.courses) && c.courses.length > 0 ? c.courses : def.courses,
      employees: Array.isArray(c.employees) ? c.employees : [],
    };
  });
  for (const d of defs) {
    if (!byId.has(d.id)) next.push(d);
  }
  if (!next.some((c) => c.id === NSI_COMPANY_ID_SERVER || c.isPublicSavingsInstitution)) {
    next.push(nsiDef);
  }
  return next;
}

function isUnivExecServer(comp: StoredCompany, me: StoredCitizen): boolean {
  if (comp.sector !== 'education') return false;
  if (comp.presidentId && comp.presidentId === me.userId && !me.isRoyalty) return true;
  if (comp.isPublicUniversity || comp.isStateOwned) {
    const isEduMin = dbState.world.cabinet?.education?.userId === me.userId && !me.isRoyalty;
    const isPm = dbState.world.pmUserId === me.userId && !me.isRoyalty;
    return Boolean(isEduMin || isPm || me.isRoyalty);
  }
  return comp.ownerId === me.userId;
}

function isUnivProfOrExecServer(comp: StoredCompany, me: StoredCitizen): boolean {
  if (isUnivExecServer(comp, me)) return true;
  return (comp.employees || []).some((e) => e.userId === me.userId);
}

function checkDiplomaForOrganServer(cit: StoredCitizen, organ: string): { ok: boolean; requirementLabel: string } {
  const reqMap: Record<string, { areas: string[]; label: string }> = {
    supremeCourt: { areas: ['direito'], label: 'Diploma em Direito' },
    cps: { areas: ['direito'], label: 'Diploma em Direito' },
    monetaryCommittee: { areas: ['economia', 'financas'], label: 'Diploma em Economia ou Finanças' },
    auditOffice: {
      areas: ['economia', 'financas', 'administracao', 'ciencias_politicas', 'direito'],
      label: 'Diploma em Economia, Finanças, Administração, Ciências Políticas ou Direito',
    },
  };
  const cfg = reqMap[organ];
  if (!cfg) return { ok: true, requirementLabel: '' };
  for (const d of cit.universityDiplomas || []) {
    const hay = `${d.courseId || ''} ${d.courseTitle || ''}`.toLowerCase();
    const inferred =
      d.area ||
      (hay.includes('direito') || hay.includes('law')
        ? 'direito'
        : hay.includes('finan') || hay.includes('contab')
        ? 'financas'
        : hay.includes('econom') || hay.includes('ppe')
        ? 'economia'
        : hay.includes('administra') || hay.includes('gest')
        ? 'administracao'
        : hay.includes('politic') || hay.includes('polític') || hay.includes('governan') || hay.includes('devolution')
        ? 'ciencias_politicas'
        : 'geral');
    if (cfg.areas.includes(inferred)) return { ok: true, requirementLabel: cfg.label };
    if ((d.courseId === 'ppe' || d.courseId === 'pub_ppe') && (cfg.areas.includes('economia') || cfg.areas.includes('ciencias_politicas'))) {
      return { ok: true, requirementLabel: cfg.label };
    }
  }
  return { ok: false, requirementLabel: cfg.label };
}

function createInitialDb(): GameDatabase {
  const now = Date.now();
  return {
    adminClaimed: false,
    adminUserId: '',
    adminEmail: DEFAULT_ADMIN_EMAIL,
    adminRecoveryHash: '',
    registeredDevices: {},
    world: {
      epoch: now,
      day: 1,
      cycle: 1,
      monarchName: 'Casa Real do Reino Unido',
      crownSpeech:
        'Meu Governo priorizará a estabilidade da Libra Esterlina, o equilíbrio orçamentário e a plena participação dos eleitores na Câmara dos Comuns, na Casa dos Lordes e nas Regiões.',
      treasuryBalance: 850000000,
      bankRate: 4.75,
      gdpGrowth: 1.8,
      inflation: 2.3,
      unemployment: 4.1,
      publicDebtPct: 97.4,
      lotteryJackpotGBP: 1000000,
      lotteryDirectorId: null,
      lotteryDirectorName: null,
      lotteryDirectorSalaryGBP: 3500,
      lotteryState: {
        editionId: 'ano_novo_2027',
        editionTitle: 'EDIÇÃO ESPECIAL DE ANO NOVO 2027',
        badgeLabel: 'Bilhete Especial Ano Novo',
        mode: 'new_year_2027',
        status: 'open',
        firstPrizeGBP: 1000000,
        secondPrizeGBP: 500000,
        ticketPriceGBP: 0,
        isFree: true,
        drawDateLabel: 'Hoje, 01/01 às 21:58 Londres',
        maxTicketsPerMandate: 1,
        mandateCycle: 1,
        sealed: true,
        allowCustomNumbers: false,
        totalTicketsIssued: 0,
        nextSequence: 1,
        history: [],
      },
      companyFoundationFeeGBP: 500,
      parliamentDissolved: false,
      pmUserId: '',
      pmName: '',
      deputyPmUserId: '',
      deputyPmName: '',
      speakerCommonsUserId: '',
      speakerCommonsName: '',
      lordSpeakerUserId: '',
      lordSpeakerName: '',
      supremeCourtPresidentId: '',
      supremeCourtPresidentName: '',
      centralBankGovernorId: '',
      centralBankGovernorName: '',
      cabinet: {},
      commonsSeats: [],
      lordsSeats: [],
      devolvedSeats: {
        england: [],
        scotland: [],
        wales: [],
        northern_ireland: [],
      },
      supremeCourt: [],
      cps: [],
      scotlandYard: [],
      auditOffice: [],
      electoralCommission: [],
      monetaryCommittee: [],
      organApplicants: {
        supremeCourt: [],
        cps: [],
        scotlandYard: [],
        auditOffice: [],
        electoralCommission: [],
        monetaryCommittee: [],
      },
      sabatinas: [],
      nations: {
        england: { firstMinisterId: '', firstMinisterName: '', treasuryBalance: 250000000, taxRate: 20 },
        scotland: { firstMinisterId: '', firstMinisterName: '', treasuryBalance: 120000000, taxRate: 21 },
        wales: { firstMinisterId: '', firstMinisterName: '', treasuryBalance: 85000000, taxRate: 20 },
        northern_ireland: { firstMinisterId: '', firstMinisterName: '', treasuryBalance: 75000000, taxRate: 20 },
      },
      decrees: [],
      tenders: [],
      marketFacts: [],
      budgets: [],
      legislativeSessions: [],
      sessionMinutes: [],
      minutas: [],
      centralBankMinutes: [],
      cpsComplaints: [],
      electoralComplaints: [],
      policeInquiries: [],
      auditReports: [],
      barEthicsCases: [],
      barNotes: [],
      parties: {
        LAB: { code: 'LAB', alliances: [] },
        CON: { code: 'CON', alliances: [] },
        LD: { code: 'LD', alliances: [] },
        SNP: { code: 'SNP', alliances: [] },
        PC: { code: 'PC', alliances: [] },
        REF: { code: 'REF', alliances: [] },
        GRN: { code: 'GRN', alliances: [] },
        DUP: { code: 'DUP', alliances: [] },
        SF: { code: 'SF', alliances: [] },
      },
      hungParliament: null,
      christmasMode: true,
      updatedAt: now,
    },
    citizens: {},
    bills: [],
    billVotes: {},
    cpis: [],
    elections: [],
    gazette: [
      {
        id: 'gaz_starter_001',
        type: 'royal_proclamation',
        title: 'Abertura da Legislatura em Westminster',
        body: 'As instituições do Reino Unido estão prontas para receber os jogadores: Câmara dos Comuns, Casa dos Lordes, 10 Downing Street, Regiões, Suprema Corte e Comissão Eleitoral.',
        authorId: 'system',
        authorName: 'Coroa Real',
        createdAt: now,
      },
    ],
    posts: [],
    chats: {
      westminster_geral: [],
      commons_plenario: [],
      royal_audience: [],
    },
    courtCases: [],
    companies: [
      {
        id: 'comp_lse_broker',
        companyNumber: 'RU-0001001',
        name: 'Banco Real da City',
        sector: 'bank',
        ownerId: 'system',
        ownerName: 'City de Londres',
        isStateOwned: true,
        authorized: true,
        cashGBP: 25000,
        capitalGBP: 25000,
        ticker: 'CITY',
        ipoActive: true,
        totalShares: 1000,
        availableShares: 400,
        sharePriceGBP: 25,
        shareholders: { system: 600 },
        costBasis: {},
        priceHistory: [{ day: 1, price: 25, ts: now }],
        commissionPct: 1.5,
        openingFeeGBP: 50,
        clients: [],
        employees: [],
        forSalePriceGBP: null,
        nation: 'england',
        createdAt: now,
        updatedAt: now,
      },
      ...buildDefaultPublicUniversitiesServer(now),
    ],
    incorporationCertificates: [],
    transactions: [],
    notaryDocs: [],
    propertyRentals: [],
    approvals: [],
    polls: [],
    lotteryTickets: [],
    christmasClaims: [],
    notifications: [],
    barExams: [],
  };
}

function makeHandle(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 20);
  return base || 'cidadao';
}

function normalizeGenderServer(raw: unknown): GenderType {
  if (raw === 'feminino' || raw === 'nao_binario' || raw === 'masculino') return raw;
  return 'masculino';
}

function formatUkIdNumberServer(uid: string, ts?: number): string {
  const yr = new Date(ts || Date.now()).getFullYear();
  const tail = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-6).padStart(6, '0');
  return `RU-${yr}-${tail}`;
}

function sanitizeExternalDocUrlServer(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 600);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function cleanPdfDataUrlServer(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('data:application/pdf;base64,')) return undefined;
  if (trimmed.length > 620_000) return undefined;
  return trimmed;
}

function cleanAttachmentInputServer(body: Record<string, unknown>) {
  const docUrl = sanitizeExternalDocUrlServer(body?.docUrl);
  const pdfDataUrl = cleanPdfDataUrlServer(body?.pdfDataUrl);
  const pdfName = pdfDataUrl ? cleanStr(body?.pdfName, 120) || 'documento.pdf' : undefined;
  return {
    ...(docUrl ? { docUrl } : {}),
    ...(pdfDataUrl ? { pdfDataUrl, pdfName } : {}),
  };
}

function getGenderedMinistryTitleServer(ministryId: string, gender: unknown): string {
  const g = normalizeGenderServer(gender);
  const sec = g === 'feminino' ? 'Secretária' : g === 'nao_binario' ? 'Secretário(a)' : 'Secretário';
  const min = g === 'feminino' ? 'Ministra' : g === 'nao_binario' ? 'Ministro(a)' : 'Ministro';
  switch (ministryId) {
    case 'treasury':
      return `${sec} do Tesouro de Sua Majestade`;
    case 'home':
      return `${min} do Interior & Segurança`;
    case 'justice':
      return `${min} da Justiça`;
    case 'education':
      return `${min} da Educação`;
    case 'trade':
      return `${sec} de Negócios, Comércio & Habitação`;
    default:
      return `${min} de Estado`;
  }
}

function sanitizeCabinetServer(raw: Record<string, { userId: string; nome: string; party: string; appointedDay: number }> | undefined) {
  const out: Record<string, { userId: string; nome: string; party: string; appointedDay: number }> = {};
  const allowed = new Set(VALID_MINISTRIES.map((m) => m.id));
  for (const [k, v] of Object.entries(raw || {})) {
    if (allowed.has(k) && v && v.userId) out[k] = v;
  }
  return out;
}

function hydrateDb(parsed: Partial<GameDatabase>): GameDatabase {
  const base = createInitialDb();
  const w = parsed.world || ({} as Partial<StoredWorld>);
  const rawCompanies = Array.isArray(parsed.companies) ? parsed.companies : [];
  const hasBank = rawCompanies.some((c) => (c.sector === 'bank' || c.sector === 'brokerage') && c.authorized !== false);
  const companiesHydrated: StoredCompany[] = rawCompanies.map((c) => ({
    ...c,
    sector: ((c.sector as string) === 'energy' ? 'real_estate' : (c.sector as string) === 'finance' ? 'bank' : c.sector) as CompanySector,
    authorized: c.authorized !== undefined ? c.authorized : true,
    cashGBP: typeof c.cashGBP === 'number' ? c.cashGBP : c.capitalGBP || 500,
    totalShares: c.totalShares || 1000,
    availableShares: c.availableShares !== undefined ? c.availableShares : 0,
    sharePriceGBP: c.sharePriceGBP || 10,
    shareholders: c.shareholders || {},
    costBasis: c.costBasis || {},
    priceHistory: Array.isArray(c.priceHistory) && c.priceHistory.length ? c.priceHistory : [{ day: w.day || 1, price: c.sharePriceGBP || 10, ts: c.createdAt || Date.now() }],
    clients: Array.isArray(c.clients) ? c.clients : [],
    employees: Array.isArray(c.employees) ? c.employees : [],
    courses: Array.isArray(c.courses) ? c.courses : [],
    serviceLogs: Array.isArray(c.serviceLogs) ? c.serviceLogs : [],
  }));
  if (!hasBank) {
    for (const defComp of base.companies) {
      if (!companiesHydrated.some((c) => c.id === defComp.id)) {
        companiesHydrated.push(defComp);
      }
    }
  }
  const companiesWithPublicUniversities = ensurePublicUniversitiesServer(companiesHydrated);
  const rawBills = Array.isArray(parsed.bills) ? parsed.bills : [];
  const billsHydrated: StoredBill[] = rawBills
    .filter((b) => b.id !== 'bill_starter_001')
    .map((b) => {
      const cat = b.category as string;
      const mappedCat: StoredBill['category'] =
        cat === 'nhs' ? 'economy' : cat === 'foreign' ? 'trade' : (b.category as StoredBill['category']);
      return { ...b, category: mappedCat };
    });
  const rawGazette = Array.isArray(parsed.gazette) ? parsed.gazette : base.gazette;
  const gazetteHydrated: StoredGazette[] = rawGazette.map((g) => {
    const mappedType = (g.type as string) === 'bbc_news' ? 'downing_street' : g.type;
    const looksLikeBar =
      mappedType === 'supreme_court' &&
      (/^Edital do Exame da Ordem:/i.test(g.title || '') ||
        /^Resultado Final do Exame da Ordem:/i.test(g.title || '') ||
        /^Aprova[cç][aã]o na Ordem dos Advogados:/i.test(g.title || '') ||
        /^Tribunal de [ÉE]tica da Ordem/i.test(g.title || '') ||
        /^Nota Institucional da Ordem dos Advogados/i.test(g.title || '') ||
        /Ordem dos Advogados/i.test(g.authorName || ''));
    return {
      ...g,
      type: looksLikeBar ? 'bar_association' : mappedType,
      authorName: looksLikeBar ? 'Ordem dos Advogados do Reino Unido' : g.authorName,
    };
  });
  return {
    ...base,
    ...parsed,
    adminEmail: (parsed.adminEmail || DEFAULT_ADMIN_EMAIL).trim().toLowerCase(),
    world: {
      ...base.world,
      ...w,
      cycle: w.cycle || 1,
      centralBankGovernorId: w.centralBankGovernorId || '',
      centralBankGovernorName: w.centralBankGovernorName || '',
      companyFoundationFeeGBP: w.companyFoundationFeeGBP ?? 500,
      commonsSeats: Array.isArray(w.commonsSeats) ? w.commonsSeats : [],
      lordsSeats: Array.isArray(w.lordsSeats) ? w.lordsSeats : [],
      devolvedSeats: { ...base.world.devolvedSeats, ...(w.devolvedSeats || {}) },
      supremeCourt: Array.isArray(w.supremeCourt) ? w.supremeCourt : [],
      cps: Array.isArray(w.cps) ? w.cps : [],
      scotlandYard: Array.isArray(w.scotlandYard) ? w.scotlandYard : [],
      auditOffice: Array.isArray(w.auditOffice) ? w.auditOffice : [],
      obrOffice: Array.isArray(w.obrOffice) ? w.obrOffice : [],
      electoralCommission: Array.isArray(w.electoralCommission) ? w.electoralCommission : [],
      monetaryCommittee: Array.isArray(w.monetaryCommittee) ? w.monetaryCommittee : [],
      organApplicants: { ...base.world.organApplicants, ...(w.organApplicants || {}) },
      sabatinas: Array.isArray(w.sabatinas) ? w.sabatinas : [],
      cabinet: sanitizeCabinetServer(w.cabinet),
      nations: { ...base.world.nations, ...(w.nations || {}) },
      decrees: Array.isArray(w.decrees) ? w.decrees : [],
      tenders: Array.isArray(w.tenders) ? w.tenders : [],
      marketFacts: Array.isArray(w.marketFacts) ? w.marketFacts : [],
      budgets: Array.isArray(w.budgets) ? w.budgets : [],
      legislativeSessions: Array.isArray(w.legislativeSessions) ? w.legislativeSessions : [],
      sessionMinutes: Array.isArray(w.sessionMinutes) ? w.sessionMinutes : [],
      minutas: Array.isArray(w.minutas) ? w.minutas : [],
      centralBankMinutes: Array.isArray(w.centralBankMinutes) ? w.centralBankMinutes : [],
      cpsComplaints: Array.isArray(w.cpsComplaints) ? w.cpsComplaints : [],
      electoralComplaints: Array.isArray(w.electoralComplaints) ? w.electoralComplaints : [],
      policeInquiries: Array.isArray(w.policeInquiries) ? w.policeInquiries : [],
      auditReports: Array.isArray(w.auditReports) ? w.auditReports : [],
      barEthicsCases: Array.isArray(w.barEthicsCases) ? w.barEthicsCases : [],
      barNotes: Array.isArray(w.barNotes) ? w.barNotes : [],
      parties: { ...base.world.parties, ...(w.parties || {}) },
      hungParliament: w.hungParliament ?? null,
    },
    citizens: Object.fromEntries(
      Object.entries(parsed.citizens || {}).map(([id, c]) => [
        id,
        {
          ...c,
          gender: normalizeGenderServer(c.gender),
          ukIdNumber: c.ukIdNumber || '',
          handle: c.handle || makeHandle(c.politicalName || 'cidadao'),
          email: c.email || (c.isRoyalty ? DEFAULT_ADMIN_EMAIL : undefined),
          avatarUrl: typeof c.avatarUrl === 'string' ? c.avatarUrl : '',
          royalHouseRole: typeof c.royalHouseRole === 'string' ? c.royalHouseRole : '',
          isRoyalMember: Boolean(c.isRoyalMember),
          verified: Boolean(c.verified || c.isRoyalty),
          followingIds: Array.isArray(c.followingIds) ? c.followingIds : [],
          approvalStatus: c.approvalStatus || 'approved',
          loanGBP: c.loanGBP ?? 0,
          popularity: c.popularity ?? 50,
          coursesCompleted: Array.isArray(c.coursesCompleted) ? c.coursesCompleted : [],
          universityDiplomas: Array.isArray(c.universityDiplomas) ? c.universityDiplomas : [],
          ownedProperties: Array.isArray(c.ownedProperties) ? c.ownedProperties : [],
          lastRentDay: c.lastRentDay ?? 0,
          familyLinks: Array.isArray(c.familyLinks) ? c.familyLinks : [],
          marriageProposals: Array.isArray(c.marriageProposals) ? c.marriageProposals : [],
          siblingRequests: Array.isArray(c.siblingRequests) ? c.siblingRequests : [],
          imprisoned: Boolean(c.imprisoned || c.preso),
          preso: Boolean(c.preso ?? c.imprisoned),
          motivoPrisao: c.motivoPrisao || c.prisonReason || '',
          prisonReason: c.prisonReason || c.motivoPrisao || '',
          presoAte: typeof c.presoAte === 'number' ? c.presoAte : undefined,
        },
      ])
    ),
    bills: billsHydrated,
    gazette: gazetteHydrated,
    companies: companiesWithPublicUniversities.map((c) =>
      /banco\s*windsor/i.test(c.name || '') && !c.windsorCash5000Applied
        ? { ...c, cashGBP: 5000, capitalGBP: Math.max(5000, c.capitalGBP || 0), windsorCash5000Applied: true }
        : c
    ),
    incorporationCertificates: Array.isArray(parsed.incorporationCertificates) ? parsed.incorporationCertificates : [],
    cpis: Array.isArray(parsed.cpis) ? parsed.cpis : [],
    posts: Array.isArray(parsed.posts)
      ? parsed.posts.map((p) => ({
          ...p,
          likedBy: Array.isArray(p.likedBy) ? p.likedBy : [],
          comments: Array.isArray(p.comments) ? p.comments : [],
        }))
      : [],
    notaryDocs: Array.isArray(parsed.notaryDocs) ? parsed.notaryDocs : [],
    propertyRentals: Array.isArray(parsed.propertyRentals) ? parsed.propertyRentals : [],
    approvals: Array.isArray(parsed.approvals) ? parsed.approvals : [],
    polls: Array.isArray(parsed.polls) ? parsed.polls : [],
    lotteryTickets: Array.isArray(parsed.lotteryTickets) ? parsed.lotteryTickets : [],
    barExams: Array.isArray(parsed.barExams) ? parsed.barExams : [],
    notifications: Array.isArray(parsed.notifications)
      ? parsed.notifications.filter((n) => n && typeof n.createdAt === 'number' && Date.now() - n.createdAt <= 3 * 24 * 60 * 60 * 1000)
      : [],
  };
}

function loadDb(): GameDatabase {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<GameDatabase>;
      if (parsed && parsed.world && parsed.citizens) {
        return hydrateDb(parsed);
      }
    }
  } catch (err) {
    console.error('Failed to read persisted state, starting fresh:', err);
  }
  const fresh = createInitialDb();
  saveDb(fresh);
  return fresh;
}

function saveDb(state: GameDatabase): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.error('Failed to save state:', err);
  }
}

const dbState: GameDatabase = loadDb();

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(secret, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function signSessionToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string | undefined): string | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { uid?: string };
    return typeof parsed.uid === 'string' && parsed.uid ? parsed.uid : null;
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function getAuthenticatedUser(req: Request): StoredCitizen | null {
  const authHeader = req.headers.authorization;
  let token: string | undefined;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    token = cookies[COOKIE_NAME];
  }
  const uid = verifySessionToken(token);
  if (!uid) return null;
  return dbState.citizens[uid] || null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 30}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

const VALID_NATIONS = new Set<NationId>(['england', 'scotland', 'wales', 'northern_ireland']);
const VALID_PARTIES = new Set(['LAB', 'CON', 'LD', 'SNP', 'PC', 'REF', 'GRN', 'DUP', 'SF', 'IND']);

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

const wsClients = new Set<WebSocket>();

interface StoredFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
  updatedAt?: number;
}

function loadFirebaseRuntimeConfig(): StoredFirebaseConfig | null {
  try {
    if (!fs.existsSync(FIREBASE_CONFIG_FILE)) return null;
    const raw = fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredFirebaseConfig>;
    if (!parsed.apiKey || !parsed.projectId || !parsed.appId) return null;
    return {
      apiKey: String(parsed.apiKey).trim(),
      authDomain: String(parsed.authDomain || `${parsed.projectId}.firebaseapp.com`).trim(),
      projectId: String(parsed.projectId).trim(),
      storageBucket: String(parsed.storageBucket || '').trim(),
      messagingSenderId: String(parsed.messagingSenderId || '').trim(),
      appId: String(parsed.appId).trim(),
      firestoreDatabaseId: parsed.firestoreDatabaseId ? String(parsed.firestoreDatabaseId).trim() : '',
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function saveFirebaseRuntimeConfig(cfg: StoredFirebaseConfig): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FIREBASE_CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

function clearFirebaseRuntimeConfig(): void {
  try {
    if (fs.existsSync(FIREBASE_CONFIG_FILE)) fs.unlinkSync(FIREBASE_CONFIG_FILE);
  } catch {
    // ignore unlink error
  }
}

function broadcastStateUpdate(): void {
  const msg = JSON.stringify({ type: 'state_update', ts: Date.now() });
  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

function broadcastFirebaseConfig(cfg: StoredFirebaseConfig | null): void {
  const msg = JSON.stringify({ type: 'firebase_config', config: cfg, ts: Date.now() });
  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

function commitAndBroadcast(): void {
  dbState.world.updatedAt = Date.now();
  saveDb(dbState);
  broadcastStateUpdate();
}

function buildUserSnapshot(me: StoredCitizen | null) {
  const citizensList = Object.values(dbState.citizens).sort((a, b) => a.createdAt - b.createdAt);
  if (!me) {
    return {
      adminClaimed: dbState.adminClaimed,
      currentUser: null,
      world: dbState.world,
      citizensCount: citizensList.length,
    };
  }
  const transactions = dbState.transactions.filter(
    (t) => me.isRoyalty || t.fromId === me.userId || t.toId === me.userId
  );
  const claims = dbState.christmasClaims.filter(
    (c) => me.isRoyalty || c.userId === me.userId
  );
  return {
    adminClaimed: dbState.adminClaimed,
    currentUser: me,
    world: dbState.world,
    citizens: citizensList,
    bills: dbState.bills.map((b) => ({
      ...b,
      votedBy: Object.keys(dbState.billVotes[b.id] || {}),
    })),
    cpis: dbState.cpis,
    elections: dbState.elections.map((e) => ({
      ...e,
      title: String(e.title || '')
        .replace(/Câmara dos Lordes\s*\(\s*Casa Alta\s*\)/gi, 'Casa dos Lordes')
        .replace(/Casa dos Lordes\s*\(\s*Casa Alta\s*\)/gi, 'Casa dos Lordes')
        .replace(/Câmara dos Lordes/gi, 'Casa dos Lordes')
        .replace(/\(\s*(?:11|9)\s*(?:Assentos?|Cadeiras?)\s*\)/gi, '')
        .replace(/\s{2,}/g, ' ')
        .trim(),
      seatsCount:
        e.office === 'commons_mps' ||
        e.office === 'lords_peers' ||
        e.seatsCount === 11 ||
        e.seatsCount === 9
          ? 7
          : e.seatsCount,
      ballots: undefined,
      hasVoted: Boolean(e.ballots[me.userId]),
    })),
    gazette: dbState.gazette,
    posts: dbState.posts.filter((p) => !p.createdAt || Date.now() - p.createdAt < 14 * 24 * 60 * 60 * 1000),
    chats: dbState.chats,
    courtCases: dbState.courtCases,
    companies: dbState.companies,
    incorporationCertificates: (dbState.incorporationCertificates || []).filter(
      (c) => me.isRoyalty || dbState.world.cabinet?.trade?.userId === me.userId || c.userId === me.userId
    ),
    transactions,
    notaryDocs: dbState.notaryDocs,
    propertyRentals: dbState.propertyRentals || [],
    approvals: dbState.approvals,
    polls: dbState.polls,
    lotteryTickets: (dbState.lotteryTickets || []).filter((t) => {
      const lotStatus = dbState.world.lotteryState?.status || 'open';
      const edId = dbState.world.lotteryState?.editionId || 'ano_novo_2027';
      if (t.userId === me.userId) return true;
      if (lotStatus !== 'open' && t.editionId === edId) return true;
      return false;
    }),
    barExams: dbState.barExams || [],
    claims,
    notifications: (dbState.notifications || []).filter(
      (n) =>
        (n.toUserId === 'all' || n.toUserId === me.userId) &&
        typeof n.createdAt === 'number' &&
        Date.now() - n.createdAt <= 3 * 24 * 60 * 60 * 1000
    ),
  };
}

function pruneExpiredNotifications(list: StoredNotification[]): StoredNotification[] {
  const now = Date.now();
  const ttl = 3 * 24 * 60 * 60 * 1000;
  return (list || []).filter((n) => n && typeof n.createdAt === 'number' && now - n.createdAt <= ttl);
}

function pushNotification(toUserId: string, title: string, body: string, tabTarget?: string): void {
  dbState.notifications = pruneExpiredNotifications(dbState.notifications || []);
  dbState.notifications.unshift({
    id: newId('notif'),
    toUserId,
    title,
    body,
    tabTarget,
    readBy: [],
    createdAt: Date.now(),
  });
  if (dbState.notifications.length > 80) {
    dbState.notifications.length = 80;
  }
}

function isCommonsMember(uid: string): boolean {
  return dbState.world.commonsSeats.some((s) => s.userId === uid);
}

function isLordsMember(uid: string): boolean {
  return dbState.world.lordsSeats.some((s) => s.userId === uid);
}

function isSupremeJudge(uid: string): boolean {
  return (
    dbState.world.supremeCourt.some((s) => s.userId === uid) ||
    dbState.world.supremeCourtPresidentId === uid ||
    dbState.world.supremeCourtVicePresidentId === uid
  );
}

function isScotlandYardMember(uid: string): boolean {
  return (
    dbState.world.scotlandYard.some((s) => s.userId === uid) ||
    dbState.world.scotlandYardPresidentId === uid ||
    dbState.world.scotlandYardVicePresidentId === uid
  );
}

function canManagePrisonServer(me: StoredCitizen): boolean {
  return Boolean(me.isRoyalty) || isScotlandYardMember(me.userId) || isSupremeJudge(me.userId);
}

function isActiveBarLawyerServer(cit: StoredCitizen | undefined | null): boolean {
  if (!cit || cit.isRoyalty || !cit.approvedBar) return false;
  const cases = (dbState.world.barEthicsCases || [])
    .filter((c) => c.targetUserId === cit.userId)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const latest = cases[0];
  if (!latest) return true;
  if (latest.penalty === 'revoked') return false;
  if (latest.penalty === 'suspended' && (!latest.suspendedUntilAt || Date.now() < latest.suspendedUntilAt)) {
    return false;
  }
  return true;
}

function isProsecutorOrPolice(uid: string): boolean {
  return dbState.world.cps.some((s) => s.userId === uid) || isScotlandYardMember(uid);
}

function isElectoralCommissioner(uid: string): boolean {
  return (dbState.world.electoralCommission || []).some((s) => s.userId === uid);
}

function isPeerageTitleServer(title?: string): boolean {
  if (!title) return false;
  return /Barão|Baronesa|Visconde|Viscondessa|Conde|Condessa|Marquês|Marquesa|Duque|Duquesa|Par do Reino/i.test(title);
}

const HOUSE_LABELS_SERVER: Record<LegislativeHouseId, string> = {
  commons: 'Câmara dos Comuns',
  lords: 'Casa dos Lordes',
  england: 'Assembleia da Grande Londres & Inglaterra',
  scotland: 'Parlamento da Escócia (Edimburgo)',
  wales: 'Parlamento do País de Gales (Cardiff)',
  northern_ireland: 'Assembleia da Irlanda do Norte (Belfast)',
};

function getHouseMetaServer(house: LegislativeHouseId) {
  const w = dbState.world;
  if (house === 'commons') {
    return {
      label: HOUSE_LABELS_SERVER.commons,
      seats: w.commonsSeats || [],
      presidingIds: [w.speakerCommonsUserId, w.pmUserId].filter(Boolean) as string[],
    };
  }
  if (house === 'lords') {
    return {
      label: HOUSE_LABELS_SERVER.lords,
      seats: w.lordsSeats || [],
      presidingIds: [w.lordSpeakerUserId, w.pmUserId].filter(Boolean) as string[],
    };
  }
  return {
    label: HOUSE_LABELS_SERVER[house],
    seats: w.devolvedSeats?.[house] || [],
    presidingIds: [w.nations?.[house]?.firstMinisterId, w.pmUserId].filter(Boolean) as string[],
  };
}

function clearUserOfficesServer(uid: string): string[] {
  const w = dbState.world;
  const vacated: string[] = [];
  if (w.pmUserId === uid) {
    w.pmUserId = '';
    w.pmName = '';
    vacated.push('Primeiro-Ministro / Chefe de Governo');
  }
  if (w.deputyPmUserId === uid) {
    w.deputyPmUserId = '';
    w.deputyPmName = '';
    vacated.push('Vice-Primeiro-Ministro');
  }
  if (w.speakerCommonsUserId === uid) {
    w.speakerCommonsUserId = '';
    w.speakerCommonsName = '';
    vacated.push('Presidência da Câmara dos Comuns');
  }
  if (w.lordSpeakerUserId === uid) {
    w.lordSpeakerUserId = '';
    w.lordSpeakerName = '';
    vacated.push('Presidência da Casa dos Lordes');
  }
  if (w.supremeCourtPresidentId === uid) {
    w.supremeCourtPresidentId = '';
    w.supremeCourtPresidentName = '';
    vacated.push('Presidência da Suprema Corte');
  }
  if (w.centralBankGovernorId === uid) {
    w.centralBankGovernorId = '';
    w.centralBankGovernorName = '';
    vacated.push('Presidência do Banco Central');
  }
  for (const [minId, entry] of Object.entries(w.cabinet || {})) {
    if (entry?.userId === uid) {
      delete w.cabinet[minId];
      vacated.push(VALID_MINISTRIES.find((m) => m.id === minId)?.department || minId);
    }
  }
  const prune = (arr: SeatHolder[], label: string) => {
    if (arr.some((s) => s.userId === uid)) vacated.push(label);
    return arr.filter((s) => s.userId !== uid);
  };
  w.commonsSeats = prune(w.commonsSeats || [], 'Câmara dos Comuns');
  w.lordsSeats = prune(w.lordsSeats || [], 'Casa dos Lordes');
  w.supremeCourt = prune(w.supremeCourt || [], 'Suprema Corte');
  w.cps = prune(w.cps || [], 'Promotoria da Coroa');
  w.scotlandYard = prune(w.scotlandYard || [], 'Polícia Metropolitana');
  w.auditOffice = prune(w.auditOffice || [], 'Tribunal de Contas');
  w.obrOffice = prune(w.obrOffice || [], 'Comitê de Responsabilidade Orçamentária');
  w.electoralCommission = prune(w.electoralCommission || [], 'Comissão Eleitoral');
  w.monetaryCommittee = prune(w.monetaryCommittee || [], 'Banco Central / Comitê Monetário');
  for (const nat of ['england', 'scotland', 'wales', 'northern_ireland'] as NationId[]) {
    w.devolvedSeats[nat] = prune(w.devolvedSeats[nat] || [], `Assembleia Regional (${nat})`);
    if (w.nations?.[nat]?.firstMinisterId === uid) {
      w.nations[nat].firstMinisterId = '';
      w.nations[nat].firstMinisterName = '';
      vacated.push(`Primeiro-Ministro Regional (${nat})`);
    }
  }
  for (const [pCode, pRec] of Object.entries(w.parties || {})) {
    if (pRec.presidentId === uid || pRec.vicePresidentId === uid || pRec.secretaryGeneralId === uid) {
      if (pRec.presidentId === uid) {
        pRec.presidentId = null;
        pRec.presidentName = null;
        pRec.boardValid = false;
      }
      if (pRec.vicePresidentId === uid) {
        pRec.vicePresidentId = null;
        pRec.vicePresidentName = null;
      }
      if (pRec.secretaryGeneralId === uid) {
        pRec.secretaryGeneralId = null;
        pRec.secretaryGeneralName = null;
      }
      vacated.push(`Mesa Diretora (${pCode})`);
    }
  }
  for (const comp of dbState.companies) {
    if (comp.presidentId === uid) {
      comp.presidentId = null;
      comp.presidentName = null;
      vacated.push(`Presidência de ${comp.name}`);
    }
  }
  return vacated;
}

const UNION_PARTIES = new Set(['LAB', 'CON', 'LD', 'REF', 'GRN']);
const REGIONAL_PARTY_NATION: Record<string, NationId> = {
  SNP: 'scotland',
  PC: 'wales',
  DUP: 'northern_ireland',
  SF: 'northern_ireland',
};

function canPartyRunInScopeServer(partyCode: string | undefined, nationScope: 'uk' | NationId): { ok: boolean; reason?: string } {
  const code = partyCode || 'IND';
  if (code === 'IND') return { ok: true };
  if (nationScope === 'uk') {
    if (!UNION_PARTIES.has(code)) {
      return { ok: false, reason: 'Partidos regionais só podem disputar eleições de sua própria Região.' };
    }
    return { ok: true };
  }
  const pNat = REGIONAL_PARTY_NATION[code];
  if (pNat) {
    if (pNat !== nationScope) {
      return { ok: false, reason: 'Este partido regional pertence a outra Região do Reino Unido.' };
    }
    return { ok: true };
  }
  return { ok: false, reason: 'Partidos da União disputam eleições do Parlamento da União (ou apoiam partidos regionais via aliança).' };
}

function requireNotImprisoned(me: StoredCitizen, res: Response): boolean {
  if (me.isRoyalty) return true;
  if (me.imprisoned || me.preso) {
    const expiredByClock = typeof me.presoAte === 'number' && me.presoAte > 0 && Date.now() >= me.presoAte;
    const expiredByDay = Boolean(me.prisonUntilDay && dbState.world.day > me.prisonUntilDay);
    if (expiredByClock || expiredByDay) {
      me.imprisoned = false;
      me.preso = false;
      me.motivoPrisao = '';
      me.prisonReason = '';
      me.presoAte = undefined;
      me.prisonUntilDay = undefined;
      me.prisonOrderedBy = '';
      return true;
    }
    res.status(403).json({
      error: `Você está cumprindo pena na Penitenciária de Sua Majestade (${me.motivoPrisao || me.prisonReason || 'ordem judicial'}) e não pode votar ou publicar até ser solto(a) ou obter Habeas Corpus.`,
    });
    return false;
  }
  return true;
}

const PROPERTY_PRICES: Record<
  string,
  { name: string; location: string; nation: NationId; tier: string; priceGBP: number; defaultConstituency: string }
> = {
  prop_soho: { name: 'Apartamento em Soho', location: 'Londres · Inglaterra', nation: 'england', tier: 'Residencial', priceGBP: 1200, defaultConstituency: 'Westminster & Londres' },
  prop_edinburgh: { name: 'Casa Georgiana em New Town', location: 'Edimburgo · Escócia', nation: 'scotland', tier: 'Nobre', priceGBP: 2200, defaultConstituency: 'Edimburgo & Lothian' },
  prop_cardiff: { name: 'Residência da Baía de Cardiff', location: 'Cardiff · País de Gales', nation: 'wales', tier: 'Executivo', priceGBP: 1800, defaultConstituency: 'Cardiff & Glamorgan' },
  prop_belfast: { name: 'Sobrado no Bairro da Catedral', location: 'Belfast · Irlanda do Norte', nation: 'northern_ireland', tier: 'Histórico', priceGBP: 1600, defaultConstituency: 'Belfast Norte & Sul' },
  prop_kensington: { name: 'Mansão em Kensington', location: 'Londres · Inglaterra', nation: 'england', tier: 'Aristocrático', priceGBP: 5500, defaultConstituency: 'Westminster & Londres' },
  prop_highlands: { name: 'Castelo das Terras Altas', location: 'Inverness · Escócia', nation: 'scotland', tier: 'Realengo', priceGBP: 9500, defaultConstituency: 'Terras Altas & Ilhas' },
};

const COURSE_COSTS: Record<string, { title: string; costGBP: number; bonusPop: number }> = {
  ppe: { title: 'Política, Filosofia e Economia (Oxford)', costGBP: 250, bonusPop: 25 },
  law: { title: 'Direito Constitucional Britânico', costGBP: 300, bonusPop: 20 },
  finance: { title: 'Finanças Públicas & Tesouro (Cambridge)', costGBP: 350, bonusPop: 30 },
  journalism: { title: 'Comunicação Política & Imprensa (Londres)', costGBP: 200, bonusPop: 15 },
  devolution: { title: 'Governança Regional & Autonomia Parlamentar', costGBP: 240, bonusPop: 20 },
};

function cleanImageDataUrl(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (trimmed === '') return '';
  if (!trimmed.startsWith('data:image/')) return undefined;
  if (trimmed.length > maxLen) return undefined;
  return trimmed;
}

const POST_TTL_MS_SERVER = 14 * 24 * 60 * 60 * 1000;
const POST_MAX_LENGTH_SERVER = 8000;

function purgeExpiredPostsServer(): boolean {
  const cutoff = Date.now() - POST_TTL_MS_SERVER;
  const before = dbState.posts.length;
  dbState.posts = dbState.posts.filter((p) => !p.createdAt || p.createdAt > cutoff);
  return dbState.posts.length !== before;
}

async function startServer() {
  if (purgeExpiredPostsServer()) {
    commitAndBroadcast();
  }
  setInterval(() => {
    if (purgeExpiredPostsServer()) {
      commitAndBroadcast();
    }
  }, 5 * 60 * 1000);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          const expectedHost = Array.isArray(host) ? host[0] : host;
          if (originHost !== expectedHost) {
            res.status(403).json({ error: 'Origem não autorizada.' });
            return;
          }
        } catch {
          res.status(403).json({ error: 'Origem inválida.' });
          return;
        }
      }
    }
    next();
  });

  app.get('/api/state', (req: Request, res: Response) => {
    const me = getAuthenticatedUser(req);
    res.json(buildUserSnapshot(me));
  });

  // Email / Name login & registration (Admin logs in directly with email; new players require Admin approval)
  app.post('/api/register', (req: Request, res: Response) => {
    const body = req.body || {};
    let rawName = cleanStr(body.name, 80);
    let rawEmail = cleanStr(body.email, 120).toLowerCase();
    if (!rawEmail && rawName.includes('@')) {
      rawEmail = rawName.toLowerCase();
      rawName = '';
    }

    const nationRaw = cleanStr(body.nation, 24) as NationId;
    const nation: NationId = VALID_NATIONS.has(nationRaw) ? nationRaw : 'england';
    const gender = normalizeGenderServer(body.gender);
    const partyRaw = cleanStr(body.party, 16);
    const party = VALID_PARTIES.has(partyRaw) ? partyRaw : 'IND';
    const constituency = cleanStr(body.constituency, 80) || 'Westminster & Londres';
    const avatar = cleanStr(body.avatar, 16) || (!dbState.adminClaimed ? '👑' : '🇬🇧');
    const avatarUrl = cleanImageDataUrl(body.avatarUrl, 240_000) || '';
    const slogan =
      cleanStr(body.slogan, 140) ||
      (!dbState.adminClaimed
        ? 'Pela Coroa, pelo Parlamento e pelos Cidadãos do Reino Unido'
        : 'A serviço do Reino Unido');
    const adminPasscodeInput = cleanStr(body.adminPasscode, 64);
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const wantsRoyalAdminClaim = Boolean(body.claimRoyalAdmin) || (rawEmail !== '' && rawEmail === DEFAULT_ADMIN_EMAIL);
    const now = Date.now();

    if (!dbState.adminClaimed && wantsRoyalAdminClaim) {
      const displayName = rawName.length >= 2 ? rawName.slice(0, 60) : 'Família Real';
      if (envPasscode && adminPasscodeInput !== envPasscode) {
        res.status(403).json({ error: 'Código de administrador inválido.' });
        return;
      }
      const uid = newId('royal');
      const recoveryCode = `CROWN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const ownerEmail = rawEmail || DEFAULT_ADMIN_EMAIL;
      const royalCitizen: StoredCitizen = {
        userId: uid,
        politicalName: displayName,
        gender,
        ukIdNumber: '',
        handle: makeHandle(displayName),
        email: ownerEmail,
        party: 'IND',
        nation,
        constituency,
        originalNation: nation,
        originalConstituency: constituency,
        avatar,
        avatarUrl,
        slogan,
        bio: 'Família Real e Administradora do Reino Unido. Garante o cumprimento das instituições multijogador.',
        royalTitle: 'Sua Majestade · Família Real',
        royalHouseRole: 'Monarca Soberano(a)',
        roleBadge: 'Família Real · Administradora',
        verified: true,
        isRoyalty: true,
        isRoyalMember: true,
        approvalStatus: 'approved',
        followingIds: [],
        balanceGBP: 150000,
        savingsGBP: 0,
        loanGBP: 0,
        creditScore: 999,
        popularity: 85,
        approvedBar: false,
        coursesCompleted: ['ppe'],
        universityDegree: 'Política, Filosofia e Economia (Oxford)',
        universityDiplomas: [],
        ownedProperties: ['prop_kensington'],
        lastRentDay: dbState.world.day,
        suspended: false,
        createdAt: now,
        updatedAt: now,
      };

      dbState.adminClaimed = true;
      dbState.adminUserId = uid;
      dbState.adminEmail = ownerEmail;
      dbState.adminRecoveryHash = hashSecret(recoveryCode);
      dbState.citizens[uid] = royalCitizen;
      dbState.world.monarchName = `${displayName} · Família Real do Reino Unido`;
      commitAndBroadcast();

      const token = signSessionToken(uid);
      setSessionCookie(req, res, token);
      res.json({ sessionToken: token, recoveryCode, ...buildUserSnapshot(royalCitizen) });
      return;
    }

    // Direct email login for the Royal Family Admin (no recovery code friction)
    const configuredAdminEmail = (dbState.adminEmail || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
    if (rawEmail && rawEmail === configuredAdminEmail) {
      const adminCitizen = dbState.citizens[dbState.adminUserId];
      if (!adminCitizen) {
        res.status(404).json({ error: 'Conta da Família Real não encontrada.' });
        return;
      }
      if (!adminCitizen.email) {
        adminCitizen.email = configuredAdminEmail;
        commitAndBroadcast();
      }
      const token = signSessionToken(adminCitizen.userId);
      setSessionCookie(req, res, token);
      res.json({ sessionToken: token, ...buildUserSnapshot(adminCitizen) });
      return;
    }

    if (adminPasscodeInput) {
      const validEnv = Boolean(envPasscode && adminPasscodeInput === envPasscode);
      const validRecovery = verifySecret(adminPasscodeInput, dbState.adminRecoveryHash);
      if (!validEnv && !validRecovery) {
        res.status(403).json({ error: 'Código Real incorreto.' });
        return;
      }
      const adminCitizen = dbState.citizens[dbState.adminUserId];
      if (!adminCitizen) {
        res.status(404).json({ error: 'Conta da Família Real não encontrada.' });
        return;
      }
      const token = signSessionToken(adminCitizen.userId);
      setSessionCookie(req, res, token);
      res.json({ sessionToken: token, ...buildUserSnapshot(adminCitizen) });
      return;
    }

    // Re-enter existing citizen by email (including manual or royal accounts, and William Windsor link)
    if (rawEmail) {
      let existingByEmail = Object.values(dbState.citizens).find(
        (c) => c.email && c.email.trim().toLowerCase() === rawEmail
      );
      if (!existingByEmail && rawEmail === 'joaovictortav947@gmail.com') {
        const williamMatch = Object.values(dbState.citizens).find((c) => {
          const n = (c.politicalName || '').trim().toLowerCase();
          const h = (c.handle || '').trim().toLowerCase().replace(/^@/, '');
          return n === 'william windsor' || h === 'williamwindsor' || n.includes('william windsor');
        });
        if (williamMatch) {
          williamMatch.email = 'joaovictortav947@gmail.com';
          commitAndBroadcast();
          existingByEmail = williamMatch;
        }
      }
      if (existingByEmail) {
        const token = signSessionToken(existingByEmail.userId);
        setSessionCookie(req, res, token);
        res.json({ sessionToken: token, ...buildUserSnapshot(existingByEmail) });
        return;
      }
    }

    const name = rawName.slice(0, 60);
    if (name.length < 2) {
      res.status(400).json({ error: 'Informe seu nome político (mínimo 2 caracteres) ou o e-mail cadastrado.' });
      return;
    }

    const duplicate = Object.values(dbState.citizens).find(
      (c) => c.politicalName.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      if (duplicate.isRoyalty) {
        res.status(403).json({
          error: 'Este nome pertence à Família Real. Digite o e-mail de administrador para entrar.',
        });
        return;
      }
      const token = signSessionToken(duplicate.userId);
      setSessionCookie(req, res, token);
      res.json({ sessionToken: token, ...buildUserSnapshot(duplicate) });
      return;
    }

    // Trava Anti-Fake leve (1 conta por dispositivo) — exceção total para admin
    const isAdminBypassServer =
      wantsRoyalAdminClaim ||
      (rawEmail !== '' && (rawEmail === DEFAULT_ADMIN_EMAIL || rawEmail === configuredAdminEmail));
    const rawDeviceId = cleanStr(body.deviceId, 64).replace(/[^a-zA-Z0-9_]/g, '');
    const cleanDeviceId = /^dev_[a-zA-Z0-9]{10,48}$/.test(rawDeviceId) ? rawDeviceId : '';
    if (!isAdminBypassServer && cleanDeviceId) {
      dbState.registeredDevices = dbState.registeredDevices || {};
      if (dbState.registeredDevices[cleanDeviceId]) {
        res.status(403).json({
          error:
            'DISPOSITIVO_JA_REGISTRADO:Já existe uma conta vinculada a este dispositivo. Para manter a justiça no jogo, é permitida apenas 1 conta por aparelho. Caso já possua uma conta, volte e entre com o seu e-mail cadastrado.',
        });
        return;
      }
    }

    const uid = newId('cit');
    const citizen: StoredCitizen = {
      userId: uid,
      politicalName: name,
      gender,
      ukIdNumber: '',
      handle: makeHandle(name),
      email: rawEmail || undefined,
      party: 'IND',
      nation,
      constituency,
      originalNation: nation,
      originalConstituency: constituency,
      avatar,
      avatarUrl,
      slogan,
      bio: 'Cidadão(ã) ativo(a) no Parlamento, eleições e economia do Reino Unido.',
      royalTitle: '',
      royalHouseRole: '',
      roleBadge: 'Cidadão Eleitor',
      verified: false,
      isRoyalty: false,
      isRoyalMember: false,
      approvalStatus: 'pending',
      followingIds: [],
      balanceGBP: 0,
      commercialBonusClaimed: false,
      savingsGBP: 0,
      loanGBP: 0,
      creditScore: 720,
      popularity: 50,
      approvedBar: false,
      coursesCompleted: [],
      universityDegree: '',
      universityDiplomas: [],
      ownedProperties: [],
      lastRentDay: 0,
      suspended: false,
      familySurname: '',
      maritalStatus: 'solteiro',
      spouseId: null,
      spouseName: null,
      familyLinks: [],
      marriageProposals: [],
      siblingRequests: [],
      imprisoned: false,
      createdAt: now,
      updatedAt: now,
    };

    dbState.citizens[uid] = citizen;
    if (!isAdminBypassServer && cleanDeviceId) {
      dbState.registeredDevices = dbState.registeredDevices || {};
      dbState.registeredDevices[cleanDeviceId] = {
        deviceId: cleanDeviceId,
        userId: uid,
        email: rawEmail || undefined,
        politicalName: name,
        createdAt: now,
      };
    }
    if (dbState.adminUserId) {
      pushNotification(
        dbState.adminUserId,
        'Novo cadastro aguardando aceitação',
        `${name} solicitou ingresso no Reino Unido.`,
        'more'
      );
    }
    commitAndBroadcast();

    const token = signSessionToken(uid);
    setSessionCookie(req, res, token);
    res.json({ sessionToken: token, ...buildUserSnapshot(citizen) });
  });

  app.post('/api/citizens/check-status', (req: Request, res: Response) => {
    const userId = cleanStr(req.body?.userId, 64);
    const email = cleanStr(req.body?.email, 120).toLowerCase();
    let found: StoredCitizen | undefined = dbState.citizens[userId];
    if (!found && email) {
      found = Object.values(dbState.citizens).find((c) => c.email && c.email.toLowerCase() === email);
    }
    if (!found) {
      res.status(404).json({ error: 'Jogador não encontrado.' });
      return;
    }
    res.json(buildUserSnapshot(found));
  });

  app.post('/api/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  function requireAuth(req: Request, res: Response): StoredCitizen | null {
    const me = getAuthenticatedUser(req);
    if (!me) {
      res.status(401).json({ error: 'Sessão não iniciada.' });
      return null;
    }
    if (!me.isRoyalty && me.approvalStatus !== 'approved') {
      res.status(403).json({
        error:
          me.approvalStatus === 'rejected'
            ? 'Seu cadastro foi recusado pela Família Real.'
            : 'Sua conta ainda aguarda aceitação da Família Real (Administradora).',
      });
      return null;
    }
    if (me.suspended && !me.isRoyalty) {
      res.status(403).json({ error: 'Cidadania suspensa pela Administração Real.' });
      return null;
    }
    return me;
  }

  // Profile & Follow Graph
  app.post('/api/profile', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const body = req.body || {};
    const name = cleanStr(body.politicalName, 60);
    if (name.length >= 2) me.politicalName = name;
    if (body.gender) me.gender = normalizeGenderServer(body.gender);
    if (typeof body.handle === 'string') {
      const cleaned = makeHandle(body.handle);
      if (cleaned.length >= 2) me.handle = cleaned;
    }
    const party = cleanStr(body.party, 16);
    if (VALID_PARTIES.has(party) && !me.isRoyalty) me.party = party;
    const nation = cleanStr(body.nation, 24) as NationId;
    if (VALID_NATIONS.has(nation)) me.nation = nation;
    if (typeof body.constituency === 'string') me.constituency = cleanStr(body.constituency, 80) || me.constituency;
    if (typeof body.slogan === 'string') me.slogan = cleanStr(body.slogan, 140);
    if (typeof body.bio === 'string') me.bio = cleanStr(body.bio, 400);
    if (typeof body.avatar === 'string' && body.avatar.trim()) me.avatar = cleanStr(body.avatar, 16);
    if (body.removeAvatar === true) {
      me.avatarUrl = '';
    } else {
      const nextAvatarUrl = cleanImageDataUrl(body.avatarUrl, 320_000);
      if (nextAvatarUrl && nextAvatarUrl !== '') {
        me.avatarUrl = nextAvatarUrl;
      }
    }
    if (body.removeCover === true) {
      me.coverUrl = '';
    } else {
      const nextCoverUrl = cleanImageDataUrl(body.coverUrl, 450_000);
      if (nextCoverUrl && nextCoverUrl !== '') {
        me.coverUrl = nextCoverUrl;
      }
    }
    if (body.coverPosition === 'top' || body.coverPosition === 'upper' || body.coverPosition === 'center') {
      me.coverPosition = body.coverPosition;
    }
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/profile/cover', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const body = req.body || {};
    if (body.removeCover === true || body.coverUrl === '') {
      me.coverUrl = '';
    } else {
      const nextCoverUrl = cleanImageDataUrl(body.coverUrl, 450_000);
      if (!nextCoverUrl) {
        res.status(400).json({ error: 'Imagem de capa inválida ou muito grande.' });
        return;
      }
      me.coverUrl = nextCoverUrl;
    }
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/profile/resign', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const vacated = clearUserOfficesServer(me.userId);
    if (vacated.length === 0) {
      res.status(400).json({ error: 'Você não possui cargos públicos ou diretivos ativos para renunciar.' });
      return;
    }
    if (!me.isRoyalty) me.roleBadge = 'Cidadão Eleitor';
    me.lordsMandateCycle = undefined;
    me.updatedAt = Date.now();
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: vacated.some((v) => v.includes('Primeiro-Ministro')) ? 'downing_street' : 'act_of_parliament',
      title: `Nota Oficial de Renúncia: ${me.politicalName}`,
      body: `${me.politicalName} renunciou formalmente aos seguintes cargos: ${Array.from(new Set(vacated)).join(', ')}. As vagas encontram-se declaradas em aberto.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.delete('/api/account', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    clearUserOfficesServer(me.userId);
    if (me.spouseId && dbState.citizens[me.spouseId]) {
      dbState.citizens[me.spouseId].maritalStatus = 'divorciado';
      dbState.citizens[me.spouseId].spouseId = null;
      dbState.citizens[me.spouseId].spouseName = null;
    }
    for (const comp of dbState.companies) {
      comp.employees = (comp.employees || []).filter((e) => e.userId !== me.userId);
      comp.clients = (comp.clients || []).filter((id) => id !== me.userId);
    }
    delete dbState.citizens[me.userId];
    clearSessionCookie(req, res);
    commitAndBroadcast();
    res.json(buildUserSnapshot(null));
  });

  app.post('/api/citizens/:targetId/follow', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const target = dbState.citizens[cleanStr(req.params.targetId, 64)];
    if (!target || target.userId === me.userId) {
      res.status(404).json({ error: 'Perfil inválido.' });
      return;
    }
    me.followingIds = Array.isArray(me.followingIds) ? me.followingIds : [];
    const idx = me.followingIds.indexOf(target.userId);
    if (idx >= 0) {
      me.followingIds.splice(idx, 1);
    } else {
      me.followingIds.push(target.userId);
      pushNotification(
        target.userId,
        'Novo seguidor na Rede Britânia',
        `${me.politicalName} começou a seguir você.`,
        'comms'
      );
    }
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Oxford Courses & Bar Exam
  app.post('/api/education', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const kind = req.body?.kind;
    if (kind === 'bar') {
      if (me.approvedBar) {
        res.status(400).json({ error: 'Você já possui registro na Ordem dos Advogados.' });
        return;
      }
      me.approvedBar = true;
      me.barApprovedAt = me.barApprovedAt || Date.now();
      me.popularity += 15;
    } else if (kind === 'course') {
      const courseId = cleanStr(req.body?.courseId, 24);
      const course = COURSE_COSTS[courseId];
      if (!course) {
        res.status(400).json({ error: 'Curso inválido.' });
        return;
      }
      if (me.coursesCompleted.includes(courseId)) {
        res.status(400).json({ error: 'Você já concluiu este curso.' });
        return;
      }
      if (me.balanceGBP < course.costGBP) {
        res.status(400).json({ error: `Saldo insuficiente (£${course.costGBP} necessários).` });
        return;
      }
      me.balanceGBP -= course.costGBP;
      me.coursesCompleted.push(courseId);
      me.universityDegree = course.title;
      me.popularity += course.bonusPop;
      dbState.world.treasuryBalance += course.costGBP;
    } else {
      res.status(400).json({ error: 'Tipo acadêmico inválido.' });
      return;
    }
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Parliament: Propose Bill (Players propose — Crown Admin does NOT legislate!)
  app.post('/api/bills', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    if (me.isRoyalty) {
      res.status(403).json({
        error: 'A Família Real não apresenta projetos de lei — apenas sanciona ou veta leis aprovadas pelo Parlamento.',
      });
      return;
    }
    if (dbState.world.parliamentDissolved) {
      res.status(403).json({ error: 'O Parlamento está dissolvido aguardando novas eleições.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const summary = cleanStr(req.body?.summary, 600);
    if (title.length < 3 || summary.length < 5) {
      res.status(400).json({ error: 'Preencha título e ementa do projeto.' });
      return;
    }
    const now = Date.now();
    const att = cleanAttachmentInputServer(req.body || {});
    const articles = Array.isArray(req.body?.articles) ? (req.body.articles as StoredLegalArticle[]).slice(0, 40) : [];
    const formattedText = cleanStr(req.body?.formattedText, 8000);
    const bill: StoredBill = {
      id: newId('bill'),
      number: `Projeto ${String(dbState.bills.length + 1).padStart(3, '0')}/2026`,
      title,
      summary,
      category: ['economy', 'budget', 'constitution', 'devolution', 'justice', 'education', 'trade'].includes(req.body?.category)
        ? req.body.category
        : 'economy',
      chamber: ['commons', 'lords', 'devolved'].includes(req.body?.chamber) ? req.body.chamber : 'commons',
      nationScope: VALID_NATIONS.has(req.body?.nationScope) ? req.body.nationScope : 'uk',
      authorId: me.userId,
      authorName: me.politicalName,
      authorParty: me.party,
      status: 'commons_debate',
      yesVotes: 0,
      noVotes: 0,
      abstainVotes: 0,
      ...(articles.length > 0 ? { articles } : {}),
      ...(formattedText ? { formattedText } : {}),
      ...att,
      createdAt: now,
      updatedAt: now,
    };
    dbState.bills.unshift(bill);
    me.popularity += 5;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Parliament: Vote on Bill (Multiplayer enforcement: Crown Admin NEVER votes; Seated MPs/Peers vote!)
  app.post('/api/bills/:billId/vote', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    if (me.isRoyalty) {
      res.status(403).json({
        error: 'A Família Real é imparcial e não vota nos debates parlamentares. Aguarde o envio para Sanção Real.',
      });
      return;
    }
    const bill = dbState.bills.find((b) => b.id === req.params.billId);
    if (!bill) {
      res.status(404).json({ error: 'Projeto não encontrado.' });
      return;
    }
    if (bill.status === 'commons_debate') {
      if (dbState.world.commonsSeats.length > 0 && !isCommonsMember(me.userId)) {
        res.status(403).json({
          error: `Apenas os ${COMMONS_CAP} Deputados eleitos da Câmara dos Comuns podem votar nesta fase.`,
        });
        return;
      }
    } else if (bill.status === 'lords_review') {
      if (dbState.world.lordsSeats.length > 0 && !isLordsMember(me.userId)) {
        res.status(403).json({
          error: `Apenas os ${LORDS_CAP} Pares da Casa dos Lordes podem votar na revisão.`,
        });
        return;
      }
    } else {
      res.status(400).json({ error: 'Este projeto não está em votação parlamentar.' });
      return;
    }

    const choice = req.body?.choice;
    if (!['aye', 'no', 'abstain'].includes(choice)) {
      res.status(400).json({ error: 'Voto inválido.' });
      return;
    }
    dbState.billVotes[bill.id] = dbState.billVotes[bill.id] || {};
    if (dbState.billVotes[bill.id][me.userId]) {
      res.status(400).json({ error: 'Você já registrou seu voto nesta matéria.' });
      return;
    }
    dbState.billVotes[bill.id][me.userId] = choice;
    if (choice === 'aye') bill.yesVotes += 1;
    else if (choice === 'no') bill.noVotes += 1;
    else bill.abstainVotes += 1;
    bill.updatedAt = Date.now();
    me.popularity += 2;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Parliament: Advance Bill (Speaker / Lords Speaker / Author / PM) OR Royal Assent (Crown ONLY at awaiting_royal_assent!)
  app.post('/api/bills/:billId/status', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const bill = dbState.bills.find((b) => b.id === req.params.billId);
    if (!bill) {
      res.status(404).json({ error: 'Projeto não encontrado.' });
      return;
    }
    const nextStatus = req.body?.status;

    if (nextStatus === 'royal_assent_granted' || nextStatus === 'vetoed_by_crown') {
      if (!me.isRoyalty) {
        res.status(403).json({ error: 'Apenas a Família Real concede ou veta a Sanção Real.' });
        return;
      }
      if (bill.status !== 'awaiting_royal_assent') {
        res.status(403).json({
          error: 'A Coroa só pode sancionar ou vetar após o projeto ser aprovado pelos Comuns e pelos Lordes.',
        });
        return;
      }
      const approve = nextStatus === 'royal_assent_granted';
      const now = Date.now();
      bill.status = nextStatus;
      bill.royalNote = approve
        ? `Sanção Real concedida por ${me.politicalName}.`
        : `Veto Real aplicado pela Coroa (${me.politicalName}).`;
      bill.electronicSignature = {
        signerId: me.userId,
        signerName: me.politicalName,
        signerRole: me.royalHouseRole || 'Monarca do Reino Unido',
        signedAt: now,
        verificationCode: `${approve ? 'ASSENT' : 'VETO'}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      };
      bill.royalSeal = {
        monarchName: me.politicalName,
        titleLabel: approve ? 'SANÇÃO REAL' : 'VETO REAL',
        stampedAt: now,
        actType: approve ? 'royal_assent' : 'royal_veto',
        sealCode: `COROA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      };
      bill.updatedAt = now;
      dbState.gazette.unshift({
        id: newId('gaz'),
        type: approve ? 'royal_assent' : 'royal_proclamation',
        title: approve ? `Sanção Real: ${bill.title}` : `Veto Real: ${bill.title}`,
        body: approve
          ? `A Coroa concedeu Sanção Real e Selo Real ao ${bill.number} ("${bill.title}"), promulgado como Lei do Reino Unido.`
          : `A Coroa negou Sanção Real ao ${bill.number} ("${bill.title}").`,
        authorId: me.userId,
        authorName: me.politicalName,
        createdAt: now,
      });
      commitAndBroadcast();
      res.json(buildUserSnapshot(me));
      return;
    }

    // Crown cannot advance Commons -> Lords -> Royal Assent directly!
    if (me.isRoyalty) {
      res.status(403).json({
        error: 'No jogo multijogador, apenas os Presidentes das Casas, o Primeiro-Ministro ou o autor tramitam projetos no Parlamento.',
      });
      return;
    }

    const isCommonsSpeaker = dbState.world.speakerCommonsUserId === me.userId;
    const isLordSpeaker = dbState.world.lordSpeakerUserId === me.userId;
    const isPM = dbState.world.pmUserId === me.userId;

    if (nextStatus === 'lords_review') {
      if (bill.status !== 'commons_debate') {
        res.status(400).json({ error: 'Projeto precisa estar na Câmara dos Comuns.' });
        return;
      }
      if (!isCommonsSpeaker && !isPM && bill.authorId !== me.userId) {
        res.status(403).json({ error: 'Apenas o Presidente dos Comuns, o PM ou o autor encerram o debate.' });
        return;
      }
      if (bill.yesVotes <= bill.noVotes) {
        res.status(400).json({ error: 'O projeto precisa ter mais votos Sim (Aye) do que Não (No) para avançar aos Lordes.' });
        return;
      }
      bill.status = 'lords_review';
      bill.chamber = 'lords';
    } else if (nextStatus === 'awaiting_royal_assent') {
      if (bill.status !== 'lords_review') {
        res.status(400).json({ error: 'O projeto precisa passar pela Casa dos Lordes primeiro.' });
        return;
      }
      if (!isLordSpeaker && !isPM && bill.authorId !== me.userId) {
        res.status(403).json({ error: 'Apenas o Presidente dos Lordes ou o PM encaminha para Sanção Real.' });
        return;
      }
      bill.status = 'awaiting_royal_assent';
    } else if (nextStatus === 'rejected') {
      if (!isCommonsSpeaker && !isLordSpeaker && !isPM && bill.authorId !== me.userId) {
        res.status(403).json({ error: 'Sem permissão para arquivar projeto.' });
        return;
      }
      bill.status = 'rejected';
    } else {
      res.status(400).json({ error: 'Fase inválida.' });
      return;
    }
    bill.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Speaker / Lord Speaker MUST be chosen via internal election (UK Westminster rule)
  app.post('/api/parliament/speaker', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    res.status(403).json({
      error:
        'A Presidência e a Vice-Presidência da Câmara dos Comuns e da Casa dos Lordes não podem ser assumidas diretamente. A Mesa Diretora deve ser escolhida por Eleição Interna da própria Casa.',
    });
  });

  // Legislative Sessions (Date/Time, Attendance Quorum, Open Voting, Auto Minutes)
  app.post('/api/sessions', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const house = (['commons', 'lords', 'england', 'scotland', 'wales', 'northern_ireland'].includes(req.body?.house)
      ? req.body.house
      : 'commons') as LegislativeHouseId;
    const meta = getHouseMetaServer(house);
    const isPresiding =
      me.isRoyalty ||
      meta.presidingIds.includes(me.userId) ||
      (meta.presidingIds.length === 0 && meta.seats.some((s) => s.userId === me.userId));
    if (!isPresiding) {
      res.status(403).json({ error: `Apenas a Presidência de ${meta.label} convoca sessões legislativas.` });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const scheduledDate = cleanStr(req.body?.scheduledDate, 20);
    const scheduledTime = cleanStr(req.body?.scheduledTime, 20);
    if (title.length < 3 || !scheduledDate || !scheduledTime) {
      res.status(400).json({ error: 'Informe título, data e horário da sessão.' });
      return;
    }
    const att = cleanAttachmentInputServer(req.body || {});
    const quorumRequired = Math.max(1, Math.ceil((meta.seats.length || 1) * 0.5));
    const sess: StoredLegislativeSession = {
      id: newId('sess'),
      house,
      houseLabel: meta.label,
      title,
      scheduledDate,
      scheduledTime,
      agendaBillIds: Array.isArray(req.body?.agendaBillIds) ? req.body.agendaBillIds.slice(0, 10) : [],
      agendaNotes: cleanStr(req.body?.agendaNotes, 500) || undefined,
      quorumRequired,
      attendees: [{ userId: me.userId, nome: me.politicalName, party: me.party, markedAt: Date.now() }],
      votingOpen: false,
      status: 'scheduled',
      presidingId: me.userId,
      presidingName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    };
    dbState.world.legislativeSessions = [sess, ...(dbState.world.legislativeSessions || [])];
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: house === 'commons' || house === 'lords' ? 'act_of_parliament' : 'regional_gazette',
      title: `Convocação de Sessão (${meta.label}): ${sess.title}`,
      body: `Sessão marcada para ${sess.scheduledDate} às ${sess.scheduledTime}. Quórum mínimo: ${quorumRequired} membro(s).`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/sessions/:sessionId/attendance', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Coroa não registra presença como parlamentar votante.' });
      return;
    }
    const sess = (dbState.world.legislativeSessions || []).find((s) => s.id === req.params.sessionId);
    if (!sess || sess.status === 'closed') {
      res.status(404).json({ error: 'Sessão não encontrada ou encerrada.' });
      return;
    }
    const meta = getHouseMetaServer(sess.house);
    if (meta.seats.length > 0 && !meta.seats.some((s) => s.userId === me.userId)) {
      res.status(403).json({ error: `Apenas membros com assento em ${meta.label} registram presença.` });
      return;
    }
    if (!sess.attendees.some((a) => a.userId === me.userId)) {
      sess.attendees.push({ userId: me.userId, nome: me.politicalName, party: me.party, markedAt: Date.now() });
      commitAndBroadcast();
    }
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/sessions/:sessionId/open-voting', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const sess = (dbState.world.legislativeSessions || []).find((s) => s.id === req.params.sessionId);
    if (!sess || sess.status === 'closed') {
      res.status(404).json({ error: 'Sessão não encontrada ou encerrada.' });
      return;
    }
    const meta = getHouseMetaServer(sess.house);
    if (!me.isRoyalty && sess.presidingId !== me.userId && !meta.presidingIds.includes(me.userId)) {
      res.status(403).json({ error: 'Apenas quem preside a sessão libera a votação.' });
      return;
    }
    if (sess.attendees.length < sess.quorumRequired) {
      res.status(400).json({ error: `Quórum insuficiente (${sess.attendees.length}/${sess.quorumRequired} presentes).` });
      return;
    }
    sess.votingOpen = true;
    sess.status = 'voting';
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/sessions/:sessionId/close', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const sess = (dbState.world.legislativeSessions || []).find((s) => s.id === req.params.sessionId);
    if (!sess || sess.status === 'closed') {
      res.status(404).json({ error: 'Sessão não encontrada ou já encerrada.' });
      return;
    }
    const meta = getHouseMetaServer(sess.house);
    if (!me.isRoyalty && sess.presidingId !== me.userId && !meta.presidingIds.includes(me.userId)) {
      res.status(403).json({ error: 'Apenas quem preside encerra a sessão e lavra a Ata.' });
      return;
    }
    const agendaSummary = (sess.agendaBillIds || []).map((bid) => {
      const b = dbState.bills.find((x) => x.id === bid);
      return b ? `${b.number} — ${b.title} (Sim: ${b.yesVotes} / Não: ${b.noVotes} / Abst.: ${b.abstainVotes})` : `Matéria ${bid}`;
    });
    if (sess.agendaNotes) agendaSummary.push(`Notas da Ordem do Dia: ${sess.agendaNotes}`);
    const minuteId = newId('ata');
    const minutesItem: StoredSessionMinutes = {
      id: minuteId,
      sessionId: sess.id,
      house: sess.house,
      houseLabel: sess.houseLabel,
      title: `Ata da Sessão: ${sess.title}`,
      scheduledDate: sess.scheduledDate,
      scheduledTime: sess.scheduledTime,
      presidingName: sess.presidingName,
      attendees: sess.attendees.map((a) => `${a.nome} (${a.party})`),
      agendaSummary,
      ...(sess.docUrl ? { docUrl: sess.docUrl } : {}),
      ...(sess.pdfDataUrl ? { pdfDataUrl: sess.pdfDataUrl, pdfName: sess.pdfName } : {}),
      createdAt: Date.now(),
    };
    sess.status = 'closed';
    sess.votingOpen = false;
    sess.minutesId = minuteId;
    sess.closedAt = Date.now();
    dbState.world.sessionMinutes = [minutesItem, ...(dbState.world.sessionMinutes || [])];
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: sess.house === 'commons' || sess.house === 'lords' ? 'act_of_parliament' : 'regional_gazette',
      title: minutesItem.title,
      body: `Casa: ${sess.houseLabel} · Data: ${sess.scheduledDate} ${sess.scheduledTime} · Presentes (${minutesItem.attendees.length}): ${minutesItem.attendees.join(', ')}. ${agendaSummary.join(' | ')}`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...(sess.docUrl ? { docUrl: sess.docUrl } : {}),
      ...(sess.pdfDataUrl ? { pdfDataUrl: sess.pdfDataUrl, pdfName: sess.pdfName } : {}),
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // CPIs (Comissões Parlamentares de Inquérito)
  app.post('/api/cpis', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'CPIs são instauradas por parlamentares e cidadãos.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const target = cleanStr(req.body?.target, 80);
    const reason = cleanStr(req.body?.reason, 400);
    if (title.length < 3 || !target) {
      res.status(400).json({ error: 'Preencha título e alvo da CPI.' });
      return;
    }
    dbState.cpis.unshift({
      id: newId('cpi'),
      title,
      target,
      reason: reason || 'Investigação parlamentar em Westminster.',
      authorId: me.userId,
      authorName: me.politicalName,
      supporters: [me.userId],
      status: 'collecting',
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/cpis/:cpiId/support', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Coroa não assina requerimentos de CPI.' });
      return;
    }
    const cpi = dbState.cpis.find((c) => c.id === req.params.cpiId);
    if (!cpi) {
      res.status(404).json({ error: 'CPI não encontrada.' });
      return;
    }
    if (!cpi.supporters.includes(me.userId)) {
      cpi.supporters.push(me.userId);
      if (cpi.supporters.length >= 2) {
        cpi.status = 'active';
      }
      commitAndBroadcast();
    }
    res.json(buildUserSnapshot(me));
  });

  // 10 Downing Street: ONLY elected Prime Minister appoints Cabinet Secretaries!
  app.post('/api/cabinet', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty || dbState.world.pmUserId !== me.userId) {
      res.status(403).json({
        error: 'Apenas o(a) Primeiro-Ministro(a) eleito(a) pode nomear Secretários(as) de Estado do Gabinete.',
      });
      return;
    }
    const ministryId = cleanStr(req.body?.ministryId, 40);
    const targetUid = cleanStr(req.body?.userId, 64);
    const target = dbState.citizens[targetUid];
    if (!VALID_MINISTRIES.some((m) => m.id === ministryId) || !target || target.isRoyalty) {
      res.status(400).json({ error: 'Secretaria de Estado ou cidadão inválido.' });
      return;
    }
    dbState.world.cabinet[ministryId] = {
      userId: target.userId,
      nome: target.politicalName,
      party: target.party,
      appointedDay: dbState.world.day,
    };
    target.roleBadge = getGenderedMinistryTitleServer(ministryId, target.gender);
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // 7 Ministerial Minutas (Secretaries draft -> PM approves or rejects)
  app.post('/api/minutas', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const type = cleanStr(req.body?.type, 40) as MinutaType;
    if (!MINUTA_TYPE_LABELS[type]) {
      res.status(400).json({ error: 'Tipo de minuta inválido.' });
      return;
    }
    const ministryId = cleanStr(req.body?.ministryId, 40);
    const cabEntry = dbState.world.cabinet?.[ministryId];
    const isPM = dbState.world.pmUserId === me.userId;
    if ((!cabEntry || cabEntry.userId !== me.userId) && !isPM) {
      res.status(403).json({ error: 'Apenas o(a) Secretário(a) de Estado titular ou o(a) Primeiro-Ministro(a) redige minutas.' });
      return;
    }
    if (type === 'budget_finance' && dbState.world.cabinet?.treasury?.userId !== me.userId) {
      res.status(403).json({ error: 'A Minuta de Orçamento e Finanças é exclusiva do(a) titular do Tesouro de Sua Majestade.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const body = cleanStr(req.body?.body, 800);
    if (title.length < 3 || body.length < 5) {
      res.status(400).json({ error: 'Preencha título e texto da minuta.' });
      return;
    }
    const minMeta = VALID_MINISTRIES.find((m) => m.id === ministryId);
    const targetUserId = cleanStr(req.body?.targetUserId, 64) || undefined;
    const targetCit = targetUserId ? dbState.citizens[targetUserId] : undefined;
    const att = cleanAttachmentInputServer(req.body || {});
    const minuta: StoredMinisterialMinuta = {
      id: newId('min'),
      type,
      ministryId,
      ministryLabel: minMeta?.department || 'Secretaria de Estado',
      title,
      body,
      scope: VALID_NATIONS.has(req.body?.scope) ? req.body.scope : 'uk',
      targetUserId: targetCit?.userId,
      targetUserName: targetCit?.politicalName,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      status: 'pending_pm',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    dbState.world.minutas = [minuta, ...(dbState.world.minutas || [])];
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/minutas/:minId/review', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty || dbState.world.pmUserId !== me.userId) {
      res.status(403).json({ error: 'Apenas o(a) Primeiro-Ministro(a) aprova ou rejeita minutas ministeriais.' });
      return;
    }
    const target = (dbState.world.minutas || []).find((m) => m.id === req.params.minId);
    if (!target || target.status !== 'pending_pm') {
      res.status(404).json({ error: 'Minuta não encontrada ou já analisada.' });
      return;
    }
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
    target.status = decision;
    target.pmNote = cleanStr(req.body?.pmNote, 300) || undefined;
    target.reviewedByName = me.politicalName;
    target.updatedAt = Date.now();

    if (decision === 'approved') {
      const att = {
        ...(target.docUrl ? { docUrl: target.docUrl } : {}),
        ...(target.pdfDataUrl ? { pdfDataUrl: target.pdfDataUrl, pdfName: target.pdfName } : {}),
      };
      if (target.type === 'bill_draft') {
        const authorCit = dbState.citizens[target.authorId];
        dbState.bills.unshift({
          id: newId('bill'),
          number: `Projeto ${String(dbState.bills.length + 1).padStart(3, '0')}/2026`,
          title: target.title,
          summary: target.body,
          category: target.ministryId === 'justice' ? 'justice' : target.ministryId === 'education' ? 'education' : 'economy',
          chamber: 'commons',
          nationScope: target.scope || 'uk',
          authorId: target.authorId,
          authorName: target.authorName,
          authorParty: authorCit?.party || me.party,
          status: 'commons_debate',
          yesVotes: 0,
          noVotes: 0,
          abstainVotes: 0,
          ...att,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      } else if (target.type === 'decree_draft') {
        dbState.world.decrees = dbState.world.decrees || [];
        dbState.world.decrees.unshift({
          id: newId('dec'),
          number: `Decreto ${String(dbState.world.decrees.length + 1).padStart(3, '0')}/2026`,
          title: target.title,
          body: target.body,
          scope: target.scope || 'uk',
          authorId: me.userId,
          authorName: `${target.authorName} (referendado por ${me.politicalName})`,
          ...att,
          createdAt: Date.now(),
        });
      }
      dbState.gazette.unshift({
        id: newId('gaz'),
        type: 'downing_street',
        title: `${MINUTA_TYPE_LABELS[target.type]}: ${target.title}`,
        body: `${target.body}${target.targetUserName ? ` · Destinatário: ${target.targetUserName}` : ''} (Aprovado por ${me.politicalName}).`,
        authorId: me.userId,
        authorName: me.politicalName,
        ...att,
        createdAt: Date.now(),
      });
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Executive & Royal Decrees (10 Downing Street / Devolved Leaders / Crown)
  app.post('/api/decrees', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const scopeRaw = cleanStr(req.body?.scope, 24);
    const scope: 'uk' | NationId = VALID_NATIONS.has(scopeRaw as NationId) ? (scopeRaw as NationId) : 'uk';
    const isMonarch = Boolean(me.isRoyalty);
    const isPM = dbState.world.pmUserId === me.userId;
    const isFM = scope !== 'uk' && dbState.world.nations[scope]?.firstMinisterId === me.userId;
    if (!isMonarch && !isPM && !isFM) {
      res.status(403).json({ error: 'Apenas o Monarca, Primeiro-Ministro(a) ou Chefe Regional assina decretos.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const body = cleanStr(req.body?.body, 600);
    if (title.length < 3 || body.length < 5) {
      res.status(400).json({ error: 'Preencha título e texto do decreto.' });
      return;
    }
    const att = cleanAttachmentInputServer(req.body || {});
    dbState.world.decrees = dbState.world.decrees || [];
    const seq = String(dbState.world.decrees.length + 1).padStart(3, '0');
    const num = isMonarch ? `Decreto Real ${seq}/2026` : `Decreto ${seq}/2026`;
    const now = Date.now();
    const articles = Array.isArray(req.body?.articles) ? (req.body.articles as StoredLegalArticle[]).slice(0, 40) : [];
    const formattedText = cleanStr(req.body?.formattedText, 8000);
    const signerRole = isMonarch
      ? me.royalHouseRole || 'Monarca do Reino Unido'
      : isPM
      ? 'Primeiro-Ministro do Reino Unido'
      : `Primeiro-Ministro Regional (${scope})`;
    const electronicSignature: StoredElectronicSignature = {
      signerId: me.userId,
      signerName: me.politicalName,
      signerRole,
      signedAt: now,
      verificationCode: `${isMonarch ? 'REAL' : 'DEC'}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    };
    const royalSeal: StoredRoyalSeal | undefined = isMonarch
      ? {
          monarchName: me.politicalName,
          titleLabel: 'DECRETO REAL',
          stampedAt: now,
          actType: 'royal_decree',
          sealCode: `COROA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        }
      : undefined;

    dbState.world.decrees.unshift({
      id: newId('dec'),
      number: num,
      title,
      body,
      scope,
      authorId: me.userId,
      authorName: me.politicalName,
      isRoyalDecree: isMonarch,
      ...(articles.length > 0 ? { articles } : {}),
      ...(formattedText ? { formattedText } : {}),
      electronicSignature,
      ...(royalSeal ? { royalSeal } : {}),
      ...att,
      createdAt: now,
    });
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: isMonarch ? 'royal_proclamation' : scope === 'uk' ? 'downing_street' : 'regional_gazette',
      title: `${num}: ${title}`,
      body,
      authorId: me.userId,
      authorName: me.politicalName,
      nationScope: scope,
      ...att,
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/decrees/:decId/revoke', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const dec = (dbState.world.decrees || []).find((d) => d.id === req.params.decId);
    if (!dec) {
      res.status(404).json({ error: 'Decreto não encontrado.' });
      return;
    }
    const isMP = isCommonsMember(me.userId) || dbState.world.speakerCommonsUserId === me.userId;
    if (!me.isRoyalty && dbState.world.pmUserId !== me.userId && dec.authorId !== me.userId && !isMP) {
      res.status(403).json({ error: 'Apenas o Parlamento ou o autor podem sustar/revogar decretos.' });
      return;
    }
    dec.revoked = true;
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: isMP && dbState.world.pmUserId !== me.userId ? 'act_of_parliament' : 'downing_street',
      title: `Decreto Sustado/Revogado: ${dec.number}`,
      body: `${me.politicalName} determinou a revogação de "${dec.title}".`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/tenders', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && dbState.world.pmUserId !== me.userId) {
      res.status(403).json({ error: 'Apenas o Primeiro-Ministro ou a Coroa abrem licitações públicas.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const description = cleanStr(req.body?.description, 500);
    const budgetGBP = Math.round(Number(req.body?.budgetGBP) || 0);
    if (title.length < 3 || budgetGBP <= 0 || budgetGBP > dbState.world.treasuryBalance) {
      res.status(400).json({ error: 'Título ou orçamento de licitação inválido.' });
      return;
    }
    dbState.world.tenders = dbState.world.tenders || [];
    dbState.world.tenders.unshift({
      id: newId('tnd'),
      title,
      description: description || 'Contrato público de serviços para o Reino Unido.',
      budgetGBP,
      scope: 'uk',
      status: 'open',
      proposals: [],
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/tenders/:tenderId/propose', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const tender = (dbState.world.tenders || []).find((t) => t.id === req.params.tenderId);
    if (!tender || tender.status !== 'open') {
      res.status(400).json({ error: 'Licitação encerrada.' });
      return;
    }
    const comp = dbState.companies.find((c) => c.id === cleanStr(req.body?.companyId, 64) && c.ownerId === me.userId && c.authorized);
    if (!comp) {
      res.status(403).json({ error: 'Selecione uma empresa autorizada de sua propriedade.' });
      return;
    }
    const bidGBP = Math.round(Number(req.body?.bidGBP) || 0);
    if (bidGBP <= 0 || bidGBP > tender.budgetGBP) {
      res.status(400).json({ error: `Proposta deve ser entre £1 e £${tender.budgetGBP}.` });
      return;
    }
    if (tender.proposals.some((p) => p.companyId === comp.id)) {
      res.status(400).json({ error: 'Esta empresa já enviou proposta.' });
      return;
    }
    tender.proposals.push({
      id: newId('prop'),
      companyId: comp.id,
      companyName: comp.name,
      ownerId: me.userId,
      bidGBP,
      note: cleanStr(req.body?.note, 200) || 'Execução integral garantida.',
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/tenders/:tenderId/award', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && dbState.world.pmUserId !== me.userId) {
      res.status(403).json({ error: 'Apenas o Primeiro-Ministro ou a Coroa homologam o vencedor.' });
      return;
    }
    const tender = (dbState.world.tenders || []).find((t) => t.id === req.params.tenderId);
    if (!tender || tender.status !== 'open') {
      res.status(400).json({ error: 'Licitação não disponível.' });
      return;
    }
    const prop = tender.proposals.find((p) => p.id === cleanStr(req.body?.proposalId, 64));
    const comp = prop ? dbState.companies.find((c) => c.id === prop.companyId) : null;
    if (!prop || !comp) {
      res.status(404).json({ error: 'Proposta ou empresa não encontrada.' });
      return;
    }
    if (dbState.world.treasuryBalance < prop.bidGBP) {
      res.status(400).json({ error: 'Tesouro sem saldo suficiente.' });
      return;
    }
    dbState.world.treasuryBalance -= prop.bidGBP;
    comp.cashGBP = (comp.cashGBP || 0) + prop.bidGBP;
    comp.capitalGBP += prop.bidGBP;
    tender.status = 'awarded';
    tender.winnerCompanyId = comp.id;
    tender.winnerCompanyName = comp.name;
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'downing_street',
      title: `Licitação Homologada: ${tender.title}`,
      body: `A empresa ${comp.name} venceu a licitação por £${prop.bidGBP} para executar "${tender.title}".`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Justice & Technical Organs (Supreme Court, Electoral Commission & Central Bank strictly require IND + Sabatina)
  const SABATINA_ONLY_ORGANS_SERVER = new Set(['supremeCourt', 'electoralCommission', 'monetaryCommittee']);

  app.post('/api/organs/:organKey/apply', (_req: Request, res: Response) => {
    res.status(403).json({
      error:
        'A entrada livre nos cargos do Judiciário e órgãos de Estado está bloqueada. É obrigatória indicação oficial (Primeiro-Ministro ou Coroa) e aprovação em Sabatina Parlamentar.',
    });
  });

  // PM or Crown nominates candidate for Parliamentary Sabatina
  app.post('/api/sabatinas/nominate', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (dbState.world.pmUserId !== me.userId && !me.isRoyalty) {
      res.status(403).json({ error: 'Apenas o(a) Primeiro-Ministro(a) ou a Família Real indicam candidatos para Sabatina.' });
      return;
    }
    const targetUid = cleanStr(req.body?.userId, 64);
    const target = dbState.citizens[targetUid];
    if (!target || target.isRoyalty) {
      res.status(404).json({ error: 'Candidato(a) inválido(a).' });
      return;
    }
    const validOrgans = [
      'supremeCourt',
      'electoralCommission',
      'monetaryCommittee',
      'cps',
      'scotlandYard',
      'auditOffice',
      'stateCompanyPresident',
    ];
    const organ = (validOrgans.includes(req.body?.organ)
      ? req.body.organ
      : 'supremeCourt') as SabatinaEntry['organ'];
    const requiresInd = organ === 'supremeCourt' || organ === 'electoralCommission' || organ === 'monetaryCommittee';
    if (requiresInd && target.party !== 'IND') {
      res.status(400).json({ error: 'Cargos da Suprema Corte, Comissão Eleitoral e Banco Central exigem filiação Sem Partido (IND).' });
      return;
    }
    const dipReq = checkDiplomaForOrganServer(target, organ);
    if (!dipReq.ok) {
      res.status(400).json({
        error: `Exigência acadêmica não atendida: ${target.politicalName} precisa possuir ${dipReq.requirementLabel} emitido por universidade britânica.`,
      });
      return;
    }
    let companyId: string | undefined;
    let companyName: string | undefined;
    if (organ === 'stateCompanyPresident') {
      companyId = cleanStr(req.body?.companyId, 64);
      const comp = dbState.companies.find((c) => c.id === companyId && c.isStateOwned);
      if (!comp) {
        res.status(404).json({ error: 'Selecione uma empresa estatal válida.' });
        return;
      }
      companyName = comp.name;
    }
    dbState.world.sabatinas.unshift({
      id: newId('sab'),
      userId: target.userId,
      nome: target.politicalName,
      party: target.party,
      organ,
      ...(companyId ? { companyId, companyName } : {}),
      nominatedBy: me.politicalName,
      yesVotes: 0,
      noVotes: 0,
      votedBy: [],
      status: 'pending',
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Parliament votes on Sabatina
  app.post('/api/sabatinas/:sabId/vote', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Família Real não vota em Sabatinas Parlamentares.' });
      return;
    }
    const totalParl = dbState.world.commonsSeats.length + dbState.world.lordsSeats.length;
    if (totalParl > 0 && !isCommonsMember(me.userId) && !isLordsMember(me.userId)) {
      res.status(403).json({ error: 'Apenas membros do Parlamento (Comuns ou Lordes) votam em Sabatinas.' });
      return;
    }
    const sab = dbState.world.sabatinas.find((s) => s.id === req.params.sabId);
    if (!sab || sab.status !== 'pending') {
      res.status(400).json({ error: 'Sabatina encerrada.' });
      return;
    }
    if (sab.votedBy.includes(me.userId)) {
      res.status(400).json({ error: 'Você já votou nesta sabatina.' });
      return;
    }
    const approve = Boolean(req.body?.approve);
    sab.votedBy.push(me.userId);
    if (approve) sab.yesVotes += 1;
    else sab.noVotes += 1;

    const quorum = Math.max(1, Math.min(2, totalParl || 1));
    if (sab.yesVotes >= quorum) {
      sab.status = 'approved';
      const cit = dbState.citizens[sab.userId];
      const seat: SeatHolder = {
        userId: sab.userId,
        nome: sab.nome,
        party: sab.party,
        nation: cit?.nation || 'england',
        constituency: cit?.constituency,
        appointedDay: dbState.world.day,
      };
      if (sab.organ === 'supremeCourt' && !dbState.world.supremeCourt.some((j) => j.userId === sab.userId)) {
        dbState.world.supremeCourt.push(seat);
        if (!dbState.world.supremeCourtPresidentId) {
          dbState.world.supremeCourtPresidentId = sab.userId;
          dbState.world.supremeCourtPresidentName = sab.nome;
        }
      } else if (sab.organ === 'electoralCommission' && !(dbState.world.electoralCommission || []).some((j) => j.userId === sab.userId)) {
        dbState.world.electoralCommission.push(seat);
      } else if (sab.organ === 'monetaryCommittee' && !dbState.world.monetaryCommittee.some((j) => j.userId === sab.userId)) {
        dbState.world.monetaryCommittee.push(seat);
        if (!dbState.world.centralBankGovernorId) {
          dbState.world.centralBankGovernorId = sab.userId;
          dbState.world.centralBankGovernorName = sab.nome;
        }
      } else if (sab.organ === 'cps' && !dbState.world.cps.some((j) => j.userId === sab.userId)) {
        dbState.world.cps.push(seat);
      } else if (sab.organ === 'scotlandYard' && !dbState.world.scotlandYard.some((j) => j.userId === sab.userId)) {
        dbState.world.scotlandYard.push(seat);
      } else if (sab.organ === 'auditOffice' && !dbState.world.auditOffice.some((j) => j.userId === sab.userId)) {
        dbState.world.auditOffice.push(seat);
      } else if (sab.organ === 'stateCompanyPresident' && sab.companyId) {
        const comp = dbState.companies.find((c) => c.id === sab.companyId);
        if (comp) {
          comp.presidentId = sab.userId;
          comp.presidentName = sab.nome;
          comp.updatedAt = Date.now();
        }
      }
      if (dbState.world.organApplicants[sab.organ]) {
        dbState.world.organApplicants[sab.organ] = dbState.world.organApplicants[sab.organ].filter(
          (a) => a.userId !== sab.userId
        );
      }
    } else if (sab.noVotes >= quorum) {
      sab.status = 'rejected';
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Court Cases, Lawyers & Habeas Corpus
  app.post('/api/court-cases', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Família Real não ajuíza processos nem julga ações na Suprema Corte.' });
      return;
    }
    const validTypes = ['judicial_review', 'criminal_cps', 'police_inquiry', 'electoral_dispute', 'crown_petition', 'habeas_corpus'];
    const type = validTypes.includes(req.body?.type) ? req.body.type : 'judicial_review';
    if ((type === 'criminal_cps' || type === 'police_inquiry') && dbState.world.cps.length + dbState.world.scotlandYard.length > 0 && !isProsecutorOrPolice(me.userId)) {
      res.status(403).json({ error: 'Denúncias e inquéritos criminais são atribuição da Promotoria ou Polícia Metropolitana.' });
      return;
    }
    if (type === 'habeas_corpus' && !isActiveBarLawyerServer(me)) {
      res.status(403).json({ error: 'Apenas advogados com Carteira da Ordem ativa podem impetrar Habeas Corpus.' });
      return;
    }
    const targetUserId = cleanStr(req.body?.targetUserId, 64) || undefined;
    const targetCit = targetUserId ? dbState.citizens[targetUserId] : undefined;
    const title = cleanStr(req.body?.title, 120);
    const summary = cleanStr(req.body?.summary, 600);
    const defendantName = cleanStr(req.body?.defendantName, 80) || targetCit?.politicalName || 'Governo do Reino Unido';
    if (title.length < 3 || summary.length < 5) {
      res.status(400).json({ error: 'Preencha título e fundamentação.' });
      return;
    }
    const att = cleanAttachmentInputServer(req.body || {});
    const now = Date.now();
    dbState.courtCases.unshift({
      id: newId('case'),
      number: `SC-${String(dbState.courtCases.length + 1).padStart(3, '0')}/2026`,
      title,
      type,
      plaintiffId: me.userId,
      plaintiffName: me.politicalName,
      defendantName,
      targetUserId,
      lawyerId: isActiveBarLawyerServer(me) ? me.userId : undefined,
      lawyerName: isActiveBarLawyerServer(me) ? me.politicalName : undefined,
      isHabeasCorpus: type === 'habeas_corpus',
      summary,
      ...att,
      status: 'filed',
      createdAt: now,
      updatedAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/court-cases/:caseId/represent', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!isActiveBarLawyerServer(me)) {
      res.status(403).json({ error: 'Apenas advogados com Carteira da Ordem ativa podem atuar nos autos.' });
      return;
    }
    const c = dbState.courtCases.find((x) => x.id === req.params.caseId);
    if (!c || c.status === 'ruled') {
      res.status(404).json({ error: 'Processo não encontrado ou já julgado.' });
      return;
    }
    const side = req.body?.side === 'plaintiff' ? 'plaintiff' : 'defense';
    const brief = cleanStr(req.body?.brief, 500);
    if (side === 'plaintiff') {
      c.lawyerId = me.userId;
      c.lawyerName = me.politicalName;
    } else {
      c.defenseLawyerId = me.userId;
      c.defenseLawyerName = me.politicalName;
      if (brief) c.defenseBrief = brief;
    }
    if (c.status === 'filed') c.status = 'hearing';
    c.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/court-cases/:caseId/rule', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Família Real não julga ações judiciais — apenas Juízes da Suprema Corte.' });
      return;
    }
    if (!isSupremeJudge(me.userId)) {
      res.status(403).json({ error: 'Apenas Juízes da Suprema Corte do Reino Unido podem proferir acórdão.' });
      return;
    }
    const c = dbState.courtCases.find((x) => x.id === req.params.caseId);
    if (!c) {
      res.status(404).json({ error: 'Processo não encontrado.' });
      return;
    }
    const ruling = cleanStr(req.body?.ruling, 500);
    if (!ruling) {
      res.status(400).json({ error: 'Informe o texto do acórdão.' });
      return;
    }
    const sentencePrisonDays = Math.min(3650, Math.max(0, Math.floor(Number(req.body?.sentencePrisonDays) || 0)));
    const releasePrisoner = Boolean(req.body?.releasePrisoner);
    const targetCit =
      (c.targetUserId && dbState.citizens[c.targetUserId]) ||
      Object.values(dbState.citizens).find((u) => u.politicalName.toLowerCase() === c.defendantName.toLowerCase());

    if (releasePrisoner && targetCit) {
      targetCit.imprisoned = false;
      targetCit.prisonReason = '';
      targetCit.prisonUntilDay = undefined;
      targetCit.prisonOrderedBy = '';
    } else if (sentencePrisonDays > 0 && targetCit && !targetCit.isRoyalty) {
      targetCit.imprisoned = true;
      targetCit.prisonReason = `${c.number}: ${c.title}`;
      targetCit.prisonUntilDay = dbState.world.day + sentencePrisonDays;
      targetCit.prisonOrderedBy = me.politicalName;
      c.prisonDays = sentencePrisonDays;
      pushNotification(
        targetCit.userId,
        'Mandado de Prisão Cumprido',
        `A Suprema Corte decretou ${sentencePrisonDays} dia(s) de prisão (${c.number}).`,
        'powers'
      );
    }

    const rDocUrl = sanitizeExternalDocUrlServer(req.body?.rulingDocUrl);
    const rPdfDataUrl = cleanPdfDataUrlServer(req.body?.rulingPdfDataUrl);
    const rPdfName = rPdfDataUrl ? cleanStr(req.body?.rulingPdfName, 120) || 'acordao.pdf' : undefined;

    c.status = 'ruled';
    c.ruling = ruling;
    if (rDocUrl) c.rulingDocUrl = rDocUrl;
    if (rPdfDataUrl) {
      c.rulingPdfDataUrl = rPdfDataUrl;
      c.rulingPdfName = rPdfName;
    }
    c.judgeName = me.politicalName;
    c.updatedAt = Date.now();
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'supreme_court',
      title: `Acórdão da Suprema Corte: ${c.number}`,
      body: `${c.title} — Julgado por ${me.politicalName}: ${ruling}`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...(rDocUrl ? { docUrl: rDocUrl } : {}),
      ...(rPdfDataUrl ? { pdfDataUrl: rPdfDataUrl, pdfName: rPdfName } : {}),
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  function canManageElectionsServer(me: StoredCitizen): boolean {
    return isElectoralCommissioner(me.userId) || Boolean(me.isRoyalty);
  }

  // Elections (Commission + Calendar + Judging + Union vs Regional Scope + Lords Block + Majority PM / 2-day Coalition)
  app.post('/api/elections', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!canManageElectionsServer(me)) {
      res.status(403).json({
        error:
          'Apenas membros da Comissão Eleitoral do Reino Unido (ou o Administrador se a comissão estiver vazia) convocam eleições.',
      });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    if (title.length < 3) {
      res.status(400).json({ error: 'Título inválido.' });
      return;
    }
    if (req.body?.office === 'pm_commons') {
      res.status(400).json({ error: 'Eleição direta para Primeiro-Ministro foi abolida. Apenas pleitos parlamentares são permitidos.' });
      return;
    }
    const office = ['commons_mps', 'lords_peers', 'fm_england', 'fm_scotland', 'fm_wales', 'fm_ni', 'mayor_london'].includes(req.body?.office)
      ? req.body.office
      : 'commons_mps';
    const seatsCount =
      office === 'commons_mps'
        ? COMMONS_CAP
        : office === 'lords_peers'
        ? LORDS_CAP
        : office === 'fm_england' || office === 'fm_scotland' || office === 'fm_wales' || office === 'fm_ni'
        ? DEVOLVED_CAP
        : 1;
    const nationScope = VALID_NATIONS.has(req.body?.nationScope) ? req.body.nationScope : 'uk';
    const validHouses = new Set(['commons', 'lords', 'england', 'scotland', 'wales', 'northern_ireland']);
    const houseLabels: Record<string, string> = {
      commons: 'Câmara dos Comuns (7 cadeiras)',
      lords: 'Casa dos Lordes (7 cadeiras)',
      england: 'Assembleia da Inglaterra (7 cadeiras)',
      scotland: 'Parlamento Escocês',
      wales: 'Parlamento Galês',
      northern_ireland: 'Assembleia da Irlanda do Norte',
    };
    const contestedHouses = Array.isArray(req.body?.contestedHouses)
      ? (req.body.contestedHouses as string[]).filter((h) => validHouses.has(h)) as ('commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland')[]
      : [];
    const now = Date.now();
    const el: StoredElection = {
      id: newId('elec'),
      title,
      office,
      seatsCount,
      nationScope,
      ...(contestedHouses.length > 0 ? { contestedHouses } : {}),
      status: 'candidacy',
      candidacyStart: cleanStr(req.body?.candidacyStart, 40) || undefined,
      candidacyEnd: cleanStr(req.body?.candidacyEnd, 40) || undefined,
      judgmentStart: cleanStr(req.body?.judgmentStart, 40) || undefined,
      judgmentEnd: cleanStr(req.body?.judgmentEnd, 40) || undefined,
      campaignStart: cleanStr(req.body?.campaignStart, 40) || undefined,
      campaignEnd: cleanStr(req.body?.campaignEnd, 40) || undefined,
      votingStart: cleanStr(req.body?.votingStart, 40) || undefined,
      votingEnd: cleanStr(req.body?.votingEnd, 40) || undefined,
      createdBy: me.userId,
      candidates: [],
      ballots: {},
      createdAt: now,
      updatedAt: now,
    };
    dbState.elections.unshift(el);
    const housesText =
      contestedHouses.length > 0
        ? contestedHouses.map((h) => houseLabels[h]).join(', ')
        : houseLabels[
            office === 'lords_peers'
              ? 'lords'
              : office === 'fm_scotland'
              ? 'scotland'
              : office === 'fm_wales'
              ? 'wales'
              : office === 'fm_ni'
              ? 'northern_ireland'
              : 'commons'
          ];
    const calendarText = [
      `1. Registro de Candidaturas: ${el.candidacyStart || 'A definir'} até ${el.candidacyEnd || 'A definir'}`,
      `2. Julgamento de Candidaturas: ${el.judgmentStart || 'A definir'} até ${el.judgmentEnd || 'A definir'}`,
      `3. Campanha Eleitoral: ${el.campaignStart || 'A definir'} até ${el.campaignEnd || 'A definir'}`,
      `4. Votação / Urnas: ${el.votingStart || 'A definir'} até ${el.votingEnd || 'A definir'}`,
    ].join(' · ');
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'electoral_commission',
      title: `Calendário & Convocação Eleitoral: ${title}`,
      body: `A Comissão Eleitoral do Reino Unido convocou o pleito "${title}" para: ${housesText}. Cronograma oficial (horário de Brasília) — ${calendarText}.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/elections/:electionId/calendar', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!canManageElectionsServer(me)) {
      res.status(403).json({ error: 'Apenas membros da Comissão Eleitoral editam o calendário eleitoral.' });
      return;
    }
    const el = dbState.elections.find((x) => x.id === req.params.electionId);
    if (!el) {
      res.status(404).json({ error: 'Eleição não encontrada.' });
      return;
    }
    if (req.body?.title && cleanStr(req.body.title, 120).length >= 3) {
      el.title = cleanStr(req.body.title, 120);
    }
    el.candidacyStart = cleanStr(req.body?.candidacyStart, 40);
    el.candidacyEnd = cleanStr(req.body?.candidacyEnd, 40);
    el.judgmentStart = cleanStr(req.body?.judgmentStart, 40);
    el.judgmentEnd = cleanStr(req.body?.judgmentEnd, 40);
    el.campaignStart = cleanStr(req.body?.campaignStart, 40);
    el.campaignEnd = cleanStr(req.body?.campaignEnd, 40);
    el.votingStart = cleanStr(req.body?.votingStart, 40);
    el.votingEnd = cleanStr(req.body?.votingEnd, 40);
    el.updatedAt = Date.now();
    const calendarText = [
      `1. Registro de Candidaturas: ${el.candidacyStart || 'A definir'} até ${el.candidacyEnd || 'A definir'}`,
      `2. Julgamento de Candidaturas: ${el.judgmentStart || 'A definir'} até ${el.judgmentEnd || 'A definir'}`,
      `3. Campanha Eleitoral: ${el.campaignStart || 'A definir'} até ${el.campaignEnd || 'A definir'}`,
      `4. Votação / Urnas: ${el.votingStart || 'A definir'} até ${el.votingEnd || 'A definir'}`,
    ].join(' · ');
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'electoral_commission',
      title: `Calendário Eleitoral Atualizado: ${el.title}`,
      body: `A Comissão Eleitoral atualizou o calendário oficial de ${el.title} (horário de Brasília). ${calendarText}.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/elections/:electionId/judge', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!canManageElectionsServer(me)) {
      res.status(403).json({ error: 'Apenas membros da Comissão Eleitoral julgam candidaturas.' });
      return;
    }
    const el = dbState.elections.find((x) => x.id === req.params.electionId);
    if (!el) {
      res.status(404).json({ error: 'Eleição não encontrada.' });
      return;
    }
    const candUid = cleanStr(req.body?.candidateUserId, 64);
    const cand = el.candidates.find((c) => c.userId === candUid);
    if (!cand) {
      res.status(404).json({ error: 'Candidatura não encontrada.' });
      return;
    }
    const decision = ['approved', 'rejected', 'revoked'].includes(req.body?.decision)
      ? (req.body.decision as 'approved' | 'rejected' | 'revoked')
      : 'approved';
    const rawReason = cleanStr(req.body?.reason, 400);
    if ((decision === 'rejected' || decision === 'revoked') && rawReason.length < 3) {
      res.status(400).json({ error: 'Informe uma justificativa oficial para indeferir ou cassar.' });
      return;
    }
    const finalReason = rawReason || 'Candidatura regular nos termos da legislação eleitoral do Reino Unido.';
    cand.status = decision;
    cand.judgmentReason = finalReason;
    cand.judgedBy = me.politicalName;
    cand.judgedAt = Date.now();
    el.updatedAt = Date.now();
    const label = decision === 'approved' ? 'DEFERIDA' : decision === 'rejected' ? 'INDEFERIDA' : 'CASSADA';
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'electoral_commission',
      title: `Candidatura ${label}: ${cand.politicalName} (${cand.party})`,
      body: `Pleito: ${el.title}. Decisão da Comissão Eleitoral: Candidatura ${label}. Justificativa: ${finalReason}`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  function getBrasiliaComparableNowMs(now: Date = new Date()): number {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).formatToParts(now);
      const map: Record<string, number> = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = Number(p.value);
      }
      const hour = map.hour === 24 ? 0 : map.hour || 0;
      return Date.UTC(map.year || 2026, (map.month || 1) - 1, map.day || 1, hour, map.minute || 0, map.second || 0);
    } catch {
      return now.getTime();
    }
  }

  function parseScheduleMsServer(raw?: string): number | null {
    if (!raw || !raw.trim()) return null;
    const s = raw.trim();
    const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (isoMatch) {
      const [, y, mo, d, h = '00', mi = '00', se = '00'] = isoMatch;
      return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(se));
    }
    const brMatch = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(?:às\s+)?(\d{2}):(\d{2}))?$/i);
    if (brMatch) {
      const [, d, mo, y, h = '00', mi = '00'] = brMatch;
      return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), 0);
    }
    const parsed = Date.parse(s);
    return Number.isNaN(parsed) ? null : getBrasiliaComparableNowMs(new Date(parsed));
  }

  function checkBrasiliaWindowServer(
    startRaw: string | undefined,
    endRaw: string | undefined,
    stageLabel: string
  ): { allowed: boolean; reason?: string } {
    const nowMs = getBrasiliaComparableNowMs();
    const startMs = parseScheduleMsServer(startRaw);
    const endMs = parseScheduleMsServer(endRaw);
    if (endMs !== null && nowMs > endMs) {
      return { allowed: false, reason: `O prazo de ${stageLabel} já encerrou (Horário de Brasília).` };
    }
    if (startMs !== null && nowMs < startMs) {
      return { allowed: false, reason: `O período de ${stageLabel} ainda não iniciou (Horário de Brasília).` };
    }
    return { allowed: true };
  }

  app.post('/api/elections/:electionId/candidate', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Família Real não concorre a eleições partidárias.' });
      return;
    }
    const el = dbState.elections.find((x) => x.id === req.params.electionId);
    if (!el || el.status !== 'candidacy') {
      res.status(400).json({ error: 'Inscrições encerradas.' });
      return;
    }
    const candWindow = checkBrasiliaWindowServer(
      el.candidacyStart,
      el.candidacyEnd,
      'registro de candidaturas'
    );
    if (!candWindow.allowed) {
      res.status(400).json({ error: candWindow.reason || 'Período de candidaturas fechado (Horário de Brasília).' });
      return;
    }
    if (el.office === 'lords_peers' && !isPeerageTitleServer(me.royalTitle)) {
      res.status(403).json({
        error: 'Apenas cidadãos com Título de Nobreza concedido pela Família Real podem disputar ou ocupar assento na Casa dos Lordes.',
      });
      return;
    }
    if (el.office !== 'lords_peers' && (isLordsMember(me.userId) || (me.lordsMandateCycle && me.lordsMandateCycle >= dbState.world.cycle))) {
      res.status(403).json({
        error: 'Membros da Casa dos Lordes ou detentores de título nobiliárquico não podem se candidatar nesta eleição durante o mandato vigente.',
      });
      return;
    }
    const scopeCheck = canPartyRunInScopeServer(me.party, el.nationScope);
    if (!scopeCheck.ok) {
      res.status(403).json({ error: scopeCheck.reason });
      return;
    }
    if (el.nationScope !== 'uk' && me.nation !== el.nationScope) {
      res.status(403).json({ error: 'Apenas cidadãos registrados nesta Região podem disputar eleições regionais locais.' });
      return;
    }
    if (el.candidates.some((c) => c.userId === me.userId)) {
      res.status(400).json({ error: 'Você já está inscrito nesta eleição.' });
      return;
    }
    el.candidates.push({
      userId: me.userId,
      politicalName: me.politicalName,
      party: me.party,
      nation: me.nation,
      constituency: me.constituency,
      manifesto: cleanStr(req.body?.manifesto, 240) || 'Compromisso com o Reino Unido.',
      votesCount: 0,
      status: 'pending',
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.delete('/api/elections/:electionId/candidate', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const el = dbState.elections.find((x) => x.id === req.params.electionId);
    if (!el || el.status !== 'candidacy') {
      res.status(400).json({ error: 'Só é possível retirar a candidatura durante a fase de registro de candidaturas.' });
      return;
    }
    const before = el.candidates.length;
    el.candidates = el.candidates.filter((c) => c.userId !== me.userId);
    if (el.candidates.length === before) {
      res.status(404).json({ error: 'Candidatura não encontrada.' });
      return;
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/elections/:electionId/candidate/admin', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!canManageElectionsServer(me)) {
      res.status(403).json({ error: 'Apenas membros da Comissão Eleitoral ou a Coroa podem registrar candidaturas oficialmente.' });
      return;
    }
    const el = dbState.elections.find((x) => x.id === req.params.electionId);
    if (!el || el.status === 'finished') {
      res.status(400).json({ error: 'Eleição não encontrada ou já encerrada.' });
      return;
    }
    const candUid = cleanStr(req.body?.candidateUserId, 80);
    const target = dbState.citizens[candUid];
    if (!target) {
      res.status(404).json({ error: 'Cidadão não encontrado no registro oficial.' });
      return;
    }
    const initialStatus: 'pending' | 'approved' =
      req.body?.initialStatus === 'approved' ? 'approved' : 'pending';
    const now = Date.now();
    const manifesto = cleanStr(req.body?.manifesto, 240) || 'Compromisso com o Reino Unido.';
    el.candidates = el.candidates.filter((c) => c.userId !== target.userId);
    el.candidates.push({
      userId: target.userId,
      politicalName: target.politicalName,
      party: target.party || 'IND',
      nation: target.nation,
      constituency: target.constituency,
      manifesto,
      votesCount: 0,
      status: initialStatus,
      ...(initialStatus === 'approved'
        ? {
            judgedBy: me.politicalName,
            judgedAt: now,
            judgmentReason: 'Registro oficial efetuado pela Comissão Eleitoral / Coroa.',
          }
        : {}),
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/elections/:electionId/vote', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const el = dbState.elections.find((x) => x.id === req.params.electionId);
    if (!el || el.status !== 'voting') {
      res.status(400).json({ error: 'Urna fechada.' });
      return;
    }
    const voteWindow = checkBrasiliaWindowServer(el.votingStart, el.votingEnd, 'votação');
    if (!voteWindow.allowed) {
      res.status(400).json({ error: voteWindow.reason || 'Urna fechada conforme calendário oficial (Horário de Brasília).' });
      return;
    }
    if (el.ballots[me.userId]) {
      res.status(400).json({ error: 'Seu voto nesta eleição já foi registrado.' });
      return;
    }
    const candidateId = cleanStr(req.body?.candidateId, 64);
    const cand = el.candidates.find((c) => c.userId === candidateId);
    if (!cand) {
      res.status(404).json({ error: 'Candidato não encontrado.' });
      return;
    }
    if (cand.status === 'rejected' || cand.status === 'revoked') {
      res.status(403).json({ error: 'Candidatura indeferida ou cassada pela Comissão Eleitoral.' });
      return;
    }
    el.ballots[me.userId] = candidateId;
    cand.votesCount += 1;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/elections/:electionId/phase', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!canManageElectionsServer(me)) {
      res.status(403).json({ error: 'Apenas membros da Comissão Eleitoral alteram fases eleitorais.' });
      return;
    }
    const el = dbState.elections.find((x) => x.id === req.params.electionId);
    if (!el) {
      res.status(404).json({ error: 'Eleição não encontrada.' });
      return;
    }
    const nextStatus = req.body?.status;
    if (!['candidacy', 'campaign', 'voting', 'finished'].includes(nextStatus)) {
      res.status(400).json({ error: 'Fase inválida.' });
      return;
    }
    el.status = nextStatus;
    if (nextStatus === 'candidacy') {
      el.winnerId = '';
      el.winnerName = '';
      el.winnerParty = '';
      el.winners = [];
    }
    el.updatedAt = Date.now();
    if (nextStatus === 'finished' && el.candidates.length > 0) {
      const sorted = [...el.candidates]
        .filter((c) => c.status !== 'rejected' && c.status !== 'revoked')
        .sort((a, b) => b.votesCount - a.votesCount);
      const elected = sorted.slice(0, el.seatsCount || 1);
      const winner = elected[0];
      el.winnerId = winner.userId;
      el.winnerName = winner.politicalName;
      el.winnerParty = winner.party;
      el.winners = elected.map((e) => ({
        userId: e.userId,
        politicalName: e.politicalName,
        party: e.party,
        votesCount: e.votesCount,
      }));

      if (el.office === 'commons_mps') {
        dbState.world.commonsSeats = elected.map((e) => ({
          userId: e.userId,
          nome: e.politicalName,
          party: e.party,
          nation: e.nation,
          constituency: e.constituency,
          appointedDay: dbState.world.day,
        }));
        dbState.world.parliamentDissolved = false;
        elected.forEach((e) => {
          const c = dbState.citizens[e.userId];
          if (c) c.roleBadge = 'Deputado(a) da Câmara dos Comuns';
        });

        // Majority check in Commons: party > 50% -> party President becomes PM automatically! Otherwise 2-day hung parliament coalition window.
        const partyCounts: Record<string, number> = {};
        for (const s of elected) {
          if (s.party && s.party !== 'IND') {
            partyCounts[s.party] = (partyCounts[s.party] || 0) + 1;
          }
        }
        const totalSeats = elected.length;
        const majorityNeeded = Math.floor(totalSeats / 2) + 1;
        const sortedParties = Object.entries(partyCounts).sort((a, b) => b[1] - a[1]);
        const [topParty, topSeats] = sortedParties[0] || ['', 0];
        if (topParty && topSeats >= majorityNeeded) {
          const partyRec = dbState.world.parties?.[topParty];
          const presCit = partyRec?.presidentId ? dbState.citizens[partyRec.presidentId] : undefined;
          const fallbackMp = elected.find((e) => e.party === topParty);
          const pmUid = presCit?.userId || fallbackMp?.userId || winner.userId;
          const pmName = presCit?.politicalName || fallbackMp?.politicalName || winner.politicalName;
          dbState.world.pmUserId = pmUid;
          dbState.world.pmName = pmName;
          dbState.world.hungParliament = null;
          if (dbState.citizens[pmUid]) {
            dbState.citizens[pmUid].roleBadge = 'Primeiro-Ministro (Maioria nos Comuns)';
          }
          dbState.gazette.unshift({
            id: newId('gaz'),
            type: 'electoral_commission',
            title: `Maioria Absoluta na Câmara dos Comuns: ${topParty}`,
            body: `O partido ${topParty} conquistou ${topSeats}/${totalSeats} assentos e seu Presidente (${pmName}) assume automaticamente como Primeiro-Ministro.`,
            authorId: me.userId,
            authorName: me.politicalName,
            createdAt: Date.now(),
          });
        } else if (topParty) {
          dbState.world.hungParliament = {
            electionId: el.id,
            leadingParty: topParty,
            leadingSeats: topSeats,
            totalSeats,
            majorityNeeded,
            deadlineAt: Date.now() + 48 * 3600 * 1000,
            proposals: [],
            coalitionParties: [topParty],
            resolved: false,
          };
          dbState.gazette.unshift({
            id: newId('gaz'),
            type: 'electoral_commission',
            title: 'Parlamento Sem Maioria Absoluta (Negociação de 2 Dias)',
            body: `Nenhum partido atingiu ${majorityNeeded} assentos na Câmara dos Comuns. O partido líder (${topParty}, ${topSeats} assento(s)) tem 48h para negociar aliança e formar Governo.`,
            authorId: me.userId,
            authorName: me.politicalName,
            createdAt: Date.now(),
          });
        }
      } else if (el.office === 'lords_peers') {
        dbState.world.lordsSeats = elected.map((e) => ({
          userId: e.userId,
          nome: e.politicalName,
          party: e.party,
          nation: e.nation,
          constituency: e.constituency,
          appointedDay: dbState.world.day,
        }));
        elected.forEach((e) => {
          const c = dbState.citizens[e.userId];
          if (c) {
            c.roleBadge = 'Par da Casa dos Lordes';
            c.lordsMandateCycle = dbState.world.cycle;
          }
        });
      } else if (el.office === 'fm_scotland' || el.office === 'fm_wales' || el.office === 'fm_ni') {
        const nat: NationId =
          el.office === 'fm_scotland' ? 'scotland' : el.office === 'fm_wales' ? 'wales' : 'northern_ireland';
        dbState.world.nations[nat].firstMinisterId = winner.userId;
        dbState.world.nations[nat].firstMinisterName = winner.politicalName;
        dbState.world.devolvedSeats[nat] = elected.map((e) => ({
          userId: e.userId,
          nome: e.politicalName,
          party: e.party,
          nation: e.nation,
          constituency: e.constituency,
          appointedDay: dbState.world.day,
        }));
      }
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Coalition Negotiation (2-day Hung Parliament)
  app.post('/api/coalition/propose', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const hp = dbState.world.hungParliament;
    if (!hp || hp.resolved) {
      res.status(400).json({ error: 'Não há negociação de coalizão ativa.' });
      return;
    }
    if (Date.now() > hp.deadlineAt) {
      res.status(400).json({ error: 'O prazo de 2 dias para formação de coalizão expirou.' });
      return;
    }
    if (me.party !== hp.leadingParty) {
      res.status(403).json({ error: `Apenas membros ou liderança de ${hp.leadingParty} iniciam a proposta de coalizão.` });
      return;
    }
    const toParty = cleanStr(req.body?.toParty, 16);
    if (!VALID_PARTIES.has(toParty) || toParty === 'IND' || toParty === hp.leadingParty) {
      res.status(400).json({ error: 'Partido parceiro inválido.' });
      return;
    }
    if (hp.proposals.some((p) => p.toParty === toParty && p.status === 'pending')) {
      res.status(400).json({ error: 'Já existe convite pendente para este partido.' });
      return;
    }
    hp.proposals.push({
      id: newId('coal'),
      fromParty: hp.leadingParty,
      toParty,
      proposedByName: me.politicalName,
      status: 'pending',
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/coalition/respond', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const hp = dbState.world.hungParliament;
    if (!hp || hp.resolved) {
      res.status(400).json({ error: 'Negociação encerrada.' });
      return;
    }
    const prop = hp.proposals.find((p) => p.id === cleanStr(req.body?.proposalId, 64));
    if (!prop || prop.status !== 'pending') {
      res.status(404).json({ error: 'Convite de coalizão não encontrado.' });
      return;
    }
    if (me.party !== prop.toParty) {
      res.status(403).json({ error: `Apenas liderança ou filiado de ${prop.toParty} pode responder a este convite.` });
      return;
    }
    const accept = Boolean(req.body?.accept);
    prop.status = accept ? 'accepted' : 'rejected';
    if (accept) {
      hp.coalitionParties = Array.from(new Set([...hp.coalitionParties, prop.toParty]));
      const totalCoalitionSeats = dbState.world.commonsSeats.filter((s) => hp.coalitionParties.includes(s.party)).length;
      if (totalCoalitionSeats >= hp.majorityNeeded) {
        hp.resolved = true;
        const leadRec = dbState.world.parties?.[hp.leadingParty];
        const presCit = leadRec?.presidentId ? dbState.citizens[leadRec.presidentId] : undefined;
        const fallbackMp = dbState.world.commonsSeats.find((s) => s.party === hp.leadingParty);
        const pmUid = presCit?.userId || fallbackMp?.userId || me.userId;
        const pmName = presCit?.politicalName || fallbackMp?.nome || me.politicalName;
        dbState.world.pmUserId = pmUid;
        dbState.world.pmName = pmName;
        dbState.gazette.unshift({
          id: newId('gaz'),
          type: 'downing_street',
          title: `Governo de Coalizão Formado (${hp.coalitionParties.join(' + ')})`,
          body: `Após acordo parlamentar nos Comuns (${totalCoalitionSeats}/${hp.totalSeats} assentos), ${pmName} assume como Primeiro-Ministro.`,
          authorId: me.userId,
          authorName: me.politicalName,
          createdAt: Date.now(),
        });
      }
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Party System: Affiliation, Mesa Diretora (Board Elections) & Alliances
  app.post('/api/parties/affiliate', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Família Real permanece suprapartidária.' });
      return;
    }
    const nextParty = cleanStr(req.body?.partyCode, 16);
    if (!VALID_PARTIES.has(nextParty)) {
      res.status(400).json({ error: 'Partido inválido.' });
      return;
    }
    if (nextParty !== 'IND') {
      const hasDoc = (dbState.notaryDocs || []).some(
        (d) =>
          d.type === 'identidade_eleitoral' &&
          (d.holderUserId === me.userId ||
            (Array.isArray(d.involvedUserIds) && d.involvedUserIds.includes(me.userId)) ||
            d.authorId === me.userId)
      );
      if (!hasDoc) {
        res.status(400).json({
          error:
            'Para se filiar a um partido político, emita primeiro o Documento Oficial de Identidade e Registro Eleitoral no Cartório Real.',
        });
        return;
      }
    }
    me.party = nextParty;
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/parties/:code/board/open', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const code = cleanStr(req.params.code, 16);
    if (!VALID_PARTIES.has(code) || code === 'IND') {
      res.status(400).json({ error: 'Partido inválido.' });
      return;
    }
    if (me.party !== code) {
      res.status(403).json({ error: 'Apenas filiados deste partido podem abrir eleição da Mesa Diretora.' });
      return;
    }
    const membersCount = Object.values(dbState.citizens).filter((c) => c.party === code).length;
    if (membersCount < 3) {
      res.status(400).json({
        error: `São necessários pelo menos 3 filiados no partido para abrir eleição da Mesa Diretora (atual: ${membersCount}/3).`,
      });
      return;
    }
    dbState.world.parties = dbState.world.parties || {};
    const rec = dbState.world.parties[code] || { code, alliances: [] };
    if (rec.boardValid && rec.presidentId) {
      res.status(400).json({ error: 'Este partido já possui Mesa Diretora regularizada.' });
      return;
    }
    if (rec.boardElection && rec.boardElection.status === 'open') {
      res.status(400).json({ error: 'Já existe uma eleição da Mesa Diretora em aberto.' });
      return;
    }
    const durationMinutes = Math.min(1440, Math.max(2, Math.round(Number(req.body?.durationMinutes) || 15)));
    const now = Date.now();
    const customEndsAt = Number(req.body?.customEndsAt) || 0;
    const endsAt = customEndsAt > now + 60_000 ? customEndsAt : now + durationMinutes * 60 * 1000;
    rec.boardElection = {
      id: newId('pboard'),
      status: 'open',
      openedById: me.userId,
      openedByName: me.politicalName,
      startedAt: now,
      endsAt,
      candidates: { president: [], vicePresident: [], secretaryGeneral: [] },
      votes: { president: {}, vicePresident: {}, secretaryGeneral: {} },
    };
    dbState.world.parties[code] = rec;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/parties/:code/board/candidate', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const code = cleanStr(req.params.code, 16);
    const role = req.body?.role as 'president' | 'vicePresident' | 'secretaryGeneral';
    if (!['president', 'vicePresident', 'secretaryGeneral'].includes(role)) {
      res.status(400).json({ error: 'Cargo da Mesa Diretora inválido.' });
      return;
    }
    if (me.party !== code) {
      res.status(403).json({ error: 'Apenas filiados do partido podem disputar a Mesa Diretora.' });
      return;
    }
    const rec = dbState.world.parties?.[code];
    if (!rec?.boardElection || rec.boardElection.status !== 'open') {
      res.status(400).json({ error: 'Nenhuma eleição partidária aberta.' });
      return;
    }
    const list = rec.boardElection.candidates[role];
    if (!list.some((c) => c.userId === me.userId)) {
      list.push({ userId: me.userId, nome: me.politicalName });
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/parties/:code/board/vote', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const code = cleanStr(req.params.code, 16);
    const role = req.body?.role as 'president' | 'vicePresident' | 'secretaryGeneral';
    const candidateId = cleanStr(req.body?.candidateId, 64);
    if (me.party !== code) {
      res.status(403).json({ error: 'Apenas filiados deste partido podem votar.' });
      return;
    }
    const rec = dbState.world.parties?.[code];
    if (!rec?.boardElection || rec.boardElection.status !== 'open') {
      res.status(400).json({ error: 'Eleição partidária não está aberta.' });
      return;
    }
    if (!rec.boardElection.candidates[role]?.some((c) => c.userId === candidateId)) {
      res.status(404).json({ error: 'Candidato não encontrado para este cargo.' });
      return;
    }
    rec.boardElection.votes[role][me.userId] = candidateId;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/parties/:code/board/close', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const code = cleanStr(req.params.code, 16);
    const rec = dbState.world.parties?.[code];
    if (!rec?.boardElection || rec.boardElection.status !== 'open') {
      res.status(400).json({ error: 'Eleição partidária não encontrada.' });
      return;
    }
    if (me.party !== code && !me.isRoyalty) {
      res.status(403).json({ error: 'Apenas filiados do partido ou a Coroa encerram esta eleição.' });
      return;
    }
    const pickWinner = (role: 'president' | 'vicePresident' | 'secretaryGeneral') => {
      const cands = rec.boardElection!.candidates[role] || [];
      if (cands.length === 0) return undefined;
      const tally: Record<string, number> = {};
      for (const cid of Object.values(rec.boardElection!.votes[role] || {})) {
        tally[cid] = (tally[cid] || 0) + 1;
      }
      return [...cands].sort((a, b) => (tally[b.userId] || 0) - (tally[a.userId] || 0))[0];
    };
    const wPres = pickWinner('president');
    const wVice = pickWinner('vicePresident');
    const wSec = pickWinner('secretaryGeneral');
    rec.presidentId = wPres?.userId || null;
    rec.presidentName = wPres?.nome || null;
    rec.vicePresidentId = wVice?.userId || null;
    rec.vicePresidentName = wVice?.nome || null;
    rec.secretaryGeneralId = wSec?.userId || null;
    rec.secretaryGeneralName = wSec?.nome || null;
    rec.boardValid = Boolean(wPres);
    rec.boardElection.status = 'closed';
    rec.boardElection.winners = {
      presidentId: wPres?.userId,
      presidentName: wPres?.nome,
      vicePresidentId: wVice?.userId,
      vicePresidentName: wVice?.nome,
      secretaryGeneralId: wSec?.userId,
      secretaryGeneralName: wSec?.nome,
    };
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/parties/:code/alliance', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const code = cleanStr(req.params.code, 16);
    const targetCode = cleanStr(req.body?.targetPartyCode, 16);
    if (!VALID_PARTIES.has(code) || !VALID_PARTIES.has(targetCode) || code === 'IND' || targetCode === 'IND' || code === targetCode) {
      res.status(400).json({ error: 'Partidos inválidos para aliança.' });
      return;
    }
    dbState.world.parties = dbState.world.parties || {};
    const rec = dbState.world.parties[code] || { code, alliances: [] };
    const targetRec = dbState.world.parties[targetCode] || { code: targetCode, alliances: [] };
    const isBoardOrMember = me.party === code && (!rec.presidentId || rec.presidentId === me.userId || rec.vicePresidentId === me.userId || rec.secretaryGeneralId === me.userId);
    if (!isBoardOrMember) {
      res.status(403).json({ error: 'Apenas a Mesa Diretora (ou filiado quando sem Mesa) firma aliança.' });
      return;
    }
    if (rec.alliances.includes(targetCode)) {
      rec.alliances = rec.alliances.filter((x) => x !== targetCode);
      targetRec.alliances = targetRec.alliances.filter((x) => x !== code);
    } else {
      rec.alliances.push(targetCode);
      if (!targetRec.alliances.includes(code)) targetRec.alliances.push(code);
    }
    dbState.world.parties[code] = rec;
    dbState.world.parties[targetCode] = targetRec;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Mandate Government Budget & Manual Treasury Payroll
  app.post('/api/budgets', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const treasuryMinId = dbState.world.cabinet?.treasury?.userId;
    if (me.isRoyalty || (dbState.world.pmUserId !== me.userId && treasuryMinId !== me.userId)) {
      res.status(403).json({ error: 'Apenas o(a) titular do Tesouro de Sua Majestade ou o(a) Primeiro-Ministro(a) apresentam o Orçamento.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120) || `Orçamento do Mandato · Ciclo ${dbState.world.cycle}`;
    const summary = cleanStr(req.body?.summary, 500) || 'Diretrizes fiscais, salários públicos e repasses às estatais.';
    const taxRatePct = Math.min(60, Math.max(0, Number(req.body?.taxRatePct ?? 20)));
    const edu = Math.max(0, Math.round(Number(req.body?.educationGBP) || 0));
    const just = Math.max(0, Math.round(Number(req.body?.justiceSecurityGBP) || 0));
    const trade = Math.max(0, Math.round(Number(req.body?.tradeTechGBP) || 0));
    const dev = Math.max(0, Math.round(Number(req.body?.devolvedTransfersGBP) || 0));
    const debt = Math.max(0, Math.round(Number(req.body?.publicDebtServiceGBP) || 0));
    const officeSalariesGBP = (typeof req.body?.officeSalariesGBP === 'object' && req.body.officeSalariesGBP) ? req.body.officeSalariesGBP as Record<string, number> : {};
    const stateCompanyTransfersGBP = (typeof req.body?.stateCompanyTransfersGBP === 'object' && req.body.stateCompanyTransfersGBP) ? req.body.stateCompanyTransfersGBP as Record<string, number> : {};
    const salSum = Object.values(officeSalariesGBP).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
    const repSum = Object.values(stateCompanyTransfersGBP).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
    const totalGBP = edu + just + trade + dev + debt + salSum + repSum;
    if (totalGBP <= 0) {
      res.status(400).json({ error: 'Defina valores positivos nas dotações do orçamento.' });
      return;
    }
    const att = cleanAttachmentInputServer(req.body || {});
    dbState.world.budgets = dbState.world.budgets || [];
    const budgetId = cleanStr(req.body?.reviseBudgetId, 64);
    const existing = budgetId ? dbState.world.budgets.find((b) => b.id === budgetId) : undefined;
    if (existing && existing.status === 'rejected') {
      existing.title = title;
      existing.summary = summary;
      existing.taxRatePct = taxRatePct;
      existing.totalGBP = totalGBP;
      existing.allocations = {
        educationGBP: edu,
        justiceSecurityGBP: just,
        tradeTechGBP: trade,
        devolvedTransfersGBP: dev,
        publicDebtServiceGBP: debt,
      };
      existing.officeSalariesGBP = officeSalariesGBP;
      existing.stateCompanyTransfersGBP = stateCompanyTransfersGBP;
      Object.assign(existing, att);
      existing.status = 'voting';
      existing.yesVotes = 0;
      existing.noVotes = 0;
      existing.votedBy = [];
      existing.revision += 1;
      existing.updatedAt = Date.now();
    } else {
      dbState.world.budgets.unshift({
        id: newId('bud'),
        cycle: dbState.world.cycle,
        title,
        summary,
        taxRatePct,
        totalGBP,
        allocations: {
          educationGBP: edu,
          justiceSecurityGBP: just,
          tradeTechGBP: trade,
          devolvedTransfersGBP: dev,
          publicDebtServiceGBP: debt,
        },
        officeSalariesGBP,
        stateCompanyTransfersGBP,
        ...att,
        authorId: me.userId,
        authorName: me.politicalName,
        status: 'voting',
        yesVotes: 0,
        noVotes: 0,
        votedBy: [],
        revision: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/budgets/:budgetId/vote', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Família Real não vota no Orçamento.' });
      return;
    }
    if (dbState.world.commonsSeats.length > 0 && !isCommonsMember(me.userId)) {
      res.status(403).json({ error: 'Apenas Deputados da Câmara dos Comuns votam o Orçamento do Governo.' });
      return;
    }
    const b = (dbState.world.budgets || []).find((x) => x.id === req.params.budgetId);
    if (!b || b.status !== 'voting') {
      res.status(400).json({ error: 'Orçamento não está em votação.' });
      return;
    }
    if (b.votedBy.includes(me.userId)) {
      res.status(400).json({ error: 'Você já votou neste Orçamento.' });
      return;
    }
    const approve = Boolean(req.body?.approve);
    b.votedBy.push(me.userId);
    if (approve) b.yesVotes += 1;
    else b.noVotes += 1;
    const quorum = Math.max(1, Math.min(dbState.world.commonsSeats.length || 1, Math.floor((dbState.world.commonsSeats.length || 1) / 2) + 1));
    if (b.yesVotes >= quorum) {
      b.status = 'approved';
    } else if (b.noVotes >= quorum) {
      b.status = 'rejected';
    }
    b.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/budgets/:budgetId/pay', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (dbState.world.cabinet?.treasury?.userId !== me.userId) {
      res.status(403).json({
        error: 'Somente o(a) titular do Tesouro de Sua Majestade pode efetuar o pagamento manual da folha e repasses.',
      });
      return;
    }
    const b = (dbState.world.budgets || []).find((x) => x.id === req.params.budgetId);
    if (!b || b.status !== 'approved') {
      res.status(400).json({ error: 'O Orçamento precisa estar aprovado pela Câmara dos Comuns.' });
      return;
    }
    if (b.payrollPaidAt) {
      res.status(400).json({ error: 'A folha salarial e os repasses deste Orçamento já foram pagos.' });
      return;
    }
    const salMap = b.officeSalariesGBP || {};
    const payouts = new Map<string, { amount: number; label: string }>();
    const addPay = (uid: string | undefined, amt: number, label: string) => {
      if (!uid || amt <= 0) return;
      const prev = payouts.get(uid);
      payouts.set(uid, { amount: (prev?.amount || 0) + amt, label: prev ? `${prev.label}, ${label}` : label });
    };
    addPay(dbState.world.pmUserId, salMap.pm || 0, 'Primeiro-Ministro(a)');
    addPay(dbState.world.speakerCommonsUserId, salMap.speakerCommons || 0, 'Presidência dos Comuns');
    addPay(dbState.world.lordSpeakerUserId, salMap.lordSpeaker || 0, 'Presidência dos Lordes');
    addPay(dbState.world.supremeCourtPresidentId, salMap.supremeCourt || 0, 'Presidência da Suprema Corte');
    addPay(dbState.world.centralBankGovernorId, salMap.centralBank || 0, 'Presidência do Banco Central');
    for (const m of Object.values(dbState.world.cabinet || {})) addPay(m.userId, salMap.ministers || 0, 'Secretaria de Estado');
    for (const s of dbState.world.commonsSeats) addPay(s.userId, salMap.commons || 0, 'Câmara dos Comuns');
    for (const s of dbState.world.lordsSeats) addPay(s.userId, salMap.lords || 0, 'Casa dos Lordes');
    for (const s of dbState.world.supremeCourt) {
      if (s.userId !== dbState.world.supremeCourtPresidentId) addPay(s.userId, salMap.supremeCourt || 0, 'Suprema Corte');
    }
    for (const s of dbState.world.electoralCommission || []) addPay(s.userId, salMap.electoralCommission || 0, 'Comissão Eleitoral');
    for (const s of dbState.world.cps) addPay(s.userId, salMap.cps || 0, 'Promotoria');
    for (const s of dbState.world.scotlandYard) addPay(s.userId, salMap.scotlandYard || 0, 'Polícia Metropolitana');

    const compTransfers = b.stateCompanyTransfersGBP || {};
    let totalSpent = 0;
    for (const v of payouts.values()) totalSpent += v.amount;
    for (const comp of dbState.companies) {
      if (comp.isStateOwned && (compTransfers[comp.id] || 0) > 0) totalSpent += compTransfers[comp.id];
    }
    if (dbState.world.treasuryBalance < totalSpent) {
      res.status(400).json({ error: 'Saldo insuficiente no Tesouro Real para liquidar a folha e repasses.' });
      return;
    }
    for (const [uid, info] of payouts.entries()) {
      const cit = dbState.citizens[uid];
      if (!cit) continue;
      cit.balanceGBP += info.amount;
      dbState.transactions.unshift({
        id: newId('tx'),
        fromId: 'treasury',
        fromName: 'Tesouro do Reino Unido',
        toId: uid,
        toName: cit.politicalName,
        amountGBP: info.amount,
        category: 'salary',
        description: `Folha Orçamentária (${info.label})`,
        claimed: true,
        createdAt: Date.now(),
      });
    }
    for (const comp of dbState.companies) {
      const rep = comp.isStateOwned ? compTransfers[comp.id] || 0 : 0;
      if (rep <= 0) continue;
      comp.cashGBP = (comp.cashGBP || 0) + rep;
      comp.capitalGBP += rep;
      dbState.transactions.unshift({
        id: newId('tx'),
        fromId: 'treasury',
        fromName: 'Tesouro do Reino Unido',
        toId: comp.id,
        toName: comp.name,
        amountGBP: rep,
        category: 'company',
        description: `Repasse Orçamentário à Estatal (${b.title})`,
        claimed: true,
        createdAt: Date.now(),
      });
    }
    dbState.world.treasuryBalance -= totalSpent;
    b.payrollPaidAt = Date.now();
    b.payrollPaidByName = me.politicalName;
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'downing_street',
      title: `Folha & Repasses Executados: ${b.title}`,
      body: `${me.politicalName} (Tesouro de Sua Majestade) liquidou £${totalSpent.toLocaleString('pt-BR')} em salários públicos e repasses às empresas estatais.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Central Bank: set Bank Rate & Macro Indicators
  app.post('/api/economy/rate', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const isGov = dbState.world.centralBankGovernorId === me.userId;
    const inCommittee = dbState.world.monetaryCommittee.some((m) => m.userId === me.userId);
    if (!isGov && !inCommittee) {
      res.status(403).json({
        error: 'Apenas o(a) Presidente ou diretoria do Banco Central do Reino Unido definem a Taxa Básica de Juros.',
      });
      return;
    }
    const rate = Number(req.body?.bankRate);
    if (!Number.isFinite(rate) || rate < 0.25 || rate > 25) {
      res.status(400).json({ error: 'Taxa inválida (0,25% a 25%).' });
      return;
    }
    const nextRate = Math.round(rate * 100) / 100;
    const delta = nextRate - (dbState.world.bankRate || 4.75);
    dbState.world.bankRate = nextRate;
    dbState.world.inflation = Math.max(0.5, Math.min(18, Math.round(((dbState.world.inflation || 2.3) - delta * 0.45) * 10) / 10));
    dbState.world.unemployment = Math.max(2.0, Math.min(15, Math.round(((dbState.world.unemployment || 4.1) + delta * 0.3) * 10) / 10));
    dbState.world.gdpGrowth = Math.max(-3.0, Math.min(8.0, Math.round(((dbState.world.gdpGrowth || 1.8) - delta * 0.25) * 10) / 10));
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'downing_street',
      title: `Banco Central fixa Taxa Básica em ${nextRate.toFixed(2)}%`,
      body: `Nova taxa definida por ${me.politicalName}. Inflação estimada: ${dbState.world.inflation}% · Desemprego: ${dbState.world.unemployment}%.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Central Bank: Publish Monetary Policy Committee Minutes
  app.post('/api/economy/minutes', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const isGov = dbState.world.centralBankGovernorId === me.userId;
    const inCommittee = dbState.world.monetaryCommittee.some((m) => m.userId === me.userId);
    if (me.isRoyalty || (!isGov && !inCommittee)) {
      res.status(403).json({ error: 'Apenas membros do Comitê de Política Monetária publicam atas oficiais.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const summary = cleanStr(req.body?.summary, 800);
    if (title.length < 3 || summary.length < 5) {
      res.status(400).json({ error: 'Informe título e conteúdo da ata.' });
      return;
    }
    const att = cleanAttachmentInputServer(req.body || {});
    const minute = {
      id: newId('cbm'),
      title,
      ratePct: dbState.world.bankRate ?? 4.75,
      inflationPct: dbState.world.inflation ?? 2.3,
      summary,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    };
    dbState.world.centralBankMinutes = [minute, ...(dbState.world.centralBankMinutes || [])];
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'downing_street',
      title: `Ata do Banco Central: ${title}`,
      body: `Taxa Básica: ${minute.ratePct}% · Inflação: ${minute.inflationPct}%. ${summary}`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Supreme Court: Revoke Public Mandate
  app.post('/api/court/revoke-mandate', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty || !isSupremeJudge(me.userId)) {
      res.status(403).json({ error: 'Apenas Juízes(as) da Suprema Corte podem cassar mandatos públicos.' });
      return;
    }
    const targetUserId = cleanStr(req.body?.targetUserId, 64);
    const reason = cleanStr(req.body?.reason, 400);
    const target = dbState.citizens[targetUserId];
    if (!target || target.isRoyalty) {
      res.status(404).json({ error: 'Cidadão alvo inválido.' });
      return;
    }
    if (reason.length < 5) {
      res.status(400).json({ error: 'Informe a fundamentação constitucional.' });
      return;
    }
    const savedParties = dbState.world.parties ? JSON.parse(JSON.stringify(dbState.world.parties)) : undefined;
    const vacated = clearUserOfficesServer(targetUserId).filter((l) => !l.startsWith('Mesa Diretora'));
    if (savedParties) dbState.world.parties = savedParties;
    if (vacated.length === 0) {
      res.status(400).json({ error: 'Este cidadão não possui mandato público ativo para cassação.' });
      return;
    }
    target.roleBadge = 'Cidadão Eleitor';
    target.lordsMandateCycle = undefined;
    const att = cleanAttachmentInputServer(req.body || {});
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'supreme_court',
      title: `Cassação de Mandato pela Suprema Corte: ${target.politicalName}`,
      body: `Decisão proferida por ${me.politicalName}. Cargos cassados: ${vacated.join(', ')}. Fundamento: ${reason}`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    });
    pushNotification(
      targetUserId,
      'Mandato Cassado pela Suprema Corte',
      `A Suprema Corte cassou seus cargos públicos (${vacated.join(', ')}): ${reason}`,
      'powers'
    );
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Supreme Court: Annul Law or Decree
  app.post('/api/court/annul-law', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty || !isSupremeJudge(me.userId)) {
      res.status(403).json({ error: 'Apenas Juízes(as) da Suprema Corte podem anular leis ou decretos.' });
      return;
    }
    const kind = req.body?.kind === 'decree' ? 'decree' : 'bill';
    const targetId = cleanStr(req.body?.targetId, 64);
    const reason = cleanStr(req.body?.reason, 400);
    if (reason.length < 5) {
      res.status(400).json({ error: 'Informe os fundamentos jurídicos da anulação.' });
      return;
    }
    const att = cleanAttachmentInputServer(req.body || {});
    if (kind === 'bill') {
      const bill = dbState.bills.find((b) => b.id === targetId && b.status === 'royal_assent_granted');
      if (!bill) {
        res.status(404).json({ error: 'Lei sancionada não encontrada.' });
        return;
      }
      bill.status = 'rejected';
      bill.royalNote = `Anulada pela Suprema Corte (${me.politicalName}): ${reason}`;
      bill.updatedAt = Date.now();
      dbState.gazette.unshift({
        id: newId('gaz'),
        type: 'supreme_court',
        title: `Suprema Corte Anula Lei: ${bill.number} — ${bill.title}`,
        body: `Declarada inconstitucional/nula por ${me.politicalName}. Fundamento: ${reason}`,
        authorId: me.userId,
        authorName: me.politicalName,
        ...att,
        createdAt: Date.now(),
      });
    } else {
      const dec = (dbState.world.decrees || []).find((d) => d.id === targetId && !d.revoked);
      if (!dec) {
        res.status(404).json({ error: 'Decreto vigente não encontrado.' });
        return;
      }
      dec.revoked = true;
      dbState.gazette.unshift({
        id: newId('gaz'),
        type: 'supreme_court',
        title: `Suprema Corte Anula Decreto: ${dec.number} — ${dec.title}`,
        body: `Decreto anulado por ${me.politicalName}. Fundamento: ${reason}`,
        authorId: me.userId,
        authorName: me.politicalName,
        ...att,
        createdAt: Date.now(),
      });
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Crown Prosecution Service (Promotoria da Coroa)
  app.post('/api/cps/complaints', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Família Real não protocola denúncias.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const summary = cleanStr(req.body?.summary, 600);
    const targetUserId = cleanStr(req.body?.targetUserId, 64) || undefined;
    const targetCit = targetUserId ? dbState.citizens[targetUserId] : undefined;
    const targetName = cleanStr(req.body?.targetName, 80) || targetCit?.politicalName || 'Autoridade / Agente Público';
    if (title.length < 3 || summary.length < 5) {
      res.status(400).json({ error: 'Preencha assunto e relato da denúncia.' });
      return;
    }
    const list = dbState.world.cpsComplaints || [];
    const att = cleanAttachmentInputServer(req.body || {});
    dbState.world.cpsComplaints = [
      {
        id: newId('cps'),
        number: `DEN-${String(list.length + 1).padStart(3, '0')}/2026`,
        title,
        targetUserId,
        targetName,
        summary,
        status: 'pending',
        authorId: me.userId,
        authorName: me.politicalName,
        ...att,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      ...list,
    ];
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/cps/complaints/:complaintId/decide', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty || !dbState.world.cps.some((s) => s.userId === me.userId)) {
      res.status(403).json({ error: 'Apenas membros da Promotoria da Coroa decidem sobre denúncias.' });
      return;
    }
    const list = dbState.world.cpsComplaints || [];
    const target = list.find((c: any) => c.id === req.params.complaintId);
    if (!target) {
      res.status(404).json({ error: 'Denúncia não encontrada.' });
      return;
    }
    const action = req.body?.action;
    if (!['accept', 'reject', 'send_to_police', 'indict'].includes(action)) {
      res.status(400).json({ error: 'Ação inválida.' });
      return;
    }
    const cleanNote = cleanStr(req.body?.note, 500);
    if (action === 'reject' && cleanNote.length < 3) {
      res.status(400).json({ error: 'Informe justificativa da recusa/arquivamento.' });
      return;
    }
    const now = Date.now();
    if (action === 'send_to_police' && !target.inquiryId) {
      const inqList = dbState.world.policeInquiries || [];
      const inq = {
        id: newId('inq'),
        number: `INQ-${String(inqList.length + 1).padStart(3, '0')}/2026`,
        title: `Requisição da Promotoria: ${target.title}`,
        targetUserId: target.targetUserId,
        targetName: target.targetName,
        summary: `${target.summary}${cleanNote ? ` · Diligência solicitada: ${cleanNote}` : ''}`,
        findings: [],
        status: 'open',
        officerId: me.userId,
        officerName: `Encaminhado pela Promotoria (${me.politicalName})`,
        complaintId: target.id,
        ...(target.docUrl ? { docUrl: target.docUrl } : {}),
        ...(target.pdfDataUrl ? { pdfDataUrl: target.pdfDataUrl, pdfName: target.pdfName } : {}),
        createdAt: now,
        updatedAt: now,
      };
      target.inquiryId = inq.id;
      dbState.world.policeInquiries = [inq, ...inqList];
    }
    if (action === 'indict' && !target.caseId) {
      const newCase: StoredCourtCase = {
        id: newId('case'),
        number: `SC-${String(dbState.courtCases.length + 1).padStart(3, '0')}/2026`,
        title: `[Denúncia CPS] ${target.title}`,
        type: 'criminal_cps',
        plaintiffId: me.userId,
        plaintiffName: `Promotoria da Coroa (${me.politicalName})`,
        defendantName: target.targetName,
        targetUserId: target.targetUserId,
        summary: `${target.summary}${cleanNote ? ` · Parecer Ministerial: ${cleanNote}` : ''}`,
        ...(target.docUrl ? { docUrl: target.docUrl } : {}),
        ...(target.pdfDataUrl ? { pdfDataUrl: target.pdfDataUrl, pdfName: target.pdfName } : {}),
        status: 'filed',
        createdAt: now,
        updatedAt: now,
      };
      target.caseId = newCase.id;
      dbState.courtCases.unshift(newCase);
      dbState.gazette.unshift({
        id: newId('gaz'),
        type: 'supreme_court',
        title: `Denúncia Criminal Oferecida pela Promotoria: ${newCase.number}`,
        body: `A Promotoria da Coroa denunciou ${target.targetName} em "${target.title}".`,
        authorId: me.userId,
        authorName: me.politicalName,
        createdAt: now,
      });
    }
    target.status =
      action === 'accept'
        ? 'accepted'
        : action === 'reject'
        ? 'rejected'
        : action === 'send_to_police'
        ? 'sent_to_police'
        : 'indicted';
    target.decisionNote = cleanNote || target.decisionNote;
    target.decidedByName = me.politicalName;
    target.updatedAt = now;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Electoral Commission: Electoral Crime Complaints
  app.post('/api/electoral/complaints', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty) {
      res.status(403).json({ error: 'A Família Real permanece neutra e não protocola denúncias eleitorais.' });
      return;
    }
    const violationLabels: Record<string, string> = {
      boca_de_urna: 'Boca de Urna',
      propaganda_irregular: 'Propaganda Irregular',
      compra_votos_abuso: 'Compra de Votos / Abuso de Poder',
      desinformacao_eleitoral: 'Desinformação Eleitoral',
    };
    const violationType = Object.keys(violationLabels).includes(req.body?.violationType)
      ? req.body.violationType
      : 'propaganda_irregular';
    const summary = cleanStr(req.body?.summary, 700);
    if (summary.length < 5) {
      res.status(400).json({ error: 'Descreva a infração eleitoral com pelo menos 5 caracteres.' });
      return;
    }
    const targetUserId = cleanStr(req.body?.targetUserId, 64) || undefined;
    const targetCit = targetUserId ? dbState.citizens[targetUserId] : undefined;
    const targetName = cleanStr(req.body?.targetName, 80) || targetCit?.politicalName || 'Candidato(a) / Partido';
    const electionId = cleanStr(req.body?.electionId, 64) || undefined;
    const linkedElec = electionId ? dbState.elections.find((e) => e.id === electionId) : undefined;
    const list = dbState.world.electoralComplaints || [];
    const att = cleanAttachmentInputServer(req.body || {});
    const now = Date.now();
    dbState.world.electoralComplaints = [
      {
        id: newId('ecmp'),
        number: `CE-${String(list.length + 1).padStart(3, '0')}/2026`,
        violationType,
        violationLabel: violationLabels[violationType],
        ...(linkedElec ? { electionId: linkedElec.id, electionTitle: linkedElec.title } : {}),
        targetUserId,
        targetName,
        summary,
        authorId: me.userId,
        authorName: me.politicalName,
        authorParty: me.party,
        status: 'pending',
        ...att,
        createdAt: now,
        updatedAt: now,
      },
      ...list,
    ];
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/electoral/complaints/:complaintId/judge', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!canManageElectionsServer(me)) {
      res.status(403).json({ error: 'Apenas membros da Comissão Eleitoral julgam crimes eleitorais.' });
      return;
    }
    const list = dbState.world.electoralComplaints || [];
    const target = list.find((c: any) => c.id === req.params.complaintId);
    if (!target) {
      res.status(404).json({ error: 'Denúncia eleitoral não encontrada.' });
      return;
    }
    const decision = ['archived', 'warning', 'revoked', 'ineligible'].includes(req.body?.decision)
      ? (req.body.decision as 'archived' | 'warning' | 'revoked' | 'ineligible')
      : null;
    if (!decision) {
      res.status(400).json({ error: 'Decisão inválida.' });
      return;
    }
    const cleanNote = cleanStr(req.body?.note, 500);
    if (cleanNote.length < 3) {
      res.status(400).json({ error: 'Informe a fundamentação oficial da Comissão Eleitoral.' });
      return;
    }
    const now = Date.now();
    const days = decision === 'ineligible' ? Math.max(1, Math.min(90, Math.round(Number(req.body?.ineligibleDays || 7)))) : undefined;
    if ((decision === 'revoked' || decision === 'ineligible') && target.targetUserId) {
      for (const el of dbState.elections) {
        if (el.status === 'finished') continue;
        for (const c of el.candidates) {
          if (c.userId === target.targetUserId && c.status !== 'revoked') {
            c.status = 'revoked';
            c.judgmentReason = `Cassação pela Comissão Eleitoral (${target.number}): ${cleanNote}`.slice(0, 400);
            c.judgedBy = me.politicalName;
            c.judgedAt = now;
          }
        }
      }
    }
    const sendCopyToCps = Boolean(req.body?.sendCopyToCps);
    if (sendCopyToCps && !target.cpsComplaintId) {
      const cpsList = dbState.world.cpsComplaints || [];
      const newCpsId = newId('cps');
      target.cpsComplaintId = newCpsId;
      dbState.world.cpsComplaints = [
        {
          id: newCpsId,
          number: `DEN-${String(cpsList.length + 1).padStart(3, '0')}/2026`,
          title: `[Crime Eleitoral · ${target.number}] ${target.violationLabel}`,
          targetUserId: target.targetUserId,
          targetName: target.targetName,
          summary: `${target.summary} · Encaminhamento da Comissão Eleitoral: ${cleanNote}`.slice(0, 600),
          status: 'pending',
          authorId: me.userId,
          authorName: `Comissão Eleitoral (${me.politicalName})`,
          ...(target.docUrl ? { docUrl: target.docUrl } : {}),
          ...(target.pdfDataUrl ? { pdfDataUrl: target.pdfDataUrl, pdfName: target.pdfName } : {}),
          createdAt: now,
          updatedAt: now,
        },
        ...cpsList,
      ];
    }
    target.status = decision;
    target.decisionNote = cleanNote;
    target.decidedByName = me.politicalName;
    target.decidedAt = now;
    target.forwardedToCps = Boolean(target.forwardedToCps || sendCopyToCps);
    if (days) {
      target.ineligibleDays = days;
      target.ineligibleUntilAt = now + days * 86400000;
    }
    target.updatedAt = now;
    const sanctionLabel =
      decision === 'archived'
        ? 'Arquivada (Improcedente)'
        : decision === 'warning'
        ? 'Advertência Oficial Aplicada'
        : decision === 'revoked'
        ? 'Cassação de Candidatura/Mandato'
        : `Inelegibilidade Temporária (${days} dia(s))`;
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'electoral_commission',
      title: `Julgamento Eleitoral ${target.number}: ${sanctionLabel}`,
      body: `Infração: ${target.violationLabel} · Representado(a): ${target.targetName}. Decisão: ${sanctionLabel}. Fundamentação: ${cleanNote}`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Metropolitan Police (Polícia Metropolitana)
  app.post('/api/police/inquiries', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty || !dbState.world.scotlandYard.some((s) => s.userId === me.userId)) {
      res.status(403).json({ error: 'Apenas membros da Polícia Metropolitana instauram inquéritos.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const summary = cleanStr(req.body?.summary, 600);
    const targetUserId = cleanStr(req.body?.targetUserId, 64) || undefined;
    const targetCit = targetUserId ? dbState.citizens[targetUserId] : undefined;
    const targetName = cleanStr(req.body?.targetName, 80) || targetCit?.politicalName || 'Investigado(a)';
    if (title.length < 3 || summary.length < 5) {
      res.status(400).json({ error: 'Preencha título e objeto do inquérito.' });
      return;
    }
    const list = dbState.world.policeInquiries || [];
    const att = cleanAttachmentInputServer(req.body || {});
    dbState.world.policeInquiries = [
      {
        id: newId('inq'),
        number: `INQ-${String(list.length + 1).padStart(3, '0')}/2026`,
        title,
        targetUserId,
        targetName,
        summary,
        findings: [],
        status: 'open',
        officerId: me.userId,
        officerName: me.politicalName,
        ...att,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      ...list,
    ];
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/police/inquiries/:inquiryId/note', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.isRoyalty || !dbState.world.scotlandYard.some((s) => s.userId === me.userId)) {
      res.status(403).json({ error: 'Apenas membros da Polícia Metropolitana registram diligências.' });
      return;
    }
    const list = dbState.world.policeInquiries || [];
    const target = list.find((i: any) => i.id === req.params.inquiryId);
    if (!target) {
      res.status(404).json({ error: 'Inquérito não encontrado.' });
      return;
    }
    const text = cleanStr(req.body?.text, 600);
    if (text.length < 3) {
      res.status(400).json({ error: 'Descreva a diligência ou relatório.' });
      return;
    }
    const outcome = ['note', 'conclude_cps', 'archive'].includes(req.body?.outcome) ? req.body.outcome : 'note';
    const att = cleanAttachmentInputServer(req.body || {});
    const now = Date.now();
    target.findings = [...(target.findings || []), { id: newId('dil'), authorName: me.politicalName, text, ...att, createdAt: now }];
    if (outcome === 'conclude_cps') {
      target.status = 'concluded_cps';
      const cpsList = dbState.world.cpsComplaints || [];
      dbState.world.cpsComplaints = [
        {
          id: newId('cps'),
          number: `DEN-${String(cpsList.length + 1).padStart(3, '0')}/2026`,
          title: `Relatório Final ${target.number}: ${target.title}`,
          targetUserId: target.targetUserId,
          targetName: target.targetName,
          summary: `${target.summary} · Conclusão Policial (${me.politicalName}): ${text}`,
          status: 'pending',
          inquiryId: target.id,
          authorId: me.userId,
          authorName: `Polícia Metropolitana (${me.politicalName})`,
          ...att,
          createdAt: now,
          updatedAt: now,
        },
        ...cpsList,
      ];
    } else if (outcome === 'archive') {
      target.status = 'archived';
    }
    target.updatedAt = now;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/prison/imprison', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!canManagePrisonServer(me)) {
      res.status(403).json({
        error: 'Apenas membros ativos da Polícia Metropolitana, da Suprema Corte ou Administrador(a) podem expedir ordem de prisão.',
      });
      return;
    }
    const targetUserId = cleanStr(req.body?.targetUserId, 128);
    const target = dbState.citizens[targetUserId];
    if (!target) {
      res.status(404).json({ error: 'Jogador não encontrado.' });
      return;
    }
    if (target.userId === me.userId) {
      res.status(400).json({ error: 'Você não pode expedir ordem de prisão contra si mesmo(a).' });
      return;
    }
    if (target.isRoyalty) {
      res.status(403).json({ error: 'A Família Real / Administradora não pode ser presa.' });
      return;
    }
    const cleanReason = cleanStr(req.body?.reason, 300);
    if (cleanReason.length < 3) {
      res.status(400).json({ error: 'Informe o motivo da prisão (mínimo 3 caracteres).' });
      return;
    }
    const durationUnit = req.body?.durationUnit === 'days' ? 'days' : 'hours';
    const amount = Math.max(
      1,
      Math.min(durationUnit === 'days' ? 365 : 8760, Math.floor(Number(req.body?.durationAmount) || 1))
    );
    const durationMs = durationUnit === 'days' ? amount * 86_400_000 : amount * 3_600_000;
    const presoAte = Date.now() + durationMs;
    const unitLabel = durationUnit === 'days' ? `${amount} dia(s)` : `${amount} hora(s)`;
    const organLabel =
      isScotlandYardMember(me.userId) && !me.isRoyalty
        ? 'Polícia Metropolitana'
        : isSupremeJudge(me.userId) && !me.isRoyalty
        ? 'Suprema Corte'
        : 'Administração / Coroa';
    const orderedByLabel = `${me.politicalName} · ${organLabel}`;

    target.preso = true;
    target.imprisoned = true;
    target.motivoPrisao = cleanReason;
    target.prisonReason = cleanReason;
    target.presoAte = presoAte;
    target.prisonOrderedBy = orderedByLabel;
    target.updatedAt = Date.now();

    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'supreme_court',
      title: `Prisão na Penitenciária de Sua Majestade: ${target.politicalName}`,
      body: `Ordem executada por ${orderedByLabel}. Motivo: ${cleanReason}. Prazo: ${unitLabel}.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    pushNotification(
      target.userId,
      'Ordem de Prisão Cumprida',
      `Você foi detido(a) na Penitenciária de Sua Majestade por ${orderedByLabel}. Motivo: ${cleanReason}.`,
      'powers'
    );
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/prison/release', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!canManagePrisonServer(me)) {
      res.status(403).json({
        error: 'Apenas membros ativos da Polícia Metropolitana, da Suprema Corte ou Administrador(a) podem expedir alvará de soltura.',
      });
      return;
    }
    const targetUserId = cleanStr(req.body?.targetUserId, 128);
    const target = dbState.citizens[targetUserId];
    if (!target) {
      res.status(404).json({ error: 'Jogador não encontrado.' });
      return;
    }
    const currentlyImprisoned =
      !target.isRoyalty &&
      Boolean(target.preso || target.imprisoned) &&
      !(typeof target.presoAte === 'number' && target.presoAte > 0 && Date.now() >= target.presoAte);
    if (!currentlyImprisoned) {
      res.status(400).json({ error: 'Este jogador não está detido na Penitenciária no momento.' });
      return;
    }

    const releaseReason = cleanStr(req.body?.releaseReason, 240);
    const organLabel =
      isScotlandYardMember(me.userId) && !me.isRoyalty
        ? 'Polícia Metropolitana'
        : isSupremeJudge(me.userId) && !me.isRoyalty
        ? 'Suprema Corte'
        : 'Administração / Coroa';

    target.preso = false;
    target.imprisoned = false;
    target.motivoPrisao = '';
    target.prisonReason = '';
    target.presoAte = undefined;
    target.prisonUntilDay = undefined;
    target.prisonOrderedBy = '';
    target.updatedAt = Date.now();

    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'supreme_court',
      title: `Alvará de Soltura: ${target.politicalName}`,
      body: `Soltura da Penitenciária de Sua Majestade determinada por ${me.politicalName} (${organLabel})${releaseReason ? ` — Justificativa: ${releaseReason}` : ''}. Todos os direitos políticos e civis foram restabelecidos.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    pushNotification(
      target.userId,
      'Alvará de Soltura Expedido',
      `Sua soltura da Penitenciária de Sua Majestade foi determinada por ${me.politicalName} (${organLabel}).`,
      'powers'
    );
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // National Audit Office (Tribunal de Contas Nacional + Parecer Orçamentário)
  app.post('/api/audit/reports', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && !dbState.world.auditOffice.some((s) => s.userId === me.userId)) {
      res.status(403).json({ error: 'Apenas Auditores do Tribunal de Contas Nacional ou a Administradora emitem relatórios.' });
      return;
    }
    const targetType = ['ministry', 'treasury', 'tender'].includes(req.body?.targetType) ? req.body.targetType : 'ministry';
    const targetLabel = cleanStr(req.body?.targetLabel, 120) || 'Tesouro do Reino Unido';
    const ministryId = cleanStr(req.body?.ministryId, 40) || undefined;
    const verdict = ['regular', 'reservations', 'irregular'].includes(req.body?.verdict) ? req.body.verdict : 'regular';
    const summary = cleanStr(req.body?.summary, 600);
    if (summary.length < 5) {
      res.status(400).json({ error: 'Informe os achados técnicos da auditoria.' });
      return;
    }
    const amount = Number(req.body?.amountAuditedGBP);
    const list = dbState.world.auditReports || [];
    const att = cleanAttachmentInputServer(req.body || {});
    const report = {
      id: newId('aud'),
      number: `TCN-${String(list.length + 1).padStart(3, '0')}/2026`,
      targetType,
      targetLabel,
      ministryId,
      verdict,
      summary,
      amountAuditedGBP: Number.isFinite(amount) && amount > 0 ? Math.round(amount) : undefined,
      auditorId: me.userId,
      auditorName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    };
    dbState.world.auditReports = [report, ...list];
    const vLabel = verdict === 'regular' ? 'Contas Regulares' : verdict === 'reservations' ? 'Aprovado com Ressalvas' : 'Irregularidades Apontadas';
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'downing_street',
      title: `Auditoria ${report.number} (${vLabel}): ${targetLabel}`,
      body: `Emitida por ${me.politicalName}: ${summary}`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/audit/budget-review', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && !dbState.world.auditOffice.some((s) => s.userId === me.userId)) {
      res.status(403).json({ error: 'Apenas Auditores do Tribunal de Contas Nacional ou a Administradora emitem parecer sobre o Orçamento.' });
      return;
    }
    const budgetId = cleanStr(req.body?.budgetId, 64);
    const budget = (dbState.world.budgets || []).find((b) => b.id === budgetId);
    if (!budget) {
      res.status(404).json({ error: 'Orçamento não encontrado.' });
      return;
    }
    const verdict = ['favorable', 'reservations', 'unfavorable'].includes(req.body?.verdict) ? req.body.verdict : 'favorable';
    const summary = cleanStr(req.body?.summary, 600);
    if (summary.length < 5) {
      res.status(400).json({ error: 'Informe o parecer técnico sobre o Orçamento.' });
      return;
    }
    const att = cleanAttachmentInputServer(req.body || {});
    const now = Date.now();
    budget.auditOpinion = { verdict, summary, auditorName: me.politicalName, ...att, createdAt: now };
    budget.updatedAt = now;
    const list = dbState.world.auditReports || [];
    dbState.world.auditReports = [
      {
        id: newId('aud'),
        number: `TCN-${String(list.length + 1).padStart(3, '0')}/2026`,
        targetType: 'budget',
        targetLabel: `Parecer Orçamentário: ${budget.title}`,
        budgetId: budget.id,
        verdict: verdict === 'favorable' ? 'regular' : verdict === 'reservations' ? 'reservations' : 'irregular',
        summary,
        amountAuditedGBP: budget.totalGBP,
        auditorId: me.userId,
        auditorName: me.politicalName,
        ...att,
        createdAt: now,
      },
      ...list,
    ];
    const vLabel = verdict === 'favorable' ? 'Parecer Favorável' : verdict === 'reservations' ? 'Favorável com Ressalvas' : 'Parecer Contrário';
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'downing_street',
      title: `Tribunal de Contas · ${vLabel} ao Orçamento`,
      body: `${budget.title} — Auditor(a) ${me.politicalName}: ${summary}`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/audit/represent-irregularity', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && !dbState.world.auditOffice.some((s) => s.userId === me.userId)) {
      res.status(403).json({ error: 'Apenas membros ativos do Tribunal de Contas Nacional ou a Administradora podem representar irregularidades.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const targetName = cleanStr(req.body?.targetName, 100) || 'Órgão / Agente Público';
    const targetUserId = cleanStr(req.body?.targetUserId, 64) || undefined;
    const summary = cleanStr(req.body?.summary, 600);
    if (title.length < 3 || summary.length < 5) {
      res.status(400).json({ error: 'Informe o título e a descrição técnica da irregularidade.' });
      return;
    }
    const now = Date.now();
    const att = cleanAttachmentInputServer(req.body || {});
    const list = dbState.world.auditReports || [];
    const amount = Number(req.body?.amountGBP);
    const report = {
      id: newId('aud'),
      number: `TCN-${String(list.length + 1).padStart(3, '0')}/2026`,
      targetType: 'treasury',
      targetLabel: `Representação Fiscal: ${title} (${targetName})`,
      verdict: 'irregular',
      summary,
      amountAuditedGBP: Number.isFinite(amount) && amount > 0 ? Math.round(amount) : undefined,
      auditorId: me.userId,
      auditorName: me.politicalName,
      ...att,
      createdAt: now,
    };
    dbState.world.auditReports = [report, ...list];
    const cpsList = dbState.world.cpsComplaints || [];
    dbState.world.cpsComplaints = [
      {
        id: newId('cps'),
        number: `CPS-${String(cpsList.length + 1).padStart(3, '0')}/2026`,
        title: `Representação TCN · ${title}`,
        targetUserId,
        targetName,
        summary: `[Representação do Tribunal de Contas Nacional · ${report.number}] ${summary}`,
        status: 'pending',
        authorId: me.userId,
        authorName: `${me.politicalName} (Tribunal de Contas Nacional)`,
        ...att,
        createdAt: now,
        updatedAt: now,
      },
      ...cpsList,
    ];
    dbState.courtCases.unshift({
      id: newId('case'),
      number: `SC-${String(dbState.courtCases.length + 1).padStart(3, '0')}/2026`,
      title: `Representação Fiscal TCN · ${title}`,
      type: 'crown_petition',
      plaintiffId: me.userId,
      plaintiffName: `Tribunal de Contas Nacional (${me.politicalName})`,
      defendantName: targetName,
      targetUserId,
      isHabeasCorpus: false,
      summary: `[${report.number}] ${summary}`,
      ...att,
      status: 'filed',
      createdAt: now,
      updatedAt: now,
    });
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'supreme_court',
      title: `Representação do Tribunal de Contas · ${report.number}`,
      body: `${me.politicalName} encaminhou representação por irregularidade fiscal/improbidade contra ${targetName} à Promotoria da Coroa e à Suprema Corte: ${summary}`,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/bar/ethics', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && dbState.world.barPresidentId !== me.userId) {
      res.status(403).json({ error: 'Apenas a Presidência da Ordem dos Advogados ou a Administradora podem julgar no Tribunal de Ética.' });
      return;
    }
    const targetUserId = cleanStr(req.body?.targetUserId, 64);
    const targetCit = dbState.citizens[targetUserId];
    if (!targetCit || targetCit.isRoyalty || !targetCit.approvedBar) {
      res.status(400).json({ error: 'Selecione um(a) advogado(a) inscrito(a) no Quadro Oficial da Ordem.' });
      return;
    }
    const infractionTitle = cleanStr(req.body?.infractionTitle, 120);
    const summary = cleanStr(req.body?.summary, 600);
    const decisionNote = cleanStr(req.body?.decisionNote, 600);
    const penalty = ['warning', 'suspended', 'revoked', 'rehabilitated'].includes(req.body?.penalty)
      ? req.body.penalty
      : 'warning';
    if (infractionTitle.length < 3 || decisionNote.length < 3) {
      res.status(400).json({ error: 'Informe a infração ética e a fundamentação da decisão.' });
      return;
    }
    const now = Date.now();
    const days = penalty === 'suspended' ? Math.max(1, Math.min(365, Math.round(Number(req.body?.suspendedDays) || 7))) : undefined;
    const suspendedUntilAt = days ? now + days * 24 * 60 * 60 * 1000 : null;
    const list = dbState.world.barEthicsCases || [];
    const targetRegCode = `ORDEM-UK-${targetCit.ukIdNumber || targetCit.userId.slice(0, 6).toUpperCase()}`;
    const item = {
      id: newId('ethics'),
      number: `TED-${String(list.length + 1).padStart(3, '0')}/2026`,
      targetUserId: targetCit.userId,
      targetName: targetCit.politicalName,
      targetRegCode,
      infractionTitle,
      summary: summary || infractionTitle,
      penalty,
      ...(days ? { suspendedDays: days } : {}),
      suspendedUntilAt,
      decisionNote,
      decidedById: me.userId,
      decidedByName: me.politicalName,
      createdAt: now,
      updatedAt: now,
    };
    dbState.world.barEthicsCases = [item, ...list];
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'bar_association',
      title: `Tribunal de Ética da Ordem · ${item.number}`,
      body: `Advogado(a): ${targetCit.politicalName} (${targetRegCode}) · Infração: ${infractionTitle} · Decisão: ${decisionNote}`,
      authorId: me.userId,
      authorName: 'Ordem dos Advogados do Reino Unido',
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/bar/notes', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (dbState.world.barPresidentId !== me.userId) {
      res.status(403).json({ error: 'Somente a Presidência da Ordem dos Advogados pode publicar Notas Institucionais.' });
      return;
    }
    const title = cleanStr(req.body?.title, 140);
    const body = cleanStr(req.body?.body, 2000);
    if (title.length < 3 || body.length < 5) {
      res.status(400).json({ error: 'Informe o título e o texto oficial da Nota Institucional.' });
      return;
    }
    const now = Date.now();
    const att = cleanAttachmentInputServer(req.body || {});
    const list = dbState.world.barNotes || [];
    const note = {
      id: newId('barnote'),
      number: `OAB-UK-${String(list.length + 1).padStart(3, '0')}/2026`,
      title,
      body,
      authorId: me.userId,
      authorName: me.politicalName,
      ...att,
      createdAt: now,
    };
    dbState.world.barNotes = [note, ...list];
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'bar_association',
      title: `Nota Institucional da Ordem dos Advogados · ${title}`,
      body: `${note.number} — ${body}`,
      authorId: me.userId,
      authorName: 'Ordem dos Advogados do Reino Unido',
      ...att,
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/bar-exams', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && dbState.world.barPresidentId !== me.userId) {
      res.status(403).json({ error: 'Apenas o Presidente da Ordem dos Advogados ou a Coroa pode publicar um Exame da Ordem.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120);
    const description = cleanStr(req.body?.description, 400);
    const minScorePct = Math.max(1, Math.min(100, Math.round(Number(req.body?.minScorePct) || 70)));
    const deadlineAt = typeof req.body?.deadlineAt === 'number' && Number.isFinite(req.body.deadlineAt) ? req.body.deadlineAt : null;
    const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];
    if (!title || rawQuestions.length === 0) {
      res.status(400).json({ error: 'Informe título e ao menos uma questão para o Exame da Ordem.' });
      return;
    }
    const questions = rawQuestions.map((q: any) => ({
      id: cleanStr(q?.id, 40) || newId('q'),
      prompt: cleanStr(q?.prompt, 500),
      options: Array.isArray(q?.options) ? q.options.map((o: any) => cleanStr(o, 240)).filter(Boolean) : [],
      correctIndex: Math.max(0, Number(q?.correctIndex) || 0),
    }));
    const now = Date.now();
    const prev = (dbState.barExams || []).map((ex: any) =>
      ex.status === 'open' ? { ...ex, status: 'closed', closedAt: now } : ex
    );
    const newExam = {
      id: newId('bar'),
      title,
      description,
      minScorePct,
      deadlineAt,
      status: 'open',
      questions,
      attempts: [],
      createdBy: me.userId,
      createdByName: me.politicalName,
      createdAt: now,
      closedAt: null,
    };
    dbState.barExams = [newExam, ...prev];
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'bar_association',
      title: `Edital do Exame da Ordem: ${title}`,
      body: `A Presidência da Ordem dos Advogados do Reino Unido (${me.politicalName}) convocou novo exame oficial (${questions.length} questões, nota mínima ${minScorePct}%).`,
      authorId: me.userId,
      authorName: 'Ordem dos Advogados do Reino Unido',
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/bar-exams/:examId/close', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && dbState.world.barPresidentId !== me.userId) {
      res.status(403).json({ error: 'Apenas o Presidente da Ordem dos Advogados ou a Coroa pode encerrar o Exame da Ordem.' });
      return;
    }
    const exams = dbState.barExams || [];
    const exam = exams.find((ex: any) => ex.id === req.params.examId);
    if (!exam) {
      res.status(404).json({ error: 'Exame não encontrado.' });
      return;
    }
    const now = Date.now();
    exam.status = 'closed';
    exam.closedAt = now;
    const approvedNames: string[] = [];
    for (const att of exam.attempts || []) {
      if (att.passed && att.userId) {
        const cit = dbState.citizens[att.userId];
        if (cit && !cit.isRoyalty) {
          cit.approvedBar = true;
          cit.barApprovedAt = cit.barApprovedAt || att.submittedAt || now;
          cit.updatedAt = now;
        }
        if (att.politicalName && !approvedNames.includes(att.politicalName)) {
          approvedNames.push(att.politicalName);
        }
      }
    }
    if (approvedNames.length > 0) {
      dbState.gazette.unshift({
        id: newId('gaz'),
        type: 'bar_association',
        title: `Resultado Final do Exame da Ordem: ${exam.title}`,
        body: `Exame encerrado pela Ordem dos Advogados do Reino Unido. Aprovado(s) e inscrito(s) no Quadro Oficial (${approvedNames.length}): ${approvedNames.join(', ')}.`,
        authorId: me.userId,
        authorName: 'Ordem dos Advogados do Reino Unido',
        createdAt: now,
      });
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/bar-exams/submit', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const examId = cleanStr(req.body?.examId, 80);
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const exam = (dbState.barExams || []).find((ex: any) => ex.id === examId);
    if (!exam) {
      res.status(404).json({ error: 'Exame da Ordem não encontrado.' });
      return;
    }
    if (exam.status !== 'open') {
      res.status(400).json({ error: 'Este Exame da Ordem já foi encerrado.' });
      return;
    }
    if (exam.deadlineAt && Date.now() > exam.deadlineAt) {
      res.status(400).json({ error: 'O prazo deste Exame da Ordem já encerrou.' });
      return;
    }
    if ((exam.attempts || []).some((a: any) => a.userId === me.userId)) {
      res.status(400).json({ error: 'Você já enviou sua prova para este Exame da Ordem.' });
      return;
    }
    const totalQuestions = exam.questions.length;
    let correctCount = 0;
    const normalizedAnswers = exam.questions.map((q: any, qIdx: number) => {
      const choice = Number(answers[qIdx]);
      if (choice === q.correctIndex) correctCount += 1;
      return Number.isFinite(choice) ? choice : -1;
    });
    const scorePct = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
    const passed = scorePct >= exam.minScorePct;
    const now = Date.now();
    const attempt = {
      userId: me.userId,
      politicalName: me.politicalName,
      answers: normalizedAnswers,
      correctCount,
      totalQuestions,
      scorePct,
      passed,
      submittedAt: now,
    };
    exam.attempts = [attempt, ...(exam.attempts || [])];
    if (passed) {
      me.approvedBar = true;
      me.barApprovedAt = me.barApprovedAt || now;
      me.updatedAt = now;
      dbState.gazette.unshift({
        id: newId('gaz'),
        type: 'bar_association',
        title: `Aprovação na Ordem dos Advogados: ${me.politicalName}`,
        body: `Certifica-se que ${me.politicalName} foi aprovado(a) no "${exam.title}" com aproveitamento de ${scorePct}% (${correctCount}/${totalQuestions}), recebendo habilitação profissional e Carteira Oficial da Ordem dos Advogados do Reino Unido.`,
        authorId: me.userId,
        authorName: 'Ordem dos Advogados do Reino Unido',
        createdAt: now,
      });
    }
    commitAndBroadcast();
    res.json({ snapshot: buildUserSnapshot(me), passed, scorePct, correctCount, totalQuestions });
  });

  app.post('/api/bar/sign-license', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (dbState.world.barPresidentId !== me.userId) {
      res.status(403).json({ error: 'Somente o Presidente da Ordem dos Advogados pode assinar carteiras profissionais.' });
      return;
    }
    const targetUserId = cleanStr(req.body?.targetUserId, 80);
    const targetCit = dbState.citizens[targetUserId];
    if (!targetCit || targetCit.isRoyalty || !targetCit.approvedBar) {
      res.status(400).json({ error: 'Advogado(a) habilitado(a) não encontrado(a) para assinatura da carteira.' });
      return;
    }
    const now = Date.now();
    targetCit.barLicenseSignedBy = me.politicalName;
    targetCit.barLicenseSignedById = me.userId;
    targetCit.barLicenseSignedAt = now;
    targetCit.updatedAt = now;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Rede Britânia Posts (personal, government, ministry, crown, supreme_court, organs, party, journal + long text + photo + PDF/docs)
  app.post('/api/posts/cleanup', (req: Request, res: Response) => {
    const me = getAuthenticatedUser(req);
    const removed = purgeExpiredPostsServer();
    if (removed) {
      commitAndBroadcast();
      res.json(buildUserSnapshot(me));
      return;
    }
    res.json(null);
  });

  app.post('/api/posts', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    purgeExpiredPostsServer();
    const content = cleanStr(req.body?.content, POST_MAX_LENGTH_SERVER);
    const imageUrl = cleanImageDataUrl(req.body?.imageUrl, 600_000) || '';
    const att = cleanAttachmentInputServer(req.body || {});
    const rawPostAsType = cleanStr(req.body?.postAsType, 32);
    const validProfileTypes = [
      'personal',
      'government',
      'ministry',
      'crown',
      'supreme_court',
      'speaker_commons',
      'speaker_lords',
      'regional_gov',
      'central_bank',
      'cps',
      'scotland_yard',
      'electoral_commission',
      'audit_office',
      'party',
      'journal',
    ];
    const postAsType = (validProfileTypes.includes(rawPostAsType)
      ? rawPostAsType
      : req.body?.journalCompanyId
      ? 'journal'
      : 'personal') as StoredPost['postAsType'];
    const postAsId = cleanStr(req.body?.postAsId || req.body?.journalCompanyId, 64);

    let journalName = '';
    let journalCompanyId = '';
    let postAsLabel = '';
    let postAsBadge = '';
    let isOfficialInstitutionPost = false;

    if (postAsType === 'journal') {
      const jc = dbState.companies.find(
        (c) =>
          c.id === postAsId &&
          c.sector === 'media' &&
          c.authorized &&
          (c.ownerId === me.userId || (c.employees || []).some((e) => e.userId === me.userId))
      );
      if (!jc) {
        res.status(403).json({ error: 'Apenas o proprietário ou jornalista contratado desta empresa de mídia publica neste jornal.' });
        return;
      }
      journalCompanyId = jc.id;
      journalName = jc.name;
      postAsLabel = jc.name;
      postAsBadge = 'Imprensa Oficial';
    } else if (postAsType === 'government') {
      if (dbState.world.pmUserId !== me.userId) {
        res.status(403).json({ error: 'Apenas o(a) Chefe de Governo publica pelo Perfil Oficial do Governo.' });
        return;
      }
      postAsLabel = 'Governo do Reino Unido · 10 Downing Street';
      postAsBadge = 'Poder Executivo';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'ministry') {
      const minEntry = dbState.world.cabinet?.[postAsId];
      if (!minEntry || minEntry.userId !== me.userId) {
        res.status(403).json({ error: 'Você não titulariza esta Secretaria de Estado.' });
        return;
      }
      postAsLabel = getGenderedMinistryTitleServer(postAsId, me.gender);
      postAsBadge = 'Secretaria / Ministério';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'crown') {
      if (!me.isRoyalty && !me.isRoyalMember) {
        res.status(403).json({ error: 'Apenas membros da Família Real publicam pelo Perfil Oficial da Coroa.' });
        return;
      }
      postAsLabel = 'Família Real do Reino Unido';
      postAsBadge = 'Coroa Real';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'supreme_court') {
      const isJudge =
        dbState.world.supremeCourtPresidentId === me.userId ||
        (dbState.world.supremeCourt || []).some((m) => m.userId === me.userId);
      if (!isJudge) {
        res.status(403).json({ error: 'Apenas membros da Suprema Corte publicam pelo perfil oficial do Tribunal.' });
        return;
      }
      postAsLabel = 'Suprema Corte do Reino Unido';
      postAsBadge = 'Poder Judiciário';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'speaker_commons') {
      if (dbState.world.speakerCommonsUserId !== me.userId) {
        res.status(403).json({ error: 'Apenas a Presidência da Câmara dos Comuns publica por este perfil.' });
        return;
      }
      postAsLabel = 'Câmara dos Comuns · Presidência';
      postAsBadge = 'Poder Legislativo';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'speaker_lords') {
      if (dbState.world.lordSpeakerUserId !== me.userId) {
        res.status(403).json({ error: 'Apenas a Presidência da Casa dos Lordes publica por este perfil.' });
        return;
      }
      postAsLabel = 'Casa dos Lordes · Presidência';
      postAsBadge = 'Poder Legislativo';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'regional_gov') {
      const natEntry = Object.entries(dbState.world.nations || {}).find(
        ([nid, n]) => nid === postAsId && n.firstMinisterId === me.userId
      );
      if (!natEntry) {
        res.status(403).json({ error: 'Você não titulariza este Governo Regional.' });
        return;
      }
      const natNames: Record<string, string> = {
        england: 'Inglaterra',
        scotland: 'Escócia',
        wales: 'País de Gales',
        northern_ireland: 'Irlanda do Norte',
      };
      postAsLabel = `Governo Regional · ${natNames[natEntry[0]] || natEntry[0]}`;
      postAsBadge = 'Governo Regional';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'central_bank') {
      const isCb =
        dbState.world.centralBankGovernorId === me.userId ||
        (dbState.world.monetaryCommittee || []).some((m) => m.userId === me.userId);
      if (!isCb) {
        res.status(403).json({ error: 'Apenas membros do Banco Central publicam por este perfil.' });
        return;
      }
      postAsLabel = 'Banco Central do Reino Unido';
      postAsBadge = 'Comitê Monetário';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'cps') {
      if (!(dbState.world.cps || []).some((m) => m.userId === me.userId)) {
        res.status(403).json({ error: 'Apenas membros da Promotoria da Coroa publicam por este perfil.' });
        return;
      }
      postAsLabel = 'Promotoria da Coroa';
      postAsBadge = 'Ministério Público';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'scotland_yard') {
      if (!(dbState.world.scotlandYard || []).some((m) => m.userId === me.userId)) {
        res.status(403).json({ error: 'Apenas membros da Polícia Metropolitana publicam por este perfil.' });
        return;
      }
      postAsLabel = 'Polícia Metropolitana';
      postAsBadge = 'Segurança Pública';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'electoral_commission') {
      if (!(dbState.world.electoralCommission || []).some((m) => m.userId === me.userId)) {
        res.status(403).json({ error: 'Apenas membros da Comissão Eleitoral publicam por este perfil.' });
        return;
      }
      postAsLabel = 'Comissão Eleitoral do Reino Unido';
      postAsBadge = 'Autoridade Eleitoral';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'audit_office') {
      if (!(dbState.world.auditOffice || []).some((m) => m.userId === me.userId)) {
        res.status(403).json({ error: 'Apenas membros do Tribunal de Contas Nacional publicam por este perfil.' });
        return;
      }
      postAsLabel = 'Tribunal de Contas Nacional';
      postAsBadge = 'Controle & Orçamento';
      isOfficialInstitutionPost = true;
    } else if (postAsType === 'party') {
      const pRec = dbState.world.parties?.[postAsId];
      if (!postAsId || postAsId === 'IND' || me.party !== postAsId || (pRec?.presidentId && pRec.presidentId !== me.userId)) {
        res.status(403).json({ error: 'Apenas a Presidência do partido publica pelo perfil partidário oficial.' });
        return;
      }
      postAsLabel = `Partido ${postAsId}`;
      postAsBadge = 'Direção Partidária';
      isOfficialInstitutionPost = true;
    }

    if (!content && !imageUrl && !att.docUrl && !att.pdfDataUrl) {
      res.status(400).json({ error: 'Escreva uma mensagem ou anexe foto/documento.' });
      return;
    }
    const tag = journalCompanyId
      ? 'imprensa'
      : postAsType === 'crown'
      ? 'coroa'
      : ['debate', 'campanha', 'economia', 'coroa', 'imprensa'].includes(req.body?.tag)
      ? req.body.tag
      : 'debate';
    const rawJournalCategory = cleanStr(req.body?.journalCategory, 20);
    const journalCategory: StoredPost['journalCategory'] = journalCompanyId
      ? rawJournalCategory === 'opiniao' || rawJournalCategory === 'urgente'
        ? rawJournalCategory
        : 'materia'
      : undefined;
    dbState.posts.unshift({
      id: newId('post'),
      authorId: me.userId,
      authorName: me.politicalName,
      authorHandle: me.handle || makeHandle(me.politicalName),
      authorParty: me.party,
      authorTitle: me.royalTitle || me.royalHouseRole || me.roleBadge,
      authorAvatar: me.avatar,
      authorAvatarUrl: me.avatarUrl || '',
      authorVerified: Boolean(me.verified || me.isRoyalty || isOfficialInstitutionPost),
      postAsType,
      postAsId: postAsId || undefined,
      postAsLabel: postAsLabel || undefined,
      postAsBadge: postAsBadge || undefined,
      journalCompanyId: journalCompanyId || undefined,
      journalName: journalName || undefined,
      journalCategory,
      content,
      imageUrl: imageUrl || undefined,
      ...att,
      tag,
      likesCount: 0,
      likedBy: [],
      comments: [],
      createdAt: Date.now(),
    });
    if (dbState.posts.length > 150) dbState.posts.length = 150;
    const senderHandle = (me.handle || me.userId.slice(0, 8)).replace(/^@+/, '').toLowerCase();
    const mentionMatches = new Set<string>();
    const mentionRegex = /(?:^|[\s([{"',;:!?.])@([a-zA-Z0-9._-]{2,32})/g;
    let mExec: RegExpExecArray | null;
    while ((mExec = mentionRegex.exec(content)) !== null) {
      mentionMatches.add(mExec[1].toLowerCase());
    }
    if (mentionMatches.size > 0) {
      for (const cit of Object.values(dbState.citizens)) {
        if (!cit || cit.userId === me.userId) continue;
        const h = (cit.handle || cit.userId.slice(0, 8)).replace(/^@+/, '').toLowerCase();
        if (mentionMatches.has(h)) {
          pushNotification(
            cit.userId,
            'Você foi marcado(a) na Rede Britânia',
            `@${senderHandle} marcou você em uma publicação.`,
            'comms'
          );
        }
      }
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/posts/:postId/like', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const post = dbState.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ error: 'Publicação não encontrada.' });
      return;
    }
    if (!post.likedBy.includes(me.userId)) {
      post.likedBy.push(me.userId);
      post.likesCount = post.likedBy.length;
      const author = dbState.citizens[post.authorId];
      if (author && author.userId !== me.userId) author.popularity += 1;
    } else {
      post.likedBy = post.likedBy.filter((id) => id !== me.userId);
      post.likesCount = post.likedBy.length;
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/posts/:postId/comment', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const post = dbState.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ error: 'Publicação não encontrada.' });
      return;
    }
    const text = cleanStr(req.body?.text, 300);
    if (!text) {
      res.status(400).json({ error: 'Escreva um comentário antes de enviar.' });
      return;
    }
    if (!Array.isArray(post.comments)) post.comments = [];
    post.comments.push({
      id: newId('cmt'),
      authorId: me.userId,
      authorName: me.politicalName,
      authorParty: me.party,
      authorTitle: me.royalTitle || me.royalHouseRole || me.roleBadge,
      authorAvatar: me.avatar,
      authorAvatarUrl: me.avatarUrl || '',
      text,
      createdAt: Date.now(),
    });
    if (post.comments.length > 60) {
      post.comments = post.comments.slice(-60);
    }
    if (post.authorId !== me.userId) {
      pushNotification(
        post.authorId,
        'Novo comentário na Rede Britânia',
        `${me.politicalName} comentou na sua publicação.`,
        'comms'
      );
    }
    const senderHandle = (me.handle || me.userId.slice(0, 8)).replace(/^@+/, '').toLowerCase();
    const mentionMatches = new Set<string>();
    const mentionRegex = /(?:^|[\s([{"',;:!?.])@([a-zA-Z0-9._-]{2,32})/g;
    let mExec: RegExpExecArray | null;
    while ((mExec = mentionRegex.exec(text)) !== null) {
      mentionMatches.add(mExec[1].toLowerCase());
    }
    if (mentionMatches.size > 0) {
      for (const cit of Object.values(dbState.citizens)) {
        if (!cit || cit.userId === me.userId) continue;
        const h = (cit.handle || cit.userId.slice(0, 8)).replace(/^@+/, '').toLowerCase();
        if (mentionMatches.has(h)) {
          pushNotification(
            cit.userId,
            'Você foi marcado(a) em um comentário',
            `@${senderHandle} marcou você em um comentário.`,
            'comms'
          );
        }
      }
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/posts/:postId/repost', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const orig = dbState.posts.find((p) => p.id === req.params.postId);
    if (!orig) {
      res.status(404).json({ error: 'Publicação original não encontrada.' });
      return;
    }
    const comment = cleanStr(req.body?.comment, 260) || 'Compartilhado na Rede Britânia';
    dbState.posts.unshift({
      id: newId('post'),
      authorId: me.userId,
      authorName: me.politicalName,
      authorHandle: me.handle || makeHandle(me.politicalName),
      authorParty: me.party,
      authorTitle: me.royalTitle || me.royalHouseRole || me.roleBadge,
      authorAvatar: me.avatar,
      authorAvatarUrl: me.avatarUrl || '',
      authorVerified: Boolean(me.verified || me.isRoyalty),
      repostOfId: orig.id,
      repostAuthorName: orig.journalName || orig.authorName,
      repostContent: orig.content,
      content: comment,
      tag: orig.tag || 'debate',
      likesCount: 0,
      likedBy: [],
      comments: [],
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/posts/:postId/boost', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const post = dbState.posts.find((p) => p.id === req.params.postId);
    if (!post || (post.authorId !== me.userId && !me.isRoyalty)) {
      res.status(403).json({ error: 'Apenas o autor impulsiona esta publicação.' });
      return;
    }
    if (me.balanceGBP < 40) {
      res.status(400).json({ error: 'São necessários £40 para impulsionar uma publicação.' });
      return;
    }
    me.balanceGBP -= 40;
    dbState.world.treasuryBalance += 40;
    post.boostedUntil = Date.now() + 12 * 3600 * 1000;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/posts/:postId/pin', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const post = dbState.posts.find((p) => p.id === req.params.postId && p.authorId === me.userId);
    if (!post) {
      res.status(404).json({ error: 'Publicação não encontrada no seu perfil.' });
      return;
    }
    me.pinnedPostId = me.pinnedPostId === post.id ? '' : post.id;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.delete('/api/posts/:postId', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const idx = dbState.posts.findIndex((p) => p.id === req.params.postId);
    if (idx === -1) {
      res.status(404).json({ error: 'Publicação não encontrada.' });
      return;
    }
    const post = dbState.posts[idx];
    if (post.authorId !== me.userId && !me.isRoyalty) {
      res.status(403).json({ error: 'Sem permissão para excluir esta publicação.' });
      return;
    }
    dbState.posts.splice(idx, 1);
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Official Journals separated per Power
  app.post('/api/gazette', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const validTypes = [
      'royal_proclamation',
      'royal_assent',
      'act_of_parliament',
      'downing_street',
      'regional_gazette',
      'supreme_court',
      'bar_association',
      'electoral_commission',
    ];
    const type = validTypes.includes(req.body?.type) ? req.body.type : 'downing_street';
    const isCrown = Boolean(me.isRoyalty || me.isRoyalMember);
    const isPMOrMinister =
      dbState.world.pmUserId === me.userId ||
      Object.values(dbState.world.cabinet || {}).some((m) => m.userId === me.userId);
    const isParliament =
      dbState.world.speakerCommonsUserId === me.userId ||
      dbState.world.lordSpeakerUserId === me.userId ||
      isCommonsMember(me.userId) ||
      isLordsMember(me.userId);
    const isRegional = (['england', 'scotland', 'wales', 'northern_ireland'] as NationId[]).some(
      (nat) =>
        dbState.world.nations?.[nat]?.firstMinisterId === me.userId ||
        (dbState.world.devolvedSeats?.[nat] || []).some((s) => s.userId === me.userId)
    );
    const isJudge = isSupremeJudge(me.userId);
    const isBarLeader = Boolean(
      me.isRoyalty ||
        dbState.world.barPresidentId === me.userId ||
        dbState.world.barVicePresidentId === me.userId
    );
    const isComm = isElectoralCommissioner(me.userId) || Boolean(me.isRoyalty);

    if ((type === 'royal_proclamation' || type === 'royal_assent') && !isCrown) {
      res.status(403).json({ error: 'Apenas a Família Real publica na seção da Coroa da Gazeta Oficial do Reino Unido.' });
      return;
    }
    if (type === 'downing_street' && !isPMOrMinister) {
      res.status(403).json({ error: 'Apenas o Primeiro-Ministro ou Ministros publicam na seção de 10 Downing Street da Gazeta Oficial do Reino Unido.' });
      return;
    }
    if (type === 'act_of_parliament' && !isParliament) {
      res.status(403).json({ error: 'Apenas Deputados, Lordes ou Presidentes das Casas publicam na seção do Parlamento da Gazeta Oficial do Reino Unido.' });
      return;
    }
    if (type === 'regional_gazette' && !isRegional) {
      res.status(403).json({ error: 'Apenas Primeiros-Ministros Regionais ou Deputados Regionais publicam na seção Regional da Gazeta Oficial do Reino Unido.' });
      return;
    }
    if (type === 'supreme_court' && !isJudge) {
      res.status(403).json({ error: 'Apenas Juízes da Suprema Corte publicam na seção da Suprema Corte da Gazeta Oficial do Reino Unido.' });
      return;
    }
    if (type === 'bar_association' && !isBarLeader) {
      res.status(403).json({ error: 'Apenas a Diretoria da Ordem dos Advogados do Reino Unido publica nesta seção da Gazeta Oficial.' });
      return;
    }
    if (type === 'electoral_commission' && !isComm) {
      res.status(403).json({ error: 'Apenas membros da Comissão Eleitoral publicam nesta seção da Gazeta Oficial do Reino Unido.' });
      return;
    }

    const title = cleanStr(req.body?.title, 140);
    const body = cleanStr(req.body?.body, 1000);
    if (title.length < 3 || body.length < 3) {
      res.status(400).json({ error: 'Preencha título e conteúdo.' });
      return;
    }
    const att = cleanAttachmentInputServer(req.body || {});
    dbState.gazette.unshift({
      id: newId('gaz'),
      type,
      title,
      body,
      authorId: me.userId,
      authorName: type === 'bar_association' ? 'Ordem dos Advogados do Reino Unido' : me.politicalName,
      nationScope: VALID_NATIONS.has(req.body?.nationScope) ? req.body.nationScope : 'uk',
      ...att,
      createdAt: Date.now(),
    });
    if (dbState.gazette.length > 80) dbState.gazette.length = 80;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Live Chat (including Party channels party_<CODE> and DMs dm_<UID1>__<UID2>)
  app.post('/api/chats/:channelId', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const channelId = cleanStr(req.params.channelId, 160);
    const isStandard = ['westminster_geral', 'commons_plenario', 'lords_plenario', 'royal_audience'].includes(channelId);
    const isParty = channelId.startsWith('party_') && VALID_PARTIES.has(channelId.slice(6));
    const isDm = channelId.startsWith('dm_') && channelId.includes(me.userId);
    if (!isStandard && !isParty && !isDm) {
      res.status(400).json({ error: 'Canal inválido.' });
      return;
    }
    const text = cleanStr(req.body?.text, 1000);
    if (!text) {
      res.status(400).json({ error: 'Mensagem vazia.' });
      return;
    }
    dbState.chats[channelId] = dbState.chats[channelId] || [];
    dbState.chats[channelId].push({
      id: newId('msg'),
      channelId,
      authorId: me.userId,
      authorName: me.politicalName,
      authorParty: me.party,
      authorTitle: me.royalTitle || me.roleBadge,
      text,
      createdAt: Date.now(),
    });
    if (dbState.chats[channelId].length > 50) {
      dbState.chats[channelId] = dbState.chats[channelId].slice(-50);
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.delete('/api/chats/:channelId/:messageId', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const channelId = cleanStr(req.params.channelId, 160);
    const messageId = cleanStr(req.params.messageId, 128);
    const list = dbState.chats[channelId] || [];
    const target = list.find((m) => m.id === messageId);
    if (!target) {
      res.json(buildUserSnapshot(me));
      return;
    }
    const w = dbState.world;
    const wExtra = w as unknown as {
      viceSpeakerCommonsUserId?: string | null;
      viceLordSpeakerUserId?: string | null;
      parties?: Record<string, { presidentId?: string | null }>;
    };
    const isChannelLeader =
      (channelId === 'commons_plenario' &&
        (w.speakerCommonsUserId === me.userId || wExtra.viceSpeakerCommonsUserId === me.userId)) ||
      (channelId === 'lords_plenario' &&
        (w.lordSpeakerUserId === me.userId || wExtra.viceLordSpeakerUserId === me.userId)) ||
      (channelId === 'royal_audience' && w.pmUserId === me.userId) ||
      (channelId.startsWith('party_') && wExtra.parties?.[channelId.slice(6)]?.presidentId === me.userId);
    if (!me.isRoyalty && target.authorId !== me.userId && !isChannelLeader) {
      res.status(403).json({ error: 'Sem permissão para apagar esta mensagem.' });
      return;
    }
    dbState.chats[channelId] = list.filter((m) => m.id !== messageId);
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Bank of England: Transfer, Gilts, Loans
  app.post('/api/bank/transfer', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const toId = cleanStr(req.body?.toId, 64);
    const recipient = dbState.citizens[toId];
    const amount = Number(req.body?.amountGBP);
    if (!recipient || recipient.userId === me.userId || !Number.isFinite(amount) || amount <= 0 || amount > me.balanceGBP) {
      res.status(400).json({ error: 'Destinatário ou saldo em Libras (£) inválido.' });
      return;
    }
    me.balanceGBP -= amount;
    recipient.balanceGBP += amount;
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: me.userId,
      fromName: me.politicalName,
      toId: recipient.userId,
      toName: recipient.politicalName,
      amountGBP: amount,
      category: 'transfer',
      description: cleanStr(req.body?.description, 160) || 'Transferência Banco da Inglaterra',
      claimed: true,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/bank/gilts', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const delta = Number(req.body?.deltaSavings);
    if (!Number.isFinite(delta) || delta === 0) {
      res.status(400).json({ error: 'Valor inválido.' });
      return;
    }
    const nextBalance = me.balanceGBP - delta;
    const nextSavings = me.savingsGBP + delta;
    if (nextBalance < 0 || nextSavings < 0) {
      res.status(400).json({ error: 'Saldo insuficiente para operação em Títulos Públicos.' });
      return;
    }
    me.balanceGBP = nextBalance;
    me.savingsGBP = nextSavings;
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/bank/loan', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const action = req.body?.action;
    const amount = Number(req.body?.amountGBP);
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Valor inválido.' });
      return;
    }
    if (action === 'borrow') {
      if (me.loanGBP + amount > 10000) {
        res.status(400).json({ error: 'Limite máximo de crédito ativo é £10.000.' });
        return;
      }
      me.loanGBP += amount;
      me.balanceGBP += amount;
    } else if (action === 'repay') {
      const pay = Math.min(amount, me.loanGBP);
      if (pay <= 0 || me.balanceGBP < pay) {
        res.status(400).json({ error: 'Saldo insuficiente ou nenhuma dívida ativa.' });
        return;
      }
      me.balanceGBP -= pay;
      me.loanGBP -= pay;
      me.creditScore = Math.min(999, me.creditScore + 10);
    } else {
      res.status(400).json({ error: 'Ação inválida.' });
      return;
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/bank/configure', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const bankId = cleanStr(req.body?.bankId, 80);
    const params = req.body?.params || {};
    const bank = (dbState.companies || []).find((c) => c.id === bankId);
    if (!bank) {
      res.status(404).json({ error: 'Banco ou instituição financeira não encontrada.' });
      return;
    }
    const isOwner = bank.ownerId === me.userId;
    const isPres = bank.presidentId === me.userId;
    if (!isOwner && !isPres && !me.isRoyalty) {
      res.status(403).json({ error: 'Apenas o proprietário ou administrador pode configurar as taxas.' });
      return;
    }
    const baseRate = Number(dbState.world.bankRate ?? 4.75);
    const maxSavingsRate = Math.round((baseRate + 2) * 100) / 100;
    const nextLoan =
      typeof params.loanInterestRatePct === 'number' && Number.isFinite(params.loanInterestRatePct)
        ? Math.max(0, Math.round(params.loanInterestRatePct * 100) / 100)
        : (bank.loanInterestRatePct ?? 8.5);
    let nextSavings = bank.savingsInterestRatePct ?? 4.0;
    if (typeof params.savingsInterestRatePct === 'number' && Number.isFinite(params.savingsInterestRatePct)) {
      const roundedSavings = Math.max(0, Math.round(params.savingsInterestRatePct * 100) / 100);
      if (bank.sector === 'bank' && roundedSavings > maxSavingsRate) {
        res.status(400).json({
          error: `A taxa de rendimento da poupança não pode exceder ${maxSavingsRate.toFixed(2)}% (Taxa Básica do Banco Central ${baseRate.toFixed(2)}% + 2%).`,
        });
        return;
      }
      nextSavings = roundedSavings;
    }
    const nextTransferFee =
      typeof params.transferFeeGBP === 'number' && Number.isFinite(params.transferFeeGBP)
        ? Math.max(0, Math.round(params.transferFeeGBP * 100) / 100)
        : (bank.transferFeeGBP ?? 5);
    bank.loanInterestRatePct = nextLoan;
    bank.savingsInterestRatePct = nextSavings;
    bank.transferFeeGBP = nextTransferFee;
    if (typeof params.openingFeeGBP === 'number' && Number.isFinite(params.openingFeeGBP)) {
      bank.openingFeeGBP = Math.max(0, Math.min(500, Math.round(params.openingFeeGBP)));
    }
    bank.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Companies House & Companies
  app.post('/api/incorporation/request', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const validSectors: CompanySector[] = ['real_estate', 'bank', 'law_firm', 'polling', 'media', 'education', 'finance', 'brokerage', 'tech'];
    const sector: CompanySector = validSectors.includes(req.body?.sector) ? req.body.sector : 'real_estate';
    if (sector === 'law_firm' && !me.isRoyalty && !isActiveBarLawyerServer(me)) {
      res.status(403).json({ error: 'Apenas profissionais com Carteira da Ordem ativa podem solicitar CRN para Escritório de Advocacia.' });
      return;
    }
    const fee = 150;
    if (me.balanceGBP < fee) {
      res.status(400).json({ error: `Saldo insuficiente para emitir Certificado de Incorporação (£${fee}).` });
      return;
    }
    me.balanceGBP -= fee;
    dbState.world.treasuryBalance += fee;
    const crn = `CRN-${Math.floor(100000 + Math.random() * 900000)}`;
    const cert = {
      id: newId('cert'),
      crn,
      userId: me.userId,
      userName: me.politicalName,
      sector,
      status: 'pending' as const,
      createdAt: Date.now(),
    };
    dbState.incorporationCertificates = dbState.incorporationCertificates || [];
    dbState.incorporationCertificates.unshift(cert);
    const reviewerId = dbState.world.cabinet?.trade?.userId || dbState.adminUserId;
    if (reviewerId && reviewerId !== me.userId) {
      pushNotification(
        reviewerId,
        'Novo Pedido na Companies House',
        `${me.politicalName} solicitou Certificado de Incorporação (${crn}).`,
        'more'
      );
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/incorporation/:certId/authorize', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const tradeUserId = dbState.world.cabinet?.trade?.userId;
    const isTradeMinister = tradeUserId === me.userId;
    const canAdminFallback = !tradeUserId && me.isRoyalty;
    if (!isTradeMinister && !canAdminFallback) {
      res.status(403).json({
        error: tradeUserId
          ? 'Apenas o(a) Secretário(a) de Negócios, Comércio & Habitação pode aprovar Certificados de Incorporação.'
          : 'Apenas o Administrador (enquanto o cargo ministerial estiver vago) pode aprovar Certificados de Incorporação.',
      });
      return;
    }
    dbState.incorporationCertificates = dbState.incorporationCertificates || [];
    const cert = dbState.incorporationCertificates.find((c) => c.id === req.params.certId);
    if (!cert) {
      res.status(404).json({ error: 'Certificado não encontrado.' });
      return;
    }
    const decision = req.body?.decision === 'reject' ? 'reject' : 'approve';
    cert.status = decision === 'approve' ? 'approved' : 'rejected';
    cert.approvedBy = me.politicalName;
    cert.approvedAt = Date.now();
    if (decision === 'reject') {
      const targetUser = dbState.citizens[cert.userId];
      if (targetUser) targetUser.balanceGBP += 150;
      pushNotification(
        cert.userId,
        'Certificado Companies House Recusado',
        `Seu pedido (${cert.crn}) foi recusado por ${me.politicalName}. A taxa de £150 foi estornada.`,
        'more'
      );
    } else {
      pushNotification(
        cert.userId,
        'Certificado Companies House Aprovado',
        `Seu Certificado de Incorporação (${cert.crn}) foi emitido! Acesse Empresas para fundar sua companhia.`,
        'more'
      );
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Companies, State-Owned Enterprises, Banks & London Stock Exchange
  app.post('/api/companies', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const name = cleanStr(req.body?.name, 80);
    if (name.length < 2) {
      res.status(400).json({ error: 'Informe o nome da empresa.' });
      return;
    }
    const certificateId = cleanStr(req.body?.certificateId, 64);
    dbState.incorporationCertificates = dbState.incorporationCertificates || [];
    const cert = dbState.incorporationCertificates.find(
      (c) => c.id === certificateId && c.userId === me.userId && c.status === 'approved'
    );
    if (!cert) {
      res.status(400).json({ error: 'Certificado de Incorporação (Companies House) aprovado não encontrado ou inválido.' });
      return;
    }
    const sector: CompanySector = cert.sector;
    if (sector === 'law_firm' && !isActiveBarLawyerServer(me)) {
      res.status(403).json({ error: 'Apenas advogados com Carteira da Ordem ativa podem abrir Escritório de Advocacia.' });
      return;
    }
    const fee = dbState.world.companyFoundationFeeGBP ?? 500;
    if (me.balanceGBP < fee) {
      res.status(400).json({ error: `Saldo mínimo de £${fee} necessário para taxa de fundação.` });
      return;
    }
    me.balanceGBP -= fee;
    dbState.world.treasuryBalance += fee;
    const now = Date.now();
    const isStateOwned = Boolean(me.isRoyalty || dbState.world.pmUserId === me.userId);
    const compId = newId('comp');
    cert.status = 'used';
    cert.companyId = compId;
    cert.companyName = name;
    dbState.companies.unshift({
      id: compId,
      companyNumber: cert.crn,
      name,
      sector,
      ownerId: me.userId,
      ownerName: me.politicalName,
      isStateOwned,
      presidentId: null,
      presidentName: null,
      authorized: true,
      rejected: false,
      cashGBP: fee,
      capitalGBP: fee,
      ipoActive: false,
      totalShares: 1000,
      availableShares: 0,
      sharePriceGBP: 10,
      shareholders: { [me.userId]: 1000 },
      costBasis: { [me.userId]: 10 },
      priceHistory: [{ day: dbState.world.day, price: 10, ts: now }],
      commissionPct: sector === 'bank' || sector === 'brokerage' ? 1.5 : undefined,
      openingFeeGBP: sector === 'bank' || sector === 'brokerage' ? 50 : undefined,
      ...(sector === 'education'
        ? {
            universityEnrollmentFeeGBP: 50,
            defaultCourseFeeGBP: 150,
            enrolledStudentIds: [],
            regulationMinuta: `Regulamento Acadêmico da ${name}: matrícula sujeita às taxas da Reitoria e avaliação pelos professores nomeados.`,
          }
        : {}),
      clients: [],
      employees: [],
      courses: [],
      serviceLogs: [],
      forSalePriceGBP: null,
      nation: me.nation,
      createdAt: now,
      updatedAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/authorize', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && dbState.world.pmUserId !== me.userId) {
      res.status(403).json({ error: 'Apenas o Primeiro-Ministro ou a Família Real autorizam novas empresas.' });
      return;
    }
    const comp = dbState.companies.find((c) => c.id === req.params.compId);
    if (!comp) {
      res.status(404).json({ error: 'Empresa não encontrada.' });
      return;
    }
    const decision = req.body?.decision === 'reject' ? 'reject' : 'approve';
    if (decision === 'approve') {
      comp.authorized = true;
      comp.rejected = false;
      pushNotification(comp.ownerId, 'Empresa Autorizada', `${comp.name} foi autorizada a operar no Reino Unido.`, 'more');
    } else {
      comp.authorized = false;
      comp.rejected = true;
      const founder = dbState.citizens[comp.ownerId];
      const refund = dbState.world.companyFoundationFeeGBP ?? 500;
      if (founder && dbState.world.treasuryBalance >= refund) {
        dbState.world.treasuryBalance -= refund;
        founder.balanceGBP += refund;
      }
      pushNotification(comp.ownerId, 'Registro Negado (Taxa Devolvida)', `${comp.name} não foi autorizada e a taxa foi estornada.`, 'more');
    }
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/ipo', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId);
    if (!comp || !comp.authorized || comp.ownerId !== me.userId) {
      res.status(403).json({ error: 'Apenas o fundador de empresa autorizada abre capital na Bolsa de Londres.' });
      return;
    }
    if (comp.ipoActive) {
      res.status(400).json({ error: 'Esta empresa já está listada na Bolsa de Londres.' });
      return;
    }
    const tickerRaw = cleanStr(req.body?.ticker, 5).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (tickerRaw.length < 3) {
      res.status(400).json({ error: 'Informe um código de bolsa de 3 a 5 letras (ex: BRIT).' });
      return;
    }
    if (dbState.companies.some((c) => c.id !== comp.id && c.ticker === tickerRaw)) {
      res.status(400).json({ error: `Código ${tickerRaw} já está em uso na Bolsa de Londres.` });
      return;
    }
    const totalShares = Math.min(10000, Math.max(100, Math.floor(Number(req.body?.totalShares) || 1000)));
    const initialPriceGBP = Math.min(500, Math.max(5, Math.round(Number(req.body?.initialPriceGBP) || 15)));
    const sharesForSale = Math.min(totalShares - 10, Math.max(50, Math.floor(Number(req.body?.sharesForSale) || 300)));
    const now = Date.now();
    comp.ticker = tickerRaw;
    comp.ipoActive = true;
    comp.totalShares = totalShares;
    comp.availableShares = sharesForSale;
    comp.sharePriceGBP = initialPriceGBP;
    comp.shareholders = { [me.userId]: totalShares - sharesForSale };
    comp.costBasis = { [me.userId]: initialPriceGBP };
    comp.priceHistory = [{ day: dbState.world.day, price: initialPriceGBP, ts: now }];
    comp.updatedAt = now;

    dbState.world.marketFacts = dbState.world.marketFacts || [];
    dbState.world.marketFacts.unshift({
      id: newId('mf'),
      compId: comp.id,
      ticker: tickerRaw,
      text: `${comp.name} estreou na Bolsa de Valores de Londres`,
      changePct: 0,
      createdAt: now,
    });
    if (dbState.world.marketFacts.length > 30) dbState.world.marketFacts.length = 30;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/shares-offer', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId);
    if (!comp || !comp.ipoActive || (comp.ownerId !== me.userId && !me.isRoyalty)) {
      res.status(403).json({ error: 'Sem permissão para alterar ações à venda.' });
      return;
    }
    const heldByOthers = Object.entries(comp.shareholders || {}).reduce(
      (sum, [uid, qty]) => (uid === comp.ownerId ? sum : sum + qty),
      0
    );
    const maxAvail = Math.max(0, (comp.totalShares || 1000) - heldByOthers - 50);
    const nextAvail = Math.min(maxAvail, Math.max(0, Math.floor(Number(req.body?.availableShares) || 0)));
    comp.availableShares = nextAvail;
    comp.shareholders[comp.ownerId] = (comp.totalShares || 1000) - heldByOthers - nextAvail;
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/cash', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.ownerId === me.userId);
    const amount = Math.round(Number(req.body?.amountGBP) || 0);
    if (!comp || amount <= 0 || me.balanceGBP < amount) {
      res.status(400).json({ error: 'Valor ou empresa inválida para aporte no caixa.' });
      return;
    }
    me.balanceGBP -= amount;
    comp.cashGBP = (comp.cashGBP || 0) + amount;
    comp.capitalGBP += amount;
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/dividends', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.ownerId === me.userId);
    const amount = Math.round(Number(req.body?.amountGBP) || 0);
    if (!comp || amount <= 0 || (comp.cashGBP || 0) < amount) {
      res.status(400).json({ error: 'Caixa da empresa insuficiente para distribuir lucros.' });
      return;
    }
    const holders = Object.entries(comp.shareholders || {}).filter(([, q]) => q > 0);
    const totalHeld = holders.reduce((s, [, q]) => s + q, 0);
    if (totalHeld <= 0) {
      res.status(400).json({ error: 'Nenhum acionista para receber dividendos.' });
      return;
    }
    comp.cashGBP = (comp.cashGBP || 0) - amount;
    for (const [uid, qty] of holders) {
      const cit = dbState.citizens[uid];
      if (cit) {
        const sharePay = Math.round((amount * qty) / totalHeld);
        cit.balanceGBP += sharePay;
        dbState.transactions.unshift({
          id: newId('tx'),
          fromId: comp.id,
          fromName: comp.name,
          toId: uid,
          toName: cit.politicalName,
          amountGBP: sharePay,
          category: 'dividend',
          description: `Dividendos de ${comp.ticker || comp.name}`,
          claimed: true,
          createdAt: Date.now(),
        });
      }
    }
    comp.lastDividendDay = dbState.world.day;
    if (comp.ipoActive) {
      comp.sharePriceGBP = Math.max(5, Math.round(comp.sharePriceGBP * 1.03 * 100) / 100);
      comp.priceHistory = [...(comp.priceHistory || []), { day: dbState.world.day, price: comp.sharePriceGBP, ts: Date.now() }].slice(-40);
      dbState.world.marketFacts = dbState.world.marketFacts || [];
      dbState.world.marketFacts.unshift({
        id: newId('mf'),
        compId: comp.id,
        ticker: comp.ticker || 'LSE',
        text: `${comp.name} distribuiu £${amount} em dividendos`,
        changePct: 3,
        createdAt: Date.now(),
      });
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/employees', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.ownerId === me.userId);
    if (!comp) {
      res.status(403).json({ error: 'Apenas o dono gerencia funcionários.' });
      return;
    }
    comp.employees = comp.employees || [];
    const action = req.body?.action;
    if (action === 'hire') {
      const target = dbState.citizens[cleanStr(req.body?.userId, 64)];
      if (!target || target.isRoyalty) {
        res.status(400).json({ error: 'Cidadão inválido.' });
        return;
      }
      if (comp.sector === 'law_firm' && !isActiveBarLawyerServer(target)) {
        res.status(403).json({ error: 'Escritórios de Advocacia só podem contratar advogados com Carteira da Ordem ativa.' });
        return;
      }
      const role = cleanStr(req.body?.role, 50) || 'Analista';
      const salaryGBP = Math.min(2000, Math.max(20, Math.round(Number(req.body?.salaryGBP) || 100)));
      const idx = comp.employees.findIndex((e) => e.userId === target.userId);
      if (idx >= 0) comp.employees[idx] = { userId: target.userId, nome: target.politicalName, role, salaryGBP };
      else comp.employees.push({ userId: target.userId, nome: target.politicalName, role, salaryGBP });
    } else if (action === 'fire') {
      const targetUid = cleanStr(req.body?.userId, 64);
      comp.employees = comp.employees.filter((e) => e.userId !== targetUid);
    } else if (action === 'payroll') {
      const total = comp.employees.reduce((s, e) => s + e.salaryGBP, 0);
      if (total <= 0 || (comp.cashGBP || 0) < total) {
        res.status(400).json({ error: `Caixa insuficiente para pagar a folha (£${total}).` });
        return;
      }
      comp.cashGBP = (comp.cashGBP || 0) - total;
      for (const emp of comp.employees) {
        const cit = dbState.citizens[emp.userId];
        if (cit) {
          cit.balanceGBP += emp.salaryGBP;
          dbState.transactions.unshift({
            id: newId('tx'),
            fromId: comp.id,
            fromName: comp.name,
            toId: emp.userId,
            toName: cit.politicalName,
            amountGBP: emp.salaryGBP,
            category: 'salary',
            description: `Salário (${emp.role}) — ${comp.name}`,
            claimed: true,
            createdAt: Date.now(),
          });
        }
      }
    }
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/sale', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId);
    if (!comp) {
      res.status(404).json({ error: 'Empresa não encontrada.' });
      return;
    }
    const action = req.body?.action;
    if (action === 'list') {
      if (comp.ownerId !== me.userId) {
        res.status(403).json({ error: 'Apenas o dono anuncia a venda.' });
        return;
      }
      const priceGBP = Math.max(100, Math.round(Number(req.body?.priceGBP) || 1000));
      comp.forSalePriceGBP = priceGBP;
    } else if (action === 'unlist') {
      if (comp.ownerId !== me.userId) return;
      comp.forSalePriceGBP = null;
    } else if (action === 'buy') {
      if (!comp.forSalePriceGBP || comp.ownerId === me.userId) {
        res.status(400).json({ error: 'Empresa indisponível para compra.' });
        return;
      }
      if (me.balanceGBP < comp.forSalePriceGBP) {
        res.status(400).json({ error: 'Saldo insuficiente para comprar a empresa.' });
        return;
      }
      const seller = dbState.citizens[comp.ownerId];
      me.balanceGBP -= comp.forSalePriceGBP;
      if (seller) seller.balanceGBP += comp.forSalePriceGBP;
      const oldOwnerShares = comp.shareholders[comp.ownerId] || 0;
      delete comp.shareholders[comp.ownerId];
      comp.shareholders[me.userId] = (comp.shareholders[me.userId] || 0) + oldOwnerShares;
      comp.ownerId = me.userId;
      comp.ownerName = me.politicalName;
      comp.forSalePriceGBP = null;
    }
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Public & Private Universities Management, Courses, Grading & Diplomas
  app.post('/api/universities/:compId/settings', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.sector === 'education');
    if (!comp) {
      res.status(404).json({ error: 'Universidade não encontrada.' });
      return;
    }
    if (!isUnivExecServer(comp, me)) {
      res.status(403).json({ error: 'Apenas o Dono, Reitor (Vice-Chanceler) ou Educação edita taxas e regulamento.' });
      return;
    }
    if (req.body?.universityEnrollmentFeeGBP !== undefined) {
      comp.universityEnrollmentFeeGBP = Math.min(5000, Math.max(0, Math.round(Number(req.body.universityEnrollmentFeeGBP) || 0)));
    }
    if (req.body?.defaultCourseFeeGBP !== undefined) {
      comp.defaultCourseFeeGBP = Math.min(5000, Math.max(0, Math.round(Number(req.body.defaultCourseFeeGBP) || 0)));
    }
    if (typeof req.body?.regulationMinuta === 'string') {
      comp.regulationMinuta = req.body.regulationMinuta.trim().slice(0, 2000);
      comp.regulationUpdatedAt = Date.now();
      comp.regulationUpdatedBy = me.politicalName;
    }
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/universities/:compId/staff', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.sector === 'education');
    if (!comp) {
      res.status(404).json({ error: 'Universidade não encontrada.' });
      return;
    }
    const role = req.body?.role === 'reitor' ? 'reitor' : req.body?.role === 'remover' ? 'remover' : 'professor';
    const targetUid = cleanStr(req.body?.userId, 64);

    if (role === 'reitor') {
      const canAppointRector =
        comp.isPublicUniversity || comp.isStateOwned
          ? dbState.world.cabinet?.education?.userId === me.userId || dbState.world.pmUserId === me.userId || me.isRoyalty
          : comp.ownerId === me.userId;
      if (!canAppointRector) {
        res.status(403).json({ error: 'Sem permissão para nomear Reitor(a) / Vice-Chanceler.' });
        return;
      }
      const target = dbState.citizens[targetUid];
      if (!target || target.isRoyalty) {
        res.status(400).json({ error: 'Cidadão inválido.' });
        return;
      }
      comp.presidentId = target.userId;
      comp.presidentName = target.politicalName;
      comp.updatedAt = Date.now();
      pushNotification(target.userId, 'Nomeação como Reitor(a)', `${me.politicalName} nomeou você Reitor(a) de ${comp.name}.`, 'more');
      commitAndBroadcast();
      res.json(buildUserSnapshot(me));
      return;
    }

    if (!isUnivExecServer(comp, me)) {
      res.status(403).json({ error: 'Apenas Dono ou Reitor nomeia ou remove professores.' });
      return;
    }
    comp.employees = comp.employees || [];
    if (role === 'remover') {
      comp.employees = comp.employees.filter((e) => e.userId !== targetUid);
    } else {
      const target = dbState.citizens[targetUid];
      if (!target || target.isRoyalty) {
        res.status(400).json({ error: 'Cidadão inválido.' });
        return;
      }
      const salaryGBP = Math.min(2000, Math.max(0, Math.round(Number(req.body?.salaryGBP) || 0)));
      const idx = comp.employees.findIndex((e) => e.userId === target.userId);
      const entry = { userId: target.userId, nome: target.politicalName, role: 'Professor(a)', salaryGBP };
      if (idx >= 0) comp.employees[idx] = entry;
      else comp.employees.push(entry);
      pushNotification(target.userId, 'Nomeação como Professor(a)', `Você foi nomeado(a) Professor(a) em ${comp.name}.`, 'more');
    }
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/courses', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.sector === 'education' && c.authorized);
    if (!comp) {
      res.status(404).json({ error: 'Universidade não encontrada ou pendente.' });
      return;
    }
    const isStaff = isUnivProfOrExecServer(comp, me);
    if (!isStaff) {
      res.status(403).json({ error: 'Apenas o Dono, Reitor ou professor nomeado cria cursos nesta universidade.' });
      return;
    }
    const title = cleanStr(req.body?.title, 100);
    const validAreas = ['direito', 'economia', 'ciencias_politicas', 'administracao', 'financas', 'comunicacao', 'geral'];
    const area = validAreas.includes(req.body?.area) ? req.body.area : 'geral';
    const durationHours = Math.min(720, Math.max(1, Math.round(Number(req.body?.durationHours) || 24)));
    const durationLabel = cleanStr(req.body?.durationLabel, 48) || `${durationHours} horas`;
    const enrollmentFeeGBP = Math.min(5000, Math.max(0, Math.round(Number(req.body?.enrollmentFeeGBP ?? 0))));
    const tuitionFeeGBP = Math.min(5000, Math.max(0, Math.round(Number(req.body?.tuitionFeeGBP ?? req.body?.costGBP ?? comp.defaultCourseFeeGBP ?? 150))));
    const costGBP = tuitionFeeGBP;
    const bonusPopularity = Math.min(40, Math.max(5, Math.round(Number(req.body?.bonusPopularity) || 20)));
    const endsAt = Number(req.body?.endsAt) > Date.now() ? Number(req.body?.endsAt) : Date.now() + durationHours * 3600 * 1000;
    if (title.length < 3) {
      res.status(400).json({ error: 'Informe o nome do curso.' });
      return;
    }
    comp.courses = comp.courses || [];
    comp.courses.unshift({
      id: newId('crs'),
      title,
      area,
      durationHours,
      durationLabel,
      enrollmentFeeGBP,
      tuitionFeeGBP,
      costGBP,
      bonusPopularity,
      createdById: me.userId,
      createdByName: me.politicalName,
      enrolledUserIds: [],
      studentGrades: {},
      endsAt,
      finalized: false,
      createdAt: Date.now(),
    });
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/enroll', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.sector === 'education' && c.authorized);
    if (!comp) {
      res.status(404).json({ error: 'Universidade não encontrada.' });
      return;
    }
    const course = (comp.courses || []).find((cr) => cr.id === cleanStr(req.body?.courseId, 64));
    if (!course) {
      res.status(404).json({ error: 'Curso não encontrado.' });
      return;
    }
    if (course.finalized) {
      res.status(400).json({ error: 'Turma já encerrada pela universidade.' });
      return;
    }
    if (course.enrolledUserIds.includes(me.userId)) {
      res.status(400).json({ error: 'Você já está matriculado(a) neste curso.' });
      return;
    }
    if (me.coursesCompleted.includes(course.id)) {
      res.status(400).json({ error: 'Curso já concluído.' });
      return;
    }
    comp.enrolledStudentIds = comp.enrolledStudentIds || [];
    const alreadyAdmitted =
      comp.enrolledStudentIds.includes(me.userId) ||
      (me.universityDiplomas || []).some((d) => d.universityId === comp.id);
    const entryFee = alreadyAdmitted ? 0 : Math.max(0, comp.universityEnrollmentFeeGBP ?? 0);
    const courseFee = Math.max(0, course.tuitionFeeGBP ?? course.costGBP ?? comp.defaultCourseFeeGBP ?? 150);
    const extraFee = Math.max(0, course.enrollmentFeeGBP || 0);
    const totalFee = entryFee + courseFee + extraFee;
    if (me.balanceGBP < totalFee) {
      res.status(400).json({ error: `Saldo insuficiente (£${totalFee} necessários).` });
      return;
    }
    me.balanceGBP -= totalFee;
    if (!alreadyAdmitted) comp.enrolledStudentIds.push(me.userId);
    course.enrolledUserIds.push(me.userId);
    course.studentGrades = course.studentGrades || {};
    course.studentGrades[me.userId] = 'cursando';
    comp.cashGBP = (comp.cashGBP || 0) + totalFee;
    comp.capitalGBP += totalFee;
    comp.serviceLogs = comp.serviceLogs || [];
    comp.serviceLogs.unshift({
      id: newId('svc'),
      actorId: me.userId,
      actorName: me.politicalName,
      title: entryFee > 0 ? `Matrícula Univ. (£${entryFee}) + Curso: ${course.title}` : `Taxa de Curso: ${course.title}`,
      amountGBP: totalFee,
      createdAt: Date.now(),
    });
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: me.userId,
      fromName: me.politicalName,
      toId: comp.id,
      toName: comp.name,
      amountGBP: totalFee,
      category: 'company',
      description: entryFee > 0 ? `Matrícula e Curso — ${course.title}` : `Taxa de Curso — ${course.title}`,
      claimed: true,
      createdAt: Date.now(),
    });
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/courses/:courseId/grade', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.sector === 'education');
    if (!comp) {
      res.status(404).json({ error: 'Universidade não encontrada.' });
      return;
    }
    if (!isUnivProfOrExecServer(comp, me)) {
      res.status(403).json({ error: 'Apenas Dono, Reitor ou professor nomeado avalia alunos.' });
      return;
    }
    const course = (comp.courses || []).find((cr) => cr.id === req.params.courseId);
    if (!course) {
      res.status(404).json({ error: 'Curso não encontrado.' });
      return;
    }
    const studentUserId = cleanStr(req.body?.studentUserId, 64);
    const grade = req.body?.grade === 'aprovado' ? 'aprovado' : 'reprovado';
    course.studentGrades = course.studentGrades || {};
    course.studentGrades[studentUserId] = grade;
    if (grade === 'aprovado') {
      const cit = dbState.citizens[studentUserId];
      if (cit && !(cit.universityDiplomas || []).some((d) => d.courseId === course.id)) {
        if (!cit.coursesCompleted.includes(course.id)) cit.coursesCompleted.push(course.id);
        cit.universityDegree = `${course.title} (${comp.name})`;
        cit.popularity += course.bonusPopularity || 15;
        cit.universityDiplomas = [
          {
            id: newId('dip'),
            universityId: comp.id,
            universityName: comp.name,
            courseId: course.id,
            courseTitle: course.title,
            area: course.area || 'geral',
            durationLabel: course.durationLabel,
            issuedByName: me.politicalName,
            verificationCode: `DIP-${course.id.slice(-4).toUpperCase()}-${cit.userId.slice(-4).toUpperCase()}`,
            graduatedAt: Date.now(),
          },
          ...(cit.universityDiplomas || []),
        ];
        pushNotification(studentUserId, 'Diploma Universitário Emitido!', `Você foi aprovado(a) em ${course.title} (${comp.name}).`, 'more');
      }
    }
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/courses/:courseId/finalize', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.sector === 'education');
    if (!comp) {
      res.status(404).json({ error: 'Universidade não encontrada.' });
      return;
    }
    if (!isUnivProfOrExecServer(comp, me)) {
      res.status(403).json({ error: 'Apenas Dono, Reitor ou professor finaliza a turma.' });
      return;
    }
    const course = (comp.courses || []).find((cr) => cr.id === req.params.courseId);
    if (!course || course.finalized) {
      res.status(400).json({ error: 'Curso não encontrado ou já finalizado.' });
      return;
    }
    const passedIds: string[] = [];
    for (const uid of course.enrolledUserIds) {
      if (course.studentGrades?.[uid] === 'aprovado') {
        passedIds.push(uid);
        const cit = dbState.citizens[uid];
        if (cit && !(cit.universityDiplomas || []).some((d) => d.courseId === course.id)) {
          if (!cit.coursesCompleted.includes(course.id)) cit.coursesCompleted.push(course.id);
          cit.universityDegree = `${course.title} (${comp.name})`;
          cit.popularity += course.bonusPopularity || 15;
          cit.universityDiplomas = [
            {
              id: newId('dip'),
              universityId: comp.id,
              universityName: comp.name,
              courseId: course.id,
              courseTitle: course.title,
              area: course.area || 'geral',
              durationLabel: course.durationLabel,
              issuedByName: me.politicalName,
              verificationCode: `DIP-${course.id.slice(-4).toUpperCase()}-${cit.userId.slice(-4).toUpperCase()}`,
              graduatedAt: Date.now(),
            },
            ...(cit.universityDiplomas || []),
          ];
        }
      }
    }
    course.finalized = true;
    course.enrolledUserIds = passedIds;
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/action', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId && c.authorized);
    if (!comp) {
      res.status(404).json({ error: 'Empresa não encontrada ou não autorizada.' });
      return;
    }
    const isStaff = comp.ownerId === me.userId || (comp.employees || []).some((e) => e.userId === me.userId);
    if (!isStaff) {
      res.status(403).json({ error: 'Apenas o proprietário ou funcionários contratados executam serviços desta empresa.' });
      return;
    }
    const title = cleanStr(req.body?.title, 120) || 'Serviço Corporativo';
    const feeGBP = Math.min(2000, Math.max(0, Math.round(Number(req.body?.amountGBP) || 0)));
    comp.serviceLogs = comp.serviceLogs || [];
    if (feeGBP > 0) {
      comp.cashGBP = (comp.cashGBP || 0) + feeGBP;
      comp.capitalGBP += feeGBP;
    }
    comp.serviceLogs.unshift({
      id: newId('svc'),
      actorId: me.userId,
      actorName: me.politicalName,
      title,
      amountGBP: feeGBP,
      createdAt: Date.now(),
    });
    if (comp.serviceLogs.length > 30) comp.serviceLogs.length = 30;
    comp.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  const getServerBankAccounts = (c: StoredCitizen) => {
    const arr = Array.isArray(c.bankAccounts) ? c.bankAccounts.filter((a) => a && a.bankId && a.accountNumber) : [];
    if (arr.length > 0) {
      const hasP = arr.some((a) => a.isPrimary);
      return arr.map((a, idx) => ({ ...a, isPrimary: hasP ? Boolean(a.isPrimary) : idx === 0 }));
    }
    if (c.bankId && c.bankAccountNumber) {
      return [{ id: c.bankId, bankId: c.bankId, bankName: c.bankName || 'Banco Parceiro', accountNumber: c.bankAccountNumber, isPrimary: true, openedAt: c.createdAt }];
    }
    return [];
  };

  const handleOpenBankAccount = (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const bank = dbState.companies.find(
      (c) => c.id === req.params.compId && (c.sector === 'bank' || c.sector === 'brokerage') && c.authorized
    );
    if (!bank) {
      res.status(404).json({ error: 'Banco ou instituição financeira não encontrada.' });
      return;
    }
    if (bank.id === NSI_COMPANY_ID_SERVER || bank.isPublicSavingsInstitution) {
      res.status(400).json({
        error: 'A Poupança e Investimentos Nacionais (NS&I) não oferece Conta Corrente nem Cartão de Débito.',
      });
      return;
    }
    const existingAccounts = getServerBankAccounts(me).filter((a) => {
      const bk = dbState.companies.find((c) => c.id === a.bankId);
      return !bk || (bk.sector === 'bank' && bk.id !== NSI_COMPANY_ID_SERVER && !bk.isPublicSavingsInstitution);
    });
    if (existingAccounts.some((a) => a.bankId === bank.id)) {
      res.status(400).json({ error: 'Você já possui uma conta aberta neste banco.' });
      return;
    }
    const isFirstCommercialBonus = existingAccounts.length === 0 && !me.commercialBonusClaimed;
    const INITIAL_COMMERCIAL_BONUS_GBP = 2500;
    const fee = isFirstCommercialBonus ? 0 : (bank.openingFeeGBP || 0);
    if (me.balanceGBP < fee) {
      res.status(400).json({ error: `Saldo insuficiente para taxa de abertura (£${fee}).` });
      return;
    }
    const accNum = `RU-BCO-${bank.companyNumber.replace(/\D/g, '').slice(-3) || '100'}-${Math.floor(1000 + Math.random() * 8999)}`;
    const now = Date.now();
    const newAcc = {
      id: bank.id,
      bankId: bank.id,
      bankName: bank.name,
      accountNumber: accNum,
      isPrimary: existingAccounts.length === 0 || !existingAccounts.some((a) => a.isPrimary),
      openedAt: now,
    };
    const nextAccounts = [...existingAccounts, newAcc];
    const primaryAcc = nextAccounts.find((a) => a.isPrimary) || newAcc;
    me.balanceGBP = me.balanceGBP - fee + (isFirstCommercialBonus ? INITIAL_COMMERCIAL_BONUS_GBP : 0);
    if (isFirstCommercialBonus) {
      me.commercialBonusClaimed = true;
    }
    me.bankAccounts = nextAccounts;
    me.bankId = primaryAcc.bankId;
    me.bankName = primaryAcc.bankName;
    me.bankAccountNumber = primaryAcc.accountNumber;
    me.brokerageId = primaryAcc.bankId;
    bank.cashGBP = (bank.cashGBP || 0) + fee;
    const prevClients = Array.isArray(bank.clients) ? bank.clients : [];
    const wasClient = prevClients.includes(me.userId);
    bank.clients = Array.from(new Set([...prevClients, me.userId]));
    if (!wasClient) {
      bank.totalClientes = Math.max(0, Number(bank.totalClientes ?? prevClients.length) || 0) + 1;
    }
    if (isFirstCommercialBonus) {
      dbState.transactions.unshift({
        id: newId('tx'),
        fromId: bank.id,
        fromName: `${bank.name} · Bônus Inicial`,
        toId: me.userId,
        toName: `${me.politicalName} · Cc. ${accNum}`,
        amountGBP: INITIAL_COMMERCIAL_BONUS_GBP,
        category: 'royal_grant',
        description: `Bônus Inicial de Abertura de Conta Comercial — ${bank.name} (Cc. ${accNum})`,
        claimed: true,
        createdAt: now,
      });
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  };

  app.post('/api/banks/:compId/open-account', handleOpenBankAccount);
  app.post('/api/brokerage/:compId/open-account', handleOpenBankAccount);

  app.post('/api/banks/close-account', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const accountId = cleanStr(req.body?.accountId, 80);
    const accounts = getServerBankAccounts(me);
    const target = accounts.find((a) => a.id === accountId || a.bankId === accountId);
    if (!target) {
      res.status(404).json({ error: 'Conta corrente não encontrada.' });
      return;
    }
    const remaining = accounts.filter((a) => a.id !== target.id && a.bankId !== target.bankId);
    const nextPrimary = remaining.find((a) => a.isPrimary) || remaining[0] || null;
    me.bankAccounts = remaining.map((a) => ({
      ...a,
      isPrimary: Boolean(nextPrimary && a.id === nextPrimary.id),
    }));
    me.bankId = nextPrimary?.bankId || '';
    me.bankName = nextPrimary?.bankName || '';
    me.bankAccountNumber = nextPrimary?.accountNumber || '';
    const hasSavingsAtBank = Boolean(me.savingsAccount?.opened && me.savingsAccount.bankId === target.bankId);
    const bank = dbState.companies.find((c) => c.id === target.bankId);
    if (bank && !hasSavingsAtBank) {
      const prevClients = Array.isArray(bank.clients) ? bank.clients : [];
      if (prevClients.includes(me.userId)) {
        bank.clients = prevClients.filter((id) => id !== me.userId);
        bank.totalClientes = Math.max(0, (Number(bank.totalClientes ?? prevClients.length) || 1) - 1);
      }
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/banks/primary', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const accountId = cleanStr(req.body?.accountId, 80);
    const accounts = getServerBankAccounts(me);
    const target = accounts.find((a) => a.id === accountId || a.bankId === accountId);
    if (!target) {
      res.status(404).json({ error: 'Conta bancária não encontrada.' });
      return;
    }
    me.bankAccounts = accounts.map((a) => ({ ...a, isPrimary: a.id === target.id }));
    me.bankId = target.bankId;
    me.bankName = target.bankName;
    me.bankAccountNumber = target.accountNumber;
    me.brokerageId = target.bankId;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/brokerage/:compId/fees', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const broker = dbState.companies.find((c) => c.id === req.params.compId && (c.sector === 'bank' || c.sector === 'brokerage'));
    if (!broker || (broker.ownerId !== me.userId && !me.isRoyalty)) {
      res.status(403).json({ error: 'Sem permissão para alterar taxas desta instituição.' });
      return;
    }
    broker.commissionPct = Math.min(10, Math.max(0, Number(req.body?.commissionPct) || 0));
    broker.openingFeeGBP = Math.min(1000, Math.max(0, Math.round(Number(req.body?.openingFeeGBP) || 0)));
    broker.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/stock/trade', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === cleanStr(req.body?.compId, 64) && c.ipoActive && c.authorized);
    if (!comp) {
      res.status(404).json({ error: 'Ação não listada na Bolsa de Londres.' });
      return;
    }
    const broker = dbState.companies.find(
      (c) => (c.id === me.bankId || c.id === me.brokerageId) && (c.sector === 'bank' || c.sector === 'brokerage') && c.authorized
    );
    if (!broker) {
      res.status(400).json({ error: 'Abra sua conta em um Banco autorizado antes de negociar ações na Bolsa de Londres.' });
      return;
    }
    const side = req.body?.side === 'sell' ? 'sell' : 'buy';
    const shares = Math.floor(Number(req.body?.shares) || 0);
    if (shares <= 0 || shares > 500) {
      res.status(400).json({ error: 'Quantidade inválida (1 a 500 ações por ordem).' });
      return;
    }
    const px = comp.sharePriceGBP;
    const gross = Math.round(shares * px * 100) / 100;
    const fee = Math.round(gross * ((broker.commissionPct ?? 1.5) / 100) * 100) / 100;

    comp.shareholders = comp.shareholders || {};
    comp.costBasis = comp.costBasis || {};
    if (side === 'buy') {
      if ((comp.availableShares || 0) < shares) {
        res.status(400).json({ error: `Apenas ${comp.availableShares || 0} ação(ões) disponíveis à venda.` });
        return;
      }
      if (me.balanceGBP < gross + fee) {
        res.status(400).json({ error: 'Saldo insuficiente para compra + corretagem.' });
        return;
      }
      const prevQty = comp.shareholders[me.userId] || 0;
      const prevCost = comp.costBasis[me.userId] || px;
      comp.costBasis[me.userId] = Math.round(((prevCost * prevQty + gross) / (prevQty + shares)) * 100) / 100;
      comp.shareholders[me.userId] = prevQty + shares;
      comp.availableShares = (comp.availableShares || 0) - shares;
      me.balanceGBP = Math.round((me.balanceGBP - gross - fee) * 100) / 100;
      comp.cashGBP = Math.round(((comp.cashGBP || 0) + gross) * 100) / 100;
      comp.capitalGBP += gross;
      // Positive demand tick (+1% to +3%)
      const deltaPct = Math.min(0.03, Math.max(0.005, shares / Math.max(200, comp.totalShares || 1000)));
      comp.sharePriceGBP = Math.round(px * (1 + deltaPct) * 100) / 100;
    } else {
      const held = comp.shareholders[me.userId] || 0;
      if (held < shares) {
        res.status(400).json({ error: 'Você não possui essa quantidade de ações.' });
        return;
      }
      if ((comp.cashGBP || 0) < gross) {
        res.status(400).json({ error: 'A empresa não tem caixa suficiente para recomprar agora.' });
        return;
      }
      comp.shareholders[me.userId] = held - shares;
      comp.availableShares = (comp.availableShares || 0) + shares;
      comp.cashGBP = Math.round(((comp.cashGBP || 0) - gross) * 100) / 100;
      me.balanceGBP = Math.round((me.balanceGBP + gross - fee) * 100) / 100;
      const deltaPct = Math.min(0.03, Math.max(0.005, shares / Math.max(200, comp.totalShares || 1000)));
      comp.sharePriceGBP = Math.max(2, Math.round(px * (1 - deltaPct) * 100) / 100);
    }
    if (fee > 0) {
      broker.cashGBP = Math.round(((broker.cashGBP || 0) + fee) * 100) / 100;
    }
    comp.priceHistory = [...(comp.priceHistory || []), { day: dbState.world.day, price: comp.sharePriceGBP, ts: Date.now() }].slice(-40);
    comp.updatedAt = Date.now();
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: side === 'buy' ? me.userId : comp.id,
      fromName: side === 'buy' ? me.politicalName : comp.name,
      toId: side === 'buy' ? comp.id : me.userId,
      toName: side === 'buy' ? comp.name : me.politicalName,
      amountGBP: gross,
      category: 'stock',
      description: `${side === 'buy' ? 'Compra' : 'Venda'} de ${shares} ${comp.ticker || comp.name} a £${px.toFixed(2)} (corretagem £${fee.toFixed(2)})`,
      claimed: true,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/companies/:compId/invest', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const comp = dbState.companies.find((c) => c.id === req.params.compId);
    if (!comp) {
      res.status(404).json({ error: 'Empresa não encontrada.' });
      return;
    }
    const shares = Math.floor(Number(req.body?.shares) || 0);
    if (shares <= 0 || shares > 100) {
      res.status(400).json({ error: 'Quantidade de ações inválida (1 a 100).' });
      return;
    }
    const total = shares * comp.sharePriceGBP;
    if (me.balanceGBP < total) {
      res.status(400).json({ error: 'Saldo insuficiente para investir na Bolsa de Londres.' });
      return;
    }
    me.balanceGBP -= total;
    comp.capitalGBP += total;
    comp.cashGBP = (comp.cashGBP || 0) + total;
    comp.sharePriceGBP = Math.max(10, Math.round(comp.capitalGBP / 50));
    comp.shareholders[me.userId] = (comp.shareholders[me.userId] || 0) + shares;
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: me.userId,
      fromName: me.politicalName,
      toId: comp.ownerId,
      toName: comp.name,
      amountGBP: total,
      category: 'company',
      description: `Compra de ${shares} ações na Bolsa de Londres`,
      claimed: true,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Real Estate (Imóveis)
  app.post('/api/properties/buy', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (getServerBankAccounts(me).length === 0) {
      res.status(400).json({ error: 'É necessário abrir uma conta no banco para comprar imóveis.' });
      return;
    }
    const propId = cleanStr(req.body?.propertyId, 32);
    const prop = PROPERTY_PRICES[propId];
    if (!prop) {
      res.status(400).json({ error: 'Imóvel inválido.' });
      return;
    }
    if (me.ownedProperties.includes(propId)) {
      res.status(400).json({ error: 'Você já possui este imóvel.' });
      return;
    }
    if (me.balanceGBP < prop.priceGBP) {
      res.status(400).json({ error: 'Saldo insuficiente na sua conta bancária.' });
      return;
    }
    me.balanceGBP -= prop.priceGBP;
    me.ownedProperties.push(propId);
    me.popularity += 10;
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: me.userId,
      fromName: me.politicalName,
      toId: 'treasury',
      toName: 'Registro de Imóveis UK',
      amountGBP: prop.priceGBP,
      category: 'property',
      description: `Aquisição de ${prop.name}`,
      claimed: true,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/properties/collect', (req: Request, res: Response) => {
    res.status(400).json({ error: 'Renda passiva diária desativada. Imóveis só geram receita através de venda ou aluguel para outro jogador.' });
  });

  app.post('/api/properties/move-in', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const propertyId = cleanStr(req.body?.propertyId, 64);
    const listingId = cleanStr(req.body?.listingId, 120);
    const prop = PROPERTY_PRICES[propertyId];
    if (!prop) {
      res.status(404).json({ error: 'Imóvel não encontrado.' });
      return;
    }
    const isOwner = me.ownedProperties.includes(propertyId);
    const rentals = dbState.propertyRentals || [];
    const rented = rentals.find((r) => r.tenantId === me.userId && (listingId ? r.id === listingId : r.propertyId === propertyId));
    if (!isOwner && !rented) {
      res.status(403).json({ error: 'Você precisa possuir ou alugar este imóvel antes de morar nele.' });
      return;
    }
    if (!me.originalNation) {
      me.originalNation = me.nation;
      me.originalConstituency = me.constituency;
    }
    me.residencePropertyId = rented && !isOwner ? rented.id : propertyId;
    me.residencePropertyName = prop.name;
    if (me.nation !== prop.nation) {
      me.nation = prop.nation;
      me.constituency = prop.defaultConstituency;
    }
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/properties/leave-residence', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.residencePropertyId) {
      res.status(400).json({ error: 'Você não está morando em nenhuma residência oficial.' });
      return;
    }
    const origNation: NationId =
      me.originalNation && VALID_NATIONS.has(me.originalNation) ? me.originalNation : me.nation;
    const origConst = me.originalConstituency || 'Westminster & Londres';
    me.residencePropertyId = undefined;
    me.residencePropertyName = undefined;
    me.nation = origNation;
    me.constituency = origConst;
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/properties/rental-config', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const propertyId = cleanStr(req.body?.propertyId, 64);
    const prop = PROPERTY_PRICES[propertyId];
    if (!prop || !me.ownedProperties.includes(propertyId)) {
      res.status(403).json({ error: 'Você não é o proprietário deste imóvel.' });
      return;
    }
    const forRent = Boolean(req.body?.forRent);
    const rentPriceGBP = Math.round(Number(req.body?.rentPriceGBP) || 0);
    if (rentPriceGBP < 10 || rentPriceGBP > 1_000_000) {
      res.status(400).json({ error: 'Valor de aluguel inválido.' });
      return;
    }
    const rentIntervalDays = Math.max(
      1,
      Math.min(365, Math.round(Number(req.body?.rentIntervalDays) || 20))
    );
    dbState.propertyRentals = dbState.propertyRentals || [];
    const listingId = `${me.userId}__${propertyId}`;
    const existing = dbState.propertyRentals.find((r) => r.id === listingId);
    const nextItem = {
      id: listingId,
      propertyId,
      propertyName: prop.name,
      location: prop.location,
      nation: prop.nation,
      tier: prop.tier,
      ownerId: me.userId,
      ownerName: me.politicalName,
      forRent,
      rentPriceGBP,
      rentIntervalDays,
      tenantId: forRent ? existing?.tenantId || null : null,
      tenantName: forRent ? existing?.tenantName || null : null,
      rentedAt: forRent ? existing?.rentedAt ?? null : null,
      lastRentChargedAt: forRent ? existing?.lastRentChargedAt ?? null : null,
      forSale: Boolean(existing?.forSale),
      salePriceGBP: existing?.salePriceGBP ?? prop.priceGBP,
      updatedAt: Date.now(),
    };
    if (existing) {
      dbState.propertyRentals = dbState.propertyRentals.map((r) => (r.id === listingId ? nextItem : r));
    } else {
      dbState.propertyRentals.unshift(nextItem);
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/economy/daily-income', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const commercialAccounts = getServerBankAccounts(me).filter((a) => {
      const bk = dbState.companies.find((c) => c.id === a.bankId);
      return !bk || (bk.sector === 'bank' && bk.authorized && bk.id !== NSI_COMPANY_ID_SERVER && !bk.isPublicSavingsInstitution);
    });
    if (commercialAccounts.length === 0) {
      res.status(400).json({
        error:
          'É obrigatório abrir uma Conta Comercial em um Banco Comercial autorizado antes de resgatar a renda diária.',
      });
      return;
    }
    const primaryAcc = commercialAccounts.find((a) => a.isPrimary) || commercialAccounts[0];
    if (me.balanceGBP >= 10_000) {
      res.status(400).json({
        error: 'Renda diária disponível apenas para contas com saldo inferior a £10.000.',
      });
      return;
    }
    const now = Date.now();
    const COOLDOWN_MS = 86_400_000;
    const lastClaim = Number((me as unknown as { lastDailyIncomeAt?: number }).lastDailyIncomeAt || 0);
    if (lastClaim > 0 && now - lastClaim < COOLDOWN_MS) {
      const remainingMs = COOLDOWN_MS - (now - lastClaim);
      const hours = Math.floor(remainingMs / 3_600_000);
      const minutes = Math.ceil((remainingMs % 3_600_000) / 60_000);
      res.status(400).json({
        error: `Você já resgatou sua renda diária hoje. Próximo resgate em ${hours}h ${minutes}m.`,
      });
      return;
    }
    me.balanceGBP += 500;
    (me as unknown as { lastDailyIncomeAt?: number }).lastDailyIncomeAt = now;
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: 'tesouro_uk',
      fromName: 'Tesouro do Reino Unido',
      toId: me.userId,
      toName: `${me.politicalName} · ${primaryAcc.bankName}`,
      amountGBP: 500,
      category: 'royal_grant',
      description: `Renda Diária (£500) depositada em ${primaryAcc.bankName} (Cc. ${primaryAcc.accountNumber})`,
      claimed: true,
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/properties/rent', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const listingId = cleanStr(req.body?.listingId, 120);
    dbState.propertyRentals = dbState.propertyRentals || [];
    const listing = dbState.propertyRentals.find((r) => r.id === listingId);
    if (!listing || !listing.forRent || listing.tenantId || listing.ownerId === me.userId) {
      res.status(400).json({ error: 'Casa indisponível para aluguel.' });
      return;
    }
    const owner = dbState.citizens[listing.ownerId];
    if (!owner) {
      res.status(404).json({ error: 'Proprietário não encontrado.' });
      return;
    }
    const ownerAccounts = getServerBankAccounts(owner);
    const primaryAcc = ownerAccounts.find((a) => a.isPrimary) || ownerAccounts[0];
    if (!primaryAcc) {
      res.status(400).json({ error: 'O proprietário não definiu uma Conta Bancária Principal.' });
      return;
    }
    if (me.balanceGBP < listing.rentPriceGBP) {
      res.status(400).json({ error: 'Saldo insuficiente para o aluguel.' });
      return;
    }
    if (!me.originalNation) {
      me.originalNation = me.nation;
      me.originalConstituency = me.constituency;
    }
    const now = Date.now();
    const prop = PROPERTY_PRICES[listing.propertyId];
    me.balanceGBP -= listing.rentPriceGBP;
    me.residencePropertyId = listing.id;
    me.residencePropertyName = listing.propertyName;
    if (me.nation !== listing.nation) {
      me.nation = listing.nation;
      if (prop) me.constituency = prop.defaultConstituency;
    }
    me.updatedAt = now;
    owner.balanceGBP += listing.rentPriceGBP;
    listing.rentIntervalDays = Math.max(1, Math.min(365, Math.round(listing.rentIntervalDays || 20)));
    listing.tenantId = me.userId;
    listing.tenantName = me.politicalName;
    listing.rentedAt = now;
    listing.lastRentChargedAt = now;
    listing.updatedAt = now;
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: me.userId,
      fromName: me.politicalName,
      toId: owner.userId,
      toName: `${owner.politicalName} · ${primaryAcc.bankName}`,
      amountGBP: listing.rentPriceGBP,
      category: 'property',
      description: `Aluguel de entrada (${listing.propertyName}) creditado na Conta Principal ${primaryAcc.bankName} (${primaryAcc.accountNumber})`,
      claimed: true,
      createdAt: now,
    });
    pushNotification(
      owner.userId,
      'Aluguel Recebido na Conta Principal',
      `${me.politicalName} alugou "${listing.propertyName}" por £${listing.rentPriceGBP} (ciclo de ${listing.rentIntervalDays} dias), creditado na conta ${primaryAcc.bankName} (${primaryAcc.accountNumber}).`,
      'more'
    );
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/properties/charge-rent', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const listingId = cleanStr(req.body?.listingId, 120);
    dbState.propertyRentals = dbState.propertyRentals || [];
    const listing = dbState.propertyRentals.find((r) => r.id === listingId);
    if (!listing || listing.ownerId !== me.userId || !listing.tenantId) {
      res.status(400).json({ error: 'Locação não encontrada para cobrança.' });
      return;
    }
    const ownerAccounts = getServerBankAccounts(me);
    const primaryAcc = ownerAccounts.find((a) => a.isPrimary) || ownerAccounts[0];
    if (!primaryAcc) {
      res.status(400).json({ error: 'Configure uma Conta Bancária Principal antes de cobrar o aluguel.' });
      return;
    }
    const intervalDays = Math.max(1, Math.min(365, Math.round(listing.rentIntervalDays || 20)));
    const lastCharged = listing.lastRentChargedAt || listing.rentedAt || 0;
    const nextDueAt = lastCharged + intervalDays * 86_400_000;
    const now = Date.now();
    if (now < nextDueAt) {
      const remainingDays = Math.ceil((nextDueAt - now) / 86_400_000);
      res.status(400).json({
        error: `A cobrança está em contagem regressiva. Faltam ${remainingDays} dia(s) para liberar.`,
      });
      return;
    }
    const tenant = dbState.citizens[listing.tenantId];
    if (!tenant) {
      res.status(404).json({ error: 'Inquilino não localizado.' });
      return;
    }
    if (tenant.balanceGBP < listing.rentPriceGBP) {
      if (tenant.residencePropertyId === listing.id) {
        const origNation: NationId =
          tenant.originalNation && VALID_NATIONS.has(tenant.originalNation) ? tenant.originalNation : tenant.nation;
        tenant.residencePropertyId = undefined;
        tenant.residencePropertyName = undefined;
        tenant.nation = origNation;
        tenant.constituency = tenant.originalConstituency || 'Westminster & Londres';
      }
      listing.tenantId = null;
      listing.tenantName = null;
      listing.rentedAt = undefined;
      listing.lastRentChargedAt = undefined;
      listing.updatedAt = now;
      pushNotification(
        tenant.userId,
        'Contrato de Aluguel Encerrado por Falta de Saldo',
        `Você não possuía saldo suficiente (£${listing.rentPriceGBP}) para renovar o aluguel de "${listing.propertyName}". O contrato foi encerrado e sua região voltou ao local original.`,
        'more'
      );
      commitAndBroadcast();
      res.json(buildUserSnapshot(me));
      return;
    }
    tenant.balanceGBP -= listing.rentPriceGBP;
    me.balanceGBP += listing.rentPriceGBP;
    listing.lastRentChargedAt = now;
    listing.updatedAt = now;
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: tenant.userId,
      fromName: tenant.politicalName,
      toId: me.userId,
      toName: `${me.politicalName} · ${primaryAcc.bankName}`,
      amountGBP: listing.rentPriceGBP,
      category: 'property',
      description: `Cobrança periódica de aluguel (${listing.propertyName}) creditada na Conta Principal ${primaryAcc.bankName}`,
      claimed: true,
      createdAt: now,
    });
    pushNotification(
      tenant.userId,
      'Aluguel Cobrado pelo Proprietário',
      `Foi cobrado £${listing.rentPriceGBP} referente ao ciclo de ${intervalDays} dia(s) da casa "${listing.propertyName}" por ${me.politicalName}.`,
      'more'
    );
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/properties/evict-tenant', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const listingId = cleanStr(req.body?.listingId, 120);
    dbState.propertyRentals = dbState.propertyRentals || [];
    const listing = dbState.propertyRentals.find((r) => r.id === listingId);
    if (!listing || !listing.tenantId) {
      res.status(400).json({ error: 'Este imóvel não possui inquilino ativo.' });
      return;
    }
    if (listing.ownerId !== me.userId && !me.isRoyalty) {
      res.status(403).json({ error: 'Apenas o proprietário pode expulsar o inquilino.' });
      return;
    }
    const tenant = dbState.citizens[listing.tenantId];
    if (tenant && tenant.residencePropertyId === listing.id) {
      const origNation: NationId =
        tenant.originalNation && VALID_NATIONS.has(tenant.originalNation) ? tenant.originalNation : tenant.nation;
      tenant.residencePropertyId = undefined;
      tenant.residencePropertyName = undefined;
      tenant.nation = origNation;
      tenant.constituency = tenant.originalConstituency || 'Westminster & Londres';
    }
    const oldTenantId = listing.tenantId;
    listing.tenantId = null;
    listing.tenantName = null;
    listing.rentedAt = undefined;
    listing.lastRentChargedAt = undefined;
    listing.updatedAt = Date.now();
    pushNotification(
      oldTenantId,
      'Contrato de Aluguel Encerrado pelo Proprietário',
      `${me.politicalName} encerrou seu aluguel no imóvel "${listing.propertyName}". Sua região voltou ao local original.`,
      'more'
    );
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/properties/sale-config', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const propertyId = cleanStr(req.body?.propertyId, 64);
    const prop = PROPERTY_PRICES[propertyId];
    if (!prop || !me.ownedProperties.includes(propertyId)) {
      res.status(403).json({ error: 'Você não é o proprietário deste imóvel.' });
      return;
    }
    const forSale = Boolean(req.body?.forSale);
    const salePriceGBP = Math.round(Number(req.body?.salePriceGBP) || 0);
    if (salePriceGBP < 100 || salePriceGBP > 50_000_000) {
      res.status(400).json({ error: 'Preço de venda inválido (£100 a £50.000.000).' });
      return;
    }
    if (forSale && me.residencePropertyId === propertyId) {
      res.status(400).json({ error: 'Saia da casa antes de colocá-la à venda.' });
      return;
    }
    if (forSale && getServerBankAccounts(me).length === 0) {
      res.status(400).json({ error: 'Configure uma Conta Bancária Principal antes de colocar a casa à venda.' });
      return;
    }
    dbState.propertyRentals = dbState.propertyRentals || [];
    const listingId = `${me.userId}__${propertyId}`;
    const existing = dbState.propertyRentals.find((r) => r.id === listingId);
    const nextItem = {
      id: listingId,
      propertyId,
      propertyName: prop.name,
      location: prop.location,
      nation: prop.nation,
      tier: prop.tier,
      ownerId: me.userId,
      ownerName: me.politicalName,
      forRent: Boolean(existing?.forRent),
      rentPriceGBP: existing?.rentPriceGBP ?? 50,
      rentIntervalDays: existing?.rentIntervalDays ?? 20,
      tenantId: existing?.tenantId ?? null,
      tenantName: existing?.tenantName ?? null,
      rentedAt: existing?.rentedAt,
      lastRentChargedAt: existing?.lastRentChargedAt,
      forSale,
      salePriceGBP,
      updatedAt: Date.now(),
    };
    if (existing) {
      dbState.propertyRentals = dbState.propertyRentals.map((r) => (r.id === listingId ? nextItem : r));
    } else {
      dbState.propertyRentals.unshift(nextItem);
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/properties/buy-listed', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const buyerAccounts = getServerBankAccounts(me);
    if (buyerAccounts.length === 0) {
      res.status(400).json({ error: 'É necessário abrir uma conta no banco para comprar imóveis.' });
      return;
    }
    const listingId = cleanStr(req.body?.listingId, 120);
    dbState.propertyRentals = dbState.propertyRentals || [];
    const listing = dbState.propertyRentals.find((r) => r.id === listingId);
    if (!listing || !listing.forSale || !listing.salePriceGBP) {
      res.status(400).json({ error: 'Imóvel indisponível para compra.' });
      return;
    }
    if (listing.ownerId === me.userId) {
      res.status(400).json({ error: 'Você já é o proprietário deste imóvel e não pode comprá-lo.' });
      return;
    }
    if (me.ownedProperties.includes(listing.propertyId)) {
      res.status(400).json({ error: 'Você já possui este imóvel.' });
      return;
    }
    const seller = dbState.citizens[listing.ownerId];
    if (!seller || !seller.ownedProperties.includes(listing.propertyId)) {
      res.status(404).json({ error: 'Vendedor não localizado ou sem posse do imóvel.' });
      return;
    }
    const sellerAccounts = getServerBankAccounts(seller);
    const sellerPrimary = sellerAccounts.find((a) => a.isPrimary) || sellerAccounts[0];
    if (!sellerPrimary) {
      res.status(400).json({ error: 'O vendedor não definiu uma Conta Bancária Principal.' });
      return;
    }
    const exactSalePrice = Math.round(Number(listing.salePriceGBP) || 0);
    if (exactSalePrice < 100 || me.balanceGBP < exactSalePrice) {
      res.status(400).json({ error: 'Saldo insuficiente na sua conta bancária para comprar este imóvel.' });
      return;
    }
    const now = Date.now();
    me.balanceGBP -= exactSalePrice;
    me.ownedProperties = [...me.ownedProperties, listing.propertyId];
    seller.balanceGBP += exactSalePrice;
    seller.ownedProperties = seller.ownedProperties.filter((id) => id !== listing.propertyId);
    if (seller.residencePropertyId === listing.propertyId) {
      const origNation: NationId =
        seller.originalNation && VALID_NATIONS.has(seller.originalNation) ? seller.originalNation : seller.nation;
      seller.residencePropertyId = undefined;
      seller.residencePropertyName = undefined;
      seller.nation = origNation;
      seller.constituency = seller.originalConstituency || 'Westminster & Londres';
    }
    if (listing.tenantId) {
      const tenant = dbState.citizens[listing.tenantId];
      if (tenant && tenant.residencePropertyId === listing.id) {
        const origNation: NationId =
          tenant.originalNation && VALID_NATIONS.has(tenant.originalNation) ? tenant.originalNation : tenant.nation;
        tenant.residencePropertyId = undefined;
        tenant.residencePropertyName = undefined;
        tenant.nation = origNation;
        tenant.constituency = tenant.originalConstituency || 'Westminster & Londres';
      }
    }
    dbState.propertyRentals = dbState.propertyRentals.map((r) =>
      r.id === listing.id
        ? {
            ...r,
            id: `${me.userId}__${listing.propertyId}`,
            ownerId: me.userId,
            ownerName: me.politicalName,
            forRent: false,
            forSale: false,
            salePriceGBP: exactSalePrice,
            tenantId: null,
            tenantName: null,
            rentedAt: null,
            lastRentChargedAt: null,
            updatedAt: now,
          }
        : r
    );
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: me.userId,
      fromName: me.politicalName,
      toId: seller.userId,
      toName: `${seller.politicalName} · ${sellerPrimary.bankName}`,
      amountGBP: exactSalePrice,
      category: 'property',
      description: `Compra definitiva de ${listing.propertyName} creditada na Conta Principal ${sellerPrimary.bankName} (${sellerPrimary.accountNumber})`,
      claimed: true,
      createdAt: now,
    });
    pushNotification(
      seller.userId,
      'Imóvel Vendido!',
      `${me.politicalName} comprou "${listing.propertyName}" por £${exactSalePrice}. Valor creditado na conta ${sellerPrimary.bankName} (${sellerPrimary.accountNumber}).`,
      'more'
    );
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/properties/leave-rent', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const listingId = cleanStr(req.body?.listingId, 120);
    dbState.propertyRentals = (dbState.propertyRentals || []).map((r) =>
      r.id === listingId && r.tenantId === me.userId
        ? {
            ...r,
            tenantId: null,
            tenantName: null,
            rentedAt: undefined,
            lastRentChargedAt: undefined,
            updatedAt: Date.now(),
          }
        : r
    );
    if (me.residencePropertyId === listingId) {
      const origNation: NationId =
        me.originalNation && VALID_NATIONS.has(me.originalNation) ? me.originalNation : me.nation;
      me.residencePropertyId = undefined;
      me.residencePropertyName = undefined;
      me.nation = origNation;
      me.constituency = me.originalConstituency || 'Westminster & Londres';
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Lottery (Royal Lottery UK)
  function ensureLocalLotteryState() {
    if (!dbState.world.lotteryState) {
      dbState.world.lotteryState = {
        editionId: 'ano_novo_2027',
        editionTitle: 'EDIÇÃO ESPECIAL DE ANO NOVO 2027',
        badgeLabel: 'Bilhete Especial Ano Novo',
        mode: 'new_year_2027',
        status: 'open',
        firstPrizeGBP: 1000000,
        secondPrizeGBP: 500000,
        ticketPriceGBP: 0,
        isFree: true,
        drawDateLabel: 'Hoje, 01/01 às 21:58 Londres',
        maxTicketsPerMandate: 1,
        mandateCycle: dbState.world.cycle || 1,
        sealed: true,
        allowCustomNumbers: false,
        totalTicketsIssued: 0,
        nextSequence: 1,
        history: [],
      };
    }
    return dbState.world.lotteryState;
  }

  function serverDrawUniqueNumbers(count = 6, max = 59): number[] {
    const s = new Set<number>();
    while (s.size < count) {
      s.add(Math.floor(Math.random() * max) + 1);
    }
    return Array.from(s).sort((a, b) => a - b);
  }

  function serverSealHash(): string {
    return (
      Math.random().toString(16).slice(2, 10).toUpperCase().padStart(8, '0') +
      Math.random().toString(16).slice(2, 10).toUpperCase().padStart(8, '0')
    );
  }

  app.post('/api/lottery/ensure', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const lotState = ensureLocalLotteryState();
    let issuedCount = 0;
    if (lotState.status === 'open' && (lotState.isFree || lotState.mode === 'new_year_2027')) {
      const onlySelf = Boolean(req.body?.onlySelf);
      const candidates = onlySelf
        ? [me]
        : Object.values(dbState.citizens).filter((c) => c.approvalStatus !== 'rejected');
      const existingEdition = dbState.lotteryTickets.filter((t) => t.editionId === lotState.editionId);
      const byUser = new Map<string, StoredLotteryTicket>(existingEdition.map((t) => [t.userId, t]));
      let maxSeq = existingEdition.reduce(
        (acc, t) => Math.max(acc, Number.parseInt(t.ticketNumber || '0', 10) || 0),
        0
      );
      for (const c of candidates) {
        if (byUser.has(c.userId)) continue;
        maxSeq += 1;
        const tNum = String(maxSeq).padStart(4, '0');
        const nums = serverDrawUniqueNumbers(6, 59);
        const ticket: StoredLotteryTicket = {
          id: `lot_${lotState.editionId}_${c.userId}`,
          userId: c.userId,
          playerName: c.politicalName,
          username: (c.handle || c.politicalName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'cidadao').replace(/^@+/, ''),
          ticketNumber: tNum,
          sealHash: serverSealHash(),
          editionId: lotState.editionId,
          editionTitle: lotState.editionTitle,
          numbers: nums,
          isFree: true,
          pricePaidGBP: 0,
          day: dbState.world.day,
          createdAt: Date.now(),
        };
        dbState.lotteryTickets.unshift(ticket);
        byUser.set(c.userId, ticket);
        issuedCount += 1;
        const numsText = nums.map((n) => String(n).padStart(2, '0')).join(' ');
        pushNotification(
          c.userId,
          'Seu bilhete da Loteria Real do Reino Unido',
          `Você recebeu o bilhete nº ${tNum} para a Edição Especial de Ano Novo 2027, com as dezenas ${numsText} (1º prêmio de £ ${lotState.firstPrizeGBP.toLocaleString('pt-BR')} e 2º de £ ${lotState.secondPrizeGBP.toLocaleString('pt-BR')}). É gratuito e o sorteio verificável ocorre hoje às 21:58 (Londres).`,
          'more:lottery'
        );
      }
      lotState.totalTicketsIssued = byUser.size;
      lotState.nextSequence = maxSeq + 1;
      dbState.world.lotteryJackpotGBP = lotState.firstPrizeGBP;
      if (issuedCount > 0) commitAndBroadcast();
    }
    res.json({ snap: buildUserSnapshot(me), issuedCount });
  });

  app.post('/api/lottery/bet', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const lotState = ensureLocalLotteryState();
    if (lotState.status !== 'open') {
      res.status(400).json({ error: 'Edição já sorteada.' });
      return;
    }
    if (dbState.lotteryTickets.some((t) => t.editionId === lotState.editionId && t.userId === me.userId)) {
      res.status(400).json({ error: 'Apenas 1 bilhete por edição/mandato.' });
      return;
    }
    const price = lotState.isFree ? 0 : Math.max(0, lotState.ticketPriceGBP || 0);
    if (price > 0 && me.balanceGBP < price) {
      res.status(400).json({ error: `Saldo insuficiente (£ ${price}).` });
      return;
    }
    let nums: number[] = Array.isArray(req.body?.numbers) && lotState.allowCustomNumbers
      ? Array.from(
          new Set<number>(
            (req.body.numbers as unknown[]).map((n: unknown) =>
              Math.min(59, Math.max(1, Math.floor(Number(n) || 1)))
            )
          )
        )
          .slice(0, 6)
          .sort((a: number, b: number) => a - b)
      : serverDrawUniqueNumbers(6, 59);
    if (nums.length !== 6) nums = serverDrawUniqueNumbers(6, 59);
    if (price > 0) me.balanceGBP -= price;
    const existingEdition = dbState.lotteryTickets.filter((t) => t.editionId === lotState.editionId);
    const maxSeq = existingEdition.reduce((acc, t) => Math.max(acc, Number.parseInt(t.ticketNumber || '0', 10) || 0), 0);
    const tNum = String(maxSeq + 1).padStart(4, '0');
    dbState.lotteryTickets.unshift({
      id: `lot_${lotState.editionId}_${me.userId}`,
      userId: me.userId,
      playerName: me.politicalName,
      username: (me.handle || me.politicalName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'cidadao').replace(/^@+/, ''),
      ticketNumber: tNum,
      sealHash: serverSealHash(),
      editionId: lotState.editionId,
      editionTitle: lotState.editionTitle,
      numbers: nums,
      isFree: price === 0,
      pricePaidGBP: price,
      day: dbState.world.day,
      createdAt: Date.now(),
    });
    lotState.totalTicketsIssued = existingEdition.length + 1;
    lotState.nextSequence = maxSeq + 2;
    if (price > 0) {
      lotState.firstPrizeGBP += Math.round(price * 0.8);
      dbState.world.lotteryJackpotGBP = lotState.firstPrizeGBP;
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/lottery/draw', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty && dbState.world.pmUserId !== me.userId && dbState.world.lotteryDirectorId !== me.userId) {
      res.status(403).json({ error: 'Acesso restrito ao Diretor da Loteria, Chefe de Governo ou Admin.' });
      return;
    }
    const lotState = ensureLocalLotteryState();
    const editionTickets = dbState.lotteryTickets.filter((t) => t.editionId === lotState.editionId);
    if (editionTickets.length === 0) {
      res.status(400).json({ error: 'Nenhum bilhete registrado para sortear.' });
      return;
    }
    const winningNumbers = serverDrawUniqueNumbers(6, 59);
    const winSet = new Set(winningNumbers);
    const scored = editionTickets.map((t) => ({
      ticket: t,
      matches: t.numbers.filter((n) => winSet.has(n)).length,
    }));
    const guaranteed = req.body?.guaranteedSpecialPayout !== undefined ? Boolean(req.body.guaranteedSpecialPayout) : lotState.mode === 'new_year_2027';
    let firstTickets = scored.filter((s) => s.matches === 6);
    let secondTickets = scored.filter((s) => s.matches === 5);
    if (guaranteed && firstTickets.length === 0) {
      const desc = Array.from(new Set(scored.map((s) => s.matches).filter((m) => m >= 1))).sort((a, b) => b - a);
      if (desc.length > 0) {
        firstTickets = scored.filter((s) => s.matches === desc[0]);
        if (desc.length > 1) secondTickets = scored.filter((s) => s.matches === desc[1]);
      }
    }
    const now = Date.now();
    const credit = (t: StoredLotteryTicket, m: number, tier: 1 | 2, amt: number) => {
      const c = dbState.citizens[t.userId];
      if (c) c.balanceGBP += amt;
      dbState.transactions.unshift({
        id: newId('tx'),
        fromId: 'royal_lottery',
        fromName: 'Loteria Real do Reino Unido',
        toId: t.userId,
        toName: t.playerName,
        amountGBP: amt,
        category: 'royal_grant',
        description: `Prêmio ${tier}º Lugar · Loteria Real · Bilhete nº ${t.ticketNumber}`,
        claimed: true,
        createdAt: now,
      });
      return {
        userId: t.userId,
        playerName: t.playerName,
        username: t.username,
        ticketId: t.id,
        ticketNumber: t.ticketNumber,
        sealHash: t.sealHash,
        numbers: t.numbers,
        matchedCount: m,
        prizeTier: tier,
        prizeGBP: amt,
      };
    };
    const firstWinners = firstTickets.length > 0
      ? firstTickets.map((x) => credit(x.ticket, x.matches, 1, Math.floor(lotState.firstPrizeGBP / firstTickets.length)))
      : [];
    const secondWinners = secondTickets.length > 0
      ? secondTickets.map((x) => credit(x.ticket, x.matches, 2, Math.floor(lotState.secondPrizeGBP / secondTickets.length)))
      : [];
    const record = {
      editionId: lotState.editionId,
      editionTitle: lotState.editionTitle,
      mode: lotState.mode,
      winningNumbers,
      firstPrizeGBP: lotState.firstPrizeGBP,
      secondPrizeGBP: lotState.secondPrizeGBP,
      totalTickets: editionTickets.length,
      guaranteedSpecialPayout: guaranteed,
      firstWinners,
      secondWinners,
      drawnById: me.userId,
      drawnByName: me.politicalName,
      drawnAt: now,
    };
    lotState.status = 'drawn';
    lotState.sealed = false;
    lotState.winningNumbers = winningNumbers;
    lotState.lastDraw = record;
    lotState.history = [record, ...(lotState.history || [])].slice(0, 15);
    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'downing_street',
      title: `Resultado Oficial da Loteria Real: ${lotState.editionTitle}`,
      body: `Dezenas sorteadas: ${winningNumbers.map((n) => String(n).padStart(2, '0')).join(' ')}. ${editionTickets.length} bilhetes auditados.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/lottery/manage', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const isGovOrAdmin = me.isRoyalty || dbState.world.pmUserId === me.userId;
    const isDirector = dbState.world.lotteryDirectorId === me.userId;
    if (!isGovOrAdmin && !isDirector) {
      res.status(403).json({ error: 'Acesso negado.' });
      return;
    }
    const action = req.body?.action;
    if (action === 'dismiss_director' && isGovOrAdmin) {
      dbState.world.lotteryDirectorId = null;
      dbState.world.lotteryDirectorName = null;
    } else if (action === 'appoint_director' && isGovOrAdmin) {
      const target = dbState.citizens[String(req.body?.targetUserId || '')];
      if (!target) {
        res.status(404).json({ error: 'Cidadão não encontrado.' });
        return;
      }
      dbState.world.lotteryDirectorId = target.userId;
      dbState.world.lotteryDirectorName = target.politicalName;
      dbState.world.lotteryDirectorSalaryGBP = Math.max(0, Math.round(Number(req.body?.salaryGBP ?? 3500)));
    } else if (action === 'configure_regular') {
      const lotState = ensureLocalLotteryState();
      const fp = Math.max(1000, Math.round(Number(req.body?.firstPrizeGBP || 250000)));
      const sp = Math.max(500, Math.round(Number(req.body?.secondPrizeGBP || 100000)));
      const tp = Math.max(0, Math.round(Number(req.body?.ticketPriceGBP ?? 25)));
      dbState.world.lotteryJackpotGBP = fp;
      dbState.world.lotteryState = {
        editionId: `reg_c${dbState.world.cycle}_${Date.now().toString(36)}`,
        editionTitle: String(req.body?.editionTitle || `SORTEIO REGULAR • MANDATO #${dbState.world.cycle}`).toUpperCase(),
        badgeLabel: 'Sorteio Regular (1x Mandato)',
        mode: 'regular',
        status: 'open',
        firstPrizeGBP: fp,
        secondPrizeGBP: sp,
        ticketPriceGBP: tp,
        isFree: tp === 0,
        drawDateLabel: String(req.body?.drawDateLabel || 'Fim do Mandato às 21:00 Londres'),
        maxTicketsPerMandate: 1,
        mandateCycle: dbState.world.cycle,
        sealed: true,
        allowCustomNumbers: Boolean(req.body?.allowCustomNumbers),
        totalTicketsIssued: 0,
        nextSequence: 1,
        history: lotState.history || [],
      };
    }
    commitAndBroadcast();
    res.json({ snap: buildUserSnapshot(me), issuedCount: 0 });
  });

  // Notary & Civil Registry (Cartório Real + Anexos + Irmandade)
  function buildCrownOfficeNumberServer(docs: Array<{ type?: string }>, categoryType?: string): string {
    const year = new Date().getFullYear();
    const sameCategory = categoryType ? docs.filter((d) => d.type === categoryType) : docs;
    return `HMG-CO-${year}-${String(sameCategory.length + 1).padStart(5, '0')}`;
  }

  app.post('/api/notary', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const validNotaryTypes = [
      'contrato',
      'procuracao',
      'certidao',
      'casamento',
      'divorcio',
      'filiacao',
      'nascimento',
      'irmandade',
      'identidade',
      'cidadania',
      'titulo_eleitoral',
      'passaporte',
    ];
    const type = validNotaryTypes.includes(req.body?.type) ? req.body.type : 'contrato';
    const title = cleanStr(req.body?.title, 120);
    const parties = cleanStr(req.body?.parties, 160) || me.politicalName;
    const body = cleanStr(req.body?.body, 1400);
    if (title.length < 3 || body.length < 5) {
      res.status(400).json({ error: 'Preencha título e conteúdo do documento.' });
      return;
    }
    const holderUserId = cleanStr(req.body?.holderUserId, 64) || me.userId;
    const involvedRaw = Array.isArray(req.body?.involvedUserIds) ? req.body.involvedUserIds : [];
    const involvedUserIds = Array.from(new Set([holderUserId, me.userId, ...involvedRaw].filter(Boolean)));
    const att = cleanAttachmentInputServer(req.body || {});
    dbState.notaryDocs.unshift({
      id: newId('not'),
      protocol: `CART-${String(dbState.notaryDocs.length + 1).padStart(4, '0')}`,
      crownNumber: buildCrownOfficeNumberServer(dbState.notaryDocs, type),
      type,
      title,
      parties,
      body,
      holderUserId,
      involvedUserIds,
      signatureStatus: 'pending_royal',
      ...att,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/notary/surname', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const surname = cleanStr(req.body?.familySurname, 40);
    if (surname.length < 2) {
      res.status(400).json({ error: 'Informe um sobrenome de família válido (mínimo 2 letras).' });
      return;
    }
    me.familySurname = surname;
    me.updatedAt = Date.now();
    dbState.notaryDocs.unshift({
      id: newId('not'),
      protocol: `CIV-${String(dbState.notaryDocs.length + 1).padStart(4, '0')}`,
      type: 'certidao',
      title: `Registro de Sobrenome Familiar: ${surname}`,
      parties: me.politicalName,
      body: `${me.politicalName} registrou o sobrenome familiar "${surname}" no Registro Civil do Reino Unido.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/notary/marriage/propose', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.maritalStatus === 'casado' && me.spouseId) {
      res.status(400).json({ error: 'Você já possui casamento civil ativo.' });
      return;
    }
    const target = dbState.citizens[cleanStr(req.body?.targetUserId, 64)];
    if (!target || target.userId === me.userId) {
      res.status(404).json({ error: 'Cidadão destinatário inválido.' });
      return;
    }
    if (target.maritalStatus === 'casado' && target.spouseId) {
      res.status(400).json({ error: `${target.politicalName} já está casado(a) no Registro Civil.` });
      return;
    }
    target.marriageProposals = target.marriageProposals || [];
    if (target.marriageProposals.some((p) => p.fromUserId === me.userId)) {
      res.status(400).json({ error: 'Pedido de casamento já enviado.' });
      return;
    }
    target.marriageProposals.unshift({
      id: newId('mar'),
      fromUserId: me.userId,
      fromName: me.politicalName,
      fromSurname: me.familySurname || '',
      createdAt: Date.now(),
    });
    pushNotification(
      target.userId,
      'Pedido de Casamento Civil',
      `${me.politicalName} enviou um pedido de casamento no Cartório Real.`,
      'more'
    );
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/notary/marriage/respond', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const propId = cleanStr(req.body?.proposalId, 64);
    const props = me.marriageProposals || [];
    const prop = props.find((p) => p.id === propId);
    if (!prop) {
      res.status(404).json({ error: 'Pedido de casamento não encontrado.' });
      return;
    }
    me.marriageProposals = props.filter((p) => p.id !== propId);
    const accept = Boolean(req.body?.accept);
    if (accept) {
      const partner = dbState.citizens[prop.fromUserId];
      if (!partner || partner.spouseId) {
        res.status(400).json({ error: 'O(a) pretendente não está mais disponível.' });
        return;
      }
      me.maritalStatus = 'casado';
      me.spouseId = partner.userId;
      me.spouseName = partner.politicalName;
      partner.maritalStatus = 'casado';
      partner.spouseId = me.userId;
      partner.spouseName = me.politicalName;
      if (Boolean(req.body?.adoptSpouseSurname) && partner.familySurname) {
        me.familySurname = partner.familySurname;
      }
      dbState.notaryDocs.unshift({
        id: newId('not'),
        protocol: `CAS-${String(dbState.notaryDocs.length + 1).padStart(4, '0')}`,
        type: 'casamento',
        title: `Certidão de Casamento Civil: ${partner.politicalName} & ${me.politicalName}`,
        parties: `${partner.politicalName} & ${me.politicalName}`,
        body: `Casamento civil igualitário celebrado perante o Registro Civil do Reino Unido.${
          me.familySurname ? ` Sobrenome registrado: ${me.familySurname}.` : ''
        }`,
        holderUserId: me.userId,
        involvedUserIds: [me.userId, partner.userId],
        authorId: me.userId,
        authorName: me.politicalName,
        createdAt: Date.now(),
      });
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/notary/divorce', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.maritalStatus !== 'casado' || !me.spouseId) {
      res.status(400).json({ error: 'Você não possui casamento ativo.' });
      return;
    }
    const partner = dbState.citizens[me.spouseId];
    const partnerName = partner?.politicalName || me.spouseName || 'Cônjuge';
    me.maritalStatus = 'divorciado';
    me.spouseId = null;
    me.spouseName = null;
    if (partner) {
      partner.maritalStatus = 'divorciado';
      partner.spouseId = null;
      partner.spouseName = null;
    }
    dbState.notaryDocs.unshift({
      id: newId('not'),
      protocol: `DIV-${String(dbState.notaryDocs.length + 1).padStart(4, '0')}`,
      type: 'divorcio',
      title: `Averbação de Divórcio: ${me.politicalName} & ${partnerName}`,
      parties: `${me.politicalName} & ${partnerName}`,
      body: `Dissolução do vínculo matrimonial averbada no Cartório Real.`,
      holderUserId: me.userId,
      involvedUserIds: partner ? [me.userId, partner.userId] : [me.userId],
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/notary/filiation', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const target = dbState.citizens[cleanStr(req.body?.targetUserId, 64)];
    if (!target || target.userId === me.userId) {
      res.status(404).json({ error: 'Cidadão inválido para vínculo de filiação.' });
      return;
    }
    const fType = ['biologico', 'adotivo', 'afetivo'].includes(req.body?.type)
      ? (req.body.type as 'biologico' | 'adotivo' | 'afetivo')
      : 'biologico';
    const role = req.body?.role === 'pai_mae' ? 'pai_mae' : 'filho';
    const inheritSurname = Boolean(req.body?.inheritSurname);
    const now = Date.now();
    const myLinkId = newId('fam');
    me.familyLinks = me.familyLinks || [];
    target.familyLinks = target.familyLinks || [];
    const inverseRole = role === 'filho' ? 'pai_mae' : 'filho';

    let adoptedSurname = '';
    if (inheritSurname) {
      if (role === 'filho' && me.familySurname) {
        target.familySurname = me.familySurname;
        adoptedSurname = me.familySurname;
      } else if (role === 'pai_mae' && target.familySurname) {
        me.familySurname = target.familySurname;
        adoptedSurname = target.familySurname;
      }
    }

    me.familyLinks.unshift({
      id: myLinkId,
      type: fType,
      relation: role,
      targetUserId: target.userId,
      targetName: target.politicalName,
      adoptedSurname: adoptedSurname || undefined,
      createdAt: now,
    });
    target.familyLinks.unshift({
      id: newId('fam'),
      type: fType,
      relation: inverseRole,
      targetUserId: me.userId,
      targetName: me.politicalName,
      adoptedSurname: adoptedSurname || undefined,
      createdAt: now,
    });

    // Auto-link siblings when parent registers multiple children
    const parentUser = role === 'filho' ? me : target;
    const childUser = role === 'filho' ? target : me;
    const otherChildrenIds = (parentUser.familyLinks || [])
      .filter((l) => l.relation === 'filho' && l.targetUserId !== childUser.userId)
      .map((l) => l.targetUserId);
    for (const sibId of otherChildrenIds) {
      const sib = dbState.citizens[sibId];
      if (!sib) continue;
      childUser.familyLinks = childUser.familyLinks || [];
      if (!childUser.familyLinks.some((l) => l.relation === 'irmao' && l.targetUserId === sib.userId)) {
        childUser.familyLinks.unshift({
          id: newId('fam'),
          type: fType,
          relation: 'irmao',
          targetUserId: sib.userId,
          targetName: sib.politicalName,
          createdAt: now,
        });
      }
      sib.familyLinks = sib.familyLinks || [];
      if (!sib.familyLinks.some((l) => l.relation === 'irmao' && l.targetUserId === childUser.userId)) {
        sib.familyLinks.unshift({
          id: newId('fam'),
          type: fType,
          relation: 'irmao',
          targetUserId: childUser.userId,
          targetName: childUser.politicalName,
          createdAt: now,
        });
      }
    }

    dbState.notaryDocs.unshift({
      id: newId('not'),
      protocol: `FIL-${String(dbState.notaryDocs.length + 1).padStart(4, '0')}`,
      type: 'filiacao',
      title: `Registro de Filiação (${fType}): ${me.politicalName} & ${target.politicalName}`,
      parties: `${me.politicalName} · ${target.politicalName}`,
      body: `Vínculo de filiação ${fType} registrado como ${role === 'filho' ? `${target.politicalName} filho(a) de ${me.politicalName}` : `${me.politicalName} filho(a) de ${target.politicalName}`}.${
        adoptedSurname ? ` Sobrenome herdado: ${adoptedSurname}.` : ''
      }`,
      holderUserId: me.userId,
      involvedUserIds: [me.userId, target.userId],
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: now,
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/notary/siblings/request', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const target = dbState.citizens[cleanStr(req.body?.targetUserId, 64)];
    if (!target || target.userId === me.userId) {
      res.status(404).json({ error: 'Cidadão inválido.' });
      return;
    }
    if ((me.familyLinks || []).some((l) => l.relation === 'irmao' && l.targetUserId === target.userId)) {
      res.status(400).json({ error: 'Vocês já possuem vínculo de irmandade registrado.' });
      return;
    }
    target.siblingRequests = target.siblingRequests || [];
    if (target.siblingRequests.some((r) => r.fromUserId === me.userId)) {
      res.status(400).json({ error: 'Solicitação de irmandade já enviada.' });
      return;
    }
    target.siblingRequests.unshift({
      id: newId('sib'),
      fromUserId: me.userId,
      fromName: me.politicalName,
      fromSurname: me.familySurname || '',
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/notary/siblings/respond', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const reqId = cleanStr(req.body?.requestId, 64);
    const reqItem = (me.siblingRequests || []).find((r) => r.id === reqId);
    if (!reqItem) {
      res.status(404).json({ error: 'Solicitação de irmandade não encontrada.' });
      return;
    }
    me.siblingRequests = (me.siblingRequests || []).filter((r) => r.id !== reqId);
    if (Boolean(req.body?.accept)) {
      const sib = dbState.citizens[reqItem.fromUserId];
      if (!sib) {
        res.status(404).json({ error: 'Solicitante não encontrado.' });
        return;
      }
      const now = Date.now();
      me.familyLinks = me.familyLinks || [];
      sib.familyLinks = sib.familyLinks || [];
      me.familyLinks.unshift({
        id: newId('fam'),
        type: 'afetivo',
        relation: 'irmao',
        targetUserId: sib.userId,
        targetName: sib.politicalName,
        createdAt: now,
      });
      sib.familyLinks.unshift({
        id: newId('fam'),
        type: 'afetivo',
        relation: 'irmao',
        targetUserId: me.userId,
        targetName: me.politicalName,
        createdAt: now,
      });
      dbState.notaryDocs.unshift({
        id: newId('not'),
        protocol: `IRM-${String(dbState.notaryDocs.length + 1).padStart(4, '0')}`,
        type: 'irmandade',
        title: `Certidão de Irmandade: ${sib.politicalName} & ${me.politicalName}`,
        parties: `${sib.politicalName} & ${me.politicalName}`,
        body: 'Vínculo civil de irmandade reconhecido no Cartório Real do Reino Unido.',
        holderUserId: me.userId,
        involvedUserIds: [me.userId, sib.userId],
        authorId: me.userId,
        authorName: me.politicalName,
        createdAt: now,
      });
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Government Approval & Polls
  app.post('/api/approval', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const rawStance = req.body?.stance;
    const rawStars = Number(req.body?.stars);
    const stance: 'aprovo' | 'reprovo' | 'abstenho' =
      rawStance === 'aprovo' || rawStance === 'reprovo' || rawStance === 'abstenho'
        ? rawStance
        : rawStars >= 4
        ? 'aprovo'
        : rawStars <= 2
        ? 'reprovo'
        : 'abstenho';
    const stars = stance === 'aprovo' ? 5 : stance === 'reprovo' ? 1 : 3;
    const comment = cleanStr(req.body?.comment, 200);
    const idx = dbState.approvals.findIndex((a) => a.userId === me.userId);
    const entry: StoredApproval = { userId: me.userId, stance, stars, comment, createdAt: Date.now() };
    if (idx >= 0) dbState.approvals[idx] = entry;
    else dbState.approvals.push(entry);
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/polls', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const question = cleanStr(req.body?.question, 160);
    const rawOpts = Array.isArray(req.body?.options)
      ? req.body.options.map((o: unknown) => cleanStr(o, 60)).filter(Boolean).slice(0, 4)
      : [];
    if (question.length < 5 || rawOpts.length < 2) {
      res.status(400).json({ error: 'Informe a pergunta e pelo menos 2 opções.' });
      return;
    }
    dbState.polls.unshift({
      id: newId('poll'),
      question,
      options: rawOpts,
      votes: {},
      votedBy: [],
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/polls/:pollId/vote', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me || !requireNotImprisoned(me, res)) return;
    const poll = dbState.polls.find((p) => p.id === req.params.pollId);
    const optionIdx = String(Number(req.body?.optionIndex));
    if (!poll || !poll.options[Number(optionIdx)]) {
      res.status(404).json({ error: 'Pesquisa ou opção não encontrada.' });
      return;
    }
    if (poll.votedBy.includes(me.userId)) {
      res.status(400).json({ error: 'Você já respondeu esta pesquisa.' });
      return;
    }
    poll.votedBy.push(me.userId);
    poll.votes[optionIdx] = (poll.votes[optionIdx] || 0) + 1;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Christmas Gift Hunt
  app.post('/api/christmas-claim', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const giftKey = cleanStr(req.body?.giftKey, 32);
    const locationName = cleanStr(req.body?.locationName, 80);
    const rewardGBP = Math.min(500, Math.max(50, Number(req.body?.rewardGBP) || 200));
    const day = dbState.world.day;
    if (!giftKey) {
      res.status(400).json({ error: 'Presente inválido.' });
      return;
    }
    const already = dbState.christmasClaims.some(
      (c) => c.userId === me.userId && c.day === day && c.giftKey === giftKey
    );
    if (already) {
      res.status(400).json({ error: 'Você já recolheu este presente hoje.' });
      return;
    }
    dbState.christmasClaims.push({
      userId: me.userId,
      day,
      giftKey,
      locationName: locationName || giftKey,
      rewardGBP,
      createdAt: Date.now(),
    });
    me.balanceGBP += rewardGBP;
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Notifications Read & Cleanup (3 days / 72h TTL)
  app.post('/api/notifications/read', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    dbState.notifications = pruneExpiredNotifications(dbState.notifications || []);
    for (const n of dbState.notifications) {
      if ((n.toUserId === 'all' || n.toUserId === me.userId) && !n.readBy.includes(me.userId)) {
        n.readBy.push(me.userId);
      }
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/notifications/cleanup', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const prevLen = (dbState.notifications || []).length;
    dbState.notifications = pruneExpiredNotifications(dbState.notifications || []);
    if (dbState.notifications.length !== prevLen) {
      commitAndBroadcast();
    }
    res.json(buildUserSnapshot(me));
  });

  // Conta Poupança (Savings Account) local API parity
  app.post('/api/banks/savings/open', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (me.savingsAccount?.opened) {
      res.status(400).json({ error: 'Você já possui uma Conta Poupança aberta.' });
      return;
    }
    const bankId = cleanStr(req.body?.bankId, 80);
    dbState.companies = ensurePublicUniversitiesServer(dbState.companies);
    const bank = dbState.companies.find(
      (c) =>
        c.id === bankId &&
        (c.id === NSI_COMPANY_ID_SERVER || c.isPublicSavingsInstitution || (c.authorized && c.sector === 'bank'))
    );
    if (!bank) {
      res.status(404).json({ error: 'Instituição financeira autorizada não encontrada.' });
      return;
    }
    const isNsi = bank.id === NSI_COMPANY_ID_SERVER || Boolean(bank.isPublicSavingsInstitution);
    const now = Date.now();
    me.savingsAccount = {
      opened: true,
      bankId: bank.id,
      bankName: bank.name,
      accountNumber: `${isNsi ? 'NSI' : 'P'}-${String(Math.floor(100000 + Math.random() * 899999))}`,
      balanceGBP: 0,
      totalYieldGBP: 0,
      interestRatePct: bank.savingsInterestRatePct || (isNsi ? 4.25 : 4.0),
      openedAt: now,
      lastYieldAt: now,
    };
    const prevClients = Array.isArray(bank.clients) ? bank.clients : [];
    const wasClient = prevClients.includes(me.userId);
    bank.clients = Array.from(new Set([...prevClients, me.userId]));
    if (!wasClient) {
      bank.totalClientes = Math.max(0, Number(bank.totalClientes ?? prevClients.length) || 0) + 1;
    }
    me.updatedAt = now;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/banks/savings/close', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.savingsAccount?.opened) {
      res.status(400).json({ error: 'Você não possui uma Conta Poupança aberta.' });
      return;
    }
    const bankId = me.savingsAccount.bankId;
    const refund = Math.round((me.savingsAccount.balanceGBP || 0) * 100) / 100;
    me.balanceGBP = Math.round((me.balanceGBP + refund) * 100) / 100;
    me.savingsAccount = undefined;
    const hasCheckingAtBank = getServerBankAccounts(me).some((a) => a.bankId === bankId);
    const bank = dbState.companies.find((c) => c.id === bankId);
    if (bank && !hasCheckingAtBank) {
      const prevClients = Array.isArray(bank.clients) ? bank.clients : [];
      if (prevClients.includes(me.userId)) {
        bank.clients = prevClients.filter((id) => id !== me.userId);
        bank.totalClientes = Math.max(0, (Number(bank.totalClientes ?? prevClients.length) || 1) - 1);
      }
    }
    me.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/banks/savings/move', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.savingsAccount?.opened) {
      res.status(400).json({ error: 'Abra primeiro uma Conta Poupança em um Banco Comercial.' });
      return;
    }
    const action = req.body?.action === 'withdraw' ? 'withdraw' : 'deposit';
    const amt = Math.round(Number(req.body?.amountGBP || 0) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0) {
      res.status(400).json({ error: 'Informe um valor válido em Libras (£).' });
      return;
    }
    if (action === 'deposit' && me.balanceGBP < amt) {
      res.status(400).json({ error: 'Saldo insuficiente na Conta Corrente.' });
      return;
    }
    if (action === 'withdraw' && me.savingsAccount.balanceGBP < amt) {
      res.status(400).json({ error: 'Saldo insuficiente na Conta Poupança.' });
      return;
    }
    const now = Date.now();
    me.balanceGBP = Math.round((action === 'deposit' ? me.balanceGBP - amt : me.balanceGBP + amt) * 100) / 100;
    me.savingsAccount.balanceGBP = Math.round((action === 'deposit' ? me.savingsAccount.balanceGBP + amt : me.savingsAccount.balanceGBP - amt) * 100) / 100;
    if (action === 'deposit' && me.savingsAccount.balanceGBP === amt) {
      me.savingsAccount.lastYieldAt = now;
    }
    dbState.transactions.unshift({
      id: newId('tx'),
      fromId: action === 'deposit' ? me.userId : me.savingsAccount.bankId,
      fromName: action === 'deposit' ? me.politicalName : `${me.savingsAccount.bankName} (Poupança)`,
      toId: action === 'deposit' ? me.savingsAccount.bankId : me.userId,
      toName: action === 'deposit' ? `${me.savingsAccount.bankName} (Poupança)` : me.politicalName,
      amountGBP: amt,
      category: 'savings',
      description: action === 'deposit' ? `Depósito em Conta Poupança — ${me.savingsAccount.bankName}` : `Resgate da Conta Poupança — ${me.savingsAccount.bankName}`,
      claimed: true,
      createdAt: now,
    });
    me.updatedAt = now;
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/banks/savings/yield', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const sa = me.savingsAccount;
    const interval = 60 * 60 * 1000;
    const now = Date.now();
    if (!sa?.opened || sa.balanceGBP <= 0 || now - (sa.lastYieldAt || sa.openedAt) < interval) {
      res.json(null);
      return;
    }
    const periods = Math.min(72, Math.floor((now - (sa.lastYieldAt || sa.openedAt)) / interval));
    const ratePct = sa.interestRatePct || 4.0;
    const periodRate = Math.max(0.0005, ratePct / 100 / 24);
    let sim = sa.balanceGBP;
    for (let i = 0; i < periods; i++) sim *= 1 + periodRate;
    const yieldAdded = Math.round(Math.min(25000, Math.max(0, sim - sa.balanceGBP)) * 100) / 100;
    sa.balanceGBP = Math.round((sa.balanceGBP + yieldAdded) * 100) / 100;
    sa.totalYieldGBP = Math.round((sa.totalYieldGBP + yieldAdded) * 100) / 100;
    sa.lastYieldAt = (sa.lastYieldAt || sa.openedAt) + periods * interval;
    sa.lastYieldAmountGBP = yieldAdded;
    if (yieldAdded > 0) {
      dbState.transactions.unshift({
        id: newId('tx'),
        fromId: sa.bankId,
        fromName: `${sa.bankName} (Poupança)`,
        toId: me.userId,
        toName: me.politicalName,
        amountGBP: yieldAdded,
        category: 'savings_yield',
        description: `Rendimento automático da Conta Poupança (${periods} ciclo(s) · ${ratePct.toFixed(1)}% a.a.)`,
        claimed: true,
        createdAt: now,
      });
      pushNotification(
        me.userId,
        `Rendimento da Poupança · ${sa.bankName}`,
        `Sua Conta Poupança rendeu £${yieldAdded.toFixed(2)} automaticamente.`,
        'more'
      );
    }
    commitAndBroadcast();
    res.json({ snapshot: buildUserSnapshot(me), yieldAdded });
  });

  // Royal Family Admin Routes (Strictly constitutional / moderation — NEVER replaces Commons/Lords/PM/Judiciary!)
  app.post('/api/royal/world', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty) {
      res.status(403).json({ error: 'Apenas a Família Real (Admin) pode ajustar o calendário e proclamações da Coroa.' });
      return;
    }
    const body = req.body || {};
    if (typeof body.monarchName === 'string' && body.monarchName.trim().length >= 2) {
      dbState.world.monarchName = cleanStr(body.monarchName, 120);
    }
    if (typeof body.crownSpeech === 'string') {
      dbState.world.crownSpeech = cleanStr(body.crownSpeech, 800);
    }
    if (typeof body.parliamentDissolved === 'boolean') {
      dbState.world.parliamentDissolved = body.parliamentDissolved;
    }
    if (typeof body.christmasMode === 'boolean') {
      dbState.world.christmasMode = body.christmasMode;
    }
    if (typeof body.day === 'number' && Number.isFinite(body.day) && body.day >= 1) {
      dbState.world.day = Math.floor(body.day);
    }
    if (typeof body.cycle === 'number' && Number.isFinite(body.cycle) && body.cycle >= 1) {
      const nextCycle = Math.floor(body.cycle);
      if (nextCycle > dbState.world.cycle) {
        // Temporary House of Lords mandates / peerage seats expire when a new legislative cycle begins
        dbState.world.lordsSeats = [];
        for (const cit of Object.values(dbState.citizens)) {
          if (cit.lordsMandateCycle && cit.lordsMandateCycle < nextCycle) {
            cit.lordsMandateCycle = undefined;
            if (isPeerageTitleServer(cit.royalTitle)) {
              cit.royalTitle = '';
            }
          }
        }
      }
      dbState.world.cycle = nextCycle;
    }
    if (typeof body.companyFoundationFeeGBP === 'number' && Number.isFinite(body.companyFoundationFeeGBP) && body.companyFoundationFeeGBP >= 0) {
      dbState.world.companyFoundationFeeGBP = Math.round(body.companyFoundationFeeGBP);
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Vacate / Moderate citizen, appoint Royal Family members, verified seal, or grant Royal Honour / Privy Purse
  app.post('/api/royal/citizen', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    const canGrantTitle = Boolean(me.isRoyalty || me.isRoyalMember);
    if (!canGrantTitle) {
      res.status(403).json({ error: 'Apenas a Família Real pode conceder títulos e honrarias.' });
      return;
    }
    const target = dbState.citizens[cleanStr(req.body?.userId, 64)];
    if (!target) {
      res.status(404).json({ error: 'Cidadão não encontrado.' });
      return;
    }
    if (!me.isRoyalty && target.isRoyalty) {
      res.status(403).json({ error: 'Somente o Monarca administra a própria conta soberana.' });
      return;
    }

    if (req.body?.revokeAllTitles === true) {
      if (!me.isRoyalty) {
        res.status(403).json({ error: 'Apenas o Monarca pode revogar todos os títulos.' });
        return;
      }
      target.royalTitle = '';
      if (!target.isRoyalty) {
        target.royalHouseRole = '';
        target.isRoyalMember = false;
      }
      target.roleBadge = 'Cidadão Eleitor';
      target.lordsMandateCycle = undefined;
      dbState.world.lordsSeats = dbState.world.lordsSeats.filter((s) => !(s.userId === target.userId && s.roleTitle));
    }

    if (typeof req.body?.royalTitle === 'string') {
      const nextTitle = cleanStr(req.body.royalTitle, 80);
      const prevTitle = target.royalTitle || '';
      target.royalTitle = nextTitle;
      if (isPeerageTitleServer(nextTitle)) {
        target.lordsMandateCycle = dbState.world.cycle;
        if (!dbState.world.lordsSeats.some((s) => s.userId === target.userId)) {
          dbState.world.lordsSeats.push({
            userId: target.userId,
            nome: target.politicalName,
            party: target.party,
            nation: target.nation,
            constituency: target.constituency,
            roleTitle: nextTitle,
            appointedDay: dbState.world.day,
          });
        }
      } else {
        target.lordsMandateCycle = undefined;
        dbState.world.lordsSeats = dbState.world.lordsSeats.filter((s) => !(s.userId === target.userId && s.roleTitle));
        if (!nextTitle && !target.isRoyalty && target.royalHouseRole === prevTitle) {
          target.royalHouseRole = '';
          target.isRoyalMember = false;
        }
      }
      dbState.gazette.unshift({
        id: newId('gaz'),
        type: 'royal_proclamation',
        title: `Honraria da Coroa: ${target.politicalName}`,
        body: nextTitle
          ? `${me.politicalName} (Família Real) concedeu o título de "${nextTitle}" a ${target.politicalName}.`
          : `${me.politicalName} removeu o título honorífico de ${target.politicalName}.`,
        authorId: me.userId,
        authorName: me.politicalName,
        createdAt: Date.now(),
      });
      if (dbState.gazette.length > 80) dbState.gazette.length = 80;
    }

    if (typeof req.body?.verified === 'boolean') {
      if (!me.isRoyalty) {
        res.status(403).json({ error: 'Apenas o Monarca Administrador concede o selo verificado.' });
        return;
      }
      target.verified = req.body.verified;
    }

    if (typeof req.body?.isRoyalMember === 'boolean') {
      if (!me.isRoyalty) {
        res.status(403).json({ error: 'Apenas o Monarca Administrador pode incluir membros na Casa Real.' });
        return;
      }
      if (!target.isRoyalty) {
        target.isRoyalMember = req.body.isRoyalMember;
        if (!req.body.isRoyalMember) {
          target.royalHouseRole = '';
        }
      }
    }

    if (typeof req.body?.royalHouseRole === 'string') {
      if (!me.isRoyalty) {
        res.status(403).json({ error: 'Apenas o Monarca Administrador define papéis na Casa Real.' });
        return;
      }
      if (!target.isRoyalty) {
        target.royalHouseRole = cleanStr(req.body.royalHouseRole, 80);
        if (target.royalHouseRole) {
          target.isRoyalMember = true;
          if (!target.royalTitle) target.royalTitle = target.royalHouseRole;
        }
      }
    }

    if (typeof req.body?.grantGBP === 'number' && Number.isFinite(req.body.grantGBP) && req.body.grantGBP > 0) {
      if (!me.isRoyalty) {
        res.status(403).json({ error: 'Apenas o Monarca Administrador libera verba da Bolsa Real.' });
        return;
      }
      const amount = Math.min(50000, req.body.grantGBP);
      target.balanceGBP += amount;
      dbState.transactions.unshift({
        id: newId('tx'),
        fromId: me.userId,
        fromName: 'Bolsa Real · Família Real',
        toId: target.userId,
        toName: target.politicalName,
        amountGBP: amount,
        category: 'royal_grant',
        description: 'Dotação Oficial da Bolsa Real',
        claimed: true,
        createdAt: Date.now(),
      });
    }
    if (typeof req.body?.suspended === 'boolean' && target.userId !== me.userId) {
      if (!me.isRoyalty) {
        res.status(403).json({ error: 'Apenas o Monarca Administrador pode suspender contas.' });
        return;
      }
      target.suspended = req.body.suspended;
    }
    target.updatedAt = Date.now();
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Royal Admin: Accept or Reject new player registrations
  app.post('/api/royal/approval', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty) {
      res.status(403).json({ error: 'Apenas a Família Real (Admin) pode aceitar contas de jogadores.' });
      return;
    }
    const target = dbState.citizens[cleanStr(req.body?.userId, 64)];
    if (!target || target.isRoyalty) {
      res.status(404).json({ error: 'Jogador não encontrado.' });
      return;
    }
    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
    target.approvalStatus = decision;
    target.suspended = decision === 'rejected';
    target.updatedAt = Date.now();

    dbState.gazette.unshift({
      id: newId('gaz'),
      type: 'royal_proclamation',
      title:
        decision === 'approved'
          ? `Novo Cidadão Admitido: ${target.politicalName}`
          : `Cadastro Recusado: ${target.politicalName}`,
      body:
        decision === 'approved'
          ? `A Família Real aceitou o registro político de ${target.politicalName} (${target.party}), agora habilitado para votar e disputar cargos.`
          : `A Administração Real recusou o registro de ${target.politicalName}.`,
      authorId: me.userId,
      authorName: me.politicalName,
      createdAt: Date.now(),
    });
    if (dbState.gazette.length > 80) dbState.gazette.length = 80;

    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/royal/sign-notary-doc', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty) {
      res.status(403).json({ error: 'Apenas Sua Majestade (Administradora) pode apor a Assinatura Real.' });
      return;
    }
    const docId = cleanStr(req.body?.docId, 80);
    const signAll = docId === '__ALL__';
    const now = Date.now();
    const signerLabel = dbState.world.monarchName || me.politicalName || 'Elizabeth II, Regina';
    let signedAny = false;

    for (const d of dbState.notaryDocs) {
      const shouldSign = signAll ? d.signatureStatus !== 'signed' : d.id === docId;
      if (!shouldSign) continue;
      signedAny = true;
      d.crownNumber =
        d.crownNumber ||
        `HMG-CO-${new Date(d.createdAt || now).getFullYear()}-${d.protocol.replace(/\D/g, '').slice(-5).padStart(5, '0')}`;
      const cleanedMonarch = signerLabel
        .replace(/^(sua\s+majestade|s\.?\s*m\.?|h\.?\s*m\.?|rainha|rei|queen|king|príncipe|principe|princesa|prince|princess)\s+/gi, '')
        .trim();
      const firstMonarchToken = cleanedMonarch.split(/[\s,]+/)[0] || 'Regina';
      const passportRoyalSig = `${firstMonarchToken.charAt(0).toUpperCase()}${firstMonarchToken.slice(1).toLowerCase()} R.`;
      d.signatureStatus = 'signed';
      d.royalSignedBy = d.type === 'passaporte' ? passportRoyalSig : signerLabel;
      d.royalSignedAt = now;
      d.royalSealCode =
        d.royalSealCode || `COROA-${d.protocol.replace(/[^A-Z0-9]/gi, '').slice(-6)}-${String(now).slice(-4)}`;

      const holderUid = d.holderUserId || d.involvedUserIds?.[0] || d.authorId;
      if (holderUid && (d.type === 'identidade' || d.type === 'cidadania' || d.type === 'passaporte')) {
        const cit = dbState.citizens[holderUid];
        if (cit && !cit.ukIdNumber) {
          cit.ukIdNumber = formatUkIdNumberServer(cit.userId, cit.createdAt);
        }
      }
      if (holderUid && holderUid !== me.userId) {
        pushNotification(
          holderUid,
          'Documento Assinado pela Monarca',
          `Seu documento "${d.title}" (${d.crownNumber || d.protocol}) recebeu a Assinatura Oficial e o Selo Real da Coroa Britânica.`,
          'profile'
        );
      }
    }

    if (!signedAny) {
      res.status(404).json({ error: signAll ? 'Não há documentos pendentes.' : 'Documento não encontrado.' });
      return;
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/royal/purge-auto-docs', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty) {
      res.status(403).json({ error: 'Apenas a Administradora pode limpar documentos antigos.' });
      return;
    }
    dbState.notaryDocs = dbState.notaryDocs.filter((d) => d.authorId !== 'system');
    const formalIdHolders = new Set<string>();
    for (const d of dbState.notaryDocs) {
      if (d.signatureStatus === 'signed' && (d.type === 'identidade' || d.type === 'cidadania' || d.type === 'passaporte')) {
        const uid = d.holderUserId || d.involvedUserIds?.[0] || d.authorId;
        if (uid) formalIdHolders.add(uid);
      }
    }
    for (const cit of Object.values(dbState.citizens)) {
      if (!formalIdHolders.has(cit.userId)) {
        cit.ukIdNumber = '';
      }
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  app.post('/api/admin/purge-test-bar', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty) {
      res.status(403).json({ error: 'Somente a Administradora / Casa Real pode limpar registros de teste da Ordem.' });
      return;
    }
    dbState.barExams = (dbState.barExams || []).filter((ex: any) => {
      const t = String(ex?.title || '').trim();
      return !(/^teste$/i.test(t) || /^exame\s+da\s+ordem\s*[-:]\s*teste$/i.test(t));
    });
    dbState.gazette = (dbState.gazette || []).filter((g) => {
      const t = String(g?.title || '').trim();
      if (/^Edital do Exame da Ordem:\s*Teste$/i.test(t)) return false;
      if (/^Aprova[cç][aã]o na Ordem dos Advogados:/i.test(t) && /\bno\s+"Teste"\s+com\b/i.test(g?.body || '')) {
        return false;
      }
      return true;
    });
    for (const ex of dbState.barExams || []) {
      for (const att of ex.attempts || []) {
        if (att.passed && att.userId && dbState.citizens[att.userId] && !dbState.citizens[att.userId].isRoyalty) {
          dbState.citizens[att.userId].approvedBar = true;
          dbState.citizens[att.userId].barApprovedAt = dbState.citizens[att.userId].barApprovedAt || att.submittedAt || Date.now();
        }
      }
    }
    commitAndBroadcast();
    res.json(buildUserSnapshot(me));
  });

  // Runtime Firebase configuration shared across all connected phones
  app.get('/api/firebase-config', (_req: Request, res: Response) => {
    const cfg = loadFirebaseRuntimeConfig();
    res.json({ configured: Boolean(cfg), config: cfg });
  });

  app.post('/api/firebase-config', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty) {
      res.status(403).json({ error: 'Apenas a Família Real (Admin) pode configurar o servidor Firebase.' });
      return;
    }
    const b = req.body || {};
    const apiKey = cleanStr(b.apiKey, 200);
    const authDomain = cleanStr(b.authDomain, 200);
    const projectId = cleanStr(b.projectId, 160);
    const storageBucket = cleanStr(b.storageBucket, 200);
    const messagingSenderId = cleanStr(b.messagingSenderId, 120);
    const appId = cleanStr(b.appId, 200);
    const firestoreDatabaseId = cleanStr(b.firestoreDatabaseId, 160);

    if (!apiKey || !projectId || !appId) {
      res.status(400).json({ error: 'Preencha apiKey, projectId e appId do firebaseConfig.' });
      return;
    }

    const cfg: StoredFirebaseConfig = {
      apiKey,
      authDomain: authDomain || `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket,
      messagingSenderId,
      appId,
      firestoreDatabaseId: firestoreDatabaseId || '',
      updatedAt: Date.now(),
    };
    saveFirebaseRuntimeConfig(cfg);
    broadcastFirebaseConfig(cfg);
    res.json({ ok: true, configured: true, config: cfg });
  });

  app.delete('/api/firebase-config', (req: Request, res: Response) => {
    const me = requireAuth(req, res);
    if (!me) return;
    if (!me.isRoyalty) {
      res.status(403).json({ error: 'Apenas a Família Real (Admin) pode remover a configuração do Firebase.' });
      return;
    }
    clearFirebaseRuntimeConfig();
    broadcastFirebaseConfig(null);
    res.json({ ok: true, configured: false, config: null });
  });

  // Frontend Vite middleware in dev, or dist/ static in production
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (isProd) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    wsClients.add(ws);
    ws.on('close', () => wsClients.delete(ws));
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Reino Unido multiplayer server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
