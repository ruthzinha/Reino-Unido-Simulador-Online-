import React, { useMemo, useState } from 'react';
import {
  Award,
  FileCheck2,
  GraduationCap,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { getNation } from '../data/ukData';
import type {
  BarExam,
  Citizen,
  Company,
  FictionalPerson,
  GameSnapshot,
  IncorporationCertificate,
  NotaryDocument,
  UniversityDiploma,
  WorldState,
} from '../types/game';
import { notarySignDoc, royalSignNotaryDoc, signBarLicense } from '../services/worldService';
import { getCitizenBarStatus, getRegisteredBarLawyers, hasPassedAnyBarExam } from '../utils/barAssociation';
import { BarLicenseCard } from './BarLicenseCard';
import { BirthCertificateModal } from './BirthCertificateModal';
import {
  applyGenderInflectionToDocumentText,
  getGenderLabel,
  getGenderShortCode,
  getGenderedCitizenNoun,
  inflectGender,
} from '../utils/gender';
import { getNotaryAuthority } from '../utils/birthCertificate';
import {
  getBirthCertLinkedParentNames,
  getCitizenLinkedNotaryDocs,
  resolveDocHolderCitizen,
} from '../utils/notaryDocumentMatcher';
import {
  ExpandedDiplomaModal,
  ExpandedUkIdentityCardModal,
  OfficialCertificateModal,
  type CertificateMetadataItem,
} from './UkIdentityCard';
import { BritishPassportModal } from './BritishPassportModal';
import { getPassportNumber, resolveOfficialCitizenName } from '../utils/passport';
import { RoyalCoatOfArmsSvg } from './UkSymbols';

export type ProfileCredentialsTab = 'docs' | 'diplomas';

interface ProfileDocumentsSectionProps {
  citizen: Citizen;
  citizens?: Citizen[];
  fictionalPeople?: FictionalPerson[];
  companies?: Company[];
  notaryDocs?: NotaryDocument[];
  incorporationCertificates?: IncorporationCertificate[];
  world?: WorldState;
  barExams?: BarExam[];
  monarchName?: string | null;
  activeTab: ProfileCredentialsTab;
  onTabChange: (tab: ProfileCredentialsTab) => void;
  showTabsBar?: boolean;
  variant?: 'modal' | 'page';
  canDeleteDoc?: (doc: NotaryDocument) => boolean;
  onDeleteCertificate?: (doc: NotaryDocument) => Promise<void> | void;
  deletingDocId?: string | null;
  onOpenNotary?: () => void;
  viewerUserId?: string;
  sessionToken?: string | null;
  onSnapshot?: (snap: GameSnapshot) => void;
  onNotify?: (msg: string) => void;
}

interface CertModalPayload {
  title: string;
  subtitle?: string;
  protocol: string;
  crownNumber?: string;
  issuedAt: number;
  body: string;
  parties?: string;
  signer?: string;
  variant?: 'civil' | 'academic' | 'bar' | 'commercial';
  universityName?: string;
  universityLogoUrl?: string;
  courseTitle?: string;
  graduateName?: string;
  rectorName?: string;
  metadata?: CertificateMetadataItem[];
  citizenIdentity?: Citizen;
  signatureStatus?: NotaryDocument['signatureStatus'];
  royalSignedBy?: string;
  royalSignedAt?: number;
  royalSealCode?: string;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}

const NOTARY_TYPE_LABEL: Record<NotaryDocument['type'], string> = {
  identidade_eleitoral: 'Documento Oficial de Identidade e Registro Eleitoral',
  passaporte: 'Passaporte Britânico Oficial',
  contrato: 'Contrato Civil / Escritura Pública',
  procuracao: 'Procuração Pública',
  certidao: 'Certidão Oficial',
  casamento: 'Certidão de Casamento Civil',
  divorcio: 'Averbação de Divórcio',
  filiacao: 'Registro de Filiação Civil',
  nascimento: 'Certidão de Nascimento',
  irmandade: 'Certidão de Irmandade Civil',
};

const NOTARY_SHORT_LABEL: Record<NotaryDocument['type'], string> = {
  identidade_eleitoral: 'Identidade & Título',
  passaporte: 'Passaporte Britânico',
  contrato: 'Contrato Civil',
  procuracao: 'Procuração Pública',
  certidao: 'Certidão Oficial',
  casamento: 'Casamento',
  divorcio: 'Divórcio',
  filiacao: 'Filiação',
  nascimento: 'Certidão de Nascimento',
  irmandade: 'Certidão de Irmandade',
};

function formatEmissionShort(ts?: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString('pt-BR');
}

export function ProfileDocumentsSection({
  citizen,
  citizens = [],
  fictionalPeople = [],
  companies = [],
  notaryDocs = [],
  incorporationCertificates = [],
  world,
  barExams = [],
  monarchName,
  activeTab,
  onTabChange,
  showTabsBar = true,
  variant = 'modal',
  canDeleteDoc,
  onDeleteCertificate,
  deletingDocId = null,
  onOpenNotary,
  viewerUserId,
  sessionToken = null,
  onSnapshot,
  onNotify,
}: ProfileDocumentsSectionProps) {
  const [certModal, setCertModal] = useState<CertModalPayload | null>(null);
  const [expandedIdDoc, setExpandedIdDoc] = useState<NotaryDocument | null>(null);
  const [expandedPassportDoc, setExpandedPassportDoc] = useState<NotaryDocument | null>(null);
  const [expandedBirthDoc, setExpandedBirthDoc] = useState<NotaryDocument | null>(null);
  const [diplomaModal, setDiplomaModal] = useState<UniversityDiploma | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<NotaryDocument | null>(null);
  const [signingBarLicense, setSigningBarLicense] = useState(false);
  const [signingBirthDocId, setSigningBirthDocId] = useState<string | null>(null);
  const [royalSigningBirthDocId, setRoyalSigningBirthDocId] = useState<string | null>(null);

  const viewerCitizen = useMemo(
    () => (viewerUserId ? citizens.find((c) => c.userId === viewerUserId) || null : null),
    [viewerUserId, citizens]
  );
  const viewerNotaryAuth = useMemo(
    () => (world && viewerCitizen ? getNotaryAuthority(world, viewerCitizen) : null),
    [world, viewerCitizen]
  );

  const canSignBarCard = Boolean(
    world?.barPresidentId && viewerUserId && world.barPresidentId === viewerUserId && !citizen.barLicenseSignedBy
  );

  async function handleSignProfileBarLicense() {
    setSigningBarLicense(true);
    try {
      const next = await signBarLicense(citizen.userId, sessionToken);
      onSnapshot?.(next);
      onNotify?.('Carteira da Ordem assinada oficialmente pelo Presidente da Ordem!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao assinar carteira profissional.');
    } finally {
      setSigningBarLicense(false);
    }
  }

  async function handleNotarySignBirthDoc(docId: string) {
    setSigningBirthDocId(docId);
    try {
      const next = await notarySignDoc(docId, sessionToken);
      onSnapshot?.(next);
      const updated = (next.notaryDocs || []).find((d) => d.id === docId);
      if (updated) setExpandedBirthDoc(updated);
      onNotify?.('Certidão de Nascimento conferida e assinada pelo Responsável pelo Cartório!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao assinar certidão no Cartório.');
    } finally {
      setSigningBirthDocId(null);
    }
  }

  async function handleRoyalSignBirthDoc(docId: string) {
    setRoyalSigningBirthDocId(docId);
    try {
      const next = await royalSignNotaryDoc(docId, sessionToken);
      onSnapshot?.(next);
      const updated = (next.notaryDocs || []).find((d) => d.id === docId);
      if (updated) setExpandedBirthDoc(updated);
      onNotify?.('Certidão de Nascimento assinada e chancelada pela Monarca!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao chancelar certidão.');
    } finally {
      setRoyalSigningBirthDocId(null);
    }
  }

  const nation = getNation(citizen.nation);
  const fullName = resolveOfficialCitizenName(citizen, notaryDocs).fullDisplay;
  const regTimestamp = citizen.createdAt || Date.now();

  const linkedNotaryDocs = useMemo(
    () =>
      getCitizenLinkedNotaryDocs(citizen, notaryDocs, {
        citizens,
        fictionalPeople,
      }),
    [notaryDocs, citizen, citizens, fictionalPeople]
  );

  const identityDoc = useMemo(
    () => linkedNotaryDocs.find((d) => d.type === 'identidade_eleitoral') || null,
    [linkedNotaryDocs]
  );

  const diplomas = citizen.universityDiplomas || [];
  const legacyCourses = useMemo(() => {
    const diplomaCourseTitles = new Set(
      diplomas.map((d) => d.courseTitle.trim().toLowerCase())
    );
    const items: string[] = [];
    for (const c of citizen.coursesCompleted || []) {
      const clean = c.trim();
      if (clean && !diplomaCourseTitles.has(clean.toLowerCase())) {
        items.push(clean);
      }
    }
    if (
      citizen.universityDegree &&
      !diplomaCourseTitles.has(citizen.universityDegree.trim().toLowerCase()) &&
      !items.some((x) => x.toLowerCase() === citizen.universityDegree!.trim().toLowerCase())
    ) {
      items.unshift(citizen.universityDegree);
    }
    return items;
  }, [diplomas, citizen.coursesCompleted, citizen.universityDegree]);

  const docsCount = linkedNotaryDocs.length;
  const isBarApproved = Boolean(
    !citizen.isRoyalty &&
      (citizen.approvedBar || hasPassedAnyBarExam(citizen.userId, barExams))
  );
  const registeredBarLawyersList = useMemo(
    () => getRegisteredBarLawyers(citizens, world, undefined, barExams),
    [citizens, world, barExams]
  );

  const credentialsCount =
    diplomas.length +
    (isBarApproved ? 1 : 0) +
    legacyCourses.length;

  const cardGridClass = variant === 'modal' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2';
  const twoColGrid = 'grid-cols-1 sm:grid-cols-2';

  function openNotaryDocumentModal(doc: NotaryDocument) {
    if (doc.type === 'identidade_eleitoral') {
      setExpandedIdDoc(doc);
      return;
    }
    if (doc.type === 'passaporte') {
      setExpandedPassportDoc(doc);
      return;
    }
    if (doc.type === 'nascimento') {
      setExpandedBirthDoc(doc);
      return;
    }
    const resolvedBody = doc.body;
    const resolvedParties = doc.parties;
    const docHolder = resolveDocHolderCitizen(doc, citizen, citizens, notaryDocs, fictionalPeople);
    const emissionText = new Date(doc.createdAt).toLocaleString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setCertModal({
      variant: 'civil',
      title: doc.title,
      subtitle: `Chancelaria da Coroa · ${NOTARY_TYPE_LABEL[doc.type] || 'Cartório Real'}`,
      protocol: doc.protocol,
      crownNumber: doc.crownNumber,
      issuedAt: doc.createdAt,
      parties: resolvedParties,
      body:
        doc.type === 'casamento' ||
        doc.type === 'divorcio' ||
        doc.type === 'irmandade' ||
        doc.type === 'filiacao'
          ? resolvedBody
          : applyGenderInflectionToDocumentText(resolvedBody, docHolder.gender),
      citizenIdentity: docHolder,
      signatureStatus: doc.signatureStatus || 'pending_royal',
      royalSignedBy: doc.royalSignedBy,
      royalSignedAt: doc.royalSignedAt,
      royalSealCode: doc.royalSealCode,
      docUrl: doc.docUrl,
      pdfName: doc.pdfName,
      pdfDataUrl: doc.pdfDataUrl,
      metadata: [
        { label: 'Classificação Oficial', value: NOTARY_TYPE_LABEL[doc.type] || doc.type },
        { label: 'Nº Registro Oficial', value: doc.crownNumber || `CHC-${doc.protocol}` },
        { label: 'Titular / Partes', value: resolvedParties, fullWidth: true },
        {
          label: 'Sexo / Qualificação',
          value: `${getGenderedCitizenNoun(docHolder.gender)} · ${getGenderLabel(docHolder.gender)} (${getGenderShortCode(docHolder.gender)})`,
        },
        { label: 'Data de Emissão', value: emissionText },
        {
          label: 'Circunscrição',
          value: `${nation.name} (${docHolder.constituency || nation.capital})`,
        },
        { label: 'Registrador / Cartório', value: `Cartório Real · ${doc.authorName}` },
        {
          label: 'Chancela Real',
          value:
            doc.signatureStatus === 'signed'
              ? doc.royalSealCode || 'Assinado por Sua Majestade'
              : 'Aguardando Assinatura Real',
        },
        ...(typeof doc.feePaidGBP === 'number' && doc.feePaidGBP > 0
          ? [{ label: 'Emolumento Real', value: `£${doc.feePaidGBP}` }]
          : []),
      ],
      signer: `Cartório Real · ${doc.authorName}`,
    });
  }

  return (
    <div className="space-y-4">
      {showTabsBar && (
        <div
          className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] pb-3"
          role="tablist"
          aria-label="Seções do Perfil do Jogador"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'docs'}
            onClick={() => onTabChange('docs')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors border ${
              activeTab === 'docs'
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                : 'bg-[#121F46]/45 text-blue-100/85 border-white/15 hover:bg-white/10 hover:text-white'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Documentos</span>
            <span className="font-mono-num text-[11px] opacity-80">({docsCount})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'diplomas'}
            onClick={() => onTabChange('diplomas')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors border ${
              activeTab === 'diplomas'
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                : 'bg-[#121F46]/45 text-blue-100/85 border-white/15 hover:bg-white/10 hover:text-white'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Certificados e Diplomas</span>
            <span className="font-mono-num text-[11px] opacity-80">({credentialsCount})</span>
          </button>
        </div>
      )}

      {/* ABA 1: DOCUMENTOS OFICIAIS DO CARTÓRIO REAL (Grade Compacta 2 Colunas) */}
      {activeTab === 'docs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Documentos Emitidos ({linkedNotaryDocs.length})</span>
            </h4>
            {linkedNotaryDocs.length > 0 && (
              <span className="text-[10px] text-blue-200/70">Toque para abrir o documento</span>
            )}
          </div>

          {!identityDoc && (
            <div className="px-4 py-3 rounded-2xl bg-[#121F46]/55 border border-[#D4AF37]/30 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0 text-amber-100/90">
                <ShieldCheck className="w-4 h-4 text-[#F2D388] shrink-0" />
                <span className="font-semibold">
                  Identidade não emitida · Emitir no Cartório Real
                </span>
              </div>
              {onOpenNotary && (
                <button
                  type="button"
                  onClick={onOpenNotary}
                  className="px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#F2D388] text-[#071124] text-[11px] font-bold shrink-0 transition-colors"
                >
                  Emitir no Cartório
                </button>
              )}
            </div>
          )}

          {linkedNotaryDocs.length === 0 ? (
            <div className="p-5 rounded-2xl bg-[#121F46]/45 border border-amber-300/20 text-xs text-blue-100/85 space-y-1.5">
              <div className="font-display font-bold text-sm text-amber-200">
                Nenhum documento emitido no Cartório Real
              </div>
              <p className="text-[11px] text-blue-100/75 leading-relaxed">
                Identidade, Passaporte Britânico e certidões civis aparecerão aqui organizados em cartões compactos.
              </p>
            </div>
          ) : (
            (() => {
              const renderDocCard = (doc: NotaryDocument) => {
                const shortLabel = NOTARY_SHORT_LABEL[doc.type] || doc.title;
                const docHolder = resolveDocHolderCitizen(
                  doc,
                  citizen,
                  citizens,
                  notaryDocs,
                  fictionalPeople
                );
                const regCode =
                  doc.type === 'passaporte'
                    ? getPassportNumber(doc, docHolder, notaryDocs)
                    : doc.crownNumber || doc.protocol;
                const isRoyalSigned = doc.signatureStatus === 'signed';
                const realBirthParents =
                  doc.type === 'nascimento'
                    ? getBirthCertLinkedParentNames(doc, citizens, fictionalPeople)
                    : [];
                const allowDelete =
                  Boolean(onDeleteCertificate) &&
                  (doc.type === 'nascimento' || doc.type === 'irmandade') &&
                  (canDeleteDoc ? canDeleteDoc(doc) : true);
                const isDeletingThis = deletingDocId === doc.id;
                const displayTitle =
                  doc.type === 'identidade_eleitoral'
                    ? NOTARY_TYPE_LABEL.identidade_eleitoral
                    : doc.type === 'passaporte'
                    ? NOTARY_TYPE_LABEL.passaporte
                    : doc.title;

                return (
                  <div
                    key={doc.id}
                    className="rounded-xl bg-gradient-to-br from-[#121F46] via-[#172554] to-[#122E6B] border border-[#D4AF37]/45 hover:border-[#D4AF37]/80 p-3.5 space-y-2.5 text-white shadow-md transition-colors flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2 pb-2 border-b border-white/15">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <RoyalCoatOfArmsSvg className="w-8 h-8 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#F2D388] font-mono-num truncate">
                              Chancelaria da Coroa · {regCode}
                            </div>
                            <div className="text-[11px] text-blue-100/80 truncate">
                              {shortLabel} · Emissão: {formatEmissionShort(doc.createdAt)}
                              {doc.type === 'nascimento' && doc.notarySignatureStatus === 'pending'
                                ? ' · Aguardando Cartório'
                                : ''}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 border ${
                            isRoyalSigned
                              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                              : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                          }`}
                        >
                          {isRoyalSigned ? 'Selo Real' : 'Aguardando Real'}
                        </span>
                      </div>

                      <div className="text-sm font-bold text-white leading-snug break-words">
                        {displayTitle}
                      </div>

                      <div className="text-[11.5px] text-blue-100/85 space-y-0.5 break-words">
                        <div>
                          {doc.type === 'identidade_eleitoral' || doc.type === 'passaporte'
                            ? 'Titular: '
                            : doc.type === 'nascimento'
                            ? 'Registrado(a): '
                            : 'Partes: '}
                          <strong className="text-white font-semibold">
                            {doc.type === 'nascimento'
                              ? doc.birthDetails?.childName ||
                                doc.parties.split('·')[0]?.trim() ||
                                doc.parties
                              : doc.parties || resolveOfficialCitizenName(docHolder, notaryDocs).fullDisplay}
                          </strong>
                        </div>
                        {doc.type === 'nascimento' && realBirthParents.length > 0 && (
                          <div className="text-[11px] text-blue-100/75">
                            Filiação registrada: <strong className="text-blue-100">{realBirthParents.join(' · ')}</strong>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openNotaryDocumentModal(doc)}
                          className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#F2D388] text-[#071124] text-[10.5px] font-bold transition-colors"
                        >
                          Visualizar Documento
                        </button>
                        {allowDelete && (
                          <button
                            type="button"
                            disabled={isDeletingThis}
                            onClick={() => setConfirmDeleteDoc(doc)}
                            title="Excluir certidão"
                            aria-label="Excluir certidão"
                            className="p-1.5 rounded-lg text-rose-300/85 hover:text-rose-100 bg-rose-500/10 hover:bg-rose-500/25 border border-rose-400/25 shrink-0 transition-colors disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <span
                        className={`font-serif italic text-[11px] ${
                          isRoyalSigned ? 'text-emerald-200/95' : 'text-amber-200/90'
                        }`}
                      >
                        {isRoyalSigned
                          ? `${doc.royalSignedBy || 'Monarca R.'} · Selo Real Validado`
                          : 'Aguardando Assinatura Real'}
                      </span>
                    </div>
                  </div>
                );
              };

              const idDocs = linkedNotaryDocs.filter((d) => d.type === 'identidade_eleitoral');
              const passportDocs = linkedNotaryDocs.filter((d) => d.type === 'passaporte');
              const certDocs = linkedNotaryDocs.filter(
                (d) => d.type !== 'identidade_eleitoral' && d.type !== 'passaporte'
              );
              const groups = [
                { key: 'id', title: 'Identidade / Registro Civil', items: idDocs },
                { key: 'pass', title: 'Passaporte Britânico', items: passportDocs },
                { key: 'cert', title: 'Certidões & Atos Civis', items: certDocs },
              ].filter((g) => g.items.length > 0);

              return (
                <div className="space-y-5">
                  {groups.map((grp) => (
                    <div key={grp.key} className="space-y-2.5">
                      <h5 className="text-[10.5px] font-bold uppercase tracking-wider text-sky-200/90 border-b border-white/10 pb-1">
                        {grp.title} ({grp.items.length})
                      </h5>
                      <div className={`grid ${cardGridClass} gap-3`}>
                        {grp.items.map(renderDocCard)}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* ABA 2: CARTEIRINHAS / ORDENS E DIPLOMAS */}
      {activeTab === 'diplomas' && (
        <div className="space-y-5">
          {/* Área 1: Carteirinhas / Ordens */}
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              <span>Carteirinhas / Ordens ({(isBarApproved ? 1 : 0) + legacyCourses.length})</span>
            </h4>

            {!isBarApproved && legacyCourses.length === 0 ? (
              <div className="p-4 rounded-2xl bg-[#121F46]/40 border border-white/10 text-xs text-blue-100/75">
                Nenhum certificado profissional ou acadêmico registrado.
              </div>
            ) : (
              <div className="space-y-3">
                {isBarApproved && (
                  <div className="max-w-[500px]">
                    <BarLicenseCard
                      citizen={citizen}
                      registeredLawyers={registeredBarLawyersList}
                      barStatus={getCitizenBarStatus(citizen, world, undefined, barExams)}
                      barExams={barExams}
                      notaryDocs={notaryDocs}
                      canSign={canSignBarCard}
                      signing={signingBarLicense}
                      onSign={handleSignProfileBarLicense}
                    />
                  </div>
                )}

                {legacyCourses.length > 0 && (
                  <div className={`grid ${twoColGrid} gap-3`}>

                {legacyCourses.map((courseTitle) => {
                  const defaultUni = companies.find((c) => c.sector === 'education' && c.isPublicUniversity);
                  const regCode = `CHC-EDU-${citizen.userId.slice(0, 5).toUpperCase()}`;
                  return (
                    <button
                      key={courseTitle}
                      type="button"
                      onClick={() =>
                        setCertModal({
                          variant: 'academic',
                          title: `Certificado Acadêmico: ${courseTitle}`,
                          subtitle: 'Departamento de Educação · Certificado Acadêmico',
                          protocol: regCode,
                          issuedAt: citizen.updatedAt || regTimestamp,
                          universityName: defaultUni?.name || 'Universidade do Reino Unido',
                          universityLogoUrl: defaultUni?.logoUrl,
                          courseTitle,
                          graduateName: fullName,
                          rectorName: defaultUni?.presidentName || 'Reitoria Acadêmica',
                          parties: fullName,
                          citizenIdentity: citizen,
                          body: `Certificamos a conclusão do programa acadêmico "${courseTitle}" por ${fullName}, ${getGenderedCitizenNoun(
                            citizen.gender
                          ).toLowerCase()} britânic${inflectGender(
                            citizen.gender,
                            'o',
                            'a',
                            'o(a)'
                          )}, devidamente averbada nos assentos educacionais do Reino Unido.`,
                        })
                      }
                      className="group text-left rounded-xl bg-gradient-to-br from-[#121F46] via-[#172554] to-[#122E6B] hover:border-[#D4AF37]/80 border border-[#D4AF37]/45 p-3.5 flex flex-col gap-2.5 transition-colors shadow-md"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
                        <div className="flex items-center gap-2 min-w-0">
                          <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#F2D388] font-mono-num truncate">
                              Chancelaria da Coroa · {regCode}
                            </div>
                            <div className="text-[10.5px] text-blue-100/75 truncate">
                              Certificado Acadêmico
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 border bg-emerald-500/20 border-emerald-400/40 text-emerald-200">
                          Validado
                        </span>
                      </div>
                      <div className="text-xs sm:text-[13px] font-bold text-white leading-snug group-hover:text-[#F5D77A] transition-colors">
                        {courseTitle}
                      </div>
                      <div className="text-[10.5px] font-serif italic text-emerald-200/90 pt-1 border-t border-white/10">
                        Selo Oficial Validado
                      </div>
                    </button>
                  );
                })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Área 2: Diplomas Universitários */}
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Diplomas Universitários ({diplomas.length})</span>
            </h4>

            {diplomas.length === 0 ? (
              <div className="p-4 rounded-2xl bg-[#121F46]/40 border border-white/10 text-xs text-blue-100/75">
                Nenhum diploma universitário oficial emitido até o momento.
              </div>
            ) : (
              <div className={`grid ${twoColGrid} gap-3`}>
                {diplomas.map((dip) => (
                  <button
                    key={dip.id}
                    type="button"
                    onClick={() => setDiplomaModal(dip)}
                    className="group text-left rounded-xl bg-gradient-to-br from-[#121F46] via-[#172554] to-[#122E6B] hover:border-[#D4AF37]/80 border border-[#D4AF37]/45 p-3.5 flex flex-col gap-2.5 transition-colors shadow-md"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
                      <div className="flex items-center gap-2 min-w-0">
                        <RoyalCoatOfArmsSvg className="w-7 h-7 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#F2D388] font-mono-num truncate">
                            {dip.verificationCode || dip.id.slice(0, 10).toUpperCase()}
                          </div>
                          <div className="text-[10.5px] text-blue-100/75 truncate">
                            Diploma Universitário Oficial
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 border bg-emerald-500/20 border-emerald-400/40 text-emerald-200">
                        Registrado
                      </span>
                    </div>
                    <div className="text-xs sm:text-[13px] font-bold text-white leading-snug group-hover:text-[#F5D77A] transition-colors">
                      {dip.courseTitle}
                    </div>
                    <div className="text-[10.5px] font-serif italic text-emerald-200/90 pt-1 border-t border-white/10">
                      Chancela Acadêmica Validada
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Detalhado de Certidões & Documentos */}
      <OfficialCertificateModal
        open={Boolean(certModal)}
        onClose={() => setCertModal(null)}
        variant={certModal?.variant}
        title={certModal?.title || ''}
        subtitle={certModal?.subtitle}
        protocol={certModal?.protocol || ''}
        crownNumber={certModal?.crownNumber}
        issuedAt={certModal?.issuedAt || Date.now()}
        body={certModal?.body || ''}
        parties={certModal?.parties}
        signer={certModal?.signer}
        universityName={certModal?.universityName}
        universityLogoUrl={certModal?.universityLogoUrl}
        courseTitle={certModal?.courseTitle}
        graduateName={certModal?.graduateName}
        rectorName={certModal?.rectorName}
        metadata={certModal?.metadata}
        citizenIdentity={certModal?.citizenIdentity}
        signatureStatus={certModal?.signatureStatus}
        royalSignedBy={certModal?.royalSignedBy}
        royalSignedAt={certModal?.royalSignedAt}
        royalSealCode={certModal?.royalSealCode}
        docUrl={certModal?.docUrl}
        pdfName={certModal?.pdfName}
        pdfDataUrl={certModal?.pdfDataUrl}
      />

      {/* Modal Ampliado de Diploma Universitário */}
      <ExpandedDiplomaModal
        diploma={diplomaModal}
        citizen={citizen}
        companies={companies}
        onClose={() => setDiplomaModal(null)}
      />

      {/* Modal Ampliado Horizontal do Cartão Oficial Unificado */}
      <ExpandedUkIdentityCardModal
        open={Boolean(expandedIdDoc)}
        onClose={() => setExpandedIdDoc(null)}
        citizen={
          expandedIdDoc
            ? resolveDocHolderCitizen(expandedIdDoc, citizen, citizens, notaryDocs, fictionalPeople)
            : citizen
        }
        doc={expandedIdDoc}
        notaryDocs={notaryDocs}
      />

      {/* Modal Oficial do Passaporte Britânico */}
      <BritishPassportModal
        open={Boolean(expandedPassportDoc)}
        onClose={() => setExpandedPassportDoc(null)}
        citizen={
          expandedPassportDoc
            ? resolveDocHolderCitizen(
                expandedPassportDoc,
                citizen,
                citizens,
                notaryDocs,
                fictionalPeople
              )
            : null
        }
        doc={expandedPassportDoc}
        notaryDocs={notaryDocs}
        monarchName={monarchName}
      />

      {/* Modal Oficial da Certidão de Nascimento (novo e retroativo) */}
      <BirthCertificateModal
        open={Boolean(expandedBirthDoc)}
        onClose={() => setExpandedBirthDoc(null)}
        doc={expandedBirthDoc}
        citizens={citizens}
        fictionalPeople={fictionalPeople}
        notaryDocs={notaryDocs}
        world={world}
        monarchName={monarchName || world?.monarchName}
        canNotarySign={Boolean(viewerNotaryAuth?.canManage && onSnapshot)}
        onNotarySign={onSnapshot ? handleNotarySignBirthDoc : undefined}
        notarySigning={Boolean(expandedBirthDoc && signingBirthDocId === expandedBirthDoc.id)}
        canRoyalSign={Boolean(viewerCitizen?.isRoyalty && onSnapshot)}
        onRoyalSign={onSnapshot ? handleRoyalSignBirthDoc : undefined}
        royalSigning={Boolean(
          expandedBirthDoc && royalSigningBirthDocId === expandedBirthDoc.id
        )}
      />

      {/* Modal de Confirmação de Exclusão de Certidão */}
      {confirmDeleteDoc && onDeleteCertificate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1A3B]/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#121F46] border border-[#d4af37]/45 p-5 space-y-4 text-white shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-300" />
              </div>
              <div className="space-y-1">
                <h4 className="font-display text-lg font-bold text-[#F5D77A]">
                  Excluir {confirmDeleteDoc.type === 'nascimento' ? 'Certidão de Nascimento' : 'Certidão de Irmandade'}
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Deseja realmente excluir <strong>{confirmDeleteDoc.title}</strong>? O documento será removido do acervo do Cartório e o vínculo familiar será desfeito <strong>no seu perfil e no perfil dos demais envolvidos</strong>.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                disabled={deletingDocId === confirmDeleteDoc.id}
                onClick={() => setConfirmDeleteDoc(null)}
                className="px-4 py-2 rounded-xl border border-white/20 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingDocId === confirmDeleteDoc.id}
                onClick={async () => {
                  const target = confirmDeleteDoc;
                  setConfirmDeleteDoc(null);
                  await onDeleteCertificate(target);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {deletingDocId === confirmDeleteDoc.id ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
