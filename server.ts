import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SETTINGS, INITIAL_MEDIA, INITIAL_POSTS } from './src/data/seedData';
import {
  estimateReadTime,
  sanitizeSafeUrl,
  slugify,
  validateNetlifySiteUrl,
  validatePostInput,
} from './src/utils/cms';
import type { AuthUser, MediaItem, Post, SiteSettings } from './src/types/cms';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'cms-store.json');

interface ClaimedAdminRecord {
  email: string;
  name: string;
  salt: string;
  passwordHash: string;
  claimedAt: string;
}

interface CmsStore {
  posts: Post[];
  media: MediaItem[];
  settings: SiteSettings;
  claimedAdmin: ClaimedAdminRecord | null;
}

const EPHEMERAL_SIGNING_KEY = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  return process.env.CMS_JWT_SECRET || EPHEMERAL_SIGNING_KEY;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyScryptPassword(password: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyTimingSafeString(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

interface SessionClaims extends AuthUser {
  exp: number;
}

function signSessionToken(user: AuthUser): string {
  const claims: SessionClaims = {
    ...user,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

function verifySessionToken(token: string): SessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expected = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionClaims;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (!parsed.id || !parsed.email || !parsed.provider) return null;
    return parsed;
  } catch {
    return null;
  }
}

function loadStore(): CmsStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: CmsStore = {
      posts: INITIAL_POSTS,
      media: INITIAL_MEDIA,
      settings: DEFAULT_SETTINGS,
      claimedAdmin: null,
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<CmsStore>;
    return {
      posts: Array.isArray(parsed.posts) ? parsed.posts : INITIAL_POSTS,
      media: Array.isArray(parsed.media) ? parsed.media : INITIAL_MEDIA,
      settings: parsed.settings ? { ...DEFAULT_SETTINGS, ...parsed.settings } : DEFAULT_SETTINGS,
      claimedAdmin: parsed.claimedAdmin || null,
    };
  } catch {
    const fallback: CmsStore = {
      posts: INITIAL_POSTS,
      media: INITIAL_MEDIA,
      settings: DEFAULT_SETTINGS,
      claimedAdmin: null,
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

function saveStore(store: CmsStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempPath = path.resolve(DATA_DIR, `cms-store.${process.pid}.tmp`);
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

function extractBearer(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function requireAuth(
  req: express.Request & { authUser?: SessionClaims },
  res: express.Response,
  next: express.NextFunction
) {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Autenticação necessária para acessar este recurso.' });
    return;
  }
  const claims = verifySessionToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Sessão expirada ou token inválido.' });
    return;
  }
  req.authUser = claims;
  next();
}

function ensureUniqueSlug(posts: Post[], desiredSlug: string, excludeId?: string): string {
  const base = slugify(desiredSlug) || `artigo-${Date.now()}`;
  let candidate = base;
  let counter = 2;
  while (posts.some((p) => p.slug === candidate && p.id !== excludeId)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'folhapress-cms', mode: 'express' });
  });

  app.get('/api/auth/status', (_req, res) => {
    const store = loadStore();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const passcodeConfigured = envPasscode.length > 0;
    const needsInitialSetup = !passcodeConfigured && !store.claimedAdmin;
    const envNetlifyUrl = (process.env.NETLIFY_SITE_URL || '').trim();

    res.json({
      needsInitialSetup,
      passcodeConfigured,
      adminEmail: passcodeConfigured
        ? process.env.ADMIN_EMAIL || null
        : store.claimedAdmin?.email || null,
      netlifySiteUrlConfigured: envNetlifyUrl || store.settings.netlifySiteUrl || null,
      serverMode: 'express',
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const store = loadStore();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode || store.claimedAdmin) {
      res.status(409).json({
        error: 'A conta de administrador independente já foi configurada.',
      });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Informe um nome com pelo menos 2 caracteres.' });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'A senha deve ter pelo menos 8 caracteres.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);

    store.claimedAdmin = {
      email,
      name,
      salt,
      passwordHash,
      claimedAt: new Date().toISOString(),
    };
    saveStore(store);

    const user: AuthUser = {
      id: 'independent-admin',
      email,
      name,
      role: 'admin',
      provider: 'independent',
    };

    res.status(201).json({
      token: signSessionToken(user),
      user,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const store = loadStore();
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Informe e-mail e senha para entrar.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const envEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();

    if (envPasscode) {
      const emailOk = !envEmail || email === envEmail;
      if (!emailOk || !verifyTimingSafeString(password, envPasscode)) {
        res.status(401).json({ error: 'Credenciais independentes inválidas.' });
        return;
      }
      const user: AuthUser = {
        id: 'independent-admin',
        email,
        name: 'Administrador',
        role: 'admin',
        provider: 'independent',
      };
      res.json({ token: signSessionToken(user), user });
      return;
    }

    if (!store.claimedAdmin) {
      res.status(409).json({
        error: 'Nenhum administrador configurado. Conclua o primeiro acesso.',
      });
      return;
    }

    if (
      email !== store.claimedAdmin.email ||
      !verifyScryptPassword(password, store.claimedAdmin.salt, store.claimedAdmin.passwordHash)
    ) {
      res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      return;
    }

    const user: AuthUser = {
      id: 'independent-admin',
      email: store.claimedAdmin.email,
      name: store.claimedAdmin.name,
      role: 'admin',
      provider: 'independent',
    };
    res.json({ token: signSessionToken(user), user });
  });

  app.post('/api/auth/netlify-verify', async (req, res) => {
    const store = loadStore();
    const netlifyToken =
      typeof req.body?.netlifyToken === 'string' ? req.body.netlifyToken.trim() : '';
    const candidateSiteUrl =
      typeof req.body?.netlifySiteUrl === 'string'
        ? req.body.netlifySiteUrl.trim()
        : process.env.NETLIFY_SITE_URL || store.settings.netlifySiteUrl || '';

    if (!netlifyToken) {
      res.status(400).json({ error: 'Token do Netlify Identity ausente.' });
      return;
    }

    const validation = validateNetlifySiteUrl(candidateSiteUrl);
    if (!validation.valid || !validation.normalized) {
      res.status(400).json({
        error:
          validation.error ||
          'Configure a URL HTTPS do site Netlify para verificar tokens do Netlify Identity.',
      });
      return;
    }

    try {
      const response = await fetch(`${validation.normalized}/.netlify/identity/user`, {
        headers: {
          Authorization: `Bearer ${netlifyToken}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        res.status(401).json({ error: 'Token rejeitado pelo endpoint Netlify Identity.' });
        return;
      }

      const data = (await response.json()) as {
        id?: string;
        email?: string;
        user_metadata?: { full_name?: string };
        app_metadata?: { roles?: string[] };
      };

      if (!data.id || !data.email) {
        res.status(401).json({ error: 'Resposta inválida do provedor Netlify Identity.' });
        return;
      }

      const roles = Array.isArray(data.app_metadata?.roles) ? data.app_metadata.roles : [];
      const user: AuthUser = {
        id: data.id,
        email: data.email,
        name: data.user_metadata?.full_name || data.email,
        role: roles.includes('admin') ? 'admin' : 'editor',
        provider: 'netlify-identity',
      };

      res.json({ token: signSessionToken(user), user });
    } catch {
      res.status(502).json({
        error: 'Não foi possível contatar o endpoint Netlify Identity informado.',
      });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: express.Request & { authUser?: SessionClaims }, res) => {
    res.json({ user: req.authUser });
  });

  app.get('/api/public/bootstrap', (_req, res) => {
    const store = loadStore();
    const publishedPosts = store.posts
      .filter((p) => p.status === 'published')
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    res.json({
      posts: publishedPosts,
      settings: store.settings,
    });
  });

  app.get('/api/posts', (req, res) => {
    const store = loadStore();
    const token = extractBearer(req);
    const claims = token ? verifySessionToken(token) : null;

    const list = claims
      ? store.posts
      : store.posts.filter((post) => post.status === 'published');

    const sorted = [...list].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    res.json({ posts: sorted });
  });

  app.post('/api/posts', requireAuth, (req: express.Request & { authUser?: SessionClaims }, res) => {
    const store = loadStore();
    const validation = validatePostInput(req.body || {});
    if (!validation.valid) {
      res.status(400).json({ error: 'Dados do artigo inválidos.', fields: validation.errors });
      return;
    }

    const now = new Date().toISOString();
    const slug = ensureUniqueSlug(store.posts, req.body.slug || req.body.title);
    const coverImage = req.body.coverImage ? sanitizeSafeUrl(req.body.coverImage) || '' : '';

    const newPost: Post = {
      id: `post-${crypto.randomUUID().slice(0, 8)}`,
      title: String(req.body.title).trim(),
      slug,
      excerpt: String(req.body.excerpt).trim(),
      content: String(req.body.content).trim(),
      category: String(req.body.category).trim(),
      status: req.body.status === 'published' ? 'published' : 'draft',
      author: String(req.body.author || req.authUser?.name || 'Redação').trim(),
      coverImage,
      coverCaption: typeof req.body.coverCaption === 'string' ? req.body.coverCaption.trim() : '',
      featured: Boolean(req.body.featured),
      publishedAt: now,
      updatedAt: now,
    };

    if (newPost.featured) {
      store.posts = store.posts.map((p) => ({ ...p, featured: false }));
    }

    store.posts.unshift(newPost);
    if (!store.settings.categories.includes(newPost.category)) {
      store.settings.categories.push(newPost.category);
    }
    saveStore(store);

    res.status(201).json({ post: newPost, meta: estimateReadTime(newPost.content) });
  });

  app.put('/api/posts/:id', requireAuth, (req, res) => {
    const store = loadStore();
    const index = store.posts.findIndex((p) => p.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Artigo não encontrado.' });
      return;
    }

    const validation = validatePostInput(req.body || {});
    if (!validation.valid) {
      res.status(400).json({ error: 'Dados do artigo inválidos.', fields: validation.errors });
      return;
    }

    const existing = store.posts[index];
    const now = new Date().toISOString();
    const slug = ensureUniqueSlug(store.posts, req.body.slug || req.body.title, existing.id);
    const coverImage = req.body.coverImage ? sanitizeSafeUrl(req.body.coverImage) || '' : '';

    const updated: Post = {
      ...existing,
      title: String(req.body.title).trim(),
      slug,
      excerpt: String(req.body.excerpt).trim(),
      content: String(req.body.content).trim(),
      category: String(req.body.category).trim(),
      status: req.body.status === 'published' ? 'published' : 'draft',
      author: String(req.body.author || existing.author).trim(),
      coverImage,
      coverCaption:
        typeof req.body.coverCaption === 'string'
          ? req.body.coverCaption.trim()
          : existing.coverCaption,
      featured: Boolean(req.body.featured),
      publishedAt:
        existing.status === 'draft' && req.body.status === 'published' ? now : existing.publishedAt,
      updatedAt: now,
    };

    if (updated.featured) {
      store.posts = store.posts.map((p) => (p.id === updated.id ? updated : { ...p, featured: false }));
    } else {
      store.posts[index] = updated;
    }

    if (!store.settings.categories.includes(updated.category)) {
      store.settings.categories.push(updated.category);
    }

    saveStore(store);
    res.json({ post: updated });
  });

  app.delete('/api/posts/:id', requireAuth, (req, res) => {
    const store = loadStore();
    const before = store.posts.length;
    store.posts = store.posts.filter((p) => p.id !== req.params.id);
    if (store.posts.length === before) {
      res.status(404).json({ error: 'Artigo não encontrado.' });
      return;
    }
    saveStore(store);
    res.json({ deleted: true });
  });

  app.get('/api/media', requireAuth, (_req, res) => {
    const store = loadStore();
    res.json({ media: store.media });
  });

  app.post('/api/media', requireAuth, (req, res) => {
    const store = loadStore();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const alt = typeof req.body?.alt === 'string' ? req.body.alt.trim() : title;
    const dimensions = typeof req.body?.dimensions === 'string' ? req.body.dimensions.trim() : '16:9';

    if (title.length < 2) {
      res.status(400).json({ error: 'Informe um título para a mídia.' });
      return;
    }

    const safeUrl = sanitizeSafeUrl(rawUrl);
    if (!safeUrl) {
      res.status(400).json({ error: 'URL de mídia inválida. Use https://, http:// ou caminho /.' });
      return;
    }

    const item: MediaItem = {
      id: `media-${crypto.randomUUID().slice(0, 8)}`,
      title,
      url: safeUrl,
      alt: alt || title,
      dimensions: dimensions || '16:9',
      createdAt: new Date().toISOString(),
    };
    store.media.unshift(item);
    saveStore(store);
    res.status(201).json({ item });
  });

  app.delete('/api/media/:id', requireAuth, (req, res) => {
    const store = loadStore();
    const before = store.media.length;
    store.media = store.media.filter((m) => m.id !== req.params.id);
    if (store.media.length === before) {
      res.status(404).json({ error: 'Ativo de mídia não encontrado.' });
      return;
    }
    saveStore(store);
    res.json({ deleted: true });
  });

  app.get('/api/settings', requireAuth, (_req, res) => {
    const store = loadStore();
    res.json({ settings: store.settings });
  });

  app.put('/api/settings', requireAuth, (req, res) => {
    const store = loadStore();
    const siteTitle = typeof req.body?.siteTitle === 'string' ? req.body.siteTitle.trim() : '';
    const siteDescription =
      typeof req.body?.siteDescription === 'string' ? req.body.siteDescription.trim() : '';
    const footerNote = typeof req.body?.footerNote === 'string' ? req.body.footerNote.trim() : '';
    const rawNetlifyUrl =
      typeof req.body?.netlifySiteUrl === 'string' ? req.body.netlifySiteUrl.trim() : '';

    if (siteTitle.length < 2) {
      res.status(400).json({ error: 'O nome do site deve ter pelo menos 2 caracteres.' });
      return;
    }

    const urlCheck = validateNetlifySiteUrl(rawNetlifyUrl);
    if (!urlCheck.valid) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }

    const categories = Array.isArray(req.body?.categories)
      ? req.body.categories
          .map((c: unknown) => String(c).trim())
          .filter((c: string) => c.length > 0)
      : store.settings.categories;

    store.settings = {
      siteTitle,
      siteDescription: siteDescription || store.settings.siteDescription,
      footerNote: footerNote || store.settings.footerNote,
      netlifySiteUrl: urlCheck.normalized,
      categories: categories.length > 0 ? Array.from(new Set(categories)) : store.settings.categories,
    };

    saveStore(store);
    res.json({ settings: store.settings });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolhaPress CMS server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
