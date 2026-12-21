import React, { useState } from 'react';
import { BrandEmblem } from '../components/BrandMark';
import { mapAuthError, useAuth } from '../context/AuthContext';
import { AppRoute } from '../components/Navbar';

interface AuthPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function AuthPage({ onNavigate }: AuthPageProps) {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, sendPasswordReset } = useAuth();
  const [mode, setMode] = useState<'login' | 'cadastro' | 'recuperar'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [church, setChurch] = useState('');
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  async function handleGoogle() {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await signInWithGoogle();
      onNavigate('painel');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (mode === 'recuperar') {
      if (!email.trim()) {
        setErrorMsg('Informe o e-mail cadastrado para receber o link de recuperação.');
        return;
      }
      setBusy(true);
      try {
        await sendPasswordReset(email);
        setInfoMsg(
          'Enviamos um link de redefinição de senha para o e-mail informado. Verifique sua caixa de entrada e spam.'
        );
      } catch (err) {
        setErrorMsg(mapAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!email.trim() || password.length < 6) {
      setErrorMsg('Informe um e-mail válido e uma senha com pelo menos 6 caracteres.');
      return;
    }
    if (mode === 'cadastro' && name.trim().length < 2) {
      setErrorMsg('Informe seu nome completo.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        onNavigate('painel');
      } else {
        const res = await registerWithEmail({
          name,
          email,
          password,
          church,
          city,
        });
        setInfoMsg(
          res.verificationSent
            ? 'Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme-o para liberar todas as funções e matrículas.'
            : 'Conta criada! Acesse seu painel para solicitar o reenvio da verificação de e-mail.'
        );
        onNavigate('painel');
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-canvas min-h-[75vh] py-14 px-6">
      <div className="max-w-md mx-auto bg-white border border-line p-8">
        <div className="flex items-center gap-3 mb-6">
          <BrandEmblem className="w-9 h-9 text-navy-900 shrink-0" />
          <div>
            <h1 className="font-display text-xl font-semibold text-navy-900 leading-tight">
              Portal Acadêmico
            </h1>
            <p className="text-xs text-ink-subtle">Instituto Teológico COMBAVE</p>
          </div>
        </div>

        {/* Google Login (pré-configurado no Firebase) */}
        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="w-full py-2.5 px-4 border border-navy-900 bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60 transition-colors cursor-pointer flex items-center justify-center gap-2.5"
        >
          <span className="inline-flex items-center justify-center w-5 h-5 bg-white text-navy-900 font-bold text-xs">
            G
          </span>
          Entrar com conta Google
        </button>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-line" />
          <span className="text-xs text-ink-subtle">ou com e-mail</span>
          <div className="h-px flex-1 bg-line" />
        </div>

        <div className="grid grid-cols-2 border border-line mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg('');
            }}
            className={`py-2 text-sm font-medium transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-navy-900 text-white' : 'bg-white text-ink-muted hover:text-navy-900'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('cadastro');
              setErrorMsg('');
            }}
            className={`py-2 text-sm font-medium transition-colors cursor-pointer ${
              mode === 'cadastro' ? 'bg-navy-900 text-white' : 'bg-white text-ink-muted hover:text-navy-900'
            }`}
          >
            Cadastrar aluno
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'cadastro' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold text-navy-900 mb-1">
                Nome completo
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full px-3.5 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-navy-900 mb-1">
              E-mail
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              className="w-full px-3.5 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
            />
          </div>

          {mode !== 'recuperar' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auth-password" className="block text-xs font-semibold text-navy-900">
                  Senha
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('recuperar');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="text-xs font-medium text-gold-700 hover:text-navy-900 cursor-pointer"
                  >
                    Esqueci minha senha
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3.5 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
              />
            </div>
          )}

          {mode === 'cadastro' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="auth-church" className="block text-xs font-semibold text-navy-900 mb-1">
                  Igreja (opcional)
                </label>
                <input
                  id="auth-church"
                  type="text"
                  value={church}
                  onChange={(e) => setChurch(e.target.value)}
                  placeholder="Nome da igreja"
                  className="w-full px-3.5 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
                />
              </div>
              <div>
                <label htmlFor="auth-city" className="block text-xs font-semibold text-navy-900 mb-1">
                  Cidade (opcional)
                </label>
                <input
                  id="auth-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Sua cidade"
                  className="w-full px-3.5 py-2 border border-line-strong text-sm focus:outline-none focus:border-navy-900"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="p-3 bg-gold-100 border border-gold-500/40 text-xs text-navy-900 leading-relaxed">
              {infoMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 bg-gold-500 text-navy-950 text-sm font-semibold hover:bg-gold-400 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {busy
              ? 'Processando...'
              : mode === 'login'
                ? 'Entrar com e-mail'
                : mode === 'recuperar'
                  ? 'Enviar link de recuperação'
                  : 'Criar conta gratuita'}
          </button>

          {mode === 'recuperar' && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className="w-full py-2 text-xs font-medium text-navy-900 hover:text-gold-700 cursor-pointer"
            >
              Voltar para o login
            </button>
          )}
        </form>

        <p className="text-xs text-ink-subtle mt-6 leading-relaxed">
          O acesso com conta Google já está habilitado. Para permitir cadastros por e-mail e senha,
          o provedor correspondente precisa estar ativo em Authentication no Console do Firebase.
        </p>
      </div>
    </div>
  );
}
