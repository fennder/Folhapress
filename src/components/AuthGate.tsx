import { useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldCheck, Globe } from 'lucide-react';
import type { AuthStatus, AuthUser } from '../types/cms';
import {
  claimInitialAdmin,
  loginIndependent,
  verifyNetlifySession,
} from '../services/cmsApi';
import {
  detectNetlifyHost,
  initNetlifyIdentityWidget,
  loginViaNetlifyGoTrue,
  openNetlifyIdentityModal,
} from '../services/netlifyIdentity';
import { validateNetlifySiteUrl } from '../utils/cms';

interface AuthGateProps {
  authStatus: AuthStatus | null;
  defaultNetlifyUrl: string;
  onAuthenticated: (user: AuthUser) => void;
  onBackToSite: () => void;
  onStatusUpdated: () => Promise<void>;
}

export function AuthGate({
  authStatus,
  defaultNetlifyUrl,
  onAuthenticated,
  onBackToSite,
  onStatusUpdated,
}: AuthGateProps) {
  const [activeTab, setActiveTab] = useState<'independent' | 'netlify'>('independent');

  // Independent setup & login states
  const [setupName, setSetupName] = useState('');
  const [email, setEmail] = useState(authStatus?.adminEmail || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Netlify Identity states
  const [netlifySiteUrl, setNetlifySiteUrl] = useState(
    defaultNetlifyUrl || authStatus?.netlifySiteUrlConfigured || ''
  );
  const [netlifyEmail, setNetlifyEmail] = useState('');
  const [netlifyPassword, setNetlifyPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const needsSetup = Boolean(authStatus?.needsInitialSetup);
  const isNetlifyHost = detectNetlifyHost();

  const handleIndependentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (needsSetup) {
      if (setupName.trim().length < 2) {
        setError('Informe um nome com pelo menos 2 caracteres.');
        return;
      }
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Informe um endereço de e-mail válido.');
        return;
      }
      if (password.length < 8) {
        setError('A senha de administrador deve ter pelo menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As senhas digitadas não coincidem.');
        return;
      }

      setLoading(true);
      try {
        const res = await claimInitialAdmin({
          name: setupName.trim(),
          email: email.trim(),
          password,
        });
        await onStatusUpdated();
        onAuthenticated(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao configurar administrador.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError('Preencha e-mail e senha para entrar.');
      return;
    }

    setLoading(true);
    try {
      const res = await loginIndependent({
        email: email.trim(),
        password,
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Credenciais inválidas.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenWidget = (mode: 'login' | 'signup') => {
    setError(null);
    setInfo(null);

    if (!isNetlifyHost && !netlifySiteUrl.trim()) {
      setError(
        'Em preview local, informe a URL HTTPS do seu site Netlify (ex.: https://meu-site.netlify.app) ou use o Login Independente.'
      );
      return;
    }

    const initResult = initNetlifyIdentityWidget(netlifySiteUrl);
    if (!initResult.ok) {
      setError(initResult.error || 'Não foi possível inicializar o widget Netlify Identity.');
      return;
    }

    openNetlifyIdentityModal(mode);
    setInfo(
      'Widget Netlify Identity aberto. Após concluir o login, o acesso ao painel será liberado automaticamente.'
    );
  };

  const handleNetlifyGoTrueLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const targetUrl = netlifySiteUrl.trim() || (isNetlifyHost ? window.location.origin : '');
    const check = validateNetlifySiteUrl(targetUrl);
    if (!check.valid || !check.normalized) {
      setError(
        check.error ||
          'Informe a URL HTTPS do site Netlify onde o Netlify Identity está ativado.'
      );
      return;
    }

    if (!netlifyEmail.trim() || !netlifyPassword) {
      setError('Informe o e-mail e a senha cadastrados no Netlify Identity.');
      return;
    }

    setLoading(true);
    try {
      const gotrue = await loginViaNetlifyGoTrue(
        check.normalized,
        netlifyEmail.trim(),
        netlifyPassword
      );
      const verified = await verifyNetlifySession({
        netlifyToken: gotrue.accessToken,
        netlifySiteUrl: check.normalized,
      });
      onAuthenticated(verified.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha na autenticação via Netlify Identity.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#18181B] flex flex-col">
      <header className="border-b border-[#E4E0D8] bg-[#FBF9F5]">
        <div className="max-w-[1000px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Voltar para a publicação</span>
          </button>
          <span className="font-serif text-lg font-semibold text-[#18181B]">FolhaPress CMS</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[540px] bg-white border border-[#E4E0D8] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#18181B]">
              Acesso ao painel editorial
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              Escolha entre o login independente deste servidor ou a autenticação integrada via
              Netlify Identity.
            </p>
          </div>

          {/* Auth Provider Tabs */}
          <div
            role="tablist"
            aria-label="Método de autenticação"
            className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2EFE9] rounded-lg border border-[#E4E0D8]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'independent'}
              onClick={() => {
                setActiveTab('independent');
                setError(null);
                setInfo(null);
              }}
              className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'independent'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Login Independente
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'netlify'}
              onClick={() => {
                setActiveTab('netlify');
                setError(null);
                setInfo(null);
              }}
              className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'netlify'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Netlify Identity
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              className="p-3.5 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] text-sm text-[#991B1B]"
            >
              {error}
            </div>
          ) : null}

          {info ? (
            <div
              role="status"
              className="p-3.5 rounded-lg border border-[#0D5C63]/30 bg-[#0D5C63]/5 text-sm text-[#0D5C63]"
            >
              {info}
            </div>
          ) : null}

          {activeTab === 'independent' ? (
            <form onSubmit={handleIndependentSubmit} className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-lg bg-[#FBF9F5] border border-[#E4E0D8]">
                <KeyRound className="w-4 h-4 text-[#0D5C63] mt-0.5 shrink-0" aria-hidden="true" />
                <div className="text-xs text-[#52525B] leading-relaxed">
                  {needsSetup ? (
                    <span>
                      <strong className="text-[#18181B]">Primeiro acesso:</strong> nenhuma senha de
                      administrador foi configurada ainda. Defina abaixo a conta principal para
                      liberar o CMS.
                    </span>
                  ) : (
                    <span>
                      Autenticação própria protegida por hash <code className="font-mono">scrypt</code> e
                      sessão em memória.{' '}
                      {authStatus?.passcodeConfigured
                        ? 'Modo gerenciado via variável de ambiente ADMIN_PASSCODE.'
                        : ''}
                    </span>
                  )}
                </div>
              </div>

              {needsSetup ? (
                <div>
                  <label
                    htmlFor="setup-name"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    Nome do administrador
                  </label>
                  <input
                    id="setup-name"
                    type="text"
                    required
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    placeholder="Ex.: Marina Vasconcelos"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="ind-email"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  E-mail
                </label>
                <input
                  id="ind-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="editor@sua-publicacao.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                />
              </div>

              <div>
                <label
                  htmlFor="ind-password"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  Senha
                </label>
                <input
                  id="ind-password"
                  type="password"
                  required
                  minLength={needsSetup ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Mínimo de 8 caracteres' : 'Digite sua senha'}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                />
              </div>

              {needsSetup ? (
                <div>
                  <label
                    htmlFor="setup-confirm"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    Confirmar senha
                  </label>
                  <input
                    id="setup-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a senha"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-[#0D5C63] text-white hover:bg-[#0A494F] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>
                  {loading
                    ? 'Verificando...'
                    : needsSetup
                      ? 'Criar Administrador e Entrar'
                      : 'Entrar com Login Independente'}
                </span>
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start gap-3 p-3.5 rounded-lg bg-[#FBF9F5] border border-[#E4E0D8]">
                <ShieldCheck
                  className="w-4 h-4 text-[#0D5C63] mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="text-xs text-[#52525B] leading-relaxed space-y-1">
                  <p>
                    <strong className="text-[#18181B]">
                      {isNetlifyHost
                        ? 'Ambiente Netlify detectado:'
                        : 'Integração Netlify Identity (GoTrue):'}
                    </strong>{' '}
                    {isNetlifyHost
                      ? 'o endpoint /.netlify/identity está disponível diretamente neste domínio.'
                      : 'conecte o widget oficial ao seu domínio publicado no Netlify ou teste credenciais diretamente pela API GoTrue.'}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="netlify-site-url"
                  className="block text-xs font-medium text-[#18181B] mb-1.5"
                >
                  URL do Site Netlify {isNetlifyHost ? '(opcional neste domínio)' : '(HTTPS)'}
                </label>
                <div className="relative">
                  <Globe
                    className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="netlify-site-url"
                    type="url"
                    value={netlifySiteUrl}
                    onChange={(e) => setNetlifySiteUrl(e.target.value)}
                    placeholder="https://meu-cms.netlify.app"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleOpenWidget('login')}
                  className="py-2.5 px-4 text-xs sm:text-sm font-medium rounded-lg bg-[#18181B] text-white hover:bg-[#27272A] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Abrir Widget Netlify
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenWidget('signup')}
                  className="py-2.5 px-4 text-xs sm:text-sm font-medium rounded-lg border border-[#E4E0D8] bg-white text-[#18181B] hover:bg-[#F5F2EB] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cadastro no Widget
                </button>
              </div>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                  <div className="w-full border-t border-[#E4E0D8]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-3 text-[#71717A]">
                    ou autenticar direto via endpoint GoTrue
                  </span>
                </div>
              </div>

              <form onSubmit={handleNetlifyGoTrueLogin} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="netlify-email"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    E-mail Netlify Identity
                  </label>
                  <input
                    id="netlify-email"
                    type="email"
                    value={netlifyEmail}
                    onChange={(e) => setNetlifyEmail(e.target.value)}
                    placeholder="usuario@exemplo.com"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="netlify-password"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    Senha Netlify Identity
                  </label>
                  <input
                    id="netlify-password"
                    type="password"
                    value={netlifyPassword}
                    onChange={(e) => setNetlifyPassword(e.target.value)}
                    placeholder="Senha da conta Identity"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-[#0D5C63] text-white hover:bg-[#0A494F] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {loading ? 'Conectando ao Netlify...' : 'Validar no Netlify Identity'}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
