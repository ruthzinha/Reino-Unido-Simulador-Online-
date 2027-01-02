import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  ImagePlus,
  Landmark,
  Lock,
  Megaphone,
  Newspaper,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { SOCIAL_NETWORK_NAME, getParty } from '../data/ukData';
import type {
  Citizen,
  Company,
  GameSnapshot,
  JournalCategory,
  PostAuthorProfileType,
  WorldState,
} from '../types/game';
import { createAgoraPost } from '../services/worldService';
import { resizeImageWithMeta } from '../utils/imageUpload';
import { isCitizenCurrentlyImprisoned } from '../utils/moderation';
import {
  applyMentionSelection,
  filterMentionCandidates,
  getActiveMentionQuery,
  normalizeCitizenHandle,
  type ActiveMentionQuery,
} from '../utils/mentions';
import {
  JOURNAL_CATEGORIES,
  POST_MAX_LENGTH,
} from '../utils/postLifecycle';
import {
  buildPostAuthorProfileOptions,
  getInstitutionalQuickActions,
} from '../utils/postComposerOptions';
import { AttachmentPicker } from './AttachmentControls';
import { MentionAutocomplete } from './MentionAutocomplete';
import { CitizenAvatar, RoyalCoatOfArmsSvg } from './UkSymbols';

export type CreateActionTarget =
  | { tab: 'comms'; sub?: string }
  | { tab: 'powers'; sub?: string }
  | { tab: 'elections'; sub?: string }
  | { tab: 'gazette'; sub?: string }
  | { tab: 'nations'; sub?: string }
  | { tab: 'more'; sub?: string };

type ComposerMode = 'menu' | 'rede' | 'jornais' | 'instituicoes';

interface CreateActionModalProps {
  open: boolean;
  me: Citizen;
  world: WorldState;
  citizens: Citizen[];
  myMediaCompanies: Company[];
  companies: Company[];
  isRoyalAdmin: boolean;
  sessionToken: string | null;
  onClose: () => void;
  onSnapshot: (snap: GameSnapshot) => void;
  onSelect: (target: CreateActionTarget) => void;
  onNotify: (msg: string) => void;
}

function InstitutionEmblem({
  imageUrl,
  alt,
  accentColor,
}: {
  imageUrl?: string;
  alt: string;
  accentColor: string;
}) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [imageUrl]);

  if (imageUrl && !imgErr) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
        className="w-11 h-11 rounded-xl object-cover shrink-0 border-2 bg-[#182C61]/85"
        style={{ borderColor: accentColor }}
      />
    );
  }
  return (
    <div
      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border-2 bg-gradient-to-br from-[#0F2859] to-[#182C61] text-[#D4AF37]"
      style={{ borderColor: accentColor }}
    >
      <Landmark className="w-5 h-5" />
    </div>
  );
}

export function CreateActionModal({
  open,
  me,
  world,
  citizens,
  myMediaCompanies,
  companies,
  isRoyalAdmin,
  sessionToken,
  onClose,
  onSnapshot,
  onSelect,
  onNotify,
}: CreateActionModalProps) {
  const [mode, setMode] = useState<ComposerMode>('menu');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageDims, setImageDims] = useState<{ width: number; height: number } | null>(null);
  const [docUrl, setDocUrl] = useState('');
  const [pdfName, setPdfName] = useState('');
  const [pdfDataUrl, setPdfDataUrl] = useState('');
  const [journalCategory, setJournalCategory] = useState<JournalCategory>('materia');
  const [selectedJournalId, setSelectedJournalId] = useState('');
  const [selectedOfficialKey, setSelectedOfficialKey] = useState('');
  const [mention, setMention] = useState<ActiveMentionQuery | null>(null);
  const [busy, setBusy] = useState(false);

  const isImprisoned = isCitizenCurrentlyImprisoned(me);
  const myParty = getParty(me.party);

  const authorOptions = useMemo(
    () => buildPostAuthorProfileOptions(me, world, companies, isRoyalAdmin),
    [me, world, companies, isRoyalAdmin]
  );

  const officialOptions = useMemo(
    () => authorOptions.filter((o) => o.isOfficial),
    [authorOptions]
  );

  const activeJournal = useMemo(
    () => myMediaCompanies.find((c) => c.id === selectedJournalId) || myMediaCompanies[0] || null,
    [myMediaCompanies, selectedJournalId]
  );

  const activeOfficial = useMemo(
    () => officialOptions.find((o) => o.key === selectedOfficialKey) || officialOptions[0] || null,
    [officialOptions, selectedOfficialKey]
  );

  const institutionalActions = useMemo(
    () => getInstitutionalQuickActions(activeOfficial),
    [activeOfficial]
  );

  useEffect(() => {
    if (open) {
      setMode('menu');
      setMention(null);
      if (myMediaCompanies.length > 0 && !selectedJournalId) {
        setSelectedJournalId(myMediaCompanies[0].id);
      }
      if (officialOptions.length > 0 && !selectedOfficialKey) {
        setSelectedOfficialKey(officialOptions[0].key);
      }
    }
  }, [open, myMediaCompanies, officialOptions, selectedJournalId, selectedOfficialKey]);

  if (!open) return null;

  function resetDraft() {
    setContent('');
    setImageUrl('');
    setImageDims(null);
    setDocUrl('');
    setPdfName('');
    setPdfDataUrl('');
    setJournalCategory('materia');
    setMention(null);
  }

  function handleClose() {
    if (busy) return;
    resetDraft();
    setMode('menu');
    onClose();
  }

  async function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await resizeImageWithMeta(file, 960, false, 0.82);
      setImageUrl(processed.dataUrl);
      setImageDims({
        width: processed.naturalWidth || processed.width,
        height: processed.naturalHeight || processed.height,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (isImprisoned) {
      onNotify('Você está detido na Penitenciária de Sua Majestade e não pode publicar.');
      return;
    }
    if (!content.trim() && !imageUrl && !docUrl.trim() && !pdfDataUrl) {
      onNotify('Escreva um texto ou anexe uma foto/documento para publicar.');
      return;
    }

    let postAsType: PostAuthorProfileType = 'personal';
    let postAsId = me.userId;
    let journalId: string | undefined;
    let tag: 'debate' | 'campanha' | 'economia' | 'coroa' | 'imprensa' = 'debate';
    let targetSub: 'rede' | 'jornais' | 'instituicoes' = 'rede';
    let successMsg = `Publicação enviada na ${SOCIAL_NETWORK_NAME}!`;

    if (mode === 'jornais') {
      if (!activeJournal) {
        onNotify('Apenas donos ou jornalistas contratados podem publicar em Jornais.');
        return;
      }
      postAsType = 'journal';
      postAsId = activeJournal.id;
      journalId = activeJournal.id;
      tag = 'imprensa';
      targetSub = 'jornais';
      const catLabel =
        JOURNAL_CATEGORIES.find((c) => c.id === journalCategory)?.label || 'Matéria';
      successMsg = `${catLabel} de ${activeJournal.name} publicada em Jornais!`;
    } else if (mode === 'instituicoes') {
      if (!activeOfficial) {
        onNotify('Você não possui cargo institucional para publicar nesta seção.');
        return;
      }
      postAsType = activeOfficial.type;
      postAsId = activeOfficial.id;
      tag = activeOfficial.type === 'crown' ? 'coroa' : 'debate';
      targetSub = 'instituicoes';
      successMsg = `Comunicado oficial de ${activeOfficial.title} publicado!`;
    }

    setBusy(true);
    try {
      const next = await createAgoraPost(
        content,
        tag,
        sessionToken,
        imageUrl || undefined,
        journalId,
        {
          postAsType,
          postAsId,
          journalCategory: mode === 'jornais' ? journalCategory : undefined,
          docUrl: docUrl.trim() || undefined,
          pdfName: pdfName || undefined,
          pdfDataUrl: pdfDataUrl || undefined,
        }
      );
      onSnapshot(next);
      resetDraft();
      setMode('menu');
      onClose();
      onSelect({ tab: 'comms', sub: targetSub });
      onNotify(successMsg);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao publicar.');
    } finally {
      setBusy(false);
    }
  }

  const canPublishJournal = myMediaCompanies.length > 0;
  const canPublishOfficial = officialOptions.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#122354]/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl bg-[#182C61]/85 border border-[#D4AF37]/40 text-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#122354] border-b border-[#1E3560] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode !== 'menu' && (
              <button
                type="button"
                onClick={() => {
                  setMention(null);
                  setMode('menu');
                }}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#F5D77A] flex items-center justify-center shrink-0 transition-colors"
                aria-label="Voltar aos modos de publicação"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
                {mode === 'menu'
                  ? 'Nova Publicação'
                  : mode === 'rede'
                  ? SOCIAL_NETWORK_NAME
                  : mode === 'jornais'
                  ? 'Publicar em Jornais'
                  : 'Comunicado Oficial'}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {mode === 'menu'
                  ? 'Escolha onde deseja publicar · Limite de 8.000 caracteres'
                  : mode === 'rede'
                  ? 'Publicação pessoal · Visível por 14 dias no feed'
                  : mode === 'jornais'
                  ? 'Redação & Imprensa · Visível por 14 dias · Escolha a categoria abaixo'
                  : 'Perfil oficial verificado · Atos e comunicados visíveis por 14 dias'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center shrink-0 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {mode === 'menu' ? (
          <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
            {isImprisoned && (
              <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-100 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <span>
                  Você está cumprindo pena na Penitenciária de Sua Majestade e não pode publicar até a soltura.
                </span>
              </div>
            )}

            {/* Option 1: Rede Britânia */}
            <button
              type="button"
              disabled={isImprisoned}
              onClick={() => setMode('rede')}
              className="w-full text-left p-4 rounded-2xl bg-gradient-to-br from-[#182C61] to-[#182C61] border border-[#D4AF37]/30 hover:border-[#D4AF37] disabled:opacity-50 transition-all flex items-center gap-3.5 group"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5 text-[#D4AF37]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm sm:text-base font-bold text-white group-hover:text-[#F5D77A] transition-colors">
                    {SOCIAL_NETWORK_NAME}
                  </span>
                  <span className="text-[10px] font-semibold text-[#F5D77A]/80">Pessoal</span>
                </div>
                <p className="text-xs text-slate-300/85 mt-0.5 leading-snug">
                  Publique opiniões, fotos, documentos ou marque cidadãos com @ (até 8.000 caracteres).
                </p>
              </div>
            </button>

            {/* Option 2: Jornais */}
            <button
              type="button"
              disabled={isImprisoned}
              onClick={() => {
                if (!canPublishJournal) {
                  onClose();
                  onSelect({ tab: 'more', sub: 'companies' });
                  onNotify('Apenas donos ou jornalistas contratados publicam em Jornais. Registre ou ingresse em uma empresa de mídia.');
                  return;
                }
                setMode('jornais');
              }}
              className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center gap-3.5 group disabled:opacity-50 ${
                canPublishJournal
                  ? 'bg-gradient-to-br from-[#102652] to-[#182C61] border-[#D4AF37]/30 hover:border-[#D4AF37]'
                  : 'bg-[#182C61]/85/75 border-white/10 hover:border-white/25'
              }`}
            >
              <div
                className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                  canPublishJournal
                    ? 'bg-sky-500/15 border-sky-400/45 text-sky-300'
                    : 'bg-white/5 border-white/15 text-slate-400'
                }`}
              >
                {canPublishJournal ? <Newspaper className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-display text-sm sm:text-base font-bold transition-colors ${
                      canPublishJournal
                        ? 'text-white group-hover:text-[#F5D77A]'
                        : 'text-slate-300'
                    }`}
                  >
                    Jornais
                  </span>
                  <span className="text-[10px] font-semibold text-sky-300/90">
                    {canPublishJournal ? `${myMediaCompanies.length} vinculado(s)` : 'Exclusivo Imprensa'}
                  </span>
                </div>
                <p className="text-xs text-slate-300/80 mt-0.5 leading-snug">
                  {canPublishJournal
                    ? `Publique Matéria, Opinião ou Urgente como ${myMediaCompanies[0].name}.`
                    : 'Restrito a proprietários e jornalistas contratados de veículos de mídia. Toque para abrir Empresas.'}
                </p>
              </div>
            </button>

            {/* Option 3: Instituições */}
            <button
              type="button"
              disabled={isImprisoned || !canPublishOfficial}
              onClick={() => setMode('instituicoes')}
              className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center gap-3.5 group ${
                canPublishOfficial && !isImprisoned
                  ? 'bg-gradient-to-br from-[#102652] to-[#182C61] border-[#D4AF37]/30 hover:border-[#D4AF37]'
                  : 'bg-[#182C61]/85/75 border-white/10 opacity-60 cursor-not-allowed'
              }`}
            >
              <div
                className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                  canPublishOfficial
                    ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                    : 'bg-white/5 border-white/15 text-slate-400'
                }`}
              >
                {canPublishOfficial ? <Landmark className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-display text-sm sm:text-base font-bold transition-colors ${
                      canPublishOfficial
                        ? 'text-white group-hover:text-[#F5D77A]'
                        : 'text-slate-300'
                    }`}
                  >
                    Instituições
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-300/90">
                    {canPublishOfficial ? `${officialOptions.length} cargo(s)` : 'Acesso Oficial'}
                  </span>
                </div>
                <p className="text-xs text-slate-300/80 mt-0.5 leading-snug">
                  {canPublishOfficial
                    ? 'Notas oficiais verificadas e atalhos para atos e sessões da sua instituição.'
                    : 'Disponível apenas para titulares de cargos públicos, Coroa, Parlamentos, Justiça e Órgãos.'}
                </p>
              </div>
            </button>
          </div>
        ) : (
          <form onSubmit={handlePublish} className="p-4 sm:p-5 space-y-4 overflow-y-auto">
            {/* Identity Header */}
            {mode === 'rede' && (
              <div className="flex items-center gap-3">
                <CitizenAvatar
                  avatarUrl={me.avatarUrl}
                  avatar={me.avatar}
                  name={me.politicalName}
                  partyColor={myParty.color}
                  sizeClass="w-11 h-11"
                  textClass="text-lg"
                  roundedClass="rounded-full"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm text-white truncate">
                      {me.politicalName}
                    </span>
                    {me.verified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    @{normalizeCitizenHandle(me)} · Publicação Pessoal
                  </div>
                </div>
              </div>
            )}

            {mode === 'jornais' && activeJournal && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-[#D4AF37] bg-[#122354] flex items-center justify-center shrink-0">
                    {activeJournal.logoUrl ? (
                      <img
                        src={activeJournal.logoUrl}
                        alt={activeJournal.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-sm font-bold text-[#F5D77A]">
                        {activeJournal.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm text-white truncate">
                      {activeJournal.name}
                    </div>
                    <div className="text-[11px] text-[#F5D77A]/85 truncate">
                      Redação · {activeJournal.companyNumber}
                    </div>
                  </div>
                </div>

                {myMediaCompanies.length > 1 && (
                  <select
                    value={activeJournal.id}
                    onChange={(e) => setSelectedJournalId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#122354] border border-[#1E3560] text-xs font-semibold text-white outline-none focus:border-[#D4AF37]/60"
                  >
                    {myMediaCompanies.map((jc) => (
                      <option key={jc.id} value={jc.id}>
                        {jc.name} ({jc.companyNumber})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {mode === 'instituicoes' && activeOfficial && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  {activeOfficial.type === 'crown' ? (
                    <div className="w-11 h-11 rounded-xl bg-[#122354] border-2 border-[#D4AF37] flex items-center justify-center shrink-0 p-1">
                      <RoyalCoatOfArmsSvg className="w-9 h-9" />
                    </div>
                  ) : (
                    <InstitutionEmblem
                      imageUrl={activeOfficial.imageUrl}
                      alt={activeOfficial.title}
                      accentColor={activeOfficial.accentColor}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm text-white truncate">
                        {activeOfficial.title}
                      </span>
                      <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />
                    </div>
                    <div className="text-[11px] text-sky-300 truncate">
                      {activeOfficial.subtitle}
                    </div>
                  </div>
                </div>

                {officialOptions.length > 1 && (
                  <select
                    value={activeOfficial.key}
                    onChange={(e) => setSelectedOfficialKey(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#122354] border border-[#1E3560] text-xs font-semibold text-white outline-none focus:border-[#D4AF37]/60"
                  >
                    {officialOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.title} ({opt.subtitle})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Textarea with @ Mention Autocomplete */}
            <div className="relative space-y-1.5">
              <textarea
                rows={6}
                maxLength={POST_MAX_LENGTH}
                value={content}
                onChange={(e) => {
                  const val = e.target.value;
                  setContent(val);
                  const caret = e.target.selectionStart ?? val.length;
                  setMention(getActiveMentionQuery(val, caret));
                }}
                onKeyUp={(e) => {
                  const target = e.currentTarget;
                  setMention(
                    getActiveMentionQuery(
                      target.value,
                      target.selectionStart ?? target.value.length
                    )
                  );
                }}
                onBlur={() => setMention(null)}
                placeholder={
                  mode === 'jornais'
                    ? 'Escreva a notícia, coluna de opinião ou plantão urgente... (use @ para mencionar)'
                    : mode === 'instituicoes'
                    ? 'Redija o comunicado oficial ou nota institucional... (use @ para mencionar)'
                    : `No que você está pensando? Compartilhe na ${SOCIAL_NETWORK_NAME}... (use @ para mencionar)`
                }
                className="w-full px-3.5 py-3 rounded-2xl bg-[#122354] border border-[#1E3560] focus:border-[#D4AF37]/65 text-sm text-white placeholder:text-slate-500 leading-relaxed outline-none resize-y min-h-[140px]"
              />
              {mention && (
                <MentionAutocomplete
                  candidates={filterMentionCandidates(citizens, mention.query)}
                  onSelect={(cit) => {
                    const { nextText } = applyMentionSelection(
                      content,
                      mention,
                      normalizeCitizenHandle(cit)
                    );
                    setContent(nextText);
                    setMention(null);
                  }}
                />
              )}
              <div className="flex items-center justify-between text-[11px] font-mono-num">
                <span className="text-slate-400 font-sans">
                  Digite <strong className="text-[#F5D77A]">@</strong> para mencionar um cidadão
                </span>
                <span
                  className={
                    content.length >= POST_MAX_LENGTH
                      ? 'text-rose-400 font-bold'
                      : content.length >= POST_MAX_LENGTH * 0.9
                      ? 'text-amber-300 font-semibold'
                      : 'text-slate-400'
                  }
                >
                  {content.length.toLocaleString('pt-BR')} / 8.000
                </span>
              </div>
            </div>

            {/* Category selector for Jornais */}
            {mode === 'jornais' && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5D77A]">
                  Categoria da Publicação
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {JOURNAL_CATEGORIES.map((cat) => {
                    const active = journalCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setJournalCategory(cat.id)}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all text-center ${
                          active
                            ? cat.activeClass
                            : 'bg-[#122354] border-[#1E3560] text-slate-300 hover:border-[#D4AF37]/45'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Exclusive institutional quick tools */}
            {mode === 'instituicoes' && institutionalActions.length > 0 && (
              <div className="space-y-2 p-3 rounded-2xl bg-[#122354]/80 border border-[#D4AF37]/25">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#F5D77A]">
                  Atos &amp; Ferramentas Exclusivas da Instituição
                </div>
                <div className="flex flex-wrap gap-2">
                  {institutionalActions.map((act) => (
                    <button
                      key={`${act.tab}-${act.sub || 'root'}-${act.label}`}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelect({ tab: act.tab, sub: act.sub });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#182C61]/85 hover:bg-[#1E3779] border border-[#D4AF37]/35 text-[11px] font-semibold text-white transition-colors"
                      title={act.description}
                    >
                      <span>{act.label}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Image Preview */}
            {imageUrl && (
              <div className="relative w-full rounded-2xl overflow-hidden border border-[#1E3560] bg-[#122354]/60">
                <img
                  src={imageUrl}
                  alt="Prévia da foto"
                  onLoad={(ev) => {
                    const nw = ev.currentTarget.naturalWidth;
                    const nh = ev.currentTarget.naturalHeight;
                    if (nw > 0 && nh > 0 && (!imageDims || imageDims.width !== nw || imageDims.height !== nh)) {
                      setImageDims({ width: nw, height: nh });
                    }
                  }}
                  className="w-full h-auto max-h-[380px] object-contain bg-[#122354]/50"
                />
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setImageDims(null);
                  }}
                  className="absolute top-2 right-2 p-1.5 rounded-full bg-[#122354]/85 text-white hover:bg-rose-600 transition-colors"
                  aria-label="Remover foto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Link & PDF Attachments */}
            <AttachmentPicker
              compact
              docUrl={docUrl}
              pdfName={pdfName}
              pdfDataUrl={pdfDataUrl}
              onChangeDocUrl={setDocUrl}
              onChangePdf={(name, data) => {
                setPdfName(name);
                setPdfDataUrl(data);
              }}
              onError={onNotify}
            />

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#122354] hover:bg-[#132852] text-xs font-semibold text-[#F5D77A] transition-colors">
                <ImagePlus className="w-4 h-4" />
                <span>{imageUrl ? 'Trocar Foto' : 'Anexar Foto'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePickImage}
                  className="hidden"
                />
              </label>

              <button
                type="submit"
                disabled={busy || (!content.trim() && !imageUrl && !docUrl.trim() && !pdfDataUrl)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#B89225] hover:from-[#E8C966] hover:to-[#D4AF37] text-[#071124] text-xs font-extrabold disabled:opacity-45 inline-flex items-center gap-1.5 shadow-md transition-all"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{busy ? 'Publicando...' : 'Publicar'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
