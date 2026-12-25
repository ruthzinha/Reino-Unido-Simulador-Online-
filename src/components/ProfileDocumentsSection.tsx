import React, { useMemo, useState } from 'react';
import {
  Award,
  Baby,
  BookOpen,
  FileCheck2,
  FileText,
  GraduationCap,
  Heart,
  Scale,
  ShieldCheck,
  Trash2,
  Users,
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
  applyGenderInflectionToDocumentText,
  getGenderLabel,
  getGenderShortCode,
  getGenderedCitizenNoun,
  inflectGender,
  normalizeGender,
} from '../utils/gender';
import {
  buildIntelligentBirthCertificateCopy,
  formatParentRoleLabel,
} from '../utils/birthCertificate';
import {
  ExpandedDiplomaModal,
  ExpandedUkIdentityCardModal,
  OfficialCertificateModal,
  type CertificateMetadataItem,
} from './UkIdentityCard';
import { BritishPassportModal } from './BritishPassportModal';
import { getPassportNumber, resolveOfficialCitizenName } from '../utils/passport';

export type ProfileCredentialsTab = 'docs' | 'diplomas';

interface ProfileDocumentsSectionProps {
  citizen: Citizen;
  citizens?: Citizen[];
  fictionalPeople?: FictionalPerson[];
  companies?: Company[];
  notaryDocs?: NotaryDocument[];
  incorporationCertificates?: IncorporationCertificate[];
  monarchName?: string | null;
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

function getDocShortcutIcon(type: NotaryDocument['type']) {
  switch (type) {
    case 'identidade_eleitoral':
      return ShieldCheck;
    case 'passaporte':
      return BookOpen;
    case 'nascimento':
      return Baby;
    case 'casamento':
    case 'divorcio':
      return Heart;
    case 'irmandade':
    case 'filiacao':
      return Users;
    default:
      return FileText;
  }
}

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
  monarchName,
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
  const [expandedPassportDoc, setExpandedPassportDoc] = useState<NotaryDocument | null>(null);
  const [diplomaModal, setDiplomaModal] = useState<UniversityDiploma | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<NotaryDocument | null>(null);

  const nation = getNation(citizen.nation);
  const fullName = resolveOfficialCitizenName(citizen, notaryDocs).fullDisplay;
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
    let resolvedBody = doc.body;
    let resolvedParties = doc.parties;
    let birthRows: CertificateMetadataItem[] | null = null;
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
        { label: 'Sexo', value: `${getGenderLabel(childGender)} (${getGenderShortCode(childGender)})` },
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
      body:
        doc.type === 'nascimento' ||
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
      metadata: birthRows || [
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
            <div className={`grid ${twoColGrid} gap-3`}>
              {linkedNotaryDocs.map((doc) => {
                const Icon = getDocShortcutIcon(doc.type);
                const shortLabel = NOTARY_SHORT_LABEL[doc.type] || doc.title;
                const regCode =
                  doc.type === 'passaporte'
                    ? getPassportNumber(doc, citizen, notaryDocs)
                    : doc.crownNumber || doc.protocol;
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
                    className="group cursor-pointer rounded-2xl bg-gradient-to-br from-[#172554] to-[#121F46] hover:from-[#172B52] hover:to-[#172554] border border-[#D4AF37]/30 hover:border-[#D4AF37]/75 p-3.5 flex items-center gap-3 transition-all shadow-xs"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F2D388] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-[13px] font-bold text-white truncate group-hover:text-[#F5D77A] transition-colors">
                        {shortLabel}
                      </div>
                      <div className="text-[10.5px] font-mono-num text-[#D4AF37]/90 truncate mt-0.5">
                        {regCode}
                      </div>
                    </div>
                    {allowDelete && (
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteDoc(doc);
                        }}
                        title="Excluir certidão"
                        aria-label="Excluir certidão"
                        className="p-1.5 rounded-lg text-rose-300/80 hover:text-rose-200 hover:bg-rose-500/20 shrink-0 transition-colors disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ABA 2: CERTIFICADOS E DIPLOMAS (Separados em 2 grades compactas) */}
      {activeTab === 'diplomas' && (
        <div className="space-y-5">
          {/* Área 1: Certificados Profissionais & Acadêmicos */}
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              <span>Certificados ({(citizen.approvedBar ? 1 : 0) + legacyCourses.length})</span>
            </h4>

            {!citizen.approvedBar && legacyCourses.length === 0 ? (
              <div className="p-4 rounded-2xl bg-[#121F46]/40 border border-white/10 text-xs text-blue-100/75">
                Nenhum certificado profissional ou acadêmico registrado.
              </div>
            ) : (
              <div className={`grid ${twoColGrid} gap-3`}>
                {citizen.approvedBar && (
                  <button
                    type="button"
                    onClick={() =>
                      setCertModal({
                        variant: 'bar',
                        title: 'Certificado de Habilitação na Ordem dos Advogados',
                        subtitle: 'Ordem dos Advogados do Reino Unido',
                        protocol: `ORDEM-UK-${citizen.userId.slice(0, 6).toUpperCase()}`,
                        issuedAt: citizen.updatedAt || regTimestamp,
                        parties: fullName,
                        metadata: [
                          {
                            label: inflectGender(
                              citizen.gender,
                              'Advogado Habilitado',
                              'Advogada Habilitada',
                              'Advogado(a) Habilitado(a)'
                            ),
                            value: fullName,
                          },
                          {
                            label: 'Sexo',
                            value: `${genderLabel} (${getGenderShortCode(citizen.gender)})`,
                          },
                          { label: 'Registro Civil', value: idNumber },
                          { label: 'Jurisdição', value: 'Suprema Corte & Cortes do Reino Unido' },
                        ],
                        citizenIdentity: citizen,
                        body: `Certificamos que ${fullName} (${getGenderedCitizenNoun(citizen.gender).toLowerCase()} britânic${inflectGender(
                          citizen.gender,
                          'o',
                          'a',
                          'o(a)'
                        )}) obteve aprovação oficial no Exame da Ordem dos Advogados do Reino Unido, estando plenamente habilitad${inflectGender(
                          citizen.gender,
                          'o',
                          'a',
                          'o(a)'
                        )} a exercer advocacia de defesa e acusação perante a Suprema Corte e impetrar Habeas Corpus.`,
                        signer: 'Conselho Geral da Ordem dos Advogados · Reino Unido',
                      })
                    }
                    className="group text-left rounded-2xl bg-gradient-to-br from-[#172554] to-[#121F46] hover:from-[#173063] hover:to-[#172554] border border-emerald-400/35 hover:border-emerald-300/70 p-3.5 flex items-center gap-3 transition-all"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                      <Scale className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-[13px] font-bold text-white truncate group-hover:text-emerald-200 transition-colors">
                        Ordem dos Advogados
                      </div>
                      <div className="text-[10.5px] font-mono-num text-emerald-300/90 truncate mt-0.5">
                        ORDEM-UK-{citizen.userId.slice(0, 6).toUpperCase()}
                      </div>
                    </div>
                  </button>
                )}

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
                      className="group text-left rounded-2xl bg-gradient-to-br from-[#172554] to-[#121F46] hover:from-[#172B52] hover:to-[#172554] border border-[#D4AF37]/30 hover:border-[#D4AF37]/75 p-3.5 flex items-center gap-3 transition-all"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F2D388] flex items-center justify-center shrink-0">
                        <Award className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-[13px] font-bold text-white truncate group-hover:text-[#F5D77A] transition-colors">
                          {courseTitle}
                        </div>
                        <div className="text-[10.5px] font-mono-num text-[#D4AF37]/90 truncate mt-0.5">
                          {regCode}
                        </div>
                      </div>
                    </button>
                  );
                })}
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
                    className="group text-left rounded-2xl bg-gradient-to-br from-[#172554] to-[#121F46] hover:from-[#172B52] hover:to-[#172554] border border-[#D4AF37]/30 hover:border-[#D4AF37]/75 p-3.5 flex items-center gap-3 transition-all"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F2D388] flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-[13px] font-bold text-white truncate group-hover:text-[#F5D77A] transition-colors">
                        {dip.courseTitle}
                      </div>
                      <div className="text-[10.5px] font-mono-num text-[#D4AF37]/90 truncate mt-0.5">
                        {dip.verificationCode || dip.id.slice(0, 10).toUpperCase()}
                      </div>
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
            ? citizens.find(
                (c) =>
                  c.userId ===
                  (expandedIdDoc.holderUserId ||
                    expandedIdDoc.involvedUserIds?.[0] ||
                    expandedIdDoc.authorId)
              ) || citizen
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
            ? citizens.find(
                (c) =>
                  c.userId ===
                  (expandedPassportDoc.holderUserId ||
                    expandedPassportDoc.involvedUserIds?.[0] ||
                    expandedPassportDoc.authorId)
              ) || citizen
            : null
        }
        doc={expandedPassportDoc}
        notaryDocs={notaryDocs}
        monarchName={monarchName}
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
