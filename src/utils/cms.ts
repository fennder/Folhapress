import type { Post, PostInput } from '../types/cms';

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function estimateReadTime(content: string): { minutes: number; words: number } {
  const cleaned = content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()-]/g, ' ')
    .trim();

  if (!cleaned) {
    return { minutes: 1, words: 0 };
  }

  const words = cleaned.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return { minutes, words };
}

export function sanitizeSafeUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isBlockedPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower === '169.254.169.254'
  ) {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower)) {
    return true;
  }
  const match172 = lower.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function validateNetlifySiteUrl(rawUrl: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalized: '',
        error: 'A URL do site Netlify deve usar HTTPS (ex.: https://meu-site.netlify.app).',
      };
    }
    if (isBlockedPrivateHost(parsed.hostname)) {
      return {
        valid: false,
        normalized: '',
        error: 'Host local ou privado não permitido para endpoint Netlify Identity.',
      };
    }
    return {
      valid: true,
      normalized: parsed.origin,
    };
  } catch {
    return {
      valid: false,
      normalized: '',
      error: 'Informe uma URL válida (ex.: https://meu-site.netlify.app).',
    };
  }
}

export function validatePostInput(input: Partial<PostInput>): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!input.title || input.title.trim().length < 3) {
    errors.title = 'O título deve ter pelo menos 3 caracteres.';
  }

  const resolvedSlug = input.slug ? slugify(input.slug) : slugify(input.title || '');
  if (!resolvedSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(resolvedSlug)) {
    errors.slug = 'O slug deve conter apenas letras minúsculas, números e hífens.';
  }

  if (!input.excerpt || input.excerpt.trim().length < 10) {
    errors.excerpt = 'O resumo deve ter pelo menos 10 caracteres.';
  }

  if (!input.content || input.content.trim().length < 20) {
    errors.content = 'O conteúdo do artigo deve ter pelo menos 20 caracteres.';
  }

  if (!input.category || !input.category.trim()) {
    errors.category = 'Selecione ou informe uma categoria.';
  }

  if (input.coverImage && input.coverImage.trim()) {
    const safeCover = sanitizeSafeUrl(input.coverImage);
    if (!safeCover) {
      errors.coverImage = 'A URL da imagem de capa deve começar com https://, http:// ou /.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function exportPostToMarkdown(post: Post): string {
  const safeTitle = post.title.replace(/"/g, '\\"');
  const safeExcerpt = post.excerpt.replace(/"/g, '\\"');
  const frontmatter = [
    '---',
    `title: "${safeTitle}"`,
    `slug: "${post.slug}"`,
    `date: "${post.publishedAt}"`,
    `updated: "${post.updatedAt}"`,
    `category: "${post.category}"`,
    `author: "${post.author}"`,
    `status: "${post.status}"`,
    `excerpt: "${safeExcerpt}"`,
    post.coverImage ? `coverImage: "${post.coverImage}"` : null,
    '---',
  ]
    .filter(Boolean)
    .join('\n');

  return `${frontmatter}\n\n${post.content.trim()}\n`;
}

export function formatPtDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return isoString;
  }
}
