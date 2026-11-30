import netlifyIdentity, { type User as NetlifyIdentityUser } from 'netlify-identity-widget';
import type { AuthUser } from '../types/cms';
import { validateNetlifySiteUrl } from '../utils/cms';

export interface NetlifyIdentityClientState {
  initialized: boolean;
  isNetlifyHost: boolean;
  configuredApiUrl: string | null;
  user: AuthUser | null;
  rawToken: string | null;
}

let initialized = false;

export function detectNetlifyHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('.netlify.app') || host.endsWith('.netlify.live');
}

export function mapNetlifyUser(user: NetlifyIdentityUser | null): AuthUser | null {
  if (!user) return null;
  const roles = Array.isArray(user.app_metadata?.roles) ? user.app_metadata.roles : [];
  return {
    id: user.id,
    email: user.email,
    name: user.user_metadata?.full_name || user.email,
    role: roles.includes('admin') ? 'admin' : 'editor',
    provider: 'netlify-identity',
  };
}

export function initNetlifyIdentityWidget(customSiteUrl?: string): {
  ok: boolean;
  apiUrl: string | null;
  error?: string;
} {
  if (typeof window === 'undefined') {
    return { ok: false, apiUrl: null };
  }

  const trimmed = (customSiteUrl || '').trim();
  let apiUrl: string | undefined;

  if (trimmed) {
    const check = validateNetlifySiteUrl(trimmed);
    if (!check.valid) {
      return { ok: false, apiUrl: null, error: check.error };
    }
    if (check.normalized) {
      apiUrl = `${check.normalized}/.netlify/identity`;
    }
  }

  try {
    if (!initialized || apiUrl) {
      netlifyIdentity.init(apiUrl ? { APIUrl: apiUrl, locale: 'pt' } : { locale: 'pt' });
      initialized = true;
    }
    return { ok: true, apiUrl: apiUrl || (detectNetlifyHost() ? '/.netlify/identity' : null) };
  } catch (err) {
    return {
      ok: false,
      apiUrl: null,
      error: err instanceof Error ? err.message : 'Erro ao inicializar o widget Netlify Identity.',
    };
  }
}

export function openNetlifyIdentityModal(tab: 'login' | 'signup' = 'login'): void {
  netlifyIdentity.open(tab);
}

export function logoutNetlifyIdentity(): void {
  try {
    netlifyIdentity.logout();
  } catch {
    // Ignore when widget is not connected to an active GoTrue endpoint
  }
}

export function subscribeNetlifyIdentity(
  onLogin: (user: AuthUser, jwtToken: string) => void,
  onLogout: () => void
): () => void {
  const handleLogin = async (rawUser?: NetlifyIdentityUser) => {
    if (!rawUser) return;
    const mapped = mapNetlifyUser(rawUser);
    if (!mapped) return;
    try {
      const jwt = await rawUser.jwt();
      onLogin(mapped, jwt);
    } catch {
      // If JWT refresh fails, keep user informed via caller
    }
  };

  const handleLogout = () => {
    onLogout();
  };

  netlifyIdentity.on('login', handleLogin);
  netlifyIdentity.on('logout', handleLogout);

  return () => {
    netlifyIdentity.off('login', handleLogin);
    netlifyIdentity.off('logout', handleLogout);
  };
}

export async function loginViaNetlifyGoTrue(
  siteUrl: string,
  email: string,
  password: string
): Promise<{ accessToken: string; user: AuthUser }> {
  const check = validateNetlifySiteUrl(siteUrl);
  if (!check.valid || !check.normalized) {
    throw new Error(
      check.error || 'Informe a URL HTTPS do seu site Netlify (ex.: https://meu-site.netlify.app).'
    );
  }

  const endpoint = `${check.normalized}/.netlify/identity/token`;
  const body = new URLSearchParams({
    grant_type: 'password',
    username: email.trim(),
    password,
  });

  const tokenRes = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    throw new Error('Credenciais rejeitadas pelo endpoint Netlify Identity.');
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Token JWT não retornado pelo Netlify Identity.');
  }

  const userRes = await fetch(`${check.normalized}/.netlify/identity/user`, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!userRes.ok) {
    throw new Error('Não foi possível obter os dados da conta no Netlify Identity.');
  }

  const userData = (await userRes.json()) as NetlifyIdentityUser;
  const mapped = mapNetlifyUser(userData);
  if (!mapped) {
    throw new Error('Resposta de usuário inválida do Netlify Identity.');
  }

  return {
    accessToken: tokenData.access_token,
    user: mapped,
  };
}
