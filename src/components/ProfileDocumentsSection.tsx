import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  FileCheck2,
  FileText,
  GraduationCap,
  Maximize2,
  Paperclip,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  getCitizenUnifiedIdentityDoc,
  getNation,
  isLegacyRemovedNotaryDoc,
} from '../data/ukData';
import type {
  Citizen,
  Company,
  FictionalPerson,
  IncorporationCertificate,
  NotaryDocument,
  UniversityDiploma,
} from '../types/game';
import {
  getGenderLabel,
  inflectGender,
  normalizeGender,
} from '../utils/gender';
import {
  buildIntelligentBirthCertificateCopy,
  formatParentRoleLabel,
} from '../utils/birthCertificate';
import {
  BritishDiplomaCard,
  ExpandedDiplomaModal,
  ExpandedUkIdentityCardModal,
  OfficialCertificateModal,
  UkIdentityCard,
  type CertificateMetadataItem,
} from './UkIdentityCard';
import { CrimsonWaxSealSvg, RoyalCoatOfArmsSvg } from './UkSymbols';

export type ProfileCredentialsTab = 'docs' | 'diplomas';

interface ProfileDocumentsSectionProps {
  citizen: Citizen;
  citizens?: Citizen[];
  fictionalPeople?: FictionalPerson[];
  companies?: Company[];
  notaryDocs?: NotaryDocument[];
  incorporationCertificates?: IncorporationCertificate[];
  activeTab: ProfileCredentialsTab;
  onTabChange: (tab: ProfileCredentialsTab) => void;
  showTabsBar?: boolean;
  variant?: 'modal' | 'page';
  canDeleteDoc?: (doc: NotaryDocument) => boolean;
  onDeleteCertificate?: (doc: NotaryDocument) => Promise<void> | void;
  deletingDocId?: string | null;
  onOpenNotary?: () => void;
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

function isDocLinkedToCitizen(doc: NotaryDocument, citizen: Citizen): boolean {
  if (doc.holderUserId && doc.holderUserId === citizen.userId) return true;
  if (doc.involvedUserIds?.includes(citizen.userId)) return true;
  if (
    doc.birthDetails &&
    (doc.birthDetails.childUserId === citizen.userId ||
      doc.birthDetails.parents.some((p) => p.userId === citizen.userId))
  ) {
    return true;
  }
  if (doc.authorId === citizen.userId) return true;
  return false;
}

export function ProfileDocumentsSection({
  citizen,
  citizens = [],
  fictionalPeople = [],
  companies = [],
  notaryDocs = [],
  incorporationCertificates = [],
  activeTab,
  onTabChange,
  showTabsBar = true,
  variant = 'modal',
  canDeleteDoc,
  onDeleteCertificate,
  deletingDocId = null,
  onOpenNotary,
}: ProfileDocumentsSectionProps) {
  const [certModal, setCertModal] = useState<CertModalPayload | null>(null);
  const [expandedIdDoc, setExpandedIdDoc] = useState<NotaryDocument | null>(null);
  const [diplomaModal, setDiplomaModal] = useState<UniversityDiploma | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<NotaryDocument | null>(null);

  const nation = getNation(citizen.nation);
  const fullName = `${citizen.politicalName}${citizen.familySurname ? ` ${citizen.familySurname}` : ''}`;
  const idNumber = citizen.ukIdNumber || 'Aguardando Registro';
  const regTimestamp = citizen.createdAt || Date.now();
  const genderLabel = getGenderLabel(citizen.gender);

  const linkedNotaryDocs = useMemo(
    () =>
      notaryDocs
        .filter((d) => !isLegacyRemovedNotaryDoc(d) && isDocLinkedToCitizen(d, citizen))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [notaryDocs, citizen]
  );

  const identityDoc = useMemo(
    () => getCitizenUnifiedIdentityDoc(citizen, linkedNotaryDocs),
    [citizen, linkedNotaryDocs]
  );

  const parchmentNotaryDocs = useMemo(
    () => linkedNotaryDocs.filter((d) => d.type !== 'identidade_eleitoral'),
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

  const credentialsCount =
    diplomas.length +
    (citizen.approvedBar ? 1 : 0) +
    legacyCourses.length;

  const twoColGrid = variant === 'page' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2';
  const parchmentGrid =
    variant === 'page' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2';

  function openNotaryDocumentModal(doc: NotaryDocument) {
    if (doc.type === 'identidade_eleitoral') {
      setExpandedIdDoc(doc);
      return;
    }
    let resolvedBody = doc.body;
    let resolvedParties = doc.parties;
    let birthRows: CertificateMetadataItem[] | null = null;
    const isPersonalUkDoc = doc.type === 'passaporte';
    const docHolder =
      citizens.find(
        (c) => c.userId === (doc.holderUserId || doc.involvedUserIds?.[0] || citizen.userId)
      ) || citizen;
    const emissionText = new Date(doc.createdAt).toLocaleString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    if (doc.type === 'nascimento' && doc.birthDetails) {
      const targetChild = citizens.find((c) => c.userId === doc.birthDetails!.childUserId);
      const ficChild = !targetChild
        ? fictionalPeople.find((f) => f.id === doc.birthDetails!.childUserId)
        : undefined;
      const liveParents = doc.birthDetails.parents.map((p) => {
        const liveP = citizens.find((c) => c.userId === p.userId);
        const ficP = !liveP ? fictionalPeople.find((f) => f.id === p.userId) : undefined;
        return {
          ...p,
          name: liveP?.politicalName || ficP?.name || p.name,
          gender: normalizeGender(liveP?.gender || ficP?.gender || p.gender),
          familySurname: liveP?.familySurname || ficP?.familySurname || p.familySurname,
        };
      });
      const childName = targetChild?.politicalName || ficChild?.name || doc.birthDetails.childName;
      const childSurname =
        targetChild?.familySurname || ficChild?.familySurname || doc.birthDetails.inheritedSurname;
      const childFullName = `${childName}${childSurname ? ` ${childSurname}` : ''}`;
      const childGender = targetChild?.gender || ficChild?.gender || doc.birthDetails.childGender;
      const childNation = getNation(targetChild?.nation || 'england');
      const childPlace =
        targetChild?.constituency || (targetChild ? childNation.capital : 'Londres');

      const dynamicCopy = buildIntelligentBirthCertificateCopy({
        childName,
        childGender,
        childSurname,
        childUserId: targetChild?.userId || doc.birthDetails.childUserId,
        childCreatedAt: targetChild?.createdAt || ficChild?.createdAt || doc.createdAt,
        birthDay: doc.birthDetails.birthDay,
        birthMonth: doc.birthDetails.birthMonth,
        birthDayMonth: doc.birthDetails.birthDayMonth,
        childUkIdNumber: targetChild?.ukIdNumber,
        nationId: targetChild?.nation || 'england',
        constituency: childPlace,
        parents: liveParents,
        inheritedSurname: childSurname,
      });

      resolvedParties = dynamicCopy.parties;
      resolvedBody =
        'Certificamos que o presente documento é uma cópia fiel e autêntica do assento oficial de nascimento lavrado nos livros de Registro Civil do Cartório Público do Reino Unido, devidamente averbado nos arquivos da Coroa e validado para todos os efeitos civis e legais no território do Reino Unido da Grã-Bretanha e Irlanda do Norte.';

      const fatherEntries = liveParents.filter((p) => p.gender === 'masculino');
      const motherEntries = liveParents.filter((p) => p.gender === 'feminino');
      const neutralEntries = liveParents.filter(
        (p) => p.gender !== 'masculino' && p.gender !== 'feminino'
      );
      const formatP = (p: (typeof liveParents)[number]) =>
        `${p.name}${p.familySurname ? ` ${p.familySurname}` : ''} (${formatParentRoleLabel(
          p.gender,
          p.relationType
        )})`;

      const parentRows: CertificateMetadataItem[] = [];
      if (fatherEntries.length > 0 || motherEntries.length > 0) {
        if (fatherEntries.length > 0 && motherEntries.length > 0) {
          parentRows.push({ label: 'Pai (Filiação)', value: fatherEntries.map(formatP).join(' / ') });
          parentRows.push({ label: 'Mãe (Filiação)', value: motherEntries.map(formatP).join(' / ') });
        } else if (fatherEntries.length > 0) {
          parentRows.push({
            label: fatherEntries.length > 1 ? 'Pais (Filiação)' : 'Pai (Filiação)',
            value: fatherEntries.map(formatP).join(' e '),
            fullWidth: true,
          });
        } else {
          parentRows.push({
            label: motherEntries.length > 1 ? 'Mães (Filiação)' : 'Mãe (Filiação)',
            value: motherEntries.map(formatP).join(' e '),
            fullWidth: true,
          });
        }
      }
      if (neutralEntries.length > 0) {
        parentRows.push({
          label: 'Responsável (Filiação)',
          value: neutralEntries.map(formatP).join(' e '),
          fullWidth: true,
        });
      }
      if (parentRows.length === 0) {
        parentRows.push({
          label: 'Filiação',
          value: 'Registro Civil Originário da Coroa Britânica',
          fullWidth: true,
        });
      }

      birthRows = [
        {
          label: 'Data e Local de Nascimento',
          value: `${dynamicCopy.birthDayMonthLabel} · ${childPlace}, ${childNation.name}`,
          fullWidth: true,
        },
        { label: 'Nome Completo', value: childFullName },
        { label: 'Sexo', value: getGenderLabel(childGender) },
        ...parentRows,
        { label: 'Registrador / Cartório', value: `Cartório Real · ${doc.authorName}`, fullWidth: true },
        { label: 'Data de Emissão', value: emissionText },
        {
          label: 'Chancela Real',
          value:
            doc.signatureStatus === 'signed'
              ? doc.royalSealCode || 'Assinado por Sua Majestade'
              : 'Aguardando Assinatura Real',
        },
      ];
    }

    setCertModal({
      variant: 'civil',
      title: doc.type === 'nascimento' ? 'CERTIDÃO DE NASCIMENTO' : doc.title,
      subtitle: `Chancelaria da Coroa · ${NOTARY_TYPE_LABEL[doc.type] || 'Cartório Real'}`,
      protocol: doc.protocol,
      crownNumber: doc.crownNumber,
      issuedAt: doc.createdAt,
      parties: resolvedParties,
      body: resolvedBody,
      citizenIdentity: isPersonalUkDoc ? docHolder : undefined,
      signatureStatus: doc.signatureStatus || 'pending_royal',
      royalSignedBy: doc.royalSignedBy,
      royalSignedAt: doc.royalSignedAt,
      royalSealCode: doc.royalSealCode,
      docUrl: doc.docUrl,
      pdfName: doc.pdfName,
      pdfDataUrl: doc.pdfDataUrl,
      metadata: birthRows || [
        { label: 'Classificação Oficial', value: NOTARY_TYPE_LABEL[doc.type] || doc.type },
        { label: 'Nº Registro Oficial', value: doc.crownNumber || `CHC-${doc.protocol}` },
        { label: 'Titular / Partes', value: resolvedParties, fullWidth: true },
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
                : 'bg-black/25 text-blue-100/85 border-white/15 hover:bg-white/10 hover:text-white'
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
                : 'bg-black/25 text-blue-100/85 border-white/15 hover:bg-white/10 hover:text-white'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Certificados e Diplomas</span>
            <span className="font-mono-num text-[11px] opacity-80">({credentialsCount})</span>
          </button>
        </div>
      )}

      {/* ABA 1: DOCUMENTOS OFICIAIS DO CARTÓRIO REAL */}
      {activeTab === 'docs' && (
        <div className="space-y-5">
          {identityDoc ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Documento Oficial de Identidade e Registro Eleitoral</span>
                </h4>
                <span className="text-[10px] text-blue-200/70">Clique no cartão para ampliar</span>
              </div>
              <UkIdentityCard
                citizen={citizen}
                crownNumber={identityDoc.crownNumber}
                signatureStatus={identityDoc.signatureStatus || 'pending_royal'}
                royalSignedBy={identityDoc.royalSignedBy}
                royalSealCode={identityDoc.royalSealCode}
                issuedAt={identityDoc.createdAt}
                showStatusBadge={false}
                onClick={() => setExpandedIdDoc(identityDoc)}
              />
            </div>
          ) : (
            <div className="px-4 py-3 rounded-2xl bg-[#071A40]/55 border border-[#D4AF37]/35 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0 text-amber-100/90">
                <ShieldCheck className="w-4 h-4 text-[#F2D388] shrink-0" />
                <span className="font-semibold">
                  Documento Oficial não emitido · Emitir no Cartório Real
                </span>
              </div>
              {onOpenNotary && (
                <button
                  type="button"
                  onClick={onOpenNotary}
                  className="px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#F2D388] text-[#071124] text-[11px] font-bold shrink-0 transition-colors"
                >
                  Emitir no Cartório Real
                </button>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>Acervo Oficial do Cartório Real ({parchmentNotaryDocs.length})</span>
            </h4>

            {parchmentNotaryDocs.length === 0 ? (
              <div className="p-5 rounded-2xl bg-black/25 border border-amber-300/25 text-xs text-blue-100/85 space-y-1.5">
                <div className="font-display font-bold text-sm text-amber-200">
                  {identityDoc
                    ? 'Nenhuma certidão ou ato civil emitido no Cartório Real'
                    : 'Nenhum documento emitido pelo Cartório Real'}
                </div>
                <p className="text-[11px] text-blue-100/75 leading-relaxed">
                  Certidões de Nascimento, Casamento, Divórcio, Irmandade, Passaporte e demais atos públicos emitidos no Cartório Real aparecerão aqui em formato oficial de pergaminho.
                </p>
              </div>
            ) : (
              <div className={`grid ${parchmentGrid} gap-3.5`}>
                {parchmentNotaryDocs.map((doc) => {
                  const isSigned = doc.signatureStatus === 'signed';
                  let cardParties = doc.parties;
                  let cardBody = doc.body;
                  if (doc.type === 'nascimento' && doc.birthDetails) {
                    const targetChild = citizens.find((c) => c.userId === doc.birthDetails!.childUserId);
                    const ficChild = !targetChild
                      ? fictionalPeople.find((f) => f.id === doc.birthDetails!.childUserId)
                      : undefined;
                    const dyn = buildIntelligentBirthCertificateCopy({
                      childName: targetChild?.politicalName || ficChild?.name || doc.birthDetails.childName,
                      childGender: targetChild?.gender || ficChild?.gender || doc.birthDetails.childGender,
                      childSurname:
                        targetChild?.familySurname ||
                        ficChild?.familySurname ||
                        doc.birthDetails.inheritedSurname,
                      childUserId: targetChild?.userId || doc.birthDetails.childUserId,
                      childCreatedAt: targetChild?.createdAt || ficChild?.createdAt || doc.createdAt,
                      birthDay: doc.birthDetails.birthDay,
                      birthMonth: doc.birthDetails.birthMonth,
                      birthDayMonth: doc.birthDetails.birthDayMonth,
                      childUkIdNumber: targetChild?.ukIdNumber,
                      nationId: targetChild?.nation || 'england',
                      constituency:
                        targetChild?.constituency || (targetChild ? undefined : 'Registro Civil Britânico'),
                      parents: doc.birthDetails.parents.map((p) => {
                        const liveP = citizens.find((c) => c.userId === p.userId);
                        const ficP = !liveP ? fictionalPeople.find((f) => f.id === p.userId) : undefined;
                        return {
                          ...p,
                          name: liveP?.politicalName || ficP?.name || p.name,
                          gender: normalizeGender(liveP?.gender || ficP?.gender || p.gender),
                          familySurname: liveP?.familySurname || ficP?.familySurname || p.familySurname,
                        };
                      }),
                      inheritedSurname:
                        targetChild?.familySurname ||
                        ficChild?.familySurname ||
                        doc.birthDetails.inheritedSurname,
                    });
                    cardParties = dyn.parties;
                    cardBody = dyn.body;
                  }
                  const allowDelete =
                    Boolean(onDeleteCertificate) &&
                    (doc.type === 'nascimento' || doc.type === 'irmandade') &&
                    (canDeleteDoc ? canDeleteDoc(doc) : true);
                  const isDeletingThis = deletingDocId === doc.id;
                  return (
                    <div
                      key={doc.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openNotaryDocumentModal(doc)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openNotaryDocumentModal(doc);
                        }
                      }}
                      className="cursor-pointer rounded-xl p-[6px] shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all flex flex-col group"
                      style={{
                        background:
                          'repeating-linear-gradient(45deg, #F3DDD9 0px, #F3DDD9 3px, #C87B78 3px, #C87B78 4.5px, #E6B5B0 4.5px, #E6B5B0 7px, #B54C4E 7px, #B54C4E 8px)',
                      }}
                    >
                      <div className="relative flex-1 bg-[#FBF7EC] border-2 border-[#C5A059] px-4 py-4 text-[#111827] flex flex-col justify-between gap-3 overflow-hidden">
                        {/* Fine crimson inner parchment border */}
                        <div className="pointer-events-none absolute inset-1.5 border border-[#B54C4E]/30" />

                        {/* Subtle watermark */}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.055]">
                          <RoyalCoatOfArmsSvg className="w-36 h-36" />
                        </div>

                        {/* Top Official Header & Crest */}
                        <div className="relative z-10 text-center space-y-1.5">
                          <RoyalCoatOfArmsSvg className="w-11 h-11 mx-auto drop-shadow-xs" />
                          <div className="text-[8.5px] font-extrabold uppercase tracking-[0.14em] text-[#6F1D1B]">
                            Chancelaria da Coroa · Reino Unido
                          </div>
                          <div className="text-[9px] font-semibold uppercase tracking-wider text-[#4B5563]">
                            {NOTARY_TYPE_LABEL[doc.type] || doc.type}
                          </div>
                          <h5
                            className="text-base font-bold uppercase tracking-wide text-[#0F172A] leading-snug line-clamp-2 pt-0.5"
                            style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                          >
                            {doc.title}
                          </h5>
                          <div className="text-[9.5px] font-mono-num text-[#374151]">
                            Reg. <strong>{doc.crownNumber || doc.protocol}</strong>
                          </div>

                          {/* Gold ornamental divider */}
                          <div className="flex items-center gap-2 pt-1">
                            <span className="flex-1 h-[2px] border-t border-b border-[#C5A059]/80" />
                            <span className="w-1.5 h-1.5 rotate-45 bg-[#C5A059]" />
                            <span className="flex-1 h-[2px] border-t border-b border-[#C5A059]/80" />
                          </div>
                        </div>

                        {/* Formal Parchment Body Excerpt */}
                        <div className="relative z-10 text-center space-y-1.5 px-1">
                          <div className="text-[11px] font-semibold text-[#6F1D1B] line-clamp-2">
                            {cardParties}
                          </div>
                          <p
                            className="text-[11px] text-[#1F2937] line-clamp-3 leading-relaxed"
                            style={{ fontFamily: "'Source Serif 4', Georgia, serif" }}
                          >
                            {cardBody}
                          </p>
                        </div>

                        {/* Footer: Wax Seal & Signature Status */}
                        <div className="relative z-10 pt-2 border-t border-[#D8C59B] flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <CrimsonWaxSealSvg className="w-8 h-8 shrink-0" />
                              <div className="min-w-0 text-left">
                                <div
                                  className={`text-[9px] font-extrabold uppercase tracking-wider truncate ${
                                    isSigned ? 'text-emerald-800' : 'text-[#9E2A2B]'
                                  }`}
                                >
                                  {isSigned ? 'Selo Real Validado' : 'Aguardando Selo Real'}
                                </div>
                                <div className="text-[9px] text-[#4B5563] font-mono-num">
                                  {new Date(doc.createdAt).toLocaleDateString('pt-BR')}
                                </div>
                              </div>
                            </div>

                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#6F1D1B] text-[#FBF7EC] text-[10px] font-bold shrink-0 group-hover:bg-[#8A2522] transition-colors">
                              {(doc.docUrl || doc.pdfDataUrl) && (
                                <Paperclip className="w-3 h-3 text-[#F2D388]" />
                              )}
                              <Maximize2 className="w-3 h-3" />
                              <span>Abrir</span>
                            </span>
                          </div>

                          {allowDelete && (
                            <button
                              type="button"
                              disabled={isDeletingThis}
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteDoc(doc);
                              }}
                              className="w-full inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md bg-rose-700/10 hover:bg-rose-700/20 border border-rose-700/35 text-rose-800 text-[10px] font-bold transition-colors disabled:opacity-50"
                              title="Excluir certidão e desvincular parentesco"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{isDeletingThis ? 'Excluindo...' : 'Excluir Certidão'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 2: CERTIFICADOS E DIPLOMAS */}
      {activeTab === 'diplomas' && (
        <div className="space-y-5">
          {/* Diplomas Universitários */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Diplomas Universitários ({diplomas.length})</span>
              </h4>
              {diplomas.length > 0 && (
                <span className="text-[10px] text-blue-200/70">Clique no diploma para ampliar</span>
              )}
            </div>

            {diplomas.length === 0 ? (
              <div className="p-4 rounded-2xl bg-black/20 border border-white/10 text-xs text-blue-100/75">
                Nenhum diploma universitário oficial emitido até o momento.
              </div>
            ) : (
              <div className={`grid ${twoColGrid} gap-3`}>
                {diplomas.map((dip) => (
                  <BritishDiplomaCard
                    key={dip.id}
                    diploma={dip}
                    citizen={citizen}
                    onClick={() => setDiplomaModal(dip)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Habilitação Jurídica & Cursos Concluídos */}
          {(citizen.approvedBar || legacyCourses.length > 0) && (
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                <span>Certificações Profissionais &amp; Acadêmicas</span>
              </h4>

              <div className={`grid ${twoColGrid} gap-3`}>
                {citizen.approvedBar && (
                  <button
                    type="button"
                    onClick={() =>
                      setCertModal({
                        variant: 'bar',
                        title: 'Certificado de Habilitação na Ordem dos Advogados',
                        subtitle: 'Ordem dos Advogados do Reino Unido',
                        protocol: `OAB-RU-${citizen.userId.slice(0, 6).toUpperCase()}`,
                        issuedAt: citizen.updatedAt || regTimestamp,
                        parties: fullName,
                        metadata: [
                          { label: 'Advogado(a) Habilitado(a)', value: fullName },
                          { label: 'Gênero', value: genderLabel },
                          { label: 'Registro Civil', value: idNumber },
                          { label: 'Jurisdição', value: 'Suprema Corte & Cortes do Reino Unido' },
                        ],
                        body: `Certificamos que ${fullName} obteve aprovação oficial no Exame da Ordem dos Advogados do Reino Unido, estando plenamente habilitad${inflectGender(
                          citizen.gender,
                          'o',
                          'a',
                          'o(a)'
                        )} a exercer advocacia de defesa e acusação perante a Suprema Corte e impetrar Habeas Corpus.`,
                        signer: 'Conselho Geral da Ordem dos Advogados · Reino Unido',
                      })
                    }
                    className="text-left p-4 rounded-2xl bg-gradient-to-br from-[#0F234A] to-[#1A3566] border border-emerald-400/40 hover:border-emerald-300/75 transition-all space-y-2 group"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        <Scale className="w-3.5 h-3.5" />
                        Ordem dos Advogados
                      </span>
                      <span className="font-mono-num text-[10px] text-emerald-200/80">
                        OAB-{citizen.userId.slice(0, 6).toUpperCase()}
                      </span>
                    </div>
                    <div className="font-display text-sm font-bold text-white">
                      {inflectGender(citizen.gender, 'Advogado Habilitado', 'Advogada Habilitada', 'Advocacia Habilitada')} · Reino Unido
                    </div>
                    <div className="text-[11px] text-blue-100/85">
                      Titular: <strong>{fullName}</strong> ({genderLabel})
                    </div>
                    <div className="pt-1 flex items-center justify-between text-[10px] text-emerald-300">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Ativo na Suprema Corte
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-200/85 group-hover:text-amber-200">
                        <Maximize2 className="w-3 h-3" />
                        Ampliar
                      </span>
                    </div>
                  </button>
                )}

                {legacyCourses.map((courseTitle) => {
                  const defaultUni = companies.find((c) => c.sector === 'education' && c.isPublicUniversity);
                  return (
                    <button
                      key={courseTitle}
                      type="button"
                      onClick={() =>
                        setCertModal({
                          variant: 'academic',
                          title: `Certificado Acadêmico: ${courseTitle}`,
                          subtitle: 'Departamento de Educação · Certificado Acadêmico',
                          protocol: `CHC-EDU-${citizen.userId.slice(0, 5).toUpperCase()}`,
                          issuedAt: citizen.updatedAt || regTimestamp,
                          universityName: defaultUni?.name || 'Universidade do Reino Unido',
                          universityLogoUrl: defaultUni?.logoUrl,
                          courseTitle,
                          graduateName: fullName,
                          rectorName: defaultUni?.presidentName || 'Reitoria Acadêmica',
                          parties: fullName,
                          body: `Certificamos a conclusão do programa acadêmico "${courseTitle}" por ${fullName}, devidamente averbada nos assentos educacionais do Reino Unido.`,
                        })
                      }
                      className="text-left p-4 rounded-2xl bg-black/25 hover:bg-black/35 border border-amber-300/30 hover:border-amber-300/65 transition-all space-y-2 group"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          <Award className="w-3.5 h-3.5" />
                          Certificado Acadêmico
                        </span>
                      </div>
                      <div className="font-display text-sm font-bold text-white">{courseTitle}</div>
                      <div className="text-[11px] text-blue-100/85">
                        Titular: <strong>{fullName}</strong>
                      </div>
                      <div className="pt-1 flex items-center justify-between text-[10px] text-amber-200/80 group-hover:text-amber-200">
                        <span>Departamento de Educação</span>
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Maximize2 className="w-3 h-3" />
                          Ampliar
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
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
        citizen={citizen}
        doc={expandedIdDoc}
      />

      {/* Modal de Confirmação de Exclusão de Certidão */}
      {confirmDeleteDoc && onDeleteCertificate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0b1120] border border-[#d4af37]/45 p-5 space-y-4 text-white shadow-2xl">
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
