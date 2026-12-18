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
} from 'lucide-react';
import { getNation, getSectorLabel } from '../data/ukData';
import type {
  Citizen,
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
import { buildIntelligentBirthCertificateCopy } from '../utils/birthCertificate';
import {
  BritishDiplomaCard,
  CompaniesHouseCertificateCard,
  ExpandedDiplomaModal,
  OfficialCertificateModal,
  UkIdentityCard,
  type CertificateMetadataItem,
} from './UkIdentityCard';
import { RoyalCoatOfArmsSvg } from './UkSymbols';

export type ProfileCredentialsTab = 'docs' | 'diplomas';

interface ProfileDocumentsSectionProps {
  citizen: Citizen;
  citizens?: Citizen[];
  fictionalPeople?: FictionalPerson[];
  notaryDocs?: NotaryDocument[];
  incorporationCertificates?: IncorporationCertificate[];
  activeTab: ProfileCredentialsTab;
  onTabChange: (tab: ProfileCredentialsTab) => void;
  showTabsBar?: boolean;
  variant?: 'modal' | 'page';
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
  identidade: 'Documento Oficial de Identidade',
  cidadania: 'Certidão de Cidadania Britânica',
  titulo_eleitoral: 'Título Eleitoral do Reino Unido',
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
  notaryDocs = [],
  incorporationCertificates = [],
  activeTab,
  onTabChange,
  showTabsBar = true,
  variant = 'modal',
}: ProfileDocumentsSectionProps) {
  const [certModal, setCertModal] = useState<CertModalPayload | null>(null);
  const [diplomaModal, setDiplomaModal] = useState<UniversityDiploma | null>(null);

  const nation = getNation(citizen.nation);
  const fullName = `${citizen.politicalName}${citizen.familySurname ? ` ${citizen.familySurname}` : ''}`;
  const idNumber = citizen.ukIdNumber || 'Aguardando Registro';
  const regTimestamp = citizen.createdAt || Date.now();
  const genderLabel = getGenderLabel(citizen.gender);

  const linkedNotaryDocs = useMemo(
    () =>
      notaryDocs
        .filter((d) => isDocLinkedToCitizen(d, citizen))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [notaryDocs, citizen]
  );

  const identityDoc = useMemo(
    () => linkedNotaryDocs.find((d) => d.type === 'identidade'),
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

  const ownedIncorpCerts = useMemo(
    () => incorporationCertificates.filter((c) => c.userId === citizen.userId),
    [incorporationCertificates, citizen.userId]
  );

  const docsCount = linkedNotaryDocs.length;

  const credentialsCount =
    diplomas.length +
    (citizen.approvedBar ? 1 : 0) +
    legacyCourses.length +
    ownedIncorpCerts.length;

  const twoColGrid = variant === 'page' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2';

  function openNotaryDocumentModal(doc: NotaryDocument) {
    let resolvedBody = doc.body;
    let resolvedParties = doc.parties;
    let birthDayMonthLabel: string | null = null;
    let resolvedFiliationText: string | null = null;
    if (doc.type === 'nascimento' && doc.birthDetails) {
      const targetChild = citizens.find((c) => c.userId === doc.birthDetails!.childUserId);
      const ficChild = !targetChild ? fictionalPeople.find((f) => f.id === doc.birthDetails!.childUserId) : undefined;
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
      const dynamicCopy = buildIntelligentBirthCertificateCopy({
        childName: targetChild?.politicalName || ficChild?.name || doc.birthDetails.childName,
        childGender: targetChild?.gender || ficChild?.gender || doc.birthDetails.childGender,
        childSurname: targetChild?.familySurname || ficChild?.familySurname || doc.birthDetails.inheritedSurname,
        childUserId: targetChild?.userId || doc.birthDetails.childUserId,
        childCreatedAt: targetChild?.createdAt || ficChild?.createdAt || doc.createdAt,
        birthDay: doc.birthDetails.birthDay,
        birthMonth: doc.birthDetails.birthMonth,
        birthDayMonth: doc.birthDetails.birthDayMonth,
        childUkIdNumber: targetChild?.ukIdNumber,
        nationId: targetChild?.nation || 'england',
        constituency: targetChild?.constituency || (targetChild ? undefined : 'Registro Civil Britânico'),
        parents: liveParents,
        inheritedSurname: targetChild?.familySurname || ficChild?.familySurname || doc.birthDetails.inheritedSurname,
      });
      resolvedBody = dynamicCopy.body;
      resolvedParties = dynamicCopy.parties;
      birthDayMonthLabel = dynamicCopy.birthDayMonthLabel;
      resolvedFiliationText = dynamicCopy.filiationText;
    }
    const isPersonalUkDoc =
      doc.type === 'identidade' ||
      doc.type === 'cidadania' ||
      doc.type === 'titulo_eleitoral' ||
      doc.type === 'passaporte';
    const docHolder = citizens.find(
      (c) => c.userId === (doc.holderUserId || doc.involvedUserIds?.[0] || citizen.userId)
    ) || citizen;

    setCertModal({
      title: doc.title,
      subtitle: `HM Government · Crown Office · ${NOTARY_TYPE_LABEL[doc.type] || 'Cartório Real'}`,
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
      metadata: [
        { label: 'Classificação Oficial', value: NOTARY_TYPE_LABEL[doc.type] || doc.type },
        { label: 'Registro Crown Office', value: doc.crownNumber || `HMG-CO-${doc.protocol}` },
        { label: 'Titular / Partes', value: resolvedParties },
        ...(resolvedFiliationText
          ? [{ label: 'Filiação', value: resolvedFiliationText }]
          : []),
        ...(birthDayMonthLabel
          ? [{ label: 'Data de Nascimento (Dia e Mês)', value: birthDayMonthLabel }]
          : []),
        { label: 'Data de Emissão', value: new Date(doc.createdAt).toLocaleDateString('pt-BR') },
        { label: 'Circunscrição', value: `${nation.name} (${docHolder.constituency || nation.capital})` },
        { label: 'Emitido no Cartório por', value: doc.authorName },
        {
          label: 'Chancela Real',
          value: doc.signatureStatus === 'signed' ? 'Assinado por Sua Majestade' : 'Aguardando Assinatura Real',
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

      {/* ABA 1: DOCUMENTOS OFICIAIS DO CARTÓRIO REAL (SEM GERAÇÃO AUTOMÁTICA) */}
      {activeTab === 'docs' && (
        <div className="space-y-5">
          {identityDoc && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Documento Oficial de Identidade</span>
                </h4>
                <span className="text-[10px] text-blue-200/70">Clique no documento para ampliar</span>
              </div>
              <UkIdentityCard
                citizen={citizen}
                crownNumber={identityDoc.crownNumber}
                signatureStatus={identityDoc.signatureStatus || 'pending_royal'}
                royalSignedBy={identityDoc.royalSignedBy}
                royalSealCode={identityDoc.royalSealCode}
                onClick={() => openNotaryDocumentModal(identityDoc)}
              />
            </div>
          )}

          <div className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>Acervo Oficial do Cartório Real ({linkedNotaryDocs.length})</span>
            </h4>

            {linkedNotaryDocs.length === 0 ? (
              <div className="p-5 rounded-2xl bg-black/25 border border-amber-300/25 text-xs text-blue-100/85 space-y-1.5">
                <div className="font-display font-bold text-sm text-amber-200">
                  Nenhum documento emitido pelo Cartório Real
                </div>
                <p className="text-[11px] text-blue-100/75 leading-relaxed">
                  Nenhum documento oficial aparece automaticamente. Para obter Identidade, Certidão de Cidadania, Título Eleitoral, Passaporte Britânico ou Certidões Civis, solicite a emissão formal no Cartório Real e aguarde a Assinatura Real da Monarca.
                </p>
              </div>
            ) : (
              <div className={`grid ${twoColGrid} gap-3`}>
                {linkedNotaryDocs.map((doc) => {
                  const isSigned = doc.signatureStatus === 'signed';
                  let cardParties = doc.parties;
                  let cardBody = doc.body;
                  if (doc.type === 'nascimento' && doc.birthDetails) {
                    const targetChild = citizens.find((c) => c.userId === doc.birthDetails!.childUserId);
                    const ficChild = !targetChild ? fictionalPeople.find((f) => f.id === doc.birthDetails!.childUserId) : undefined;
                    const dyn = buildIntelligentBirthCertificateCopy({
                      childName: targetChild?.politicalName || ficChild?.name || doc.birthDetails.childName,
                      childGender: targetChild?.gender || ficChild?.gender || doc.birthDetails.childGender,
                      childSurname: targetChild?.familySurname || ficChild?.familySurname || doc.birthDetails.inheritedSurname,
                      childUserId: targetChild?.userId || doc.birthDetails.childUserId,
                      childCreatedAt: targetChild?.createdAt || ficChild?.createdAt || doc.createdAt,
                      birthDay: doc.birthDetails.birthDay,
                      birthMonth: doc.birthDetails.birthMonth,
                      birthDayMonth: doc.birthDetails.birthDayMonth,
                      childUkIdNumber: targetChild?.ukIdNumber,
                      nationId: targetChild?.nation || 'england',
                      constituency: targetChild?.constituency || (targetChild ? undefined : 'Registro Civil Britânico'),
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
                      inheritedSurname: targetChild?.familySurname || ficChild?.familySurname || doc.birthDetails.inheritedSurname,
                    });
                    cardParties = dyn.parties;
                    cardBody = dyn.body;
                  }
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => openNotaryDocumentModal(doc)}
                      className="text-left rounded-2xl overflow-hidden bg-[#F7F4EE] hover:bg-[#FDFBF7] text-[#111827] border-2 border-[#8B6914]/65 hover:border-[#8B6914] transition-all shadow-sm group"
                    >
                      <div className="px-4 py-2.5 bg-[#081736] text-white border-b border-[#8B6914]/50 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <RoyalCoatOfArmsSvg className="w-6 h-6 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-amber-300 truncate">
                              HM Government · Crown Office
                            </div>
                            <div className="text-[10px] font-semibold text-blue-100 truncate">
                              {NOTARY_TYPE_LABEL[doc.type] || doc.type}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono-num text-[10px] font-bold text-amber-200 shrink-0">
                          {doc.crownNumber || doc.protocol}
                        </span>
                      </div>

                      <div className="p-4 space-y-2">
                        <div
                          className="font-display text-sm font-bold text-[#081736] line-clamp-1"
                          style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                        >
                          {doc.title}
                        </div>
                        <div className="text-[11px] text-slate-700 line-clamp-1">
                          Titular / Partes: <strong>{cardParties}</strong>
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                          {cardBody}
                        </p>

                        <div className="pt-2 border-t border-[#D8C59B] flex items-center justify-between gap-2 text-[10px]">
                          <span
                            className={`font-bold uppercase tracking-wider ${
                              isSigned ? 'text-emerald-800' : 'text-[#7F1D1D]'
                            }`}
                          >
                            {isSigned ? 'Assinado · Selo Real' : 'Aguardando Assinatura Real'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-[#081736] shrink-0">
                            {(doc.docUrl || doc.pdfDataUrl) && (
                              <Paperclip className="w-3 h-3 text-[#7C5808] mr-1" />
                            )}
                            <Maximize2 className="w-3 h-3" />
                            Abrir
                          </span>
                        </div>
                      </div>
                    </button>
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
                <span>Certificações Profissionais & Acadêmicas</span>
              </h4>

              <div className={`grid ${twoColGrid} gap-3`}>
                {citizen.approvedBar && (
                  <button
                    type="button"
                    onClick={() =>
                      setCertModal({
                        title: 'Certificado de Habilitação na Ordem dos Advogados',
                        subtitle: 'Bar Council · Ordem dos Advogados do Reino Unido',
                        protocol: `BAR-${citizen.userId.slice(0, 6).toUpperCase()}`,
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
                        signer: 'General Council of the Bar · Reino Unido',
                      })
                    }
                    className="text-left p-4 rounded-2xl bg-gradient-to-br from-[#0F234A] to-[#1A3566] border border-emerald-400/40 hover:border-emerald-300/75 transition-all space-y-2 group"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        <Scale className="w-3.5 h-3.5" />
                        Ordem dos Advogados (Bar Exam)
                      </span>
                      <span className="font-mono-num text-[10px] text-emerald-200/80">
                        BAR-{citizen.userId.slice(0, 6).toUpperCase()}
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

                {legacyCourses.map((courseTitle) => (
                  <button
                    key={courseTitle}
                    type="button"
                    onClick={() =>
                      setCertModal({
                        title: `Certificado Acadêmico: ${courseTitle}`,
                        subtitle: 'Ministério da Educação · Registro Acadêmico',
                        protocol: `EDU-${citizen.userId.slice(0, 5).toUpperCase()}`,
                        issuedAt: citizen.updatedAt || regTimestamp,
                        parties: fullName,
                        metadata: [
                          { label: 'Formação / Curso', value: courseTitle },
                          { label: 'Graduado(a)', value: fullName },
                          { label: 'Gênero', value: genderLabel },
                          { label: 'Registro Civil', value: idNumber },
                        ],
                        body: `Certificamos a conclusão do programa acadêmico "${courseTitle}" por ${fullName}, devidamente averbada nos assentos educacionais do Reino Unido.`,
                        signer: 'Secretaria Real de Educação & Universidades',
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
                      <span>Formação Registrada</span>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Maximize2 className="w-3 h-3" />
                        Ampliar
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Certificados de Incorporação (Companies House) */}
          {ownedIncorpCerts.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Certificados de Incorporação · Companies House ({ownedIncorpCerts.length})</span>
              </h4>
              <div className={`grid ${twoColGrid} gap-3`}>
                {ownedIncorpCerts.map((cert) => (
                  <CompaniesHouseCertificateCard
                    key={cert.id}
                    cert={cert}
                    citizen={citizen}
                    onClick={() =>
                      setCertModal({
                        title: `Certificado de Incorporação · ${cert.crn}`,
                        subtitle: 'Companies House · Secretaria de Negócios & Habitação',
                        protocol: cert.crn,
                        issuedAt: cert.approvedAt || cert.createdAt,
                        parties: cert.userName || fullName,
                        metadata: [
                          { label: 'Número CRN', value: cert.crn },
                          { label: 'Setor Comercial', value: getSectorLabel(cert.sector) },
                          { label: 'Titular', value: cert.userName || fullName },
                          {
                            label: 'Situação',
                            value:
                              cert.status === 'used'
                                ? `Empresa Ativa (${cert.companyName || 'Incorporada'})`
                                : cert.status === 'approved'
                                ? 'Habilitado para Fundação'
                                : 'Em Análise Ministerial',
                          },
                          ...(cert.approvedBy ? [{ label: 'Autorizado por', value: cert.approvedBy }] : []),
                        ],
                        body: `A Companies House certifica o registro comercial ${cert.crn} no setor de ${getSectorLabel(
                          cert.sector
                        )} em titularidade de ${cert.userName || fullName}${
                          cert.companyName ? `, vinculado à empresa ${cert.companyName}` : ''
                        }.`,
                        signer: cert.approvedBy
                          ? `Companies House · Chancela de ${cert.approvedBy}`
                          : 'Companies House · Reino Unido',
                      })
                    }
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Detalhado de Certidões & Documentos */}
      <OfficialCertificateModal
        open={Boolean(certModal)}
        onClose={() => setCertModal(null)}
        title={certModal?.title || ''}
        subtitle={certModal?.subtitle}
        protocol={certModal?.protocol || ''}
        crownNumber={certModal?.crownNumber}
        issuedAt={certModal?.issuedAt || Date.now()}
        body={certModal?.body || ''}
        parties={certModal?.parties}
        signer={certModal?.signer}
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
        onClose={() => setDiplomaModal(null)}
      />
    </div>
  );
}
