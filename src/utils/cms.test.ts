import test from 'node:test';
import assert from 'node:assert/strict';
import {
  slugify,
  estimateReadTime,
  sanitizeSafeUrl,
  validateNetlifySiteUrl,
  validatePostInput,
  exportPostToMarkdown,
} from './cms';
import { parseMarkdownBlocks, parseInlineMarkdown } from './markdown';
import type { Post } from '../types/cms';

test('slugify normalizes Portuguese accents and punctuation', () => {
  assert.equal(
    slugify('Guia Completo: Autenticação no Netlify Identity!'),
    'guia-completo-autenticacao-no-netlify-identity'
  );
  assert.equal(slugify('   Espaços   Múltiplos — 2026 '), 'espacos-multiplos-2026');
  assert.equal(slugify(''), '');
});

test('estimateReadTime computes word count and minimum 1 min read', () => {
  assert.deepEqual(estimateReadTime(''), { minutes: 1, words: 0 });
  const short = estimateReadTime('Texto curto sobre publicação estática.');
  assert.equal(short.minutes, 1);
  assert.equal(short.words, 5);

  const longText = Array.from({ length: 450 }, () => 'palavra').join(' ');
  const long = estimateReadTime(longText);
  assert.equal(long.words, 450);
  assert.equal(long.minutes, 3);
});

test('sanitizeSafeUrl permits safe protocols and blocks dangerous schemes', () => {
  assert.equal(sanitizeSafeUrl('https://netlify.com/docs'), 'https://netlify.com/docs');
  assert.equal(sanitizeSafeUrl('/src/assets/cover.jpg'), '/src/assets/cover.jpg');
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeSafeUrl('//evil.example.com/x'), null);
});

test('validateNetlifySiteUrl enforces HTTPS and blocks local/private hosts', () => {
  assert.deepEqual(validateNetlifySiteUrl(''), { valid: true, normalized: '' });
  assert.deepEqual(validateNetlifySiteUrl('https://meu-blog.netlify.app/admin'), {
    valid: true,
    normalized: 'https://meu-blog.netlify.app',
  });
  assert.equal(validateNetlifySiteUrl('http://meu-blog.netlify.app').valid, false);
  assert.equal(validateNetlifySiteUrl('https://localhost:8888').valid, false);
  assert.equal(validateNetlifySiteUrl('https://169.254.169.254').valid, false);
});

test('validatePostInput validates required fields and rejects unsafe cover URL', () => {
  const empty = validatePostInput({});
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.title);
  assert.ok(empty.errors.excerpt);
  assert.ok(empty.errors.content);

  const badCover = validatePostInput({
    title: 'Artigo Válido',
    excerpt: 'Um resumo editorial suficientemente longo.',
    content: 'Conteúdo completo em markdown para testar a validação.',
    category: 'Deploy',
    status: 'published',
    author: 'Redação',
    coverImage: 'javascript:alert(1)',
  });
  assert.equal(badCover.valid, false);
  assert.ok(badCover.errors.coverImage);

  const valid = validatePostInput({
    title: 'Arquitetura JAMstack no Netlify',
    excerpt: 'Como estruturar publicações rápidas com funções serverless.',
    content: 'Conteúdo completo em markdown com mais de vinte caracteres.',
    category: 'Arquitetura',
    status: 'published',
    author: 'Redação',
    coverImage: '/src/assets/images/cover.jpg',
  });
  assert.equal(valid.valid, true);
});

test('parseMarkdownBlocks and parseInlineMarkdown sanitize links and parse headings/lists', () => {
  const inline = parseInlineMarkdown('Veja [Docs](https://docs.netlify.com) e [XSS](javascript:alert(1))');
  assert.equal(inline[1].type, 'link');
  assert.equal(inline[3].type, 'text');

  const blocks = parseMarkdownBlocks('## Seção\n\nTexto **forte**.\n\n- Item 1\n- Item 2');
  assert.equal(blocks[0].type, 'h2');
  assert.equal(blocks[1].type, 'p');
  assert.equal(blocks[2].type, 'ul');
});

test('exportPostToMarkdown generates clean YAML frontmatter', () => {
  const post: Post = {
    id: '1',
    title: 'Deploy Contínuo',
    slug: 'deploy-continuo',
    excerpt: 'Publicação automática.',
    content: '## Passo 1\n\nConfigure o repositório.',
    category: 'Deploy',
    status: 'published',
    author: 'Equipe',
    coverImage: '/cover.jpg',
    publishedAt: '2026-11-30T12:00:00.000Z',
    updatedAt: '2026-11-30T12:00:00.000Z',
  };
  const md = exportPostToMarkdown(post);
  assert.ok(md.startsWith('---\ntitle: "Deploy Contínuo"'));
  assert.ok(md.includes('slug: "deploy-continuo"'));
  assert.ok(md.includes('## Passo 1'));
});
