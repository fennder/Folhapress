import type {
  AuthStatus,
  AuthUser,
  MediaItem,
  Post,
  PostInput,
  SiteSettings,
} from '../types/cms';
import { DEFAULT_SETTINGS, INITIAL_MEDIA, INITIAL_POSTS } from '../data/seedData';
import { slugify } from '../utils/cms';

// In-memory session token only (never persisted to localStorage/sessionStorage for Express sessions)
let memoryBearerToken: string | null = null;
let detectedMode: 'express' | 'static-netlify' | null = null;

const STATIC_STORAGE_KEY = 'folhapress_static_content_v1';

interface StaticContentStore {
  posts: Post[];
  media: MediaItem[];
  settings: SiteSettings;
}

function readStaticStore(): StaticContentStore {
  try {
    const raw = window.localStorage.getItem(STATIC_STORAGE_KEY);
    if (!raw) {
      return {
        posts: INITIAL_POSTS,
        media: INITIAL_MEDIA,
        settings: DEFAULT_SETTINGS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StaticContentStore>;
    return {
      posts: Array.isArray(parsed.posts) ? parsed.posts : INITIAL_POSTS,
      media: Array.isArray(parsed.media) ? parsed.media : INITIAL_MEDIA,
      settings: parsed.settings ? { ...DEFAULT_SETTINGS, ...parsed.settings } : DEFAULT_SETTINGS,
    };
  } catch {
    return {
      posts: INITIAL_POSTS,
      media: INITIAL_MEDIA,
      settings: DEFAULT_SETTINGS,
    };
  }
}

function writeStaticStore(store: StaticContentStore): void {
  try {
    window.localStorage.setItem(STATIC_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues in restricted environments
  }
}

export function setSessionToken(token: string | null): void {
  memoryBearerToken = token;
}

export function getSessionToken(): string | null {
  return memoryBearerToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryBearerToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryBearerToken}`);
  }

  const response = await fetch(url, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';

  if (!contentType.includes('application/json')) {
    throw new Error('API JSON indisponível');
  }

  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error || `Erro na requisição (${response.status})`);
  }
  return payload;
}

export async function detectServerMode(): Promise<'express' | 'static-netlify'> {
  if (detectedMode) return detectedMode;
  try {
    const res = await fetch('/api/health', { headers: { Accept: 'application/json' } });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      detectedMode = 'express';
      return 'express';
    }
  } catch {
    // Fall through to static Netlify mode
  }
  detectedMode = 'static-netlify';
  return 'static-netlify';
}

export async function fetchPublicBootstrap(): Promise<{
  posts: Post[];
  settings: SiteSettings;
}> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    return apiFetch<{ posts: Post[]; settings: SiteSettings }>('/api/public/bootstrap');
  }
  const store = readStaticStore();
  return {
    posts: store.posts.filter((p) => p.status === 'published'),
    settings: store.settings,
  };
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    return apiFetch<AuthStatus>('/api/auth/status');
  }
  return {
    needsInitialSetup: false,
    passcodeConfigured: true,
    adminEmail: null,
    netlifySiteUrlConfigured: typeof window !== 'undefined' ? window.location.origin : null,
    serverMode: 'static-netlify',
  };
}

export async function claimInitialAdmin(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setSessionToken(res.token);
  return res;
}

export async function loginIndependent(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const mode = await detectServerMode();
  const endpoint = mode === 'express' ? '/api/auth/login' : '/.netlify/functions/independent-auth';
  const res = await apiFetch<{ token: string; user: AuthUser }>(endpoint, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setSessionToken(res.token);
  return res;
}

export async function verifyNetlifySession(payload: {
  netlifyToken: string;
  netlifySiteUrl?: string;
}): Promise<{ token: string; user: AuthUser }> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/netlify-verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setSessionToken(res.token);
    return res;
  }

  // On Netlify static hosting, validate against /.netlify/functions/identity-validate
  const res = await fetch('/.netlify/functions/identity-validate', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${payload.netlifyToken}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw new Error('Falha ao validar token no Netlify Identity.');
  }
  const data = (await res.json()) as { user: AuthUser };
  setSessionToken(payload.netlifyToken);
  return { token: payload.netlifyToken, user: data.user };
}

export async function fetchAllPosts(): Promise<Post[]> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    const data = await apiFetch<{ posts: Post[] }>('/api/posts');
    return data.posts;
  }
  return readStaticStore().posts;
}

export async function createPost(input: PostInput): Promise<Post> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    const data = await apiFetch<{ post: Post }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.post;
  }

  const store = readStaticStore();
  const now = new Date().toISOString();
  const newPost: Post = {
    id: `post-${Date.now()}`,
    title: input.title.trim(),
    slug: slugify(input.slug || input.title),
    excerpt: input.excerpt.trim(),
    content: input.content.trim(),
    category: input.category.trim(),
    status: input.status,
    author: input.author.trim() || 'Editor',
    coverImage: input.coverImage.trim(),
    coverCaption: input.coverCaption?.trim() || '',
    featured: Boolean(input.featured),
    publishedAt: now,
    updatedAt: now,
  };
  if (newPost.featured) {
    store.posts = store.posts.map((p) => ({ ...p, featured: false }));
  }
  store.posts.unshift(newPost);
  writeStaticStore(store);
  return newPost;
}

export async function updatePost(id: string, input: PostInput): Promise<Post> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    const data = await apiFetch<{ post: Post }>(`/api/posts/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return data.post;
  }

  const store = readStaticStore();
  const idx = store.posts.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error('Artigo não encontrado.');
  const now = new Date().toISOString();
  const updated: Post = {
    ...store.posts[idx],
    ...input,
    slug: slugify(input.slug || input.title),
    updatedAt: now,
  };
  if (updated.featured) {
    store.posts = store.posts.map((p) => (p.id === id ? updated : { ...p, featured: false }));
  } else {
    store.posts[idx] = updated;
  }
  writeStaticStore(store);
  return updated;
}

export async function deletePost(id: string): Promise<void> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    await apiFetch<{ deleted: boolean }>(`/api/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return;
  }

  const store = readStaticStore();
  store.posts = store.posts.filter((p) => p.id !== id);
  writeStaticStore(store);
}

export async function fetchMedia(): Promise<MediaItem[]> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    const data = await apiFetch<{ media: MediaItem[] }>('/api/media');
    return data.media;
  }
  return readStaticStore().media;
}

export async function createMediaItem(input: {
  title: string;
  url: string;
  alt: string;
  dimensions: string;
}): Promise<MediaItem> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    const data = await apiFetch<{ item: MediaItem }>('/api/media', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.item;
  }

  const store = readStaticStore();
  const item: MediaItem = {
    id: `media-${Date.now()}`,
    ...input,
    createdAt: new Date().toISOString(),
  };
  store.media.unshift(item);
  writeStaticStore(store);
  return item;
}

export async function deleteMediaItem(id: string): Promise<void> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    await apiFetch<{ deleted: boolean }>(`/api/media/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return;
  }
  const store = readStaticStore();
  store.media = store.media.filter((m) => m.id !== id);
  writeStaticStore(store);
}

export async function updateSettings(settings: SiteSettings): Promise<SiteSettings> {
  const mode = await detectServerMode();
  if (mode === 'express') {
    const data = await apiFetch<{ settings: SiteSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
    return data.settings;
  }
  const store = readStaticStore();
  store.settings = settings;
  writeStaticStore(store);
  return settings;
}
