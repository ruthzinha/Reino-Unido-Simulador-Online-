import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  FileCheck2,
  FileText,
  GraduationCap,
  Heart,
  Maximize2,
  Paperclip,
  Scale,
  ScrollText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { getNation, getParty, getSectorLabel } from '../data/ukData';
import type {
  Citizen,
  IncorporationCertificate,
  NotaryDocument,
  UniversityDiploma,
} from '../types/game';
import {
  formatUkIdNumber,
  getGenderLabel,
  getGenderedCitizenNoun,
  getGenderedFamilyRole,
  getGenderedMaritalStatus,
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

export type ProfileCredentialsTab = 'docs' | 'diplomas';

interface ProfileDocumentsSectionProps {
  citizen: Citizen;
  citizens?: Citizen[];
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
  issuedAt: number;
  body: string;
  parties?: string;
  signer?: string;
  metadata?: CertificateMetadataItem[];
  citizenIdentity?: Citizen;
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}

const NOTARY_TYPE_LABEL: Record<NotaryDocument['type'], string> = {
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
  if (doc.involvedUserIds?.includes(citizen.userId)) return true;
  if (
    doc.birthDetails &&
    (doc.birthDetails.childUserId === citizen.userId ||
      doc.birthDetails.parents.some((p) => p.userId === citizen.userId))
  ) {
    return true;
  }
  if (doc.authorId === citizen.userId) return true;
  const name = citizen.politicalName.trim().toLowerCase();
  if (name.length < 3) return false;
  const parties = (doc.parties || '').toLowerCase();
  const title = (doc.title || '').toLowerCase();
  const body = (doc.body || '').toLowerCase();
  return parties.includes(name) || title.includes(name) || body.includes(name);
}

export function ProfileDocumentsSection({
  citizen,
  citizens = [],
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
  const party = getParty(citizen.party);
  const fullName = `${citizen.politicalName}${citizen.familySurname ? ` ${citizen.familySurname}` : ''}`;
  const idNumber = citizen.ukIdNumber || formatUkIdNumber(citizen.userId, citizen.createdAt);
  const regTimestamp = citizen.createdAt || Date.now();
  const regDateLabel = new Date(regTimestamp).toLocaleDateString('pt-BR');
  const genderLabel = getGenderLabel(citizen.gender);

  const liveSpouseName = useMemo(() => {
    if (citizen.spouseId) {
      const spouse = citizens.find((c) => c.userId === citizen.spouseId);
      if (spouse?.politicalName) {
        return `${spouse.politicalName}${spouse.familySurname ? ` ${spouse.familySurname}` : ''}`;
      }
    }
    return citizen.spouseName || null;
  }, [citizen.spouseId, citizen.spouseName, citizens]);

  const linkedNotaryDocs = useMemo(
    () =>
      notaryDocs
        .filter((d) => isDocLinkedToCitizen(d, citizen))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [notaryDocs, citizen]
  );

  const explicitBirthDoc = useMemo(
    () =>
      linkedNotaryDocs.find(
        (d) =>
          d.type === 'nascimento' &&
          (d.birthDetails ? d.birthDetails.childUserId === citizen.userId : true)
      ),
    [linkedNotaryDocs, citizen.userId]
  );

  const explicitMarriageDoc = useMemo(
    () => linkedNotaryDocs.find((d) => d.type === 'casamento'),
    [linkedNotaryDocs]
  );

  const showMarriageCertificate =
    citizen.maritalStatus === 'casado' || Boolean(explicitMarriageDoc);

  const otherNotaryDocs = useMemo(
    () =>
      linkedNotaryDocs.filter(
        (d) =>
          d.id !== explicitBirthDoc?.id &&
          !(citizen.maritalStatus === 'casado' && d.id === explicitMarriageDoc?.id)
      ),
    [linkedNotaryDocs, explicitBirthDoc, explicitMarriageDoc, citizen.maritalStatus]
  );

  const parentLinks = useMemo(
    () => (citizen.familyLinks || []).filter((l) => l.relation === 'pai_mae'),
    [citizen.familyLinks]
  );

  const liveBirthData = useMemo(() => {
    const liveParents = explicitBirthDoc?.birthDetails
      ? explicitBirthDoc.birthDetails.parents.map((p) => {
          const liveCit = citizens.find((c) => c.userId === p.userId);
          return {
            ...p,
            name: liveCit?.politicalName || p.name,
            gender: normalizeGender(liveCit?.gender || p.gender),
            familySurname: liveCit?.familySurname || p.familySurname,
          };
        })
      : parentLinks.slice(0, 2).map((l) => {
          const liveCit = citizens.find((c) => c.userId === l.targetUserId);
          return {
            userId: l.targetUserId,
            name: liveCit?.politicalName || l.targetName,
            gender: normalizeGender(liveCit?.gender),
            relationType: (l.type === 'adotivo' ? 'adotivo' : 'biologico') as 'biologico' | 'adotivo',
            familySurname: liveCit?.familySurname,
          };
        });

    return buildIntelligentBirthCertificateCopy({
      childName: citizen.politicalName,
      childGender: citizen.gender,
      childSurname: citizen.familySurname,
      childUserId: citizen.userId,
      childCreatedAt: citizen.createdAt,
      childUkIdNumber: citizen.ukIdNumber,
      nationId: citizen.nation,
      constituency: citizen.constituency,
      parents: liveParents,
      inheritedSurname: citizen.familySurname || explicitBirthDoc?.birthDetails?.inheritedSurname,
    });
  }, [explicitBirthDoc, parentLinks, citizens, citizen]);

  const filiationSummary = liveBirthData.filiationText;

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

  const docsCount =
    2 + // Documento de Identidade + Certidão de Nascimento
    (showMarriageCertificate ? 1 : 0) +
    otherNotaryDocs.length;

  const credentialsCount =
    diplomas.length +
    (citizen.approvedBar ? 1 : 0) +
    legacyCourses.length +
    ownedIncorpCerts.length;

  const twoColGrid = variant === 'page' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2';

  function openIdentityModal() {
    setCertModal({
      title: 'Documento Oficial de Identidade',
      subtitle: 'Registro Civil & Passaporte Interno · Reino Unido',
      protocol: idNumber,
      issuedAt: regTimestamp,
      citizenIdentity: citizen,
      metadata: [
        { label: 'Nome Completo', value: fullName },
        { label: 'Gênero', value: genderLabel },
        { label: 'Data de Nascimento / Registro', value: regDateLabel },
        { label: 'Registro Civil', value: idNumber },
        { label: 'Nação & Capital', value: `${nation.name} (${nation.capital})` },
        { label: 'Distrito Eleitoral', value: citizen.constituency || nation.capital },
        { label: 'Filiação Partidária', value: party.code === 'IND' ? 'Sem partido' : `${party.name} (${party.shortName})` },
        {
          label: 'Estado Civil',
          value: getGenderedMaritalStatus(citizen.maritalStatus, citizen.gender, liveSpouseName),
        },
      ],
      body: `O Registro Civil do Reino Unido atesta que ${fullName}, ${getGenderedCitizenNoun(
        citizen.gender
      ).toLowerCase()} de gênero ${genderLabel.toLowerCase()}, encontra-se regularmente matriculad${inflectGender(
        citizen.gender,
        'o',
        'a',
        'o(a)'
      )} sob o número ${idNumber}, vinculad${inflectGender(
        citizen.gender,
        'o',
        'a',
        'o(a)'
      )} à circunscrição de ${citizen.constituency || nation.capital} (${nation.name}).`,
      signer: 'Home Office & Registro Civil do Reino Unido',
    });
  }

  function openBirthCertificateModal() {
    const protocol = explicitBirthDoc?.protocol || `NASC-${citizen.userId.slice(0, 6).toUpperCase()}`;
    const issuedAt = explicitBirthDoc?.createdAt || regTimestamp;

    setCertModal({
      title: 'Certidão de Nascimento',
      subtitle: 'Cartório Público · Registro Civil de Nascimento',
      protocol,
      issuedAt,
      parties: liveBirthData.parties || fullName,
      docUrl: explicitBirthDoc?.docUrl,
      pdfName: explicitBirthDoc?.pdfName,
      pdfDataUrl: explicitBirthDoc?.pdfDataUrl,
      metadata: [
        { label: 'Registrado(a)', value: fullName },
        { label: 'Gênero Declarado', value: genderLabel },
        { label: 'Data de Nascimento / Registro', value: regDateLabel },
        { label: 'Naturalidade / Região', value: `${nation.name} · ${citizen.constituency || nation.capital}` },
        { label: 'Registro Geral (UK ID)', value: idNumber },
        { label: 'Filiação Averbada', value: filiationSummary },
      ],
      body: liveBirthData.body,
      signer: explicitBirthDoc?.authorName
        ? `Cartório Público · Lavrado por ${explicitBirthDoc.authorName}`
        : 'Cartório Público & Registro Civil do Reino Unido',
    });
  }

  function openMarriageCertificateModal() {
    const protocol =
      explicitMarriageDoc?.protocol || `CAS-${citizen.userId.slice(0, 6).toUpperCase()}`;
    const issuedAt = explicitMarriageDoc?.createdAt || citizen.updatedAt || regTimestamp;
    const maritalDesc = getGenderedMaritalStatus(
      citizen.maritalStatus === 'casado' ? 'casado' : explicitMarriageDoc ? 'casado' : citizen.maritalStatus,
      citizen.gender,
      liveSpouseName
    );
    const partiesText =
      liveSpouseName
        ? `${fullName} & ${liveSpouseName}`
        : explicitMarriageDoc?.parties || fullName;

    setCertModal({
      title: 'Certidão de Casamento Civil',
      subtitle: 'Cartório Real · Matrimônio & Estado Civil',
      protocol,
      issuedAt,
      parties: partiesText,
      docUrl: explicitMarriageDoc?.docUrl,
      pdfName: explicitMarriageDoc?.pdfName,
      pdfDataUrl: explicitMarriageDoc?.pdfDataUrl,
      metadata: [
        { label: 'Contraente', value: fullName },
        { label: 'Gênero', value: genderLabel },
        { label: 'Cônjuge', value: liveSpouseName || 'Registrado nos autos' },
        { label: 'Estado Civil Atual', value: maritalDesc },
        { label: 'Sobrenome de Família', value: citizen.familySurname || 'Sem averbação adicional' },
        { label: 'Protocolo Cartorial', value: protocol },
      ],
      body: `Certificamos que perante o Cartório Civil do Reino Unido encontra-se lavrado o matrimônio de ${fullName} (gênero ${genderLabel.toLowerCase()}), constando oficialmente como ${maritalDesc}. Registro civil vinculado ao documento nº ${idNumber}.`,
      signer: 'Cartório Real & Registro Civil do Reino Unido',
    });
  }

  function openNotaryDocumentModal(doc: NotaryDocument) {
    let resolvedBody = doc.body;
    let resolvedParties = doc.parties;
    if (doc.type === 'nascimento' && doc.birthDetails) {
      const targetChild = citizens.find((c) => c.userId === doc.birthDetails!.childUserId);
      const liveParents = doc.birthDetails.parents.map((p) => {
        const liveP = citizens.find((c) => c.userId === p.userId);
        return {
          ...p,
          name: liveP?.politicalName || p.name,
          gender: normalizeGender(liveP?.gender || p.gender),
          familySurname: liveP?.familySurname || p.familySurname,
        };
      });
      if (targetChild) {
        const dynamicCopy = buildIntelligentBirthCertificateCopy({
          childName: targetChild.politicalName,
          childGender: targetChild.gender,
          childSurname: targetChild.familySurname,
          childUserId: targetChild.userId,
          childCreatedAt: targetChild.createdAt,
          childUkIdNumber: targetChild.ukIdNumber,
          nationId: targetChild.nation,
          constituency: targetChild.constituency,
          parents: liveParents,
          inheritedSurname: targetChild.familySurname || doc.birthDetails.inheritedSurname,
        });
        resolvedBody = dynamicCopy.body;
        resolvedParties = dynamicCopy.parties;
      }
    }
    setCertModal({
      title: doc.title,
      subtitle: `Cartório Público · ${NOTARY_TYPE_LABEL[doc.type] || 'Ato Cartorial'}`,
      protocol: doc.protocol,
      issuedAt: doc.createdAt,
      parties: resolvedParties,
      body: resolvedBody,
      docUrl: doc.docUrl,
      pdfName: doc.pdfName,
      pdfDataUrl: doc.pdfDataUrl,
      metadata: [
        { label: 'Tipo de Registro', value: NOTARY_TYPE_LABEL[doc.type] || doc.type },
        { label: 'Protocolo', value: doc.protocol },
        { label: 'Partes Envolvidas', value: resolvedParties },
        { label: 'Lavrado por', value: doc.authorName },
        ...(typeof doc.feePaidGBP === 'number' && doc.feePaidGBP > 0
          ? [{ label: 'Taxa Cartorial', value: `£${doc.feePaidGBP}` }]
          : []),
      ],
      signer: `Cartório Público · Lavrado por ${doc.authorName}`,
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

      {/* ABA 1: DOCUMENTOS OFICIAIS & CARTÓRIO */}
      {activeTab === 'docs' && (
        <div className="space-y-5">
          {/* Documento de Identidade */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Documento de Identidade</span>
              </h4>
              <span className="text-[10px] text-blue-200/70">Clique no documento para ampliar</span>
            </div>
            <UkIdentityCard citizen={citizen} onClick={openIdentityModal} />
          </div>

          {/* Certidões Civis (Nascimento & Casamento) */}
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>Certidões do Registro Civil</span>
            </h4>

            <div className={`grid ${twoColGrid} gap-3`}>
              {/* Certidão de Nascimento */}
              <button
                type="button"
                onClick={openBirthCertificateModal}
                className="text-left p-4 rounded-2xl bg-black/25 hover:bg-black/35 border border-amber-300/30 hover:border-amber-300/65 transition-all space-y-2.5 group"
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    <ScrollText className="w-3.5 h-3.5" />
                    Certidão de Nascimento
                  </span>
                  <span className="font-mono-num text-[10px] text-amber-200/80">
                    {explicitBirthDoc?.protocol || `NASC-${citizen.userId.slice(0, 6).toUpperCase()}`}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="font-display text-sm font-bold text-white">{fullName}</div>
                  <div className="text-[11px] text-blue-100/85">
                    Gênero: <strong className="text-white">{genderLabel}</strong> · Data:{' '}
                    <span className="font-mono-num">{regDateLabel}</span>
                  </div>
                  <div className="text-[11px] text-blue-200/80">
                    Naturalidade: {nation.name} ({citizen.constituency || nation.capital})
                  </div>
                  <div className="text-[11px] text-blue-200/75 line-clamp-2">
                    Filiação: {filiationSummary}
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between text-[10px] text-amber-200/80 group-hover:text-amber-200">
                  <span className="font-mono-num">Registro {idNumber}</span>
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Maximize2 className="w-3 h-3" />
                    Visualizar Certidão
                  </span>
                </div>
              </button>

              {/* Certidão de Casamento (quando houver) */}
              {showMarriageCertificate && (
                <button
                  type="button"
                  onClick={openMarriageCertificateModal}
                  className="text-left p-4 rounded-2xl bg-black/25 hover:bg-black/35 border border-rose-300/35 hover:border-rose-300/70 transition-all space-y-2.5 group"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-300">
                      <Heart className="w-3.5 h-3.5" />
                      Certidão de Casamento
                    </span>
                    <span className="font-mono-num text-[10px] text-rose-200/85">
                      {explicitMarriageDoc?.protocol || `CAS-${citizen.userId.slice(0, 6).toUpperCase()}`}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="font-display text-sm font-bold text-white">
                      {liveSpouseName ? `${fullName} & ${liveSpouseName}` : explicitMarriageDoc?.parties || fullName}
                    </div>
                    <div className="text-[11px] text-blue-100/85">
                      {getGenderedMaritalStatus(
                        citizen.maritalStatus === 'casado' ? 'casado' : 'casado',
                        citizen.gender,
                        liveSpouseName
                      )}
                    </div>
                    <div className="text-[11px] text-blue-200/80">
                      Gênero: <strong className="text-white">{genderLabel}</strong> · Sobrenome:{' '}
                      {citizen.familySurname || 'Individual'}
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between text-[10px] text-rose-200/85 group-hover:text-rose-200">
                    <span className="font-mono-num">
                      Emissão: {new Date(explicitMarriageDoc?.createdAt || citizen.updatedAt || regTimestamp).toLocaleDateString('pt-BR')}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Maximize2 className="w-3 h-3" />
                      Visualizar Certidão
                    </span>
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* Demais Registros Emitidos pelo Cartório */}
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Registros & Atos Emitidos pelo Cartório ({otherNotaryDocs.length})</span>
            </h4>

            {otherNotaryDocs.length === 0 ? (
              <div className="p-4 rounded-2xl bg-black/20 border border-white/10 text-xs text-blue-100/75">
                Nenhum contrato, procuração ou averbação adicional emitido no Cartório para este perfil até o momento.
              </div>
            ) : (
              <div className={`grid ${twoColGrid} gap-3`}>
                {otherNotaryDocs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => openNotaryDocumentModal(doc)}
                    className="text-left p-4 rounded-2xl bg-black/25 hover:bg-black/35 border border-white/15 hover:border-amber-300/60 transition-all space-y-2 group"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 truncate">
                        {NOTARY_TYPE_LABEL[doc.type] || doc.type}
                      </span>
                      <span className="font-mono-num text-[10px] text-blue-200/80 shrink-0">
                        {doc.protocol}
                      </span>
                    </div>

                    <div className="font-display text-sm font-bold text-white line-clamp-1">
                      {doc.title}
                    </div>
                    <div className="text-[11px] text-blue-100/85 line-clamp-1">
                      Partes: <strong>{doc.parties}</strong>
                    </div>
                    <p className="text-[11px] text-blue-200/75 line-clamp-2 leading-relaxed">
                      {doc.body}
                    </p>

                    <div className="pt-1 flex items-center justify-between gap-2 text-[10px] text-amber-200/80 group-hover:text-amber-200">
                      <span className="font-mono-num">
                        {new Date(doc.createdAt).toLocaleDateString('pt-BR')}
                        {(doc.docUrl || doc.pdfDataUrl) && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-sky-300">
                            <Paperclip className="w-3 h-3" /> Anexo
                          </span>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold shrink-0">
                        <Maximize2 className="w-3 h-3" />
                        Ampliar
                      </span>
                    </div>
                  </button>
                ))}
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
        issuedAt={certModal?.issuedAt || Date.now()}
        body={certModal?.body || ''}
        parties={certModal?.parties}
        signer={certModal?.signer}
        metadata={certModal?.metadata}
        citizenIdentity={certModal?.citizenIdentity}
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
