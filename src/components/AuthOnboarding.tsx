import React, { useState } from 'react';
import { Camera, Compass, Crown, Landmark, ShieldCheck, Users } from 'lucide-react';
import {
  UK_ASSETS,
  UK_AVATARS,
  UK_NATIONS,
  getNation,
  getParty,
  type NationId,
} from '../data/ukData';
import type { Citizen, GameSnapshot } from '../types/game';
import { registerCitizen } from '../services/worldService';
import { resizeImageToDataUrl } from '../utils/imageUpload';
import { GENDER_OPTIONS, type GenderType } from '../utils/gender';
import { CitizenAvatar, CrownSvg, UnionJackSvg } from './UkSymbols';
import { db } from '../firebase';
import { collection, getDocs } from 'firebase/firestore';
import { connectFirebaseWithConfig, getDefaultAppletFirebaseConfig, isFirebaseConnected } from '../services/firebaseCdn';
import { defaultWorldState, writeStoredPlayerUid } from '../services/firestoreSync';

interface AuthOnboardingProps {
  adminClaimed: boolean;
  onAuthenticated: (snapshot: GameSnapshot) => void;
}

export function AuthOnboarding({ adminClaimed, onAuthenticated }: AuthOnboardingProps) {
  const [email, setEmail] = useState('');
  const [showRegisterFields, setShowRegisterFields] = useState(false);

  const [name, setName] = useState('');
  const [gender, setGender] = useState<GenderType>('masculino');
  const [party] = useState('IND');
  const [nation, setNation] = useState<NationId>('england');
  const [constituency, setConstituency] = useState('Westminster & Londres');
  const [avatar, setAvatar] = useState('🇬🇧');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [slogan, setSlogan] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  function handleNationChange(nextNation: NationId) {
    setNation(nextNation);
    const nObj = getNation(nextNation);
    if (nObj.defaultConstituencies.length > 0) {
      setConstituency(nObj.defaultConstituencies[0]);
    }
  }

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 192, true, 0.82);
      setAvatarUrl(dataUrl);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível carregar a foto.');
    }
  }

  async function handleEmailSubmit(e?: React.FormEvent | React.MouseEvent) {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Informe o seu e-mail para continuar.');
      return;
    }

    setErrorMsg('');
    setLoading(true);

    try {
      if (!isFirebaseConnected()) {
        await connectFirebaseWithConfig(getDefaultAppletFirebaseConfig()).catch(() => {});
      }

      const isAdminEmail = cleanEmail === 'ruthzinha2002@gmail.com';
      let emailExists = isAdminEmail;

      if (!emailExists) {
        try {
          const snap = await getDocs(collection(db, 'jogadores'));
          for (const d of snap.docs) {
            const data = d.data() as Record<string, unknown>;
            const docEmail = String(data.email || data.Email || data['e-mail'] || '').trim().toLowerCase();
            if (docEmail && docEmail === cleanEmail) {
              emailExists = true;
              break;
            }
          }
        } catch {
          // Em caso de falha de conexão temporária, tenta login direto pelo e-mail
        }
      }

      if (emailExists) {
        const snapshot = await registerCitizen({
          email: cleanEmail,
          claimRoyalAdmin: isAdminEmail,
        });
        onAuthenticated(snapshot);
      } else {
        setShowRegisterFields(true);
        setLoading(false);
      }
    } catch {
      setShowRegisterFields(true);
      setLoading(false);
    }
  }

  async function handleRegisterSubmit(e?: React.FormEvent | React.MouseEvent) {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim().slice(0, 60);

    if (cleanName.length < 2) {
      setErrorMsg('Informe seu nome político (mínimo 2 caracteres).');
      return;
    }

    setErrorMsg('');
    setLoading(true);

    const isAdmin = cleanEmail === 'ruthzinha2002@gmail.com';

    try {
      const snapshot = await registerCitizen({
        name: cleanName,
        email: cleanEmail,
        gender,
        party,
        nation,
        constituency,
        avatar: isAdmin ? '👑' : avatar,
        avatarUrl: avatarUrl || undefined,
        slogan: slogan.trim(),
        claimRoyalAdmin: isAdmin,
      });
      onAuthenticated(snapshot);
    } catch {
      // Liberação de acesso local imediata sem bloquear o jogador
      const localId = 'cit_' + Math.random().toString(36).substring(2, 10);
      const localCitizen: Citizen = {
        userId: localId,
        politicalName: cleanName,
        email: cleanEmail,
        gender,
        party: 'IND',
        nation,
        constituency,
        avatar: isAdmin ? '👑' : avatar,
        avatarUrl: avatarUrl || undefined,
        slogan: slogan.trim(),
        roleBadge: isAdmin ? 'Família Real · Administradora' : 'Cidadão Eleitor',
        isRoyalty: isAdmin,
        isRoyalMember: isAdmin,
        approvalStatus: 'approved',
        balanceGBP: isAdmin ? 150000 : 5000,
        savingsGBP: 0,
        loanGBP: 0,
        creditScore: 750,
        popularity: 50,
        coursesCompleted: [],
        ownedProperties: [],
        suspended: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(localCitizen));
      writeStoredPlayerUid(localId);
      const fallbackSnapshot: GameSnapshot = {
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
      onAuthenticated(fallbackSnapshot);
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickAdminLogin(e?: React.MouseEvent | React.FormEvent) {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const adminEmail = 'ruthzinha2002@gmail.com';
    setEmail(adminEmail);
    setShowRegisterFields(false);
    setErrorMsg('');
    setLoading(true);

    try {
      if (!isFirebaseConnected()) {
        await connectFirebaseWithConfig(getDefaultAppletFirebaseConfig()).catch(() => {});
      }
      const snapshot = await registerCitizen({
        email: adminEmail,
        claimRoyalAdmin: true,
      });
      onAuthenticated(snapshot);
    } catch {
      const royalAdminCitizen: Citizen = {
        userId: 'royal_monarch_camila',
        politicalName: 'Rainha Camila Windsor',
        gender: 'feminino',
        ukIdNumber: 'UK-ROYAL-001',
        handle: 'rainhacamila',
        email: adminEmail,
        party: 'IND',
        nation: 'england',
        constituency: 'Westminster & Londres',
        avatar: '👑',
        slogan: 'Pela Coroa, pelo Parlamento e pelos Cidadãos do Reino Unido',
        bio: 'Família Real e Administradora do Reino Unido.',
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
        lastRentDay: 1,
        suspended: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      window.localStorage.setItem('reino_unido_local_citizen_v1', JSON.stringify(royalAdminCitizen));
      writeStoredPlayerUid(royalAdminCitizen.userId);
      onAuthenticated({
        adminClaimed: true,
        currentUser: royalAdminCitizen,
        citizens: [royalAdminCitizen],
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
      });
    } finally {
      setLoading(false);
    }
  }

  const selectedNation = getNation(nation);
  const selectedParty = getParty(party);

  return (
    <div className="min-h-screen bg-[#071327] text-[var(--ink)] relative overflow-hidden flex items-center justify-center px-4 py-8">
      {/* Rich Royal Ambient Backdrop */}
      <img
        src={UK_ASSETS.westminster}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-20 scale-105"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_15%_18%,rgba(1,33,105,0.72),transparent_48%),radial-gradient(circle_at_85%_20%,rgba(200,16,46,0.42),transparent_44%),linear-gradient(160deg,rgba(7,19,39,0.94)_0%,rgba(11,28,58,0.92)_55%,rgba(54,11,26,0.90)_100%)]"
      />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-amber-300/25 shadow-2xl">
        {/* Left Royal Editorial Showcase */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#081632] via-[#0B2358] to-[#560D20] text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <UnionJackSvg className="w-8 h-5" />
                <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                  Simulação Política Multijogador
                </span>
              </div>
              <CrownSvg className="w-8 h-8 shrink-0" />
            </div>

            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
                Reino Unido
              </h1>
              <p className="text-xs sm:text-sm text-blue-100/85 mt-2 leading-relaxed">
                Construa sua trajetória em Westminster e nas quatro regiões do Reino: debata leis, filie-se a partidos, conquiste títulos da Coroa e publique na Rede Britânia.
              </p>
            </div>

            {/* 4 Regions + Capitals Preview Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              {UK_NATIONS.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleNationChange(n.id)}
                  className={`text-left p-3 rounded-2xl border transition-all ${
                    nation === n.id
                      ? 'bg-white/15 border-amber-300/70 shadow-sm'
                      : 'bg-black/20 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: n.color }} />
                    <span className="text-xs font-bold truncate">{n.name}</span>
                  </div>
                  <div className="text-[11px] text-amber-200/90 mt-1">
                    Capital: <strong>{n.capital}</strong>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Institutional Highlights */}
          <div className="space-y-2.5 pt-4 border-t border-white/15 text-xs text-blue-100/90">
            <div className="flex items-center gap-2.5">
              <Landmark className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Palácio de Westminster, 10 Downing Street & Suprema Corte</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Crown className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Família Real com Sanção Real e Títulos de Nobreza</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Compass className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Mapas interativos da União, Regiões e Casas Legislativas</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Rede Britânia, Jornais criados por jogadores e Gazeta Oficial do Reino Unido</span>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 bg-[var(--card)] p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
            <div>
              <h2 className="font-display text-2xl font-bold">
                Entrar ou Criar Conta · Reino Unido
              </h2>
              <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                Digite seu e-mail para entrar na sua conta existente ou preencha o cadastro se for novo(a) cidadão(ã).
              </p>
            </div>
            <ShieldCheck className="w-6 h-6 text-amber-300 shrink-0" />
          </div>

          {!showRegisterFields ? (
            <form
              action="#"
              method="dialog"
              onSubmit={(e) => {
                e.preventDefault();
                handleEmailSubmit(e);
              }}
              className="space-y-4"
            >
              <label className="block">
                <span className="text-xs font-semibold text-[var(--ink)]">E-mail de Acesso</span>
                <input
                  type="email"
                  required
                  autoFocus
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="mt-1.5 w-full px-3.5 py-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                />
              </label>

              {errorMsg && (
                <div className="p-3 rounded-xl border border-rose-400/50 bg-rose-500/20 text-rose-100 text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  handleEmailSubmit(e);
                }}
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#012169] via-[#1B3F92] to-[#A0102A] hover:opacity-95 text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
              >
                <UnionJackSvg className="w-5 h-3.5" />
                <span>{loading ? 'Verificando...' : 'Continuar com E-mail'}</span>
              </button>

              <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    handleQuickAdminLogin(e);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 hover:underline"
                >
                  <Crown className="w-4 h-4" />
                  <span>Acesso Rápido Administradora / Monarca</span>
                </button>
              </div>
            </form>
          ) : (
            <form
              action="#"
              method="dialog"
              onSubmit={(e) => {
                e.preventDefault();
                handleRegisterSubmit(e);
              }}
              className="space-y-4"
            >
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200">
                E-mail <strong className="text-white">{email}</strong> não encontrado. Preencha seus dados abaixo para fundar sua cidadania no Reino Unido.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Nome Político</span>
                  <input
                    type="text"
                    required
                    autoFocus
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Arthur Wellesley"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Gênero</span>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as GenderType)}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm"
                  >
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Região & Capital</span>
                  <select
                    value={nation}
                    onChange={(e) => handleNationChange(e.target.value as NationId)}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm"
                  >
                    {UK_NATIONS.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} (Capital: {n.capital})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Distrito / Cidade</span>
                  <select
                    value={constituency}
                    onChange={(e) => setConstituency(e.target.value)}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm"
                  >
                    {selectedNation.defaultConstituencies.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-[var(--ink)]">Slogan (opcional)</span>
                  <input
                    type="text"
                    maxLength={140}
                    value={slogan}
                    onChange={(e) => setSlogan(e.target.value)}
                    placeholder="Pelo futuro do Reino Unido"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm"
                  />
                </label>
              </div>

              {/* Profile Photo + Emblems */}
              <div className="p-4 rounded-2xl bg-[var(--paper)] border border-[var(--line)] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CitizenAvatar
                      avatarUrl={avatarUrl}
                      avatar={avatar}
                      name={name || 'Cidadão'}
                      partyColor={selectedParty.color}
                      sizeClass="w-12 h-12"
                    />
                    <div>
                      <div className="text-xs font-bold">{name.trim() || 'Novo Cidadão'}</div>
                      <div className="text-[11px] text-[var(--ink-soft)]">
                        {selectedNation.name} · Sem Partido
                      </div>
                    </div>
                  </div>

                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#012169] text-white text-xs font-bold">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{avatarUrl ? 'Trocar Foto' : 'Enviar Foto'}</span>
                    <input type="file" accept="image/*" onChange={handlePhotoPick} className="hidden" />
                  </label>
                </div>

                {!avatarUrl && (
                  <div>
                    <span className="text-xs text-[var(--ink-soft)] block mb-1">Ou escolha um emblema:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {UK_AVATARS.map((av) => (
                        <button
                          key={av}
                          type="button"
                          onClick={() => setAvatar(av)}
                          className={`w-8 h-8 rounded-lg border text-base flex items-center justify-center ${
                            avatar === av ? 'border-amber-400 bg-amber-400/20' : 'border-[var(--line)]'
                          }`}
                        >
                          {av}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl border border-rose-400/50 bg-rose-500/20 text-rose-100 text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    handleRegisterSubmit(e);
                  }}
                  disabled={loading}
                  className="flex-1 py-3 px-4 rounded-xl bg-[#012169] hover:bg-[#081736] text-white font-bold text-sm transition-all shadow-sm"
                >
                  {loading ? 'Criando Cidadania...' : 'Criar Conta de Cidadão e Entrar'}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setShowRegisterFields(false);
                  }}
                  className="px-4 py-3 rounded-xl border border-[var(--line)] text-xs font-semibold"
                >
                  Voltar
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
