import React from 'react';
import { CrownSvg } from './UkSymbols';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

const SAFE_CLEAR_KEYS = [
  'reino_unido_session_token',
  'reino_unido_firestore_uid',
  'uk_seen_dm_at',
  'uk_tutorial_seen',
];

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado ao inicializar a interface.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AppErrorBoundary] Erro capturado:', error, info?.componentStack);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleCleanAndReload = () => {
    try {
      for (const key of SAFE_CLEAR_KEYS) {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // ignore
        }
      }
      // Limpa chaves de rascunho/cache potencialmente corrompidas do simulador
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && (k.startsWith('uk_cache_') || k.startsWith('reino_unido_tmp_'))) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => {
        try {
          window.localStorage.removeItem(k);
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-gradient-to-b from-[#0B132B] via-[#091024] to-[#070B18] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#111c38]/95 border border-[#D4AF37]/45 p-6 sm:p-7 text-center space-y-4 shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#182C61]/85 border border-[#D4AF37]/45 flex items-center justify-center">
            <CrownSvg className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold text-[#F3E5AB]">
              Recuperação de Sessão
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Detectamos um dado local incompatível ou uma falha ao abrir o Reino Unido. Você pode tentar novamente ou limpar o cache local com segurança.
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] text-slate-400/90 break-words pt-1">
                {this.state.errorMessage}
              </p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="flex-1 py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-bold text-white transition-colors"
            >
              Tentar Novamente
            </button>
            <button
              type="button"
              onClick={this.handleCleanAndReload}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E8C966] text-[#071124] text-xs font-bold transition-colors"
            >
              Limpar Cache e Recarregar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
