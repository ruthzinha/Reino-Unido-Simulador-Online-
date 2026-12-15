import React from 'react';
import { CrownSvg, UnionJackSvg } from './UkSymbols';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error?.message || 'Erro inesperado no aplicativo.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          friendly = `Operação recusada (${parsed.operationType || 'dados'}): ${parsed.error}`;
        }
      } catch {
        // plain error string
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--paper)] text-[var(--ink)]">
          <div className="max-w-md w-full bg-[var(--card)] border border-[var(--line)] rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5">
              <UnionJackSvg className="w-6 h-4" />
              <CrownSvg className="w-5 h-5" />
              <h2 className="font-display text-lg font-semibold">Aviso do Sistema</h2>
            </div>
            <p className="text-sm text-[var(--ink-soft)] leading-relaxed break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-lg bg-[#012169] text-white text-sm font-medium hover:bg-[#0B1A33] transition-colors"
            >
              Recarregar o Jogo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
