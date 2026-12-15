import React, { useState } from 'react';
import { Camera, Compass, Crown, Landmark, ShieldCheck, Sparkles, Users } from 'lucide-react';
import {
  UK_ASSETS,
  UK_AVATARS,
  UK_NATIONS,
  UK_PARTIES,
  getNation,
  getParty,
  type NationId,
} from '../data/ukData';
import type { GameSnapshot } from '../types/game';
import { registerCitizen } from '../services/worldService';
import { resizeImageToDataUrl } from '../utils/imageUpload';
import { GENDER_OPTIONS, type GenderType } from '../utils/gender';
import { CitizenAvatar, CrownSvg, UnionJackSvg } from './UkSymbols';

interface AuthOnboardingProps {
  adminClaimed: boolean;
  onAuthenticated: (snapshot: GameSnapshot) => void;
}

export function AuthOnboarding({ adminClaimed, onAuthenticated }: AuthOnboardingProps) {
  const [accessMode, setAccessMode] = useState<'player' | 'royal_admin'>('player');

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [gender, setGender] = useState<GenderType>('masculino');
  const [party] = useState('IND');
  const [nation, setNation] = useState<NationId>('england');
  const [constituency, setConstituency] = useState('Westminster & Londres');
  const [avatar, setAvatar] = useState('🇬🇧');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [slogan, setSlogan] = useState('');
  const [royalPasscodeMode, setRoyalPasscodeMode] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [showOptions, setShowOptions] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isRoyalMode = accessMode === 'royal_admin';
  const isFirstAdminSetup = isRoyalMode && !adminClaimed;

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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim().slice(0, 60);

    if (isRoyalMode && royalPasscodeMode) {
      if (!adminPasscode.trim()) {
        setErrorMsg('Informe o Código Real da Administração.');
        return;
      }
    } else if (isRoyalMode && adminClaimed) {
      if (!cleanEmail) {
        setErrorMsg('Informe o e-mail da Administração da Família Real ou entre usando o Código Real.');
        return;
      }
    } else if (!cleanEmail && cleanName.length < 2) {
      setErrorMsg('Digite o seu e-mail (para entrar) ou seu nome político (para cadastrar).');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      const snapshot = await registerCitizen({
        name: isRoyalMode && royalPasscodeMode ? cleanName || 'Família Real' : cleanName,
        email: cleanEmail || undefined,
        gender,
        party,
        nation,
        constituency,
        avatar: isRoyalMode ? '👑' : avatar,
        avatarUrl: avatarUrl || undefined,
        slogan: slogan.trim(),
        adminPasscode: isRoyalMode && royalPasscodeMode ? adminPasscode.trim() : undefined,
        claimRoyalAdmin: isFirstAdminSetup,
      });
      onAuthenticated(snapshot);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível concluir o acesso.');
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
        <form onSubmit={handleSubmit} className="lg:col-span-7 bg-[var(--card)] p-6 sm:p-8 space-y-4">
          {isRoyalMode ? (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <CrownSvg className="w-6 h-6 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <div className="font-bold text-amber-300">
                    {isFirstAdminSetup
                      ? 'Criar Conta da Família Real · Administradora do Jogo'
                      : royalPasscodeMode
                      ? 'Acesso da Família Real por Código Real'
                      : 'Acesso Família Real · Administração do Reino'}
                  </div>
                  <div className="text-[var(--ink-soft)] mt-0.5">
                    {isFirstAdminSetup
                      ? 'Informe o e-mail de administração e seu nome para assumir a Coroa Britânica e administrar o jogo.'
                      : royalPasscodeMode
                      ? 'Informe o Código Real gerado na criação da Família Real.'
                      : 'Área exclusiva da Administradora. Entre com o e-mail da Família Real ou use o Código Real.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setRoyalPasscodeMode(false);
                  setAccessMode('player');
                }}
                className="text-[11px] font-bold text-amber-200 hover:underline shrink-0"
              >
                Voltar
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
              <div>
                <h2 className="font-display text-2xl font-bold">
                  Entrar ou Criar Conta de Jogador
                </h2>
                <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                  Já tem conta? Digite seu e-mail para entrar direto. Novo(a) cidadão(ã)? Preencha seu e-mail, nome político e perfil abaixo.
                </p>
              </div>
              <ShieldCheck className="w-6 h-6 text-amber-300 shrink-0" />
            </div>
          )}

          {(!isRoyalMode || !royalPasscodeMode) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-[var(--ink)]">
                  E-mail {isRoyalMode ? '(Administração)' : '(Entrar ou cadastrar)'}
                </span>
                <input
                  type="email"
                  autoFocus
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                />
              </label>

              {(!isRoyalMode || isFirstAdminSetup) && (
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    {isFirstAdminSetup ? 'Nome na Família Real' : 'Nome Político (novos jogadores)'}
                  </span>
                  <input
                    type="text"
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isFirstAdminSetup ? 'Ex: Ruth' : 'Seu nome no Parlamento'}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm focus:outline-none focus:ring-2 focus:ring-[#012169]"
                  />
                </label>
              )}
            </div>
          )}

          {isRoyalMode && royalPasscodeMode && (
            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink)]">Código Real da Coroa</span>
              <input
                type="password"
                required
                autoFocus
                maxLength={64}
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Ex: CROWN-XXXXXX"
                className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#012169]"
              />
            </label>
          )}

          {!isRoyalMode && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setShowOptions((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 hover:underline"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {showOptions
                    ? 'Ocultar personalização de perfil, foto e região'
                    : 'Personalizar foto, região e emblema (para novos cadastros)'}
                </span>
              </button>

              {showOptions && (
                <div className="p-4 rounded-2xl bg-[var(--paper)]/85 border border-[var(--line)] space-y-3.5">
                  {/* Profile Photo + Name Preview */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <CitizenAvatar
                        avatarUrl={avatarUrl}
                        avatar={avatar}
                        name={name || 'Cidadão'}
                        partyColor={selectedParty.color}
                        sizeClass="w-14 h-14"
                      />
                      <div>
                        <div className="text-xs font-bold">
                          {name.trim() || 'Novo Cidadão Britânico'}
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          {selectedNation.name} ({selectedNation.capital}) · {selectedParty.shortName}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#012169] text-white text-xs font-bold hover:opacity-95">
                        <Camera className="w-3.5 h-3.5" />
                        <span>{avatarUrl ? 'Trocar Foto' : 'Enviar Foto'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePhotoPick}
                          className="hidden"
                        />
                      </label>
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrl('')}
                          className="px-2.5 py-1.5 rounded-xl border border-[var(--line)] text-[11px] font-semibold"
                        >
                          Usar Emblema
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-medium text-[var(--ink-soft)]">Região & Capital</span>
                      <select
                        value={nation}
                        onChange={(e) => handleNationChange(e.target.value as NationId)}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                      >
                        {UK_NATIONS.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name} (Capital: {n.capital})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs font-medium text-[var(--ink-soft)]">Distrito / Cidade</span>
                      <select
                        value={constituency}
                        onChange={(e) => setConstituency(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                      >
                        {selectedNation.defaultConstituencies.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs font-medium text-[var(--ink-soft)]">Gênero (para títulos e certidões)</span>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as GenderType)}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                      >
                        {GENDER_OPTIONS.map((g) => (
                          <option key={g.value} value={g.value}>
                            {g.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs font-medium text-[var(--ink-soft)]">Slogan (opcional)</span>
                      <input
                        type="text"
                        maxLength={140}
                        value={slogan}
                        onChange={(e) => setSlogan(e.target.value)}
                        placeholder="Pelo futuro do Reino Unido"
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs"
                      />
                    </label>

                    <div className="sm:col-span-2 p-2.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[11px] text-[var(--ink-soft)]">
                      <strong className="text-amber-300">Filiação Partidária:</strong> todos os novos cidadãos iniciam <strong>Sem Partido</strong> e podem se filiar a partidos da União ou Regionais na aba <strong>Partidos</strong> após entrar.
                    </div>
                  </div>

                  {!avatarUrl && (
                    <div>
                      <span className="text-xs font-medium text-[var(--ink-soft)] block mb-1.5">Ou escolha um emblema</span>
                      <div className="flex flex-wrap gap-1.5">
                        {UK_AVATARS.map((av) => (
                          <button
                            key={av}
                            type="button"
                            onClick={() => setAvatar(av)}
                            className={`w-8 h-8 rounded-lg border text-base flex items-center justify-center transition-colors ${
                              avatar === av
                                ? 'border-amber-400 bg-amber-400/20'
                                : 'border-[var(--line)] hover:bg-[var(--paper-2)]'
                            }`}
                          >
                            {av}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-400/50 bg-rose-500/20 text-rose-100 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#012169] via-[#1B3F92] to-[#A0102A] hover:opacity-95 text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
          >
            {isRoyalMode ? (
              <CrownSvg className="w-4 h-4" />
            ) : (
              <UnionJackSvg className="w-5 h-3.5" />
            )}
            <span>
              {loading
                ? 'Conectando...'
                : isFirstAdminSetup
                ? 'Criar Conta da Família Real e Entrar'
                : isRoyalMode
                ? 'Entrar como Família Real'
                : 'Entrar ou Criar Conta de Jogador'}
            </span>
          </button>

          <div className="pt-2 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs">
            {isRoyalMode ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setRoyalPasscodeMode(false);
                    setAccessMode('player');
                  }}
                  className="text-[var(--ink-soft)] hover:text-[var(--ink)] underline"
                >
                  ← Voltar para Entrar ou Criar Conta de Jogador
                </button>
                {adminClaimed && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setRoyalPasscodeMode((v) => !v);
                    }}
                    className="text-amber-300 hover:underline font-semibold"
                  >
                    {royalPasscodeMode ? 'Entrar por E-mail Admin' : 'Ou entrar usando Código Real'}
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setRoyalPasscodeMode(false);
                  setAccessMode('royal_admin');
                }}
                className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300/85 hover:text-amber-200 underline"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Acesso Família Real · Administração</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
