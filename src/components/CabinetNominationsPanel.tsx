import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  FileSignature,
  Scale,
  ScrollText,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { getPartyCodeOrLabel, getParty, type NationId, type RegionalMinistryId } from '../data/ukData';
import type { Citizen, GameSnapshot, MinisterialAppointment, WorldState } from '../types/game';
import {
  cosignNiMinisterialAppointment,
  submitMinisterialAppointment,
} from '../services/worldService';
import {
  buildMinisterialGazetteCopy,
  calculateNiDhondtQuotas,
  formatConstitutionalInstrument,
  getAppointmentStatusMeta,
  getConstitutionalInstrument,
  getGovernmentScopeLabel,
  getMonarchFormsFromWorld,
  getSelectableMinistries,
} from '../utils/royalAppointments';
import { CrownSvg } from './UkSymbols';

interface CabinetNominationsPanelProps {
  scope: 'uk' | NationId;
  world: WorldState;
  me: Citizen;
  citizens: Citizen[];
  isRoyalAdmin: boolean;
  onSnapshot: (snap: GameSnapshot) => void;
  onNotify: (msg: string) => void;
}

export function CabinetNominationsPanel({
  scope,
  world,
  me,
  citizens,
  isRoyalAdmin,
  onSnapshot,
  onNotify,
}: CabinetNominationsPanelProps) {
  const normalizedScope: 'uk' | NationId = scope === 'england' ? 'uk' : scope;
  const scopeMeta = getGovernmentScopeLabel(normalizedScope);
  const monarchForms = useMemo(() => getMonarchFormsFromWorld(citizens, world), [citizens, world]);
  const ministries = useMemo(() => getSelectableMinistries(normalizedScope), [normalizedScope]);

  const [selectedMinistryId, setSelectedMinistryId] = useState(ministries[0]?.id || '');
  const [nomineeUserId, setNomineeUserId] = useState('');
  const [holyroodConsent, setHolyroodConsent] = useState(false);
  const [dhondtParty, setDhondtParty] = useState(me.party || '');
  const [busy, setBusy] = useState(false);

  const eligibleCitizens = useMemo(() => {
    return citizens.filter((c) => {
      if (c.isRoyalty || c.approvalStatus !== 'approved' || c.suspended) return false;
      if (normalizedScope === 'uk') return true;
      return c.nation === normalizedScope;
    });
  }, [citizens, normalizedScope]);

  const niQuotas = useMemo(
    () => (normalizedScope === 'northern_ireland' ? calculateNiDhondtQuotas(world) : []),
    [normalizedScope, world]
  );

  const devState =
    normalizedScope !== 'uk'
      ? world.nations?.[normalizedScope]
      : undefined;

  const isUkPm = normalizedScope === 'uk' && !isRoyalAdmin && world.pmUserId === me.userId;
  const isDevFm =
    normalizedScope !== 'uk' &&
    !isRoyalAdmin &&
    devState?.firstMinisterId === me.userId;
  const isNiDfm =
    normalizedScope === 'northern_ireland' &&
    !isRoyalAdmin &&
    devState?.deputyFirstMinisterId === me.userId;
  const isNiEligiblePartyLeader =
    normalizedScope === 'northern_ireland' &&
    !isRoyalAdmin &&
    niQuotas.some((q) => {
      const pRec = world.parties?.[q.partyCode];
      return (
        q.quotas > 0 &&
        pRec &&
        (pRec.presidentId === me.userId || pRec.vicePresidentId === me.userId)
      );
    });

  const canSubmit = isUkPm || isDevFm || isNiDfm || isNiEligiblePartyLeader;

  const selectedMinistry = ministries.find((m) => m.id === selectedMinistryId) || ministries[0];
  const selectedInstrument = selectedMinistry
    ? formatConstitutionalInstrument(getConstitutionalInstrument(selectedMinistry.id, normalizedScope))
    : null;
  const selectedCitizen = eligibleCitizens.find((c) => c.userId === nomineeUserId);

  const scopeAppointments = useMemo(() => {
    return (world.ministerialAppointments || [])
      .filter((a) => (a.scope === 'england' ? 'uk' : a.scope) === normalizedScope)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [world.ministerialAppointments, normalizedScope]);

  const currentHolderName = (minId: string): string | null => {
    if (normalizedScope === 'uk') {
      return world.cabinet?.[minId]?.nome || null;
    }
    return devState?.cabinet?.[minId as RegionalMinistryId]?.nome || null;
  };

  const previewCopy = useMemo(() => {
    if (!selectedCitizen || !selectedMinistry) return null;
    return buildMinisterialGazetteCopy(
      {
        scope: normalizedScope,
        nomineeName: selectedCitizen.politicalName,
        ministryTitle: selectedMinistry.title,
        ministryDepartment: selectedMinistry.department,
        holyroodConsent: normalizedScope === 'scotland' ? holyroodConsent : undefined,
        gameDateLabel: new Intl.DateTimeFormat('pt-BR', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        }).format(new Date()),
      },
      monarchForms.gender
    );
  }, [selectedCitizen, selectedMinistry, normalizedScope, holyroodConsent, monarchForms.gender]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMinistry || !nomineeUserId) return;
    setBusy(true);
    try {
      const next = await submitMinisterialAppointment({
        scope: normalizedScope,
        ministryId: selectedMinistry.id,
        nomineeUserId,
        holyroodConsent: normalizedScope === 'scotland' ? holyroodConsent : undefined,
        dhondtParty:
          normalizedScope === 'northern_ireland'
            ? dhondtParty || selectedCitizen?.party || me.party
            : undefined,
      });
      onSnapshot(next);
      setNomineeUserId('');
      setHolyroodConsent(false);
      if (normalizedScope === 'northern_ireland') {
        onNotify('Indicação registrada em Stormont! Aguardando assinatura dupla do FM e DFM.');
      } else {
        onNotify(`Recomendação submetida ${monarchForms.toMonarch} para Sanção Real!`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao submeter recomendação ministerial.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCosignNi(appt: MinisterialAppointment) {
    setBusy(true);
    try {
      const next = await cosignNiMinisterialAppointment(appt.id);
      onSnapshot(next);
      const updated = (next.world.ministerialAppointments || []).find((a) => a.id === appt.id);
      if (updated?.status === 'awaiting_royal_assent') {
        onNotify(`Assinatura dupla concluída! Despacho remetido ${monarchForms.toMonarch} para registro.`);
      } else {
        onNotify('Sua assinatura foi registrada. Aguardando a assinatura complementar em Stormont.');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao assinar despacho conjunto.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Cabeçalho Institucional */}
      <div className="rounded-2xl bg-[#0B192C] border border-[#D4AF37]/50 p-4 sm:p-5 shadow-md space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
              <CrownSvg className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">
                Rito Constitucional Monárquico · Sem Sabatina Parlamentar
              </div>
              <h3 className="font-display text-lg font-bold text-white leading-tight">
                Nomeações de Gabinete — {scopeMeta.full}
              </h3>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5D77A] text-[10px] font-bold">
            {monarchForms.majesty}
          </span>
        </div>

        <p className="text-xs text-slate-200/90 leading-relaxed">
          {normalizedScope === 'uk' && (
            <>
              O Primeiro-Ministro recomenda os Secretários de Estado diretamente{' '}
              <strong>{monarchForms.toMonarch}</strong>. As nomeações entram em vigor somente após{' '}
              <strong>Sanção Real</strong> e <strong>Entrega dos Selos de Ofício</strong> na Caixa de
              Despacho de {monarchForms.majestyShort}.
            </>
          )}
          {normalizedScope === 'scotland' && (
            <>
              O Primeiro-Ministro da Escócia seleciona a Secretaria de Gabinete, registra a{' '}
              <strong>concordância do Parlamento Escocês (Holyrood)</strong> e submete à{' '}
              <strong>Sanção Real</strong> de {monarchForms.majestyShort}.
            </>
          )}
          {normalizedScope === 'wales' && (
            <>
              No País de Gales, a indicação ministerial é direta pelo Primeiro-Ministro (sem voto
              parlamentar prévio) e segue imediatamente para a <strong>Sanção Real</strong> de{' '}
              {monarchForms.majestyShort}.
            </>
          )}
          {normalizedScope === 'northern_ireland' && (
            <>
              Em Belfast (Castelo de Stormont), as pastas ministeriais seguem a partilha proporcional{' '}
              <strong>D&apos;Hondt</strong> e exigem a <strong>assinatura dupla obrigatória</strong>{' '}
              do Primeiro-Ministro e do Vice-Primeiro-Ministro antes do registro oficial sob a Coroa.
            </>
          )}
        </p>
      </div>

      {/* Tabela D'Hondt exclusiva da Irlanda do Norte */}
      {normalizedScope === 'northern_ireland' && (
        <div className="rounded-2xl bg-[#0B192C]/95 border border-[#D4AF37]/40 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
              <Scale className="w-4 h-4" />
              <span>Cotas Ministeriais Proporcionais (Método D&apos;Hondt)</span>
            </div>
            <span className="text-[11px] text-slate-300 font-mono-num">
              {ministries.length} pastas em Stormont
            </span>
          </div>
          {niQuotas.length === 0 ? (
            <div className="text-xs text-slate-300 bg-white/5 border border-white/10 rounded-xl p-3">
              A Assembleia de Stormont ainda não possui assentos eleitos registrados. FM e DFM podem
              enviar indicações conjuntas diretamente.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {niQuotas.map((row) => (
                <div
                  key={row.partyCode}
                  className="rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/30 p-2.5 space-y-1"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: row.partyColor }}
                    />
                    <span className="text-xs font-bold text-white truncate">{row.partyCode}</span>
                  </div>
                  <div className="text-[10px] text-slate-300 truncate">{row.partyName}</div>
                  <div className="flex items-center justify-between text-[11px] font-mono-num pt-0.5">
                    <span className="text-slate-300">{row.seats} assentos</span>
                    <span className="font-bold text-[#F5D77A]">
                      {row.quotas} {row.quotas === 1 ? 'cota' : 'cotas'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Formulário de Submissão */}
        <div className="lg:col-span-5 rounded-2xl bg-[#0B192C]/95 border border-[#D4AF37]/40 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <FileSignature className="w-4 h-4 text-[#D4AF37]" />
            <h4 className="font-display text-base font-bold text-white">
              Submeter Nova Recomendação
            </h4>
          </div>

          {canSubmit ? (
            <form onSubmit={handleSubmit} className="space-y-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-200">
                  Secretaria de Estado / Ministério
                </span>
                <select
                  value={selectedMinistryId}
                  onChange={(e) => setSelectedMinistryId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-[#122354] border border-[#D4AF37]/40 text-xs text-white"
                >
                  {ministries.map((m) => {
                    const holder = currentHolderName(m.id);
                    return (
                      <option key={m.id} value={m.id}>
                        {m.title} {holder ? `(Atual: ${holder})` : '(Vago)'}
                      </option>
                    );
                  })}
                </select>
              </label>

              {selectedInstrument && (
                <div className="p-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/35 text-[11px] space-y-0.5">
                  <div className="font-bold text-[#F5D77A] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Instrumento: {selectedInstrument.label}</span>
                  </div>
                  <p className="text-slate-200/85 leading-snug">{selectedInstrument.description}</p>
                </div>
              )}

              <label className="block">
                <span className="text-xs font-semibold text-slate-200">Cidadão Indicado</span>
                <select
                  value={nomineeUserId}
                  onChange={(e) => setNomineeUserId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-[#122354] border border-[#D4AF37]/40 text-xs text-white"
                >
                  <option value="">Selecionar jogador...</option>
                  {eligibleCitizens.map((c) => (
                    <option key={c.userId} value={c.userId}>
                      {c.politicalName} ({getPartyCodeOrLabel(c.party)})
                    </option>
                  ))}
                </select>
              </label>

              {normalizedScope === 'northern_ireland' && (
                <label className="block">
                  <span className="text-xs font-semibold text-slate-200">
                    Partido da Cota D&apos;Hondt
                  </span>
                  <select
                    value={dhondtParty}
                    onChange={(e) => setDhondtParty(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-[#122354] border border-[#D4AF37]/40 text-xs text-white"
                  >
                    {niQuotas.length > 0 ? (
                      niQuotas.map((q) => (
                        <option key={q.partyCode} value={q.partyCode}>
                          {q.partyCode} — {q.partyName} ({q.quotas} cota{q.quotas === 1 ? '' : 's'})
                        </option>
                      ))
                    ) : (
                      <option value={me.party || 'IND'}>
                        {getParty(me.party || 'IND').name}
                      </option>
                    )}
                  </select>
                </label>
              )}

              {normalizedScope === 'scotland' && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#122354]/85 border border-[#D4AF37]/35 cursor-pointer text-xs text-slate-100">
                  <input
                    type="checkbox"
                    checked={holyroodConsent}
                    onChange={(e) => setHolyroodConsent(e.target.checked)}
                    className="mt-0.5 accent-[#D4AF37]"
                  />
                  <span>
                    Registro que o <strong>Parlamento Escocês (Holyrood)</strong> manifestou
                    concordância para esta indicação ministerial.
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={
                  busy ||
                  !nomineeUserId ||
                  (normalizedScope === 'scotland' && !holyroodConsent)
                }
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#E5C158] to-[#C69C2E] hover:brightness-105 text-[#0B192C] text-xs font-extrabold flex items-center justify-center gap-2 shadow-md disabled:opacity-50 transition-all"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {normalizedScope === 'northern_ireland'
                    ? 'Registrar Indicação D’Hondt (Assinatura Dupla)'
                    : 'Submeter Recomendação ao Soberano'}
                </span>
              </button>
            </form>
          ) : (
            <div className="rounded-xl bg-[#122354]/75 border border-[#D4AF37]/30 p-3.5 text-xs text-slate-200 leading-relaxed space-y-1">
              <div className="font-bold text-[#F5D77A]">Acesso Restrito à Chefia de Governo</div>
              <p>
                Somente o chefe de governo correspondente
                {normalizedScope === 'northern_ireland'
                  ? ' (Primeiro-Ministro, Vice-Primeiro-Ministro ou líderes de partidos com cota D’Hondt)'
                  : ''}{' '}
                pode submeter recomendações ministeriais neste painel.
              </p>
            </div>
          )}

          {/* Prévia em Pergaminho do Comunicado da Gazeta Real */}
          {previewCopy && (
            <div className="rounded-xl bg-[#FAF8F5] border-2 border-[#D4AF37] p-3.5 text-[#0B192C] space-y-1.5 shadow-inner">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8C6A1B]">
                <ScrollText className="w-3.5 h-3.5" />
                <span>Prévia · Gazeta Real (Aba Nomeações)</span>
              </div>
              <div className="font-display text-xs font-bold">{previewCopy.heading}</div>
              <p className="font-serif text-[11px] leading-relaxed whitespace-pre-line text-[#1B2B44]">
                {previewCopy.body}
              </p>
            </div>
          )}
        </div>

        {/* Histórico e Fila de Despachos do Governo */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0B192C]/95 border border-[#D4AF37]/40 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              <h4 className="font-display text-base font-bold text-white">
                Tramitações &amp; Nomeações ({scopeAppointments.length})
              </h4>
            </div>
          </div>

          {scopeAppointments.length === 0 ? (
            <div className="rounded-xl bg-[#122354]/60 border border-[#D4AF37]/25 p-6 text-center text-xs text-slate-300">
              Nenhuma recomendação ministerial submetida por este governo até o momento.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {scopeAppointments.map((appt) => {
                const statusMeta = getAppointmentStatusMeta(appt.status);
                const instMeta = formatConstitutionalInstrument(appt.instrumentType);
                const needsMyFmSign =
                  normalizedScope === 'northern_ireland' &&
                  appt.status === 'awaiting_deputy_signature' &&
                  isDevFm &&
                  !appt.fmSignedByUserId;
                const needsMyDfmSign =
                  normalizedScope === 'northern_ireland' &&
                  appt.status === 'awaiting_deputy_signature' &&
                  isNiDfm &&
                  !appt.dfmSignedByUserId;

                return (
                  <div
                    key={appt.id}
                    className="rounded-xl bg-[#182C61]/85 border border-[#D4AF37]/35 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-white">
                          {appt.nomineeName}{' '}
                          <span className="text-[11px] font-sans font-semibold text-amber-200/90">
                            ({getPartyCodeOrLabel(appt.nomineeParty)})
                          </span>
                        </div>
                        <div className="text-slate-200 font-medium">{appt.ministryTitle}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
                      <span>
                        <strong className="text-[#F5D77A]">Instrumento:</strong> {instMeta.label}
                      </span>
                      <span>
                        <strong className="text-[#F5D77A]">Proponente:</strong> {appt.recommenderName}
                      </span>
                      {appt.holyroodConsent && (
                        <span className="text-emerald-300 font-semibold">
                          ✓ Concordância de Holyrood
                        </span>
                      )}
                      {appt.dhondtParty && (
                        <span className="text-sky-300 font-semibold">
                          Cota D&apos;Hondt: {appt.dhondtParty}
                        </span>
                      )}
                    </div>

                    {normalizedScope === 'northern_ireland' && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded-lg border inline-flex items-center gap-1 ${
                            appt.fmSignedByUserId
                              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                              : 'bg-white/5 border-white/15 text-slate-300'
                          }`}
                        >
                          {appt.fmSignedByUserId ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          FM: {appt.fmSignedByName || 'Pendente'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg border inline-flex items-center gap-1 ${
                            appt.dfmSignedByUserId
                              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                              : 'bg-white/5 border-white/15 text-slate-300'
                          }`}
                        >
                          {appt.dfmSignedByUserId ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          DFM: {appt.dfmSignedByName || 'Pendente'}
                        </span>
                      </div>
                    )}

                    {(needsMyFmSign || needsMyDfmSign) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCosignNi(appt)}
                        className="mt-1 px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E8C966] text-[#0B192C] text-[11px] font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <FileSignature className="w-3.5 h-3.5" />
                        <span>
                          Co-assinar como {needsMyFmSign ? 'Primeiro-Ministro' : 'Vice-Primeiro-Ministro'}
                        </span>
                      </button>
                    )}

                    {appt.status === 'revision_requested' && appt.revisionNote && (
                      <div className="p-2.5 rounded-lg bg-rose-950/55 border border-rose-400/35 text-[11px] text-rose-100">
                        <strong className="text-rose-200">Nota da Coroa:</strong> {appt.revisionNote}
                      </div>
                    )}

                    {appt.status === 'sanctioned' && (
                      <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold">
                        <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>
                          Sancionada e publicada na Gazeta Real ({appt.gameDateLabel}).
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
