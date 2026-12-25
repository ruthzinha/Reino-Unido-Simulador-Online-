import { REGIONAL_MINISTRIES, getNation, getParty } from '../data/ukData';
import type { Citizen, Company, PostAuthorProfileType, WorldState } from '../types/game';
import { resolvePostAuthorVisual } from './postAuthorIdentity';

export interface PostAuthorOption {
  key: string;
  type: PostAuthorProfileType;
  id: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  accentColor: string;
  isOfficial: boolean;
}

export interface InstitutionalQuickAction {
  label: string;
  description: string;
  tab: 'comms' | 'powers' | 'elections' | 'gazette' | 'more' | 'nations';
  sub?: string;
}

export function getAuthorizedMediaCompanies(
  companies: Company[],
  me: Citizen,
  isRoyalAdmin: boolean
): Company[] {
  return (companies || []).filter(
    (c) =>
      c.sector === 'media' &&
      c.authorized &&
      (isRoyalAdmin ||
        c.ownerId === me.userId ||
        c.presidentId === me.userId ||
        (c.employees || []).some((e) => e.userId === me.userId))
  );
}

export function buildPostAuthorProfileOptions(
  me: Citizen,
  world: WorldState,
  companies: Company[],
  isRoyalAdmin: boolean
): PostAuthorOption[] {
  const myParty = getParty(me.party);
  const myMediaCompanies = getAuthorizedMediaCompanies(companies, me, isRoyalAdmin);

  const opts: PostAuthorOption[] = [
    {
      key: 'personal',
      type: 'personal',
      id: me.userId,
      title: me.politicalName,
      subtitle: 'Perfil Pessoal',
      accentColor: myParty.color,
      isOfficial: false,
    },
  ];

  const pushVisualOpt = (
    key: string,
    type: PostAuthorProfileType,
    id: string,
    customTitle?: string
  ) => {
    const vis = resolvePostAuthorVisual(type, id, customTitle, me.party, customTitle);
    if (!vis) return;
    opts.push({
      key,
      type,
      id,
      title: customTitle || vis.title,
      subtitle: vis.subtitle,
      imageUrl: vis.imageUrl,
      accentColor: vis.accentColor,
      isOfficial: vis.isOfficial,
    });
  };

  myMediaCompanies.forEach((mc) => {
    pushVisualOpt(`journal:${mc.id}`, 'journal', mc.id, mc.name);
  });
  if (world.pmUserId === me.userId || world.deputyPmUserId === me.userId) {
    pushVisualOpt('government', 'government', 'uk_gov');
  }
  Object.entries(world.cabinet || {}).forEach(([minId, entry]) => {
    if (entry?.userId === me.userId) {
      pushVisualOpt(`ministry:${minId}`, 'ministry', minId);
    }
  });
  if (me.isRoyalty || me.isRoyalMember) {
    pushVisualOpt('crown', 'crown', 'crown');
  }
  if (world.speakerCommonsUserId === me.userId || world.viceSpeakerCommonsUserId === me.userId) {
    pushVisualOpt('speaker_commons', 'speaker_commons', 'speaker_commons');
  }
  if (world.lordSpeakerUserId === me.userId || world.viceLordSpeakerUserId === me.userId) {
    pushVisualOpt('speaker_lords', 'speaker_lords', 'speaker_lords');
  }
  Object.entries(world.nations || {}).forEach(([nid, natState]) => {
    if (natState?.firstMinisterId === me.userId || natState?.deputyFirstMinisterId === me.userId) {
      pushVisualOpt(`regional_gov:${nid}`, 'regional_gov', nid);
    }
    if (
      natState?.presidingOfficerId === me.userId ||
      natState?.vicePresidingOfficerId === me.userId
    ) {
      pushVisualOpt(`regional_parliament:${nid}`, 'regional_parliament', nid);
    }
    Object.entries(natState?.cabinet || {}).forEach(([minId, entry]) => {
      if (entry?.userId === me.userId) {
        const minMeta = REGIONAL_MINISTRIES.find((m) => m.id === minId);
        pushVisualOpt(
          `regional_ministry:${nid}:${minId}`,
          'regional_ministry',
          `${nid}:${minId}`,
          `${minMeta?.department || 'Secretaria Regional'} · ${getNation(nid).name}`
        );
      }
    });
  });
  if (
    world.supremeCourtPresidentId === me.userId ||
    world.supremeCourtVicePresidentId === me.userId ||
    (world.supremeCourt || []).some((m) => m.userId === me.userId)
  ) {
    pushVisualOpt('supreme_court', 'supreme_court', 'supreme_court');
  }
  if (
    world.centralBankGovernorId === me.userId ||
    (world.monetaryCommittee || []).some((m) => m.userId === me.userId)
  ) {
    pushVisualOpt('central_bank', 'central_bank', 'central_bank');
  }
  if (
    world.cpsPresidentId === me.userId ||
    world.cpsVicePresidentId === me.userId ||
    (world.cps || []).some((m) => m.userId === me.userId)
  ) {
    pushVisualOpt('cps', 'cps', 'cps');
  }
  if (
    world.scotlandYardPresidentId === me.userId ||
    world.scotlandYardVicePresidentId === me.userId ||
    (world.scotlandYard || []).some((m) => m.userId === me.userId)
  ) {
    pushVisualOpt('scotland_yard', 'scotland_yard', 'scotland_yard');
  }
  if (
    world.electoralCommissionPresidentId === me.userId ||
    world.electoralCommissionVicePresidentId === me.userId ||
    (world.electoralCommission || []).some((m) => m.userId === me.userId)
  ) {
    pushVisualOpt('electoral_commission', 'electoral_commission', 'electoral_commission');
  }
  if (
    world.auditOfficePresidentId === me.userId ||
    world.auditOfficeVicePresidentId === me.userId ||
    (world.auditOffice || []).some((m) => m.userId === me.userId)
  ) {
    pushVisualOpt('audit_office', 'audit_office', 'audit_office');
  }
  if (world.barPresidentId === me.userId || world.barVicePresidentId === me.userId) {
    pushVisualOpt('bar_association', 'bar_association', 'bar_association');
  }
  if (
    world.notaryHeadId === me.userId ||
    (world.notaryStaff || []).some((m) => m.userId === me.userId)
  ) {
    pushVisualOpt('notary', 'notary', 'notary');
  }
  if (
    me.party !== 'IND' &&
    (world.parties?.[me.party]?.presidentId === me.userId || !world.parties?.[me.party]?.presidentId)
  ) {
    pushVisualOpt(`party:${me.party}`, 'party', me.party, myParty.name);
  }

  return opts;
}

export function getInstitutionalQuickActions(
  author?: PostAuthorOption | null
): InstitutionalQuickAction[] {
  if (!author || !author.isOfficial) return [];
  const actions: InstitutionalQuickAction[] = [];

  switch (author.type) {
    case 'speaker_commons':
      actions.push({
        label: 'Convocar Sessão · Câmara dos Comuns',
        description: 'Abrir plenário ao vivo, pautas e votações',
        tab: 'powers',
        sub: 'commons',
      });
      break;
    case 'speaker_lords':
      actions.push({
        label: 'Convocar Sessão · Casa dos Lordes',
        description: 'Abrir plenário ao vivo e revisão legislativa',
        tab: 'powers',
        sub: 'lords',
      });
      break;
    case 'regional_parliament':
      actions.push({
        label: `Abrir ${author.title}`,
        description: 'Gerir pautas e sessões regionais',
        tab: 'nations',
        sub: `devolved:${author.id}`,
      });
      break;
    case 'regional_gov':
    case 'regional_ministry': {
      const nid = author.id.split(':')[0];
      actions.push({
        label: `Painel Executivo · ${getNation(nid).name}`,
        description: 'Atos e administração regional',
        tab: 'nations',
        sub: `devolved:${nid}`,
      });
      break;
    }
    case 'government':
    case 'ministry':
      actions.push({
        label: '10 Downing Street · Gabinete',
        description: 'Decretos, pastas e gestão do Executivo',
        tab: 'powers',
        sub: 'executive',
      });
      break;
    case 'crown':
      actions.push({
        label: 'Painel da Coroa',
        description: 'Atos reais, nomeações e sanções',
        tab: 'more',
        sub: 'royal_admin',
      });
      break;
    case 'supreme_court':
    case 'cps':
    case 'scotland_yard':
    case 'bar_association':
      actions.push({
        label: 'Abrir Painel · Justiça & Órgãos',
        description: 'Processos, inquéritos, sessões e despachos',
        tab: 'powers',
        sub: 'judiciary',
      });
      break;
    case 'central_bank':
    case 'audit_office':
      actions.push({
        label: 'Abrir Painel · Economia & Contas',
        description: 'Taxa de juros, orçamento e auditoria',
        tab: 'powers',
        sub: 'economy',
      });
      break;
    case 'electoral_commission':
      actions.push({
        label: 'Abrir Comissão Eleitoral',
        description: 'Pleitos, registros e fiscalização eleitoral',
        tab: 'elections',
      });
      break;
    case 'notary':
      actions.push({
        label: 'Abrir Cartório Público',
        description: 'Emitir certidões, passaportes e registros',
        tab: 'powers',
        sub: 'executive',
      });
      break;
    case 'party':
      actions.push({
        label: 'Gestão Partidária',
        description: 'Filiados, liderança e diretórios',
        tab: 'more',
        sub: 'parties',
      });
      break;
  }

  actions.push({
    label: 'Publicar na Gazeta Oficial',
    description: 'Atos oficiais e decretos formais',
    tab: 'gazette',
  });

  return actions;
}
