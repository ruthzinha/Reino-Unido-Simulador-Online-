import type { NationId, RegionalMinistryId, UniversityDiscipline } from '../data/ukData';
import type { GenderType } from '../utils/gender';
import type {
  AccountabilityJurisdiction,
  AccountabilityVerdict,
  AgoraPost,
  BankInstantKeyType,
  BarEthicsPenalty,
  Bill,
  BudgetAuditOpinion,
  CompanyLegalType,
  CompanyPartner,
  CompanySector,
  CourtCase,
  Election,
  ElectionContestedHouseId,
  ElectionOffice,
  GameSnapshot,
  GazetteEntry,
  InternalElectionInstitutionKey,
  InternalElectionTargetRole,
  JournalCategory,
  LegalArticle,
  LegislativeHouseId,
  MandateDurationsConfig,
  MinutaType,
  NotaryDocument,
  NotaryFeesConfig,
  PostAuthorProfileType,
  SabatinaEntry,
  TaxRatesConfig,
} from '../types/game';
import { isFirebaseConnected, connectFirebaseWithConfig, getDefaultAppletFirebaseConfig } from './firebaseCdn';
import { defaultWorldState } from './firestoreSync';
import {
  fsAcceptPrimeMinisterInvite,
  fsDeclinePrimeMinisterInvite,
  fsAddBillAmendment,
  fsAdvanceElectionPhase,
  fsAuditElectionBallots,
  fsRestoreRealElectionVotes,
  fsSetElectionOneVotePerCandidate,
  fsUpdateElectionHouseTallyRelease,
  type ElectionBallotAuditReport,
  fsAddPoliceInquiryNote,
  fsApplyForOrgan,
  fsAppointCabinetMinister,
  fsAppointDeputyPM,
  fsAppointNotaryStaff,
  fsAppointRegionalDeputyFM,
  fsAppointRegionalMinister,
  fsSubmitMinisterialAppointment,
  fsCosignNiMinisterialAppointment,
  fsSanctionMinisterialAppointment,
  fsRequestMinisterialAppointmentRevision,
  fsApplySavingsYield,
  fsAppointUniversityStaff,
  fsAuthorizeCompany,
  fsAwardPublicTender,
  fsBankLoanAction,
  fsConfigureBankParameters,
  fsExecuteLoanCollateral,
  fsRepayBankLoan,
  fsRequestBankLoan,
  fsReviewBankLoanRequest,
  fsCentralBankToggleBankLicense,
  fsCentralBankAuditCommercialBank,
  fsBoostAgoraPost,
  fsBuyListedProperty,
  fsBuyProperty,
  fsClaimDailyIncome,
  fsCastElectionBallot,
  fsCastUnifiedBallotPaper,
  type UnifiedBallotReceipt,
  fsChargePropertyRent,
  fsCheckPlayerApproval,
  fsClaimChristmasGift,
  fsClaimHouseSpeaker,
  fsRemoveHouseSpeaker,
  fsClaimOrAssignOrganLeadership,
  fsClaimRegionalViceSpeaker,
  fsCleanupExpiredNotifications,
  fsCleanupExpiredPosts,
  fsCloseSessionAndGenerateMinutes,
  fsCoalitionPropose,
  fsCoalitionRespond,
  fsCommentAgoraPost,
  fsCompanyAction,
  fsCompleteCourseOrBar,
  fsCreateAgoraPost,
  fsCreateAuditReport,
  fsSubmitAccountabilityReport,
  fsJudgeAccountabilityReport,
  fsCreateCompany,
  fsDepositCompanyCash,
  fsDistributeCompanyDividends,
  fsLaunchCompanyIPO,
  fsTradeStock,
  fsCrownInvitePrimeMinister,
  fsRequestIncorporationCertificate,
  fsAuthorizeIncorporationCertificate,
  fsCreateCPI,
  fsCreateElection,
  fsCreateExecutiveDecree,
  fsCreateLegislativeSession,
  fsCreateMinuta,
  fsCreateNotaryDoc,
  fsCreateOpinionPoll,
  fsCreatePublicTender,
  fsCreateRegionalCommittee,
  fsCreateRegionalMinuta,
  fsCreateRegionalOpenContract,
  fsCreateUniversityCourse,
  fsDecideCpsComplaint,
  fsDeleteAgoraPost,
  fsDeleteChatMessage,
  fsDeleteMyAccount,
  fsDrawOfficialLottery,
  fsEnrollUniversityCourse,
  fsEnsureLotteryDistribution,
  fsExecuteRegionalMinistryAction,
  fsFileCourtCase,
  fsFinalizeUniversityCourse,
  fsGradeCourseStudent,
  fsImprisonCitizen,
  fsJoinOrReportRegionalCommittee,
  fsJudgeElectionCandidate,
  fsEvictPropertyTenant,
  fsLeaveOfficialResidence,
  fsLeaveRentedProperty,
  fsLikeAgoraPost,
  fsManageLotteryBoard,
  fsManagePropertyRental,
  fsManagePropertySale,
  fsMarkNotificationsRead,
  fsMarkSessionAttendance,
  fsMoveIntoProperty,
  fsMoveBankSavings,
  fsMoveSavingsGilts,
  fsNominateSabatina,
  fsNotaryDivorce,
  fsNotaryFiliation,
  fsNotaryMarriagePropose,
  fsNotaryMarriageRespond,
  fsNotarySurname,
  fsCreateInstantKey,
  fsDeleteInstantKey,
  fsCloseBankAccount,
  fsCloseSavingsAccount,
  fsOpenBankAccount,
  fsOpenBrokerageAccount,
  fsOpenPoliceInquiry,
  fsOpenSavingsAccount,
  fsOpenSessionVoting,
  fsPartyAffiliate,
  fsPartyAlliance,
  fsPartyAllianceAction,
  fsSetPartyVoteSplit,
  fsSetPartyVoteSplitBatch,
  fsSetPartyEndorsement,
  fsPartyBoardCandidate,
  fsPartyBoardClose,
  fsPartyBoardOpen,
  fsPartyBoardResign,
  fsPartyBoardVote,
  fsPayBudgetPayroll,
  fsPayRegionalBudgetPayroll,
  fsPinAgoraPost,
  fsPlaceLotteryBet,
  fsProposeBill,
  fsProposeBudget,
  fsProposeRegionalBudget,
  fsProposeRegionalNoConfidence,
  fsPublishCentralBankMinute,
  fsPublishGazette,
  fsRegionalSpeakerElectionAction,
  fsAdminRegisterElectionCandidate,
  fsRegisterAsCandidate,
  fsWithdrawCandidacy,
  fsDeleteNotaryCertificate,
  fsRegisterBirthCertificate,
  fsRegisterCitizen,
  fsReleaseCitizen,
  fsRentListedProperty,
  fsRepostAgoraPost,
  fsRepresentCourtCase,
  fsRequestSibling,
  fsResignOffice,
  fsRespondRegionalSummon,
  fsRespondSibling,
  fsPurgeLegacyAutoDocuments,
  fsReviewBudgetByAudit,
  fsReviewMinuta,
  fsReviewRegionalMinuta,
  fsRevokeExecutiveDecree,
  fsNotarySignDoc,
  fsRoyalApproveCitizen,
  fsRoyalSignNotaryDoc,
  fsRoyalUpdateCitizen,
  fsRoyalUpdateWorld,
  fsRuleCourtCase,
  fsSanctionOrVetoRegionalBill,
  fsSendBankTransfer,
  fsSendChatMessage,
  fsSetBankRate,
  fsSetPrimaryBankAccount,
  fsSubmitApprovalRating,
  fsSubmitCpsComplaint,
  fsSubmitElectoralComplaint,
  fsJudgeElectoralComplaint,
  fsSubmitTenderProposal,
  fsSummonRegionalSecretary,
  fsSupportCPI,
  fsSupremeCourtAnnulLaw,
  fsSupremeCourtRevokeMandate,
  fsToggleFollowCitizen,
  fsUpdateBillStatus,
  fsUpdateCompanyRecord,
  fsUpdateElectionCalendar,
  fsUpdateMyProfile,
  fsUpdateNotaryFees,
  fsUpdateRegionalTaxRates,
  fsUpdateTaxRates,
  fsUpdateUniversitySettings,
  fsVoteBillAmendment,
  fsVoteBudget,
  fsVoteOnBill,
  fsVoteOpinionPoll,
  fsVoteRegionalBudget,
  fsVoteRegionalNoConfidence,
  fsVoteSabatina,
  fsOpenInternalElection,
  fsUpdateInternalElectionPhase,
  fsRegisterInternalCandidate,
  fsCastInternalBallot,
  fsCloseInternalElection,
  fsOpenPartyRebellion,
  fsVotePartyRebellion,
  fsCandidatePartyLeadership,
  fsVotePartyLeadership,
  fsFinalizePartyLeadershipElection,
  fsOpenCommonsNoConfidence,
  fsVoteCommonsNoConfidence,
  fsSendGovernmentFormationInvite,
  fsRespondGovernmentFormationInvite,
  fsDeclareGovernmentSupport,
  fsCheckAutoResolvePmSuccession,
  fsUpdateMandateDurations,
  fsCreateFictionalPerson,
  fsDeleteFictionalPerson,
  fsAdminDeleteNotaryDoc,
  fsAdminDeleteBill,
  fsAdminDeleteDecree,
  fsAdminDeleteGazetteEntry,
  fsAdminPurgeTestBarRecords,
  fsAdminDeleteSessionMinute,
  fsAdminDeleteDiploma,
  fsAdminDeleteLegacyCourse,
  fsUpdateCitizenCover,
  fsSyncRecoveredProfileMedia,
  fsUpdateCompanyMedia,
  fsManageCompanyEmployee,
  fsCompanyTransferCash,
  fsCompanyChangeBank,
  fsCompanyIssueInvoice,
  fsCompanyCreateRole,
  fsCompanyStockManage,
  fsCompanyAddPartner,
  fsCompanyCreditAction,
  fsCompanyAssumeGovPlant,
  fsCompanyBuildProperty,
  fsCompanyManageProperty,
  fsCreateBarExam,
  fsCloseBarExam,
  fsSubmitBarExamAttempt,
  fsReportAuditIrregularity,
  fsJudgeBarEthics,
  fsPublishBarNote,
  fsSignBarLicense,
} from './firestoreActions';
import {
  fetchFirestoreSnapshotOnce,
  getLatestFirestoreSnapshot,
  readStoredPlayerUid,
  writeStoredPlayerUid,
} from './firestoreSync';

async function apiRequest<T>(_path: string, _method: string, _token?: any, _body?: any): Promise<T> {
  throw new Error('Operação sem suporte em modo 100% client-side Firebase.');
}

async function ensureFirebase() {
  if (!isFirebaseConnected()) {
    try {
      await connectFirebaseWithConfig(getDefaultAppletFirebaseConfig());
    } catch {
      // ignore
    }
  }
}

export async function fetchWorldState(token?: string | null): Promise<GameSnapshot> {
  await ensureFirebase();
  if (isFirebaseConnected()) {
    const cached = getLatestFirestoreSnapshot();
    if (cached) return cached;
    return fetchFirestoreSnapshotOnce(() => readStoredPlayerUid());
  }
  const localRaw = window.localStorage.getItem('reino_unido_local_citizen_v1');
  if (localRaw) {
    try {
      const localCitizen = JSON.parse(localRaw);
      return {
        adminClaimed: true,
        currentUser: localCitizen,
        citizens: [localCitizen],
        world: defaultWorldState(),
        bills: [],
        cpis: [],
        elections: [],
        gazette: [],
        posts: [],
        chats: {},
        courtCases: [],
        companies: [],
        transactions: [],
        notaryDocs: [],
        approvals: [],
        polls: [],
        lotteryTickets: [],
        claims: [],
        notifications: [],
      };
    } catch {}
  }
  throw new Error('Não foi possível conectar ao Firebase. Verifique a conexão com a internet.');
}

export interface RegisterPayload {
  name?: string;
  email?: string;
  gender?: GenderType;
  party?: string;
  nation?: NationId;
  constituency?: string;
  avatar?: string;
  avatarUrl?: string;
  slogan?: string;
  adminPasscode?: string;
  claimRoyalAdmin?: boolean;
  deviceId?: string;
}

export async function registerCitizen(payload: RegisterPayload, token?: string | null): Promise<GameSnapshot> {
  await ensureFirebase();
  if (!isFirebaseConnected()) {
    throw new Error('Não foi possível conectar ao Firebase. Verifique a configuração.');
  }
  return fsRegisterCitizen(payload);
}

export async function checkPlayerApproval(
  userId: string,
  email?: string,
  token?: string | null
): Promise<GameSnapshot | null> {
  await ensureFirebase();
  if (!isFirebaseConnected()) {
    return null;
  }
  return fsCheckPlayerApproval(userId, email);
}

export async function logoutSession(_token?: string | null): Promise<{ ok: boolean }> {
  writeStoredPlayerUid(null);
  window.localStorage.removeItem('reino_unido_local_citizen_v1');
  try {
    const { auth } = await import('../firebase');
    await auth.signOut();
  } catch {
    // ignore
  }
  return { ok: true };
}

export function updateMyProfile(
  patch: {
    politicalName: string;
    gender?: GenderType;
    handle?: string;
    party: string;
    nation: NationId;
    constituency: string;
    slogan: string;
    bio: string;
    avatar: string;
    avatarUrl?: string;
    coverUrl?: string;
    coverPosition?: 'top' | 'upper' | 'center';
    removeAvatar?: boolean;
    removeCover?: boolean;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateMyProfile(patch);
  return apiRequest<GameSnapshot>('/api/profile', 'POST', token, patch);
}

export function resignOffice(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsResignOffice();
  return apiRequest<GameSnapshot>('/api/profile/resign', 'POST', token, {});
}

export async function deleteMyAccount(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDeleteMyAccount();
  const res = await apiRequest<GameSnapshot>('/api/account', 'DELETE', token);
  writeStoredPlayerUid(null);
  return res;
}

export function toggleFollowCitizen(targetId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsToggleFollowCitizen(targetId);
  return apiRequest<GameSnapshot>(`/api/citizens/${targetId}/follow`, 'POST', token, {});
}

export function completeAcademicCourse(courseId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompleteCourseOrBar('course', courseId);
  return apiRequest<GameSnapshot>('/api/education', 'POST', token, { kind: 'course', courseId });
}

export function passBarExam(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompleteCourseOrBar('bar');
  return apiRequest<GameSnapshot>('/api/education', 'POST', token, { kind: 'bar' });
}

export function proposeBill(
  payload: {
    title: string;
    summary: string;
    category: Bill['category'];
    chamber: Bill['chamber'];
    nationScope: 'uk' | NationId;
    articles?: LegalArticle[];
    formattedText?: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsProposeBill(payload);
  return apiRequest<GameSnapshot>('/api/bills', 'POST', token, payload);
}

export function voteOnBill(
  billId: string,
  choice: 'aye' | 'no' | 'abstain',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsVoteOnBill(billId, choice);
  return apiRequest<GameSnapshot>(`/api/bills/${billId}/vote`, 'POST', token, { choice });
}

export function updateBillStatus(
  billId: string,
  status: Bill['status'],
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateBillStatus(billId, status);
  return apiRequest<GameSnapshot>(`/api/bills/${billId}/status`, 'POST', token, { status });
}

export function claimHouseSpeaker(
  house: 'commons' | 'lords',
  role: 'president' | 'vice' = 'president',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsClaimHouseSpeaker(house, role);
  return apiRequest<GameSnapshot>('/api/parliament/speaker', 'POST', token, { house, role });
}

export function removeHouseSpeaker(
  house: 'commons' | 'lords',
  role: 'president' | 'vice' = 'president',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRemoveHouseSpeaker(house, role);
  return apiRequest<GameSnapshot>('/api/parliament/speaker', 'DELETE', token, { house, role });
}

export function createCPI(
  payload: { title: string; target: string; reason: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateCPI(payload);
  return apiRequest<GameSnapshot>('/api/cpis', 'POST', token, payload);
}

export function supportCPI(cpiId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSupportCPI(cpiId);
  return apiRequest<GameSnapshot>(`/api/cpis/${cpiId}/support`, 'POST', token, {});
}

export function appointCabinetMinister(
  ministryId: string,
  userId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAppointCabinetMinister(ministryId, userId);
  return apiRequest<GameSnapshot>('/api/cabinet', 'POST', token, { ministryId, userId });
}

export function createExecutiveDecree(
  payload: {
    title: string;
    body: string;
    scope: 'uk' | NationId;
    articles?: LegalArticle[];
    formattedText?: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateExecutiveDecree(payload);
  return apiRequest<GameSnapshot>('/api/decrees', 'POST', token, payload);
}

export function revokeExecutiveDecree(decreeId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRevokeExecutiveDecree(decreeId);
  return apiRequest<GameSnapshot>(`/api/decrees/${decreeId}/revoke`, 'POST', token, {});
}

export function createLegislativeSession(
  payload: {
    house: LegislativeHouseId;
    title: string;
    scheduledDate: string;
    scheduledTime: string;
    agendaBillIds?: string[];
    agendaNotes?: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateLegislativeSession(payload);
  return apiRequest<GameSnapshot>('/api/sessions', 'POST', token, payload);
}

export function markSessionAttendance(sessionId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsMarkSessionAttendance(sessionId);
  return apiRequest<GameSnapshot>(`/api/sessions/${sessionId}/attendance`, 'POST', token, {});
}

export function openSessionVoting(sessionId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsOpenSessionVoting(sessionId);
  return apiRequest<GameSnapshot>(`/api/sessions/${sessionId}/open-voting`, 'POST', token, {});
}

export function closeSessionAndGenerateMinutes(sessionId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCloseSessionAndGenerateMinutes(sessionId);
  return apiRequest<GameSnapshot>(`/api/sessions/${sessionId}/close`, 'POST', token, {});
}

export function createMinuta(
  payload: {
    type: MinutaType;
    ministryId: string;
    title: string;
    body: string;
    scope?: 'uk' | NationId;
    targetUserId?: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateMinuta(payload);
  return apiRequest<GameSnapshot>('/api/minutas', 'POST', token, payload);
}

export function reviewMinuta(
  minutaId: string,
  decision: 'approved' | 'rejected',
  pmNote?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsReviewMinuta(minutaId, decision, pmNote);
  return apiRequest<GameSnapshot>(`/api/minutas/${minutaId}/review`, 'POST', token, { decision, pmNote });
}

export function createPublicTender(
  payload: { title: string; description: string; budgetGBP: number; scope: 'uk' | NationId },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreatePublicTender(payload);
  return apiRequest<GameSnapshot>('/api/tenders', 'POST', token, payload);
}

export function submitTenderProposal(
  tenderId: string,
  payload: { companyId: string; bidGBP: number; note: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSubmitTenderProposal(tenderId, payload);
  return apiRequest<GameSnapshot>(`/api/tenders/${tenderId}/propose`, 'POST', token, payload);
}

export function awardPublicTender(
  tenderId: string,
  proposalId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAwardPublicTender(tenderId, proposalId);
  return apiRequest<GameSnapshot>(`/api/tenders/${tenderId}/award`, 'POST', token, { proposalId });
}

export function applyForOrgan(
  organKey: 'supremeCourt' | 'cps' | 'scotlandYard' | 'auditOffice' | 'electoralCommission' | 'monetaryCommittee',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsApplyForOrgan(organKey);
  return apiRequest<GameSnapshot>(`/api/organs/${organKey}/apply`, 'POST', token, {});
}

export function nominateSabatina(
  userId: string,
  organ: SabatinaEntry['organ'] = 'supremeCourt',
  companyId?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsNominateSabatina(userId, organ, companyId);
  return apiRequest<GameSnapshot>('/api/sabatinas/nominate', 'POST', token, { userId, organ, companyId });
}

export function nominateSupremeCourtSabatina(userId: string, token?: string | null): Promise<GameSnapshot> {
  return nominateSabatina(userId, 'supremeCourt', undefined, token);
}

export function voteSabatina(sabId: string, approve: boolean, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsVoteSabatina(sabId, approve);
  return apiRequest<GameSnapshot>(`/api/sabatinas/${sabId}/vote`, 'POST', token, { approve });
}

export function fileCourtCase(
  payload: {
    title: string;
    type: CourtCase['type'];
    defendantName: string;
    targetUserId?: string;
    summary: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsFileCourtCase(payload);
  return apiRequest<GameSnapshot>('/api/court-cases', 'POST', token, payload);
}

export function representCourtCase(
  caseId: string,
  side: 'plaintiff' | 'defense',
  brief?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRepresentCourtCase(caseId, side, brief);
  return apiRequest<GameSnapshot>(`/api/court-cases/${caseId}/represent`, 'POST', token, { side, brief });
}

export function ruleCourtCase(
  caseId: string,
  ruling: string,
  token?: string | null,
  opts?: {
    sentencePrisonDays?: number;
    releasePrisoner?: boolean;
    rulingDocUrl?: string;
    rulingPdfName?: string;
    rulingPdfDataUrl?: string;
  }
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRuleCourtCase(caseId, ruling, opts);
  return apiRequest<GameSnapshot>(`/api/court-cases/${caseId}/rule`, 'POST', token, {
    ruling,
    sentencePrisonDays: opts?.sentencePrisonDays,
    releasePrisoner: opts?.releasePrisoner,
    rulingDocUrl: opts?.rulingDocUrl,
    rulingPdfName: opts?.rulingPdfName,
    rulingPdfDataUrl: opts?.rulingPdfDataUrl,
  });
}

export function createElection(
  payload: {
    title: string;
    office: ElectionOffice;
    nationScope: 'uk' | NationId;
    contestedHouses?: ('commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland')[];
    candidacyStart?: string;
    candidacyEnd?: string;
    judgmentStart?: string;
    judgmentEnd?: string;
    campaignStart?: string;
    campaignEnd?: string;
    votingStart?: string;
    votingEnd?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateElection(payload);
  return apiRequest<GameSnapshot>('/api/elections', 'POST', token, payload);
}

export function registerAsCandidate(
  electionId: string,
  manifesto: string,
  token?: string | null,
  houseId?: 'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland'
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRegisterAsCandidate(electionId, manifesto, houseId);
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/candidate`, 'POST', token, { manifesto, houseId });
}

export function withdrawCandidacy(
  electionId: string,
  token?: string | null,
  houseId?: 'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland'
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsWithdrawCandidacy(electionId, houseId);
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/candidate`, 'DELETE', token, { houseId });
}

export function adminRegisterElectionCandidate(
  electionId: string,
  candidateUserId: string,
  houseId: 'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland',
  token?: string | null,
  manifesto = '',
  initialStatus: 'pending' | 'approved' = 'pending'
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsAdminRegisterElectionCandidate(
      electionId,
      candidateUserId,
      houseId,
      manifesto,
      initialStatus
    );
  }
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/candidate/admin`, 'POST', token, {
    candidateUserId,
    houseId,
    manifesto,
    initialStatus,
  });
}

export function castElectionBallot(
  electionId: string,
  candidateId: string,
  token?: string | null,
  houseId?: 'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland'
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCastElectionBallot(electionId, candidateId, houseId);
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/vote`, 'POST', token, { candidateId, houseId });
}

export type { UnifiedBallotReceipt };

export function castUnifiedBallotPaper(
  electionId: string,
  selections: Partial<Record<'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland', string>>,
  token?: string | null
): Promise<{ snapshot: GameSnapshot; receipt: UnifiedBallotReceipt }> {
  if (isFirebaseConnected()) return fsCastUnifiedBallotPaper(electionId, selections);
  return apiRequest<{ snapshot: GameSnapshot; receipt: UnifiedBallotReceipt }>(
    `/api/elections/${electionId}/ballot-paper`,
    'POST',
    token,
    { selections }
  );
}

export function advanceElectionPhase(
  electionId: string,
  status: Election['status'],
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAdvanceElectionPhase(electionId, status);
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/phase`, 'POST', token, { status });
}

export function setElectionOneVotePerCandidate(
  electionId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSetElectionOneVotePerCandidate(electionId);
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/phase`, 'POST', token, {
    status: 'finished',
    forceOneVotePerCandidate: true,
  });
}

export function restoreRealElectionVotes(
  electionId: string,
  applyZeroVoteFloor: boolean,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsRestoreRealElectionVotes(electionId, applyZeroVoteFloor);
  }
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/phase`, 'POST', token, {
    status: 'finished',
    applyZeroVoteFloor,
  });
}

export function auditElectionBallots(
  electionId: string
): Promise<ElectionBallotAuditReport> {
  if (isFirebaseConnected()) return fsAuditElectionBallots(electionId);
  throw new Error('A auditoria direta da urna está disponível apenas no banco de dados online.');
}

export function updateElectionHouseTallyRelease(
  electionId: string,
  houseId: ElectionContestedHouseId,
  payload: { released?: boolean; releaseAt?: string; announce?: boolean },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsUpdateElectionHouseTallyRelease(electionId, houseId, payload);
  }
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/tally-release`, 'POST', token, {
    houseId,
    ...payload,
  });
}

export function updateElectionCalendar(
  electionId: string,
  payload: {
    title?: string;
    candidacyStart?: string;
    candidacyEnd?: string;
    judgmentStart?: string;
    judgmentEnd?: string;
    campaignStart?: string;
    campaignEnd?: string;
    votingStart?: string;
    votingEnd?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateElectionCalendar(electionId, payload);
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/calendar`, 'POST', token, payload);
}

export function judgeElectionCandidate(
  electionId: string,
  candidateUserId: string,
  decision: 'approved' | 'rejected' | 'revoked',
  reason: string,
  token?: string | null,
  houseId?: 'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland'
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsJudgeElectionCandidate(electionId, candidateUserId, decision, reason, houseId);
  return apiRequest<GameSnapshot>(`/api/elections/${electionId}/judge`, 'POST', token, {
    candidateUserId,
    decision,
    reason,
    houseId,
  });
}

export function setBankRate(bankRate: number, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSetBankRate(bankRate);
  return apiRequest<GameSnapshot>('/api/economy/rate', 'POST', token, { bankRate });
}

export function publishCentralBankMinute(
  payload: { title: string; summary: string; docUrl?: string; pdfName?: string; pdfDataUrl?: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPublishCentralBankMinute(payload);
  return apiRequest<GameSnapshot>('/api/economy/minutes', 'POST', token, payload);
}

export function supremeCourtRevokeMandate(
  targetUserId: string,
  reason: string,
  token?: string | null,
  opts?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSupremeCourtRevokeMandate(targetUserId, reason, opts);
  return apiRequest<GameSnapshot>('/api/court/revoke-mandate', 'POST', token, { targetUserId, reason, ...(opts || {}) });
}

export function supremeCourtAnnulLaw(
  kind: 'bill' | 'decree',
  targetId: string,
  reason: string,
  token?: string | null,
  opts?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSupremeCourtAnnulLaw(kind, targetId, reason, opts);
  return apiRequest<GameSnapshot>('/api/court/annul-law', 'POST', token, { kind, targetId, reason, ...(opts || {}) });
}

export function submitCpsComplaint(
  payload: {
    title: string;
    targetUserId?: string;
    targetName: string;
    summary: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSubmitCpsComplaint(payload);
  return apiRequest<GameSnapshot>('/api/cps/complaints', 'POST', token, payload);
}

export function decideCpsComplaint(
  complaintId: string,
  action: 'accept' | 'reject' | 'send_to_police' | 'indict',
  note: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDecideCpsComplaint(complaintId, action, note);
  return apiRequest<GameSnapshot>(`/api/cps/complaints/${complaintId}/decide`, 'POST', token, { action, note });
}

export function submitElectoralComplaint(
  payload: {
    violationType: 'boca_de_urna' | 'propaganda_irregular' | 'compra_votos_abuso' | 'desinformacao_eleitoral';
    electionId?: string;
    targetUserId?: string;
    targetName: string;
    summary: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSubmitElectoralComplaint(payload);
  return apiRequest<GameSnapshot>('/api/electoral/complaints', 'POST', token, payload);
}

export function judgeElectoralComplaint(
  complaintId: string,
  decision: 'archived' | 'warning' | 'revoked' | 'ineligible',
  note: string,
  options?: { sendCopyToCps?: boolean; ineligibleDays?: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsJudgeElectoralComplaint(complaintId, decision, note, options);
  return apiRequest<GameSnapshot>(`/api/electoral/complaints/${complaintId}/judge`, 'POST', token, {
    decision,
    note,
    ...(options || {}),
  });
}

export function openPoliceInquiry(
  payload: {
    title: string;
    targetUserId?: string;
    targetName: string;
    summary: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsOpenPoliceInquiry(payload);
  return apiRequest<GameSnapshot>('/api/police/inquiries', 'POST', token, payload);
}

export function addPoliceInquiryNote(
  inquiryId: string,
  text: string,
  outcome: 'note' | 'conclude_cps' | 'archive' = 'note',
  token?: string | null,
  opts?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAddPoliceInquiryNote(inquiryId, text, outcome, opts);
  return apiRequest<GameSnapshot>(`/api/police/inquiries/${inquiryId}/note`, 'POST', token, {
    text,
    outcome,
    ...(opts || {}),
  });
}

export function createAuditReport(
  payload: {
    targetType: 'ministry' | 'treasury' | 'tender';
    targetLabel: string;
    ministryId?: string;
    verdict: 'regular' | 'reservations' | 'irregular';
    summary: string;
    amountAuditedGBP?: number;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateAuditReport(payload);
  return apiRequest<GameSnapshot>('/api/audit/reports', 'POST', token, payload);
}

export function submitAccountabilityReport(
  payload: {
    jurisdiction: AccountabilityJurisdiction;
    revenueGBP: number;
    executedExpensesGBP: number;
    transfersGBP: number;
    netBalanceGBP: number;
    budgetReferenceGBP: number;
    justification: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSubmitAccountabilityReport(payload);
  return apiRequest<GameSnapshot>('/api/audit/accountability', 'POST', token, payload);
}

export function judgeAccountabilityReport(
  payload: {
    reportId: string;
    verdict: Exclude<AccountabilityVerdict, 'pending'>;
    rulingNote: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsJudgeAccountabilityReport(payload);
  return apiRequest<GameSnapshot>('/api/audit/accountability/judge', 'POST', token, payload);
}

export function reviewBudgetByAudit(
  budgetId: string,
  verdict: BudgetAuditOpinion['verdict'],
  summary: string,
  token?: string | null,
  opts?: { docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsReviewBudgetByAudit(budgetId, verdict, summary, opts);
  return apiRequest<GameSnapshot>('/api/audit/budget-review', 'POST', token, {
    budgetId,
    verdict,
    summary,
    ...(opts || {}),
  });
}

export function reportAuditIrregularity(
  payload: {
    title: string;
    targetName: string;
    targetUserId?: string;
    amountGBP?: number;
    summary: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsReportAuditIrregularity(payload);
  return apiRequest<GameSnapshot>('/api/audit/represent-irregularity', 'POST', token, payload);
}

export function createAgoraPost(
  content: string,
  tag: AgoraPost['tag'],
  token?: string | null,
  imageUrl?: string,
  journalCompanyId?: string,
  opts?: {
    postAsType?: PostAuthorProfileType;
    postAsId?: string;
    journalCategory?: JournalCategory;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  }
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateAgoraPost(content, tag, imageUrl, journalCompanyId, opts);
  return apiRequest<GameSnapshot>('/api/posts', 'POST', token, {
    content,
    tag,
    imageUrl,
    journalCompanyId,
    ...(opts || {}),
  });
}

export function cleanupExpiredPosts(token?: string | null): Promise<GameSnapshot | null> {
  if (isFirebaseConnected()) return fsCleanupExpiredPosts();
  return apiRequest<GameSnapshot | null>('/api/posts/cleanup', 'POST', token, {});
}

export function likeAgoraPost(postId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsLikeAgoraPost(postId);
  return apiRequest<GameSnapshot>(`/api/posts/${postId}/like`, 'POST', token, {});
}

export function commentAgoraPost(
  postId: string,
  text: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCommentAgoraPost(postId, text);
  return apiRequest<GameSnapshot>(`/api/posts/${postId}/comment`, 'POST', token, { text });
}

export function repostAgoraPost(
  postId: string,
  comment: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRepostAgoraPost(postId, comment);
  return apiRequest<GameSnapshot>(`/api/posts/${postId}/repost`, 'POST', token, { comment });
}

export function boostAgoraPost(postId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsBoostAgoraPost(postId);
  return apiRequest<GameSnapshot>(`/api/posts/${postId}/boost`, 'POST', token, {});
}

export function pinAgoraPost(postId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPinAgoraPost(postId);
  return apiRequest<GameSnapshot>(`/api/posts/${postId}/pin`, 'POST', token, {});
}

export function deleteAgoraPost(postId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDeleteAgoraPost(postId);
  return apiRequest<GameSnapshot>(`/api/posts/${postId}`, 'DELETE', token);
}

export function publishGazette(
  type: GazetteEntry['type'],
  title: string,
  body: string,
  token?: string | null,
  opts?: { nationScope?: 'uk' | NationId; docUrl?: string; pdfName?: string; pdfDataUrl?: string }
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPublishGazette(type, title, body, opts);
  return apiRequest<GameSnapshot>('/api/gazette', 'POST', token, { type, title, body, ...(opts || {}) });
}

export function sendChatMessage(
  channelId: string,
  text: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSendChatMessage(channelId, text);
  return apiRequest<GameSnapshot>(`/api/chats/${channelId}`, 'POST', token, { text });
}

export function deleteChatMessage(
  channelId: string,
  messageId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDeleteChatMessage(channelId, messageId);
  return apiRequest<GameSnapshot>(`/api/chats/${channelId}/${messageId}`, 'DELETE', token);
}

export function sendBankTransfer(
  toIdOrKey: string,
  amountGBP: number,
  description: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSendBankTransfer(toIdOrKey, amountGBP, description);
  return apiRequest<GameSnapshot>('/api/bank/transfer', 'POST', token, { toId: toIdOrKey, amountGBP, description });
}

export function createInstantKey(
  keyType: BankInstantKeyType,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateInstantKey(keyType);
  return apiRequest<GameSnapshot>('/api/bank/instant-keys', 'POST', token, { keyType });
}

export function deleteInstantKey(
  keyId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDeleteInstantKey(keyId);
  return apiRequest<GameSnapshot>(`/api/bank/instant-keys/${keyId}`, 'DELETE', token);
}

export function moveSavingsGilts(deltaSavings: number, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsMoveSavingsGilts(deltaSavings);
  return apiRequest<GameSnapshot>('/api/bank/gilts', 'POST', token, { deltaSavings });
}

export function bankLoanAction(
  action: 'borrow' | 'repay',
  amountGBP: number,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsBankLoanAction(action, amountGBP);
  return apiRequest<GameSnapshot>('/api/bank/loan', 'POST', token, { action, amountGBP });
}

export function configureBankParameters(
  bankId: string,
  params: {
    loanInterestRatePct?: number;
    savingsInterestRatePct?: number;
    transferFeeGBP?: number;
    openingFeeGBP?: number;
    commissionPct?: number;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsConfigureBankParameters(bankId, params);
  return apiRequest<GameSnapshot>('/api/bank/configure', 'POST', token, { bankId, params });
}

export function requestBankLoan(
  bankId: string,
  amountGBP: number,
  reason: string,
  token?: string | null,
  options?: { collateralPropertyId?: string; termDays?: number }
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRequestBankLoan(bankId, amountGBP, reason, options);
  return apiRequest<GameSnapshot>('/api/bank/loans/request', 'POST', token, {
    bankId,
    amountGBP,
    reason,
    ...(options || {}),
  });
}

export function reviewBankLoanRequest(
  bankId: string,
  requestId: string,
  decision: 'approved' | 'rejected',
  rejectionReason?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsReviewBankLoanRequest(bankId, requestId, decision, rejectionReason);
  return apiRequest<GameSnapshot>('/api/bank/loans/review', 'POST', token, {
    bankId,
    requestId,
    decision,
    rejectionReason,
  });
}

export function repayBankLoan(
  bankId: string,
  requestId: string,
  amountGBP: number,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRepayBankLoan(bankId, requestId, amountGBP);
  return apiRequest<GameSnapshot>('/api/bank/loans/repay', 'POST', token, {
    bankId,
    requestId,
    amountGBP,
  });
}

export function executeLoanCollateral(
  bankId: string,
  requestId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsExecuteLoanCollateral(bankId, requestId);
  return apiRequest<GameSnapshot>('/api/bank/loans/foreclose', 'POST', token, {
    bankId,
    requestId,
  });
}

export function centralBankToggleBankLicense(
  bankId: string,
  licenseStatus: 'licensed' | 'suspended',
  notes?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCentralBankToggleBankLicense(bankId, licenseStatus, notes);
  return apiRequest<GameSnapshot>('/api/central-bank/license', 'POST', token, {
    bankId,
    licenseStatus,
    notes,
  });
}

export function centralBankAuditCommercialBank(
  bankId: string,
  auditVerdict: 'regular' | 'reservations' | 'warning',
  notes: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCentralBankAuditCommercialBank(bankId, auditVerdict, notes);
  return apiRequest<GameSnapshot>('/api/central-bank/audit', 'POST', token, {
    bankId,
    auditVerdict,
    notes,
  });
}

export function requestIncorporationCertificate(
  sector: CompanySector,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRequestIncorporationCertificate(sector);
  return apiRequest<GameSnapshot>('/api/incorporation/request', 'POST', token, { sector });
}

export function authorizeIncorporationCertificate(
  certId: string,
  decision: 'approve' | 'reject',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAuthorizeIncorporationCertificate(certId, decision);
  return apiRequest<GameSnapshot>(`/api/incorporation/${certId}/authorize`, 'POST', token, { decision });
}

export function authorizeCompany(
  compId: string,
  decision: 'approve' | 'reject',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAuthorizeCompany(compId, decision);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/authorize`, 'POST', token, { decision });
}

export function createCompany(
  name: string,
  certificateId: string,
  token?: string | null,
  options?: { legalType?: CompanyLegalType; partners?: CompanyPartner[]; nation?: NationId }
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateCompany(name, certificateId, options);
  return apiRequest<GameSnapshot>('/api/companies', 'POST', token, {
    name,
    certificateId,
    ...(options || {}),
  });
}

export function launchCompanyIPO(
  compId: string,
  payload: { ticker: string; totalShares: number; initialPriceGBP: number; sharesForSale: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsLaunchCompanyIPO(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/ipo`, 'POST', token, payload);
}

export function updateCompanySharesOffer(
  compId: string,
  availableShares: number,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsUpdateCompanyRecord(compId, (c) => ({ comp: { ...c, availableShares } }));
  }
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/shares-offer`, 'POST', token, { availableShares });
}

export function depositCompanyCash(
  compId: string,
  amountGBP: number,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDepositCompanyCash(compId, amountGBP);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/cash`, 'POST', token, { amountGBP });
}

export function distributeCompanyDividends(
  compId: string,
  amountGBP: number,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDistributeCompanyDividends(compId, amountGBP);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/dividends`, 'POST', token, { amountGBP });
}

export function manageCompanyEmployee(
  compId: string,
  payload: { action: 'hire' | 'fire' | 'payroll'; userId?: string; role?: string; salaryGBP?: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsManageCompanyEmployee(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/employees`, 'POST', token, payload);
}

export function companyTransferCash(
  compId: string,
  payload: { toUserIdOrKey: string; amountGBP: number; description?: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyTransferCash(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/transfer`, 'POST', token, payload);
}

export function companyChangeBank(
  compId: string,
  bankId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyChangeBank(compId, bankId);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/bank`, 'POST', token, { bankId });
}

export function companyIssueInvoice(
  compId: string,
  payload: { description: string; buyerName?: string; amountGBP: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyIssueInvoice(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/invoice`, 'POST', token, payload);
}

export function companyCreateRole(
  compId: string,
  payload: { title: string; defaultSalaryGBP: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyCreateRole(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/roles`, 'POST', token, payload);
}

export function companyStockManage(
  compId: string,
  payload: { action: 'issue' | 'buyback'; shares: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyStockManage(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/stock-manage`, 'POST', token, payload);
}

export function companyAddPartner(
  compId: string,
  payload: { userId: string; percentage: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyAddPartner(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/partners`, 'POST', token, payload);
}

export function companyCreditAction(
  compId: string,
  payload: { mode: 'request_bank' | 'boe_instant' | 'repay'; bankId?: string; amountGBP: number; reason?: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyCreditAction(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/credit`, 'POST', token, payload);
}

export function companyAssumeGovPlant(
  compId: string,
  payload: { plantId: string; plantTitle: string; tenderId?: string; bidGBP?: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyAssumeGovPlant(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/gov-plant`, 'POST', token, payload);
}

export function companyBuildProperty(
  compId: string,
  payload: {
    projectId: string;
    nation: NationId;
    city: string;
    address: string;
    customName?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyBuildProperty(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/build-property`, 'POST', token, payload);
}

export function companyManageProperty(
  compId: string,
  listingId: string,
  payload: {
    mode: 'sale' | 'rent' | 'charge_rent';
    forSale?: boolean;
    salePriceGBP?: number;
    forRent?: boolean;
    rentPriceGBP?: number;
    rentIntervalDays?: number;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyManageProperty(compId, listingId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/properties/${listingId}`, 'POST', token, payload);
}

export function companySaleAction(
  compId: string,
  payload: { action: 'list' | 'unlist' | 'buy'; priceGBP?: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsUpdateCompanyRecord(compId, (c, _snap, me) => {
      if (payload.action === 'list') return { comp: { ...c, forSalePriceGBP: payload.priceGBP || 1000 } };
      if (payload.action === 'unlist') return { comp: { ...c, forSalePriceGBP: null } };
      const price = c.forSalePriceGBP || 1000;
      if (me.balanceGBP < price) throw new Error('Saldo insuficiente.');
      return {
        comp: { ...c, ownerId: me.userId, ownerName: me.politicalName, forSalePriceGBP: null },
        mePatch: { balanceGBP: me.balanceGBP - price },
      };
    });
  }
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/sale`, 'POST', token, payload);
}

export function openBankAccount(compId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsOpenBankAccount(compId);
  return apiRequest<GameSnapshot>(`/api/banks/${compId}/open-account`, 'POST', token, {});
}

export function closeBankAccount(accountId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCloseBankAccount(accountId);
  return apiRequest<GameSnapshot>('/api/banks/close-account', 'POST', token, { accountId });
}

export function setPrimaryBankAccount(accountId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSetPrimaryBankAccount(accountId);
  return apiRequest<GameSnapshot>('/api/banks/primary', 'POST', token, { accountId });
}

export function openSavingsAccount(bankId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsOpenSavingsAccount(bankId);
  return apiRequest<GameSnapshot>('/api/banks/savings/open', 'POST', token, { bankId });
}

export function closeSavingsAccount(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCloseSavingsAccount();
  return apiRequest<GameSnapshot>('/api/banks/savings/close', 'POST', token, {});
}

export function moveBankSavings(
  action: 'deposit' | 'withdraw',
  amountGBP: number,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsMoveBankSavings(action, amountGBP);
  return apiRequest<GameSnapshot>('/api/banks/savings/move', 'POST', token, { action, amountGBP });
}

export async function applySavingsYield(
  token?: string | null
): Promise<{ snapshot: GameSnapshot; yieldAdded: number } | null> {
  if (isFirebaseConnected()) return fsApplySavingsYield();
  return apiRequest<{ snapshot: GameSnapshot; yieldAdded: number } | null>(
    '/api/banks/savings/yield',
    'POST',
    token,
    {}
  );
}

export function openBrokerageAccount(compId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsOpenBrokerageAccount(compId);
  return apiRequest<GameSnapshot>(`/api/brokerage/${compId}/open-account`, 'POST', token, {});
}

export function updateBrokerageFees(
  compId: string,
  payload: { commissionPct: number; openingFeeGBP: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsUpdateCompanyRecord(compId, (c) => ({
      comp: { ...c, commissionPct: payload.commissionPct, openingFeeGBP: payload.openingFeeGBP },
    }));
  }
  return apiRequest<GameSnapshot>(`/api/brokerage/${compId}/fees`, 'POST', token, payload);
}

export function tradeStock(
  compId: string,
  side: 'buy' | 'sell',
  shares: number,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsTradeStock(compId, side, shares);
  return apiRequest<GameSnapshot>('/api/stock/trade', 'POST', token, { compId, side, shares });
}

export function investInCompany(
  compId: string,
  shares: number,
  token?: string | null
): Promise<GameSnapshot> {
  return tradeStock(compId, 'buy', shares, token);
}

export function buyProperty(propertyId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsBuyProperty(propertyId);
  return apiRequest<GameSnapshot>('/api/properties/buy', 'POST', token, { propertyId });
}

export function claimDailyIncome(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsClaimDailyIncome();
  return apiRequest<GameSnapshot>('/api/economy/daily-income', 'POST', token, {});
}

export function moveIntoProperty(
  propertyId: string,
  listingId?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsMoveIntoProperty(propertyId, listingId);
  return apiRequest<GameSnapshot>('/api/properties/move-in', 'POST', token, { propertyId, listingId });
}

export function managePropertyRental(
  propertyId: string,
  payload: { forRent: boolean; rentPriceGBP: number; rentIntervalDays?: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsManagePropertyRental(propertyId, payload);
  return apiRequest<GameSnapshot>('/api/properties/rental-config', 'POST', token, {
    propertyId,
    ...payload,
  });
}

export function rentListedProperty(listingId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRentListedProperty(listingId);
  return apiRequest<GameSnapshot>('/api/properties/rent', 'POST', token, { listingId });
}

export function chargePropertyRent(listingId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsChargePropertyRent(listingId);
  return apiRequest<GameSnapshot>('/api/properties/charge-rent', 'POST', token, { listingId });
}

export function managePropertySale(
  propertyId: string,
  payload: { forSale: boolean; salePriceGBP: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsManagePropertySale(propertyId, payload);
  return apiRequest<GameSnapshot>('/api/properties/sale-config', 'POST', token, {
    propertyId,
    ...payload,
  });
}

export function buyListedProperty(listingId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsBuyListedProperty(listingId);
  return apiRequest<GameSnapshot>('/api/properties/buy-listed', 'POST', token, { listingId });
}

export function leaveOfficialResidence(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsLeaveOfficialResidence();
  return apiRequest<GameSnapshot>('/api/properties/leave-residence', 'POST', token, {});
}

export function evictPropertyTenant(listingId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsEvictPropertyTenant(listingId);
  return apiRequest<GameSnapshot>('/api/properties/evict-tenant', 'POST', token, { listingId });
}

export function leaveRentedProperty(listingId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsLeaveRentedProperty(listingId);
  return apiRequest<GameSnapshot>('/api/properties/leave-rent', 'POST', token, { listingId });
}

export function placeLotteryBet(numbers: number[], token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPlaceLotteryBet(numbers);
  return apiRequest<GameSnapshot>('/api/lottery/bet', 'POST', token, { numbers });
}

export function ensureLotteryDistribution(
  options?: { onlySelf?: boolean },
  token?: string | null
): Promise<{ snap: GameSnapshot; issuedCount: number }> {
  if (isFirebaseConnected()) return fsEnsureLotteryDistribution(options);
  return apiRequest<{ snap: GameSnapshot; issuedCount: number }>('/api/lottery/ensure', 'POST', token, options || {});
}

export function drawOfficialLottery(
  options?: { guaranteedSpecialPayout?: boolean },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDrawOfficialLottery(options);
  return apiRequest<GameSnapshot>('/api/lottery/draw', 'POST', token, options || {});
}

export function manageLotteryBoard(
  payload: {
    action: 'appoint_director' | 'dismiss_director' | 'configure_regular' | 'issue_all';
    targetUserId?: string;
    salaryGBP?: number;
    editionTitle?: string;
    firstPrizeGBP?: number;
    secondPrizeGBP?: number;
    ticketPriceGBP?: number;
    drawDateLabel?: string;
    allowCustomNumbers?: boolean;
  },
  token?: string | null
): Promise<{ snap: GameSnapshot; issuedCount?: number }> {
  if (isFirebaseConnected()) return fsManageLotteryBoard(payload);
  return apiRequest<{ snap: GameSnapshot; issuedCount?: number }>('/api/lottery/manage', 'POST', token, payload);
}

export function createNotaryDoc(
  payload: {
    type: NotaryDocument['type'];
    title: string;
    parties: string;
    body: string;
    holderUserId?: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
    involvedUserIds?: string[];
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateNotaryDoc(payload);
  return apiRequest<GameSnapshot>('/api/notary', 'POST', token, payload);
}

export function submitApprovalRating(
  starsOrStance: number | 'aprovo' | 'reprovo' | 'abstenho',
  comment: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSubmitApprovalRating(starsOrStance, comment);
  const body =
    typeof starsOrStance === 'string'
      ? { stance: starsOrStance, comment }
      : { stars: starsOrStance, comment };
  return apiRequest<GameSnapshot>('/api/approval', 'POST', token, body);
}

export function createOpinionPoll(
  titleOrQuestion: string,
  optionsOrQuestions: string[] | Array<{ prompt: string; options: string[] }>,
  companyId?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateOpinionPoll(titleOrQuestion, optionsOrQuestions, companyId);
  return apiRequest<GameSnapshot>('/api/polls', 'POST', token, { titleOrQuestion, optionsOrQuestions, companyId });
}

export function voteOpinionPoll(
  pollId: string,
  optionOrAnswers: number | Record<string, number>,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsVoteOpinionPoll(pollId, optionOrAnswers);
  return apiRequest<GameSnapshot>(`/api/polls/${pollId}/vote`, 'POST', token, { optionOrAnswers });
}

export function claimChristmasGift(
  giftKey: string,
  locationName: string,
  rewardGBP: number,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsClaimChristmasGift(giftKey, locationName, rewardGBP);
  return apiRequest<GameSnapshot>('/api/christmas-claim', 'POST', token, { giftKey, locationName, rewardGBP });
}

export function markNotificationsRead(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsMarkNotificationsRead();
  return apiRequest<GameSnapshot>('/api/notifications/read', 'POST', token, {});
}

export function cleanupExpiredNotifications(token?: string | null): Promise<GameSnapshot | null> {
  if (isFirebaseConnected()) return fsCleanupExpiredNotifications();
  return apiRequest<GameSnapshot | null>('/api/notifications/cleanup', 'POST', token, {});
}

export function royalUpdateWorld(
  patch: {
    monarchName?: string;
    crownSpeech?: string;
    parliamentDissolved?: boolean;
    christmasMode?: boolean;
    day?: number;
    cycle?: number;
    companyFoundationFeeGBP?: number;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRoyalUpdateWorld(patch);
  return apiRequest<GameSnapshot>('/api/royal/world', 'POST', token, patch);
}

export function royalUpdateCitizen(
  payload: {
    userId: string;
    royalTitle?: string;
    isRoyalMember?: boolean;
    royalHouseRole?: string;
    revokeAllTitles?: boolean;
    verified?: boolean;
    grantGBP?: number;
    suspended?: boolean;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRoyalUpdateCitizen(payload);
  return apiRequest<GameSnapshot>('/api/royal/citizen', 'POST', token, payload);
}

export function royalApproveCitizen(
  userId: string,
  decision: 'approved' | 'rejected',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRoyalApproveCitizen(userId, decision);
  return apiRequest<GameSnapshot>('/api/royal/approval', 'POST', token, { userId, decision });
}

export function royalSignNotaryDoc(docId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRoyalSignNotaryDoc(docId);
  return apiRequest<GameSnapshot>('/api/royal/sign-notary-doc', 'POST', token, { docId });
}

export function notarySignDoc(docId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsNotarySignDoc(docId);
  return apiRequest<GameSnapshot>('/api/notary/sign-doc', 'POST', token, { docId });
}

export function royalPurgeAutoDocuments(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPurgeLegacyAutoDocuments();
  return apiRequest<GameSnapshot>('/api/royal/purge-auto-docs', 'POST', token, {});
}

export function proposeCoalition(toParty: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCoalitionPropose(toParty);
  return apiRequest<GameSnapshot>('/api/coalition/propose', 'POST', token, { toParty });
}

export function respondCoalition(proposalId: string, accept: boolean, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCoalitionRespond(proposalId, accept);
  return apiRequest<GameSnapshot>('/api/coalition/respond', 'POST', token, { proposalId, accept });
}

export function affiliateParty(partyCode: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPartyAffiliate(partyCode);
  return apiRequest<GameSnapshot>('/api/parties/affiliate', 'POST', token, { partyCode });
}

export function openPartyBoardElection(
  code: string,
  durationMinutes: number,
  token?: string | null,
  customEndsAt?: number
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPartyBoardOpen(code, durationMinutes, customEndsAt);
  return apiRequest<GameSnapshot>(`/api/parties/${code}/board/open`, 'POST', token, {
    durationMinutes,
    customEndsAt,
  });
}

export function candidatePartyBoard(
  code: string,
  role: 'president' | 'vicePresident' | 'secretaryGeneral',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPartyBoardCandidate(code, role);
  return apiRequest<GameSnapshot>(`/api/parties/${code}/board/candidate`, 'POST', token, { role });
}

export function votePartyBoard(
  code: string,
  role: 'president' | 'vicePresident' | 'secretaryGeneral',
  candidateId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPartyBoardVote(code, role, candidateId);
  return apiRequest<GameSnapshot>(`/api/parties/${code}/board/vote`, 'POST', token, { role, candidateId });
}

export function closePartyBoardElection(code: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPartyBoardClose(code);
  return apiRequest<GameSnapshot>(`/api/parties/${code}/board/close`, 'POST', token, {});
}

export function togglePartyAlliance(code: string, targetPartyCode: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPartyAlliance(code, targetPartyCode);
  return apiRequest<GameSnapshot>(`/api/parties/${code}/alliance`, 'POST', token, { targetPartyCode });
}

export function resignPartyBoard(
  code: string,
  role: 'president' | 'vicePresident' | 'secretaryGeneral',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPartyBoardResign(code, role);
  return apiRequest<GameSnapshot>(`/api/parties/${code}/board/resign`, 'POST', token, { role });
}

export function partyAllianceAction(
  code: string,
  targetPartyCode: string,
  action: 'propose' | 'accept' | 'reject' | 'cancel' | 'end',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPartyAllianceAction(code, targetPartyCode, action);
  return apiRequest<GameSnapshot>(`/api/parties/${code}/alliance/action`, 'POST', token, {
    targetPartyCode,
    action,
  });
}

export function setPartyVoteSplit(
  partyCode: string,
  electionId: string,
  houseId: 'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland',
  memberUserId: string,
  candidateUserId: string | null,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsSetPartyVoteSplit(partyCode, electionId, houseId, memberUserId, candidateUserId);
  }
  return apiRequest<GameSnapshot>(`/api/parties/${partyCode}/vote-split`, 'POST', token, {
    electionId,
    houseId,
    memberUserId,
    candidateUserId,
  });
}

export function setPartyVoteSplitBatch(
  partyCode: string,
  electionId: string,
  houseId: 'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland',
  memberUserIds: string[],
  candidateUserId: string | null,
  candidateName?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsSetPartyVoteSplitBatch(
      partyCode,
      electionId,
      houseId,
      memberUserIds,
      candidateUserId,
      candidateName
    );
  }
  return apiRequest<GameSnapshot>(`/api/parties/${partyCode}/vote-split-batch`, 'POST', token, {
    electionId,
    houseId,
    memberUserIds,
    candidateUserId,
    candidateName,
  });
}

export function setPartyEndorsement(
  partyCode: string,
  electionId: string,
  houseId: 'commons' | 'lords' | 'england' | 'scotland' | 'wales' | 'northern_ireland',
  endorsement: { partyCode: string; candidateUserId?: string; candidateName?: string } | null,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsSetPartyEndorsement(partyCode, electionId, houseId, endorsement);
  }
  return apiRequest<GameSnapshot>(`/api/parties/${partyCode}/endorsement`, 'POST', token, {
    electionId,
    houseId,
    endorsement,
  });
}

export function proposeGovernmentBudget(
  payload: {
    title?: string;
    summary?: string;
    taxRatePct?: number;
    educationGBP: number;
    justiceSecurityGBP: number;
    tradeTechGBP: number;
    devolvedTransfersGBP: number;
    publicDebtServiceGBP: number;
    officeSalariesGBP?: Record<string, number>;
    stateCompanyTransfersGBP?: Record<string, number>;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
    reviseBudgetId?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsProposeBudget(payload);
  return apiRequest<GameSnapshot>('/api/budgets', 'POST', token, payload);
}

export function voteGovernmentBudget(budgetId: string, approve: boolean, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsVoteBudget(budgetId, approve);
  return apiRequest<GameSnapshot>(`/api/budgets/${budgetId}/vote`, 'POST', token, { approve });
}

export function payBudgetPayroll(budgetId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPayBudgetPayroll(budgetId);
  return apiRequest<GameSnapshot>(`/api/budgets/${budgetId}/pay`, 'POST', token, {});
}

export function updateUniversitySettings(
  compId: string,
  payload: {
    universityEnrollmentFeeGBP?: number;
    defaultCourseFeeGBP?: number;
    regulationMinuta?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateUniversitySettings(compId, payload);
  return apiRequest<GameSnapshot>(`/api/universities/${compId}/settings`, 'POST', token, payload);
}

export function appointUniversityStaff(
  compId: string,
  userId: string,
  role: 'reitor' | 'exonerar_reitor' | 'professor' | 'remover',
  salaryGBP = 0,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAppointUniversityStaff(compId, userId, role, salaryGBP);
  return apiRequest<GameSnapshot>(`/api/universities/${compId}/staff`, 'POST', token, {
    userId,
    role,
    salaryGBP,
  });
}

export function createUniversityCourse(
  compId: string,
  payload: {
    title: string;
    area?: UniversityDiscipline;
    durationHours?: number;
    durationLabel?: string;
    enrollmentFeeGBP?: number;
    tuitionFeeGBP?: number;
    costGBP?: number;
    endsAt?: number;
    bonusPopularity?: number;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateUniversityCourse(compId, payload);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/courses`, 'POST', token, payload);
}

export function enrollUniversityCourse(compId: string, courseId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsEnrollUniversityCourse(compId, courseId);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/enroll`, 'POST', token, { courseId });
}

export function gradeUniversityStudent(
  compId: string,
  courseId: string,
  studentUserId: string,
  grade: 'aprovado' | 'reprovado',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsGradeCourseStudent(compId, courseId, studentUserId, grade);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/courses/${courseId}/grade`, 'POST', token, {
    studentUserId,
    grade,
  });
}

export function finalizeUniversityCourse(
  compId: string,
  courseId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsFinalizeUniversityCourse(compId, courseId);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/courses/${courseId}/finalize`, 'POST', token, {});
}

export function executeCompanyAction(
  compId: string,
  title: string,
  amountGBP: number,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCompanyAction(compId, title, amountGBP);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/action`, 'POST', token, { title, amountGBP });
}

export function registerFamilySurname(familySurname: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsNotarySurname(familySurname);
  return apiRequest<GameSnapshot>('/api/notary/surname', 'POST', token, { familySurname });
}

export function proposeMarriage(targetUserId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsNotaryMarriagePropose(targetUserId);
  return apiRequest<GameSnapshot>('/api/notary/marriage/propose', 'POST', token, { targetUserId });
}

export function respondMarriage(
  proposalId: string,
  accept: boolean,
  adoptSpouseSurname?: boolean,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsNotaryMarriageRespond(proposalId, accept, adoptSpouseSurname);
  return apiRequest<GameSnapshot>('/api/notary/marriage/respond', 'POST', token, { proposalId, accept, adoptSpouseSurname });
}

export function divorceCivilMarriage(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsNotaryDivorce();
  return apiRequest<GameSnapshot>('/api/notary/divorce', 'POST', token, {});
}

export function registerFiliation(
  targetUserId: string,
  type: 'biologico' | 'adotivo' | 'afetivo',
  role: 'filho' | 'pai_mae',
  inheritSurname?: boolean,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsNotaryFiliation(targetUserId, type, role, inheritSurname);
  return apiRequest<GameSnapshot>('/api/notary/filiation', 'POST', token, { targetUserId, type, role, inheritSurname });
}

export function requestSibling(targetUserId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRequestSibling(targetUserId);
  return apiRequest<GameSnapshot>('/api/notary/siblings/request', 'POST', token, { targetUserId });
}

export function respondSibling(requestId: string, accept: boolean, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRespondSibling(requestId, accept);
  return apiRequest<GameSnapshot>('/api/notary/siblings/respond', 'POST', token, { requestId, accept });
}

export function appointNotaryStaff(
  payload: { userId: string; action: 'appoint_head' | 'appoint_staff' | 'dismiss' },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAppointNotaryStaff(payload);
  return apiRequest<GameSnapshot>('/api/notary/staff', 'POST', token, payload);
}

export function updateNotaryFees(
  fees: Partial<NotaryFeesConfig>,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateNotaryFees(fees);
  return apiRequest<GameSnapshot>('/api/notary/fees', 'POST', token, fees);
}

export function registerBirthCertificate(
  payload: {
    childUserId: string;
    parent1UserId: string;
    parent1Type: 'biologico' | 'adotivo';
    parent2UserId?: string;
    parent2Type?: 'biologico' | 'adotivo';
    birthDay?: number;
    birthMonth?: string;
    inheritedSurname?: string;
    parent1NewSurname?: string;
    parent2NewSurname?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRegisterBirthCertificate(payload);
  return apiRequest<GameSnapshot>('/api/notary/birth-certificate', 'POST', token, payload);
}

export function deleteNotaryCertificate(
  docId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDeleteNotaryCertificate(docId);
  return apiRequest<GameSnapshot>(`/api/notary/documents/${encodeURIComponent(docId)}`, 'DELETE', token);
}

// Part 2: Regional Executive & Legislature Services (Scotland, Wales, Northern Ireland)
export function appointRegionalMinister(
  nationId: NationId,
  ministryId: RegionalMinistryId,
  userId: string | null,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAppointRegionalMinister(nationId, ministryId, userId);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/cabinet`, 'POST', token, { ministryId, userId });
}

export function executeRegionalMinistryAction(
  nationId: NationId,
  ministryId: RegionalMinistryId,
  payload: { actionTitle: string; description: string; costGBP: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsExecuteRegionalMinistryAction(nationId, ministryId, payload);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/ministries/${ministryId}/action`, 'POST', token, payload);
}

export function createRegionalMinuta(
  nationId: NationId,
  payload: {
    type: MinutaType;
    ministryId: RegionalMinistryId;
    title: string;
    body: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateRegionalMinuta(nationId, payload);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/minutas`, 'POST', token, payload);
}

export function reviewRegionalMinuta(
  nationId: NationId,
  minutaId: string,
  decision: 'approved' | 'rejected',
  pmNote?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsReviewRegionalMinuta(nationId, minutaId, decision, pmNote);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/minutas/${minutaId}/review`, 'POST', token, { decision, pmNote });
}

export function proposeRegionalBudget(
  nationId: NationId,
  payload: {
    title: string;
    summary: string;
    taxRatePct: number;
    ministryAllocations: Record<RegionalMinistryId, number>;
    officeSalariesGBP: {
      firstMinister: number;
      presidingOfficer: number;
      secretaries: number;
      members: number;
    };
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsProposeRegionalBudget(nationId, payload);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/budgets`, 'POST', token, payload);
}

export function voteRegionalBudget(
  nationId: NationId,
  budgetId: string,
  approve: boolean,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsVoteRegionalBudget(nationId, budgetId, approve);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/budgets/${budgetId}/vote`, 'POST', token, { approve });
}

export function payRegionalBudgetPayroll(
  nationId: NationId,
  budgetId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPayRegionalBudgetPayroll(nationId, budgetId);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/budgets/${budgetId}/pay`, 'POST', token, {});
}

export function createRegionalOpenContract(
  nationId: NationId,
  payload: { title: string; companyId: string; description: string; amountGBP: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateRegionalOpenContract(nationId, payload);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/contracts`, 'POST', token, payload);
}

export function sanctionOrVetoRegionalBill(
  nationId: NationId,
  billId: string,
  decision: 'sanction' | 'veto',
  note?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSanctionOrVetoRegionalBill(nationId, billId, decision, note);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/bills/${billId}/executive`, 'POST', token, { decision, note });
}

export function regionalSpeakerElectionAction(
  nationId: NationId,
  action: 'open' | 'candidate' | 'vote' | 'close' | 'claim',
  candidateId?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRegionalSpeakerElectionAction(nationId, action, candidateId);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/speaker`, 'POST', token, { action, candidateId });
}

export function addBillAmendment(
  billId: string,
  payload: { title: string; text: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAddBillAmendment(billId, payload);
  return apiRequest<GameSnapshot>(`/api/bills/${billId}/amendments`, 'POST', token, payload);
}

export function voteBillAmendment(
  billId: string,
  amendmentId: string,
  approve: boolean,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsVoteBillAmendment(billId, amendmentId, approve);
  return apiRequest<GameSnapshot>(`/api/bills/${billId}/amendments/${amendmentId}/vote`, 'POST', token, { approve });
}

export function summonRegionalSecretary(
  nationId: NationId,
  payload: { ministryId: RegionalMinistryId; subject: string; questions: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSummonRegionalSecretary(nationId, payload);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/summons`, 'POST', token, payload);
}

export function respondRegionalSummon(
  nationId: NationId,
  summonId: string,
  responseText: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRespondRegionalSummon(nationId, summonId, responseText);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/summons/${summonId}/respond`, 'POST', token, { responseText });
}

export function createRegionalCommittee(
  nationId: NationId,
  payload: { name: string; theme: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateRegionalCommittee(nationId, payload);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/committees`, 'POST', token, payload);
}

export function joinOrReportRegionalCommittee(
  nationId: NationId,
  committeeId: string,
  payload: { action: 'join' | 'report'; title?: string; summary?: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsJoinOrReportRegionalCommittee(nationId, committeeId, payload);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/committees/${committeeId}`, 'POST', token, payload);
}

export function proposeRegionalNoConfidence(
  nationId: NationId,
  payload: { targetKind: 'first_minister' | 'secretary'; targetMinistryId?: RegionalMinistryId; reason: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsProposeRegionalNoConfidence(nationId, payload);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/no-confidence`, 'POST', token, payload);
}

export function voteRegionalNoConfidence(
  nationId: NationId,
  motionId: string,
  support: boolean,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsVoteRegionalNoConfidence(nationId, motionId, support);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/no-confidence/${motionId}/vote`, 'POST', token, { support });
}

export function crownInvitePrimeMinister(targetUserId?: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCrownInvitePrimeMinister(targetUserId);
  return apiRequest<GameSnapshot>('/api/crown/invite-pm', 'POST', token, { targetUserId });
}

export function acceptPrimeMinisterInvite(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAcceptPrimeMinisterInvite();
  return apiRequest<GameSnapshot>('/api/executive/accept-pm', 'POST', token, {});
}

export function declinePrimeMinisterInvite(reason?: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDeclinePrimeMinisterInvite(reason);
  return apiRequest<GameSnapshot>('/api/executive/decline-pm', 'POST', token, { reason });
}

export function appointDeputyPM(userId: string | null, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAppointDeputyPM(userId);
  return apiRequest<GameSnapshot>('/api/executive/deputy-pm', 'POST', token, { userId });
}

export function appointRegionalDeputyFM(
  nationId: NationId,
  userId: string | null,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAppointRegionalDeputyFM(nationId, userId);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/deputy-fm`, 'POST', token, { userId });
}

export function claimRegionalViceSpeaker(nationId: NationId, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsClaimRegionalViceSpeaker(nationId);
  return apiRequest<GameSnapshot>(`/api/regions/${nationId}/vice-speaker`, 'POST', token, {});
}

export function claimOrAssignOrganLeadership(
  organ:
    | 'supremeCourt'
    | 'cps'
    | 'scotlandYard'
    | 'electoralCommission'
    | 'auditOffice'
    | 'monetaryCommittee'
    | 'barAssociation',
  role: 'president' | 'vice',
  targetUserId?: string | null,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsClaimOrAssignOrganLeadership(organ, role, targetUserId);
  return apiRequest<GameSnapshot>(`/api/organs/${organ}/leadership`, 'POST', token, { role, targetUserId });
}

export function openInternalElection(
  payload: {
    institutionKey: InternalElectionInstitutionKey;
    mode: 'candidacy' | 'simultaneous';
    title?: string;
    notes?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsOpenInternalElection(payload);
  return apiRequest<GameSnapshot>('/api/internal-elections/open', 'POST', token, payload);
}

export function updateInternalElectionPhase(
  electionId: string,
  phase: 'candidacy' | 'voting' | 'simultaneous',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateInternalElectionPhase(electionId, phase);
  return apiRequest<GameSnapshot>(`/api/internal-elections/${electionId}/phase`, 'POST', token, { phase });
}

export function registerInternalCandidate(
  payload: {
    electionId: string;
    targetRole: InternalElectionTargetRole;
    manifesto?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsRegisterInternalCandidate(payload);
  return apiRequest<GameSnapshot>(`/api/internal-elections/${payload.electionId}/register`, 'POST', token, payload);
}

export function castInternalBallot(
  payload: {
    electionId: string;
    targetRole: InternalElectionTargetRole;
    candidateId: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCastInternalBallot(payload);
  return apiRequest<GameSnapshot>(`/api/internal-elections/${payload.electionId}/vote`, 'POST', token, payload);
}

export function closeInternalElection(
  electionId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCloseInternalElection(electionId);
  return apiRequest<GameSnapshot>(`/api/internal-elections/${electionId}/close`, 'POST', token, {});
}

export function updateMandateDurations(
  patch: Partial<MandateDurationsConfig>,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateMandateDurations(patch);
  return apiRequest<GameSnapshot>('/api/mandates/durations', 'POST', token, patch);
}

export function createFictionalPerson(
  payload: { name: string; gender: GenderType; familySurname?: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateFictionalPerson(payload);
  return apiRequest<GameSnapshot>('/api/cartorio/fictional-people', 'POST', token, payload);
}

export function deleteFictionalPerson(
  personId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsDeleteFictionalPerson(personId);
  return apiRequest<GameSnapshot>(`/api/cartorio/fictional-people/${personId}`, 'DELETE', token);
}

export function adminDeleteNotaryDoc(
  docId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAdminDeleteNotaryDoc(docId);
  return apiRequest<GameSnapshot>(`/api/admin/notary-docs/${docId}`, 'DELETE', token);
}

export function adminDeleteBill(
  billId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAdminDeleteBill(billId);
  return apiRequest<GameSnapshot>(`/api/admin/bills/${billId}`, 'DELETE', token);
}

export function adminDeleteDecree(
  decreeId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAdminDeleteDecree(decreeId);
  return apiRequest<GameSnapshot>(`/api/admin/decrees/${decreeId}`, 'DELETE', token);
}

export function adminDeleteGazetteEntry(
  entryId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAdminDeleteGazetteEntry(entryId);
  return apiRequest<GameSnapshot>(`/api/admin/gazette/${entryId}`, 'DELETE', token);
}

export function adminPurgeTestBarRecords(token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAdminPurgeTestBarRecords();
  return apiRequest<GameSnapshot>('/api/admin/purge-test-bar', 'POST', token, {});
}

export function adminDeleteSessionMinute(
  minuteId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAdminDeleteSessionMinute(minuteId);
  return apiRequest<GameSnapshot>(`/api/admin/session-minutes/${minuteId}`, 'DELETE', token);
}

export function adminDeleteDiploma(
  targetUserId: string,
  diplomaId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAdminDeleteDiploma(targetUserId, diplomaId);
  return apiRequest<GameSnapshot>(`/api/admin/diplomas/${targetUserId}/${diplomaId}`, 'DELETE', token);
}

export function adminDeleteLegacyCourse(
  targetUserId: string,
  courseTitle: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsAdminDeleteLegacyCourse(targetUserId, courseTitle);
  return apiRequest<GameSnapshot>(`/api/admin/legacy-courses/${targetUserId}`, 'DELETE', token);
}

export function updateCitizenCover(coverUrl: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateCitizenCover(coverUrl);
  return apiRequest<GameSnapshot>('/api/profile/cover', 'POST', token, { coverUrl });
}

export async function syncRecoveredProfileMedia(
  userId: string,
  patch: { avatarUrl?: string; coverUrl?: string }
): Promise<GameSnapshot | null> {
  if (isFirebaseConnected()) return fsSyncRecoveredProfileMedia(userId, patch);
  return null;
}

export function updateCompanyMedia(
  compId: string,
  patch: { logoUrl?: string; coverUrl?: string },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateCompanyMedia(compId, patch);
  return apiRequest<GameSnapshot>(`/api/companies/${compId}/media`, 'POST', token, patch);
}

export function createBarExam(
  payload: {
    title: string;
    description?: string;
    minScorePct: number;
    deadlineAt?: number | null;
    questions: import('../types/game').BarExamQuestion[];
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCreateBarExam(payload);
  return apiRequest<GameSnapshot>('/api/bar-exams', 'POST', token, payload);
}

export function closeBarExam(examId: string, token?: string | null): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsCloseBarExam(examId);
  return apiRequest<GameSnapshot>(`/api/bar-exams/${examId}/close`, 'POST', token, {});
}

export function submitBarExamAttempt(
  examId: string,
  answers: number[],
  token?: string | null
): Promise<{ snapshot: GameSnapshot; passed: boolean; scorePct: number; correctCount: number; totalQuestions: number }> {
  if (isFirebaseConnected()) return fsSubmitBarExamAttempt(examId, answers);
  return apiRequest('/api/bar-exams/submit', 'POST', token, { examId, answers });
}

export function judgeBarEthics(
  payload: {
    targetUserId: string;
    infractionTitle: string;
    summary: string;
    penalty: BarEthicsPenalty;
    suspendedDays?: number;
    decisionNote: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsJudgeBarEthics(payload);
  return apiRequest<GameSnapshot>('/api/bar/ethics', 'POST', token, payload);
}

export function publishBarNote(
  payload: {
    title: string;
    body: string;
    docUrl?: string;
    pdfName?: string;
    pdfDataUrl?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsPublishBarNote(payload);
  return apiRequest<GameSnapshot>('/api/bar/notes', 'POST', token, payload);
}

export function signBarLicense(
  targetUserId: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsSignBarLicense(targetUserId);
  return apiRequest<GameSnapshot>('/api/bar/sign-license', 'POST', token, { targetUserId });
}

export function updateTaxRates(
  patch: Partial<TaxRatesConfig> & { companyFoundationFeeGBP?: number },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateTaxRates(patch);
  return apiRequest<GameSnapshot>('/api/treasury/tax-rates', 'POST', token, patch);
}

export function updateRegionalTaxRates(
  nationId: NationId,
  patch: {
    taxRatePct?: number;
    propertyTaxGBP?: number;
    regionalServiceFeeGBP?: number;
    reason?: string;
  },
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) return fsUpdateRegionalTaxRates(nationId, patch);
  return apiRequest<GameSnapshot>(`/api/nations/${nationId}/tax-rates`, 'POST', token, patch);
}

export function imprisonCitizen(
  targetUserId: string,
  reason: string,
  durationAmount: number,
  durationUnit: 'hours' | 'days' = 'hours',
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsImprisonCitizen(targetUserId, reason, durationAmount, durationUnit);
  }
  return apiRequest<GameSnapshot>('/api/prison/imprison', 'POST', token, {
    targetUserId,
    reason,
    durationAmount,
    durationUnit,
  });
}

export function releaseCitizen(
  targetUserId: string,
  releaseReason?: string,
  token?: string | null
): Promise<GameSnapshot> {
  if (isFirebaseConnected()) {
    return fsReleaseCitizen(targetUserId, releaseReason);
  }
  return apiRequest<GameSnapshot>('/api/prison/release', 'POST', token, {
    targetUserId,
    releaseReason,
  });
}

export function openPartyRebellion(partyCode: string, reason?: string): Promise<GameSnapshot> {
  return fsOpenPartyRebellion(partyCode, reason);
}

export function votePartyRebellion(partyCode: string, approve: boolean): Promise<GameSnapshot> {
  return fsVotePartyRebellion(partyCode, approve);
}

export function candidatePartyLeadership(partyCode: string): Promise<GameSnapshot> {
  return fsCandidatePartyLeadership(partyCode);
}

export function votePartyLeadership(partyCode: string, candidateUserId: string): Promise<GameSnapshot> {
  return fsVotePartyLeadership(partyCode, candidateUserId);
}

export function finalizePartyLeadershipElection(partyCode: string): Promise<GameSnapshot> {
  return fsFinalizePartyLeadershipElection(partyCode);
}

export function openCommonsNoConfidence(reason?: string): Promise<GameSnapshot> {
  return fsOpenCommonsNoConfidence(reason);
}

export function voteCommonsNoConfidence(approve: boolean): Promise<GameSnapshot> {
  return fsVoteCommonsNoConfidence(approve);
}

export function sendGovernmentFormationInvite(targetUserId: string): Promise<GameSnapshot> {
  return fsSendGovernmentFormationInvite(targetUserId);
}

export function respondGovernmentFormationInvite(
  inviteId: string,
  accept: boolean
): Promise<GameSnapshot> {
  return fsRespondGovernmentFormationInvite(inviteId, accept);
}

export function declareGovernmentSupport(leaderUserId: string): Promise<GameSnapshot> {
  return fsDeclareGovernmentSupport(leaderUserId);
}

export function checkAutoResolvePmSuccession(): Promise<GameSnapshot | null> {
  return fsCheckAutoResolvePmSuccession();
}

export function submitMinisterialAppointment(payload: {
  scope: 'uk' | NationId;
  ministryId: string;
  nomineeUserId: string;
  holyroodConsent?: boolean;
  dhondtParty?: string;
}): Promise<GameSnapshot> {
  return fsSubmitMinisterialAppointment(payload);
}

export function cosignNiMinisterialAppointment(appointmentId: string): Promise<GameSnapshot> {
  return fsCosignNiMinisterialAppointment(appointmentId);
}

export function sanctionMinisterialAppointment(appointmentId: string): Promise<GameSnapshot> {
  return fsSanctionMinisterialAppointment(appointmentId);
}

export function requestMinisterialAppointmentRevision(
  appointmentId: string,
  note: string
): Promise<GameSnapshot> {
  return fsRequestMinisterialAppointmentRevision(appointmentId, note);
}
