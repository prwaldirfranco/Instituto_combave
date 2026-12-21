import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Erro inesperado.' };
  }

  componentDidCatch(error: Error) {
    console.error('Erro capturado pela aplicação:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = 'Ocorreu um erro ao carregar esta seção. Tente recarregar a página.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMessage =
          'Você não possui permissão para acessar ou modificar este registro. Verifique seu perfil e a confirmação de e-mail.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendlyMessage =
          'O limite diário gratuito de uso do banco de dados foi atingido. O acesso será normalizado após a reinicialização da cota.';
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-canvas p-6">
          <div className="max-w-lg w-full bg-surface border border-line p-8">
            <h1 className="font-display text-2xl font-semibold text-navy-900 mb-3">
              Não foi possível concluir a operação
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed mb-6">{friendlyMessage}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors cursor-pointer"
            >
              Recarregar plataforma
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
