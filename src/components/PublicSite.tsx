import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import type { AuthUser, Post, SiteSettings } from '../types/cms';
import { estimateReadTime, formatPtDate } from '../utils/cms';
import { EditorialImage } from './EditorialImage';
import { MarkdownRenderer } from './MarkdownRenderer';

interface PublicSiteProps {
  posts: Post[];
  settings: SiteSettings;
  user: AuthUser | null;
  selectedSlug: string | null;
  onSelectSlug: (slug: string | null) => void;
  onOpenAdmin: () => void;
}

export function PublicSite({
  posts,
  settings,
  user,
  selectedSlug,
  onSelectSlug,
  onOpenAdmin,
}: PublicSiteProps) {
  const [activeCategory, setActiveCategory] = useState<string>('Todas');
  const [searchQuery, setSearchQuery] = useState('');

  const publishedPosts = useMemo(
    () =>
      posts
        .filter((p) => p.status === 'published')
        .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()),
    [posts]
  );

  const categories = useMemo(() => {
    const unique = new Set<string>(['Todas']);
    publishedPosts.forEach((p) => {
      if (p.category) unique.add(p.category);
    });
    return Array.from(unique);
  }, [publishedPosts]);

  const filteredPosts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return publishedPosts.filter((post) => {
      const catMatch = activeCategory === 'Todas' || post.category === activeCategory;
      const queryMatch =
        !query ||
        post.title.toLowerCase().includes(query) ||
        post.excerpt.toLowerCase().includes(query) ||
        post.author.toLowerCase().includes(query);
      return catMatch && queryMatch;
    });
  }, [publishedPosts, activeCategory, searchQuery]);

  const activePost = useMemo(
    () => (selectedSlug ? publishedPosts.find((p) => p.slug === selectedSlug) || null : null),
    [publishedPosts, selectedSlug]
  );

  const leadPost = useMemo(() => {
    if (activeCategory !== 'Todas' || searchQuery.trim()) return null;
    return filteredPosts.find((p) => p.featured) || filteredPosts[0] || null;
  }, [filteredPosts, activeCategory, searchQuery]);

  const secondaryPosts = useMemo(() => {
    if (!leadPost) return filteredPosts;
    return filteredPosts.filter((p) => p.id !== leadPost.id);
  }, [filteredPosts, leadPost]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#18181B]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-[#E4E0D8] bg-[#FBF9F5]/95 sticky top-0 z-30 backdrop-blur-sm">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#inicio"
            onClick={(e) => {
              e.preventDefault();
              onSelectSlug(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-serif text-xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0"
          >
            {settings.siteTitle}
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52525B]"
          >
            <a
              href="#artigos"
              onClick={() => onSelectSlug(null)}
              className="hover:text-[#18181B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Artigos
            </a>
            <a
              href="#categorias"
              onClick={() => onSelectSlug(null)}
              className="hover:text-[#18181B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Categorias
            </a>
            <a
              href="#deploy-netlify"
              onClick={() => onSelectSlug(null)}
              className="hover:text-[#18181B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Deploy Netlify
            </a>
            <a
              href="#sobre"
              onClick={() => onSelectSlug(null)}
              className="hover:text-[#18181B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Sobre
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#0D5C63] text-white hover:bg-[#0A494F] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]"
            >
              {user ? 'Painel CMS' : 'Acessar Painel'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {activePost ? (
          /* Article Reader View */
          <article className="max-w-[900px] mx-auto px-6 py-10 sm:py-14">
            <button
              type="button"
              onClick={() => onSelectSlug(null)}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#52525B] hover:text-[#18181B] transition-colors mb-8 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Voltar aos artigos</span>
            </button>

            <header className="space-y-4 pb-8 border-b border-[#E4E0D8]">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
                <span className="font-medium text-[#0D5C63]">{activePost.category}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatPtDate(activePost.publishedAt)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {estimateReadTime(activePost.content).minutes} min de leitura
                </span>
                <span aria-hidden="true">·</span>
                <span>Por {activePost.author}</span>
              </div>

              <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight text-[#18181B] leading-[1.15]">
                {activePost.title}
              </h1>

              <p className="text-base sm:text-lg text-[#52525B] leading-relaxed max-w-2xl">
                {activePost.excerpt}
              </p>
            </header>

            {activePost.coverImage ? (
              <figure className="my-8">
                <EditorialImage
                  src={activePost.coverImage}
                  alt={activePost.title}
                  title={activePost.title}
                  aspectClassName="aspect-[16/9]"
                  className="rounded-lg border border-[#E4E0D8]"
                />
                {activePost.coverCaption ? (
                  <figcaption className="mt-2.5 text-xs font-serif italic text-[#52525B]">
                    {activePost.coverCaption}
                  </figcaption>
                ) : null}
              </figure>
            ) : null}

            <div className="max-w-2xl mx-auto pt-4">
              <MarkdownRenderer content={activePost.content} />
            </div>
          </article>
        ) : (
          /* Public Editorial Index */
          <div id="inicio" className="max-w-[1200px] mx-auto px-6 py-10 sm:py-14 space-y-14">
            {/* Editorial Intro */}
            <section className="border-b border-[#E4E0D8] pb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-medium tracking-wide text-[#0D5C63]">
                  Edição contínua · Publicação preparada para Netlify
                </p>
                <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight text-[#18181B] leading-[1.12]">
                  {settings.siteTitle}: cadernos técnicos e arquitetura estática
                </h1>
                <p className="text-base text-[#52525B] leading-relaxed">
                  {settings.siteDescription}
                </p>
              </div>
              <div className="flex items-center gap-6 text-xs text-[#52525B] tabular-nums shrink-0">
                <div>
                  <span className="block font-serif text-2xl font-semibold text-[#18181B]">
                    {publishedPosts.length}
                  </span>
                  <span>Artigos publicados</span>
                </div>
                <div className="h-8 w-px bg-[#E4E0D8]" aria-hidden="true" />
                <div>
                  <span className="block font-serif text-2xl font-semibold text-[#18181B]">
                    2 modos
                  </span>
                  <span>Login Independente &amp; Identity</span>
                </div>
              </div>
            </section>

            {/* Lead Story */}
            {leadPost ? (
              <section id="artigos" aria-label="Artigo em destaque">
                <article className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch border-b border-[#E4E0D8] pb-12">
                  <div className="lg:col-span-7">
                    <button
                      type="button"
                      onClick={() => onSelectSlug(leadPost.slug)}
                      className="group block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0D5C63] rounded-lg"
                      aria-label={`Abrir artigo ${leadPost.title}`}
                    >
                      <EditorialImage
                        src={leadPost.coverImage}
                        alt={leadPost.title}
                        title={leadPost.title}
                        aspectClassName="aspect-[16/9] lg:h-full"
                        className="rounded-lg border border-[#E4E0D8]"
                      />
                    </button>
                  </div>
                  <div className="lg:col-span-5 flex flex-col justify-between py-1 space-y-5">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
                        <span className="font-medium text-[#0D5C63]">{leadPost.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatPtDate(leadPost.publishedAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {estimateReadTime(leadPost.content).minutes} min de leitura
                        </span>
                      </div>

                      <h2 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B] leading-snug">
                        <button
                          type="button"
                          onClick={() => onSelectSlug(leadPost.slug)}
                          className="text-left hover:text-[#0D5C63] transition-colors cursor-pointer"
                        >
                          {leadPost.title}
                        </button>
                      </h2>

                      <p className="text-sm sm:text-base text-[#52525B] leading-relaxed">
                        {leadPost.excerpt}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-[#E4E0D8]">
                      <span className="text-xs text-[#52525B]">Por {leadPost.author}</span>
                      <button
                        type="button"
                        onClick={() => onSelectSlug(leadPost.slug)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0D5C63] hover:text-[#0A494F] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Ler artigo</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              </section>
            ) : null}

            {/* Filter & Search Bar */}
            <section id="categorias" className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div
                  role="tablist"
                  aria-label="Filtrar artigos por categoria"
                  className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F2EFE9] rounded-lg border border-[#E4E0D8]"
                >
                  {categories.map((cat) => {
                    const active = activeCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveCategory(cat)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-white text-[#18181B] shadow-xs'
                            : 'text-[#52525B] hover:text-[#18181B]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search
                    className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="public-search" className="sr-only">
                    Buscar artigos
                  </label>
                  <input
                    id="public-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por título ou autor..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E4E0D8] rounded-lg text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>
              </div>

              {/* Secondary Posts Grid */}
              {secondaryPosts.length === 0 ? (
                <div className="py-12 px-6 border border-[#E4E0D8] rounded-lg bg-white/60 text-center space-y-2">
                  <p className="font-serif text-lg text-[#18181B]">
                    Nenhum artigo encontrado para este filtro
                  </p>
                  <p className="text-sm text-[#52525B]">
                    Altere a categoria selecionada ou limpe o termo de busca.
                  </p>
                </div>
              ) : (
                <div
                  className={`grid gap-8 ${
                    secondaryPosts.length === 2
                      ? 'grid-cols-1 md:grid-cols-2'
                      : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {secondaryPosts.map((post) => (
                    <article
                      key={post.id}
                      className="group flex flex-col justify-between pb-6 border-b border-[#E4E0D8]"
                    >
                      <div className="space-y-4">
                        <button
                          type="button"
                          onClick={() => onSelectSlug(post.slug)}
                          className="block w-full text-left cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D5C63]"
                          aria-label={`Abrir artigo ${post.title}`}
                        >
                          <EditorialImage
                            src={post.coverImage}
                            alt={post.title}
                            title={post.title}
                            aspectClassName="aspect-[4/3]"
                            className="rounded-lg border border-[#E4E0D8]"
                          />
                        </button>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
                          <span className="font-medium text-[#0D5C63]">{post.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatPtDate(post.publishedAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {estimateReadTime(post.content).minutes} min
                          </span>
                        </div>

                        <h3 className="font-serif text-xl font-semibold text-[#18181B] leading-snug">
                          <button
                            type="button"
                            onClick={() => onSelectSlug(post.slug)}
                            className="text-left hover:text-[#0D5C63] transition-colors cursor-pointer"
                          >
                            {post.title}
                          </button>
                        </h3>

                        <p className="text-sm text-[#52525B] leading-relaxed line-clamp-3">
                          {post.excerpt}
                        </p>
                      </div>

                      <div className="pt-4 mt-4 flex items-center justify-between text-xs text-[#52525B]">
                        <span>{post.author}</span>
                        <button
                          type="button"
                          onClick={() => onSelectSlug(post.slug)}
                          className="font-medium text-[#0D5C63] hover:underline underline-offset-4 cursor-pointer"
                        >
                          Ler mais
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Netlify Hosting & Dual Auth Section */}
            <section
              id="deploy-netlify"
              className="border-t border-[#E4E0D8] pt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
            >
              <div className="lg:col-span-5 space-y-3">
                <p className="text-xs font-medium text-[#0D5C63]">Infraestrutura</p>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#18181B]">
                  Pronto para deploy no Netlify com autenticação dupla
                </h2>
                <p className="text-sm text-[#52525B] leading-relaxed">
                  O projeto já inclui configuração de build estático, redirecionamento SPA, funções
                  serverless e integração com o widget oficial do Netlify Identity ao lado do login
                  independente.
                </p>
              </div>
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="p-5 bg-white border border-[#E4E0D8] rounded-lg space-y-2">
                  <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                    01. Login Independente
                  </h3>
                  <p className="text-sm text-[#52525B] leading-relaxed">
                    Autenticação própria com hash criptográfico <code className="font-mono text-xs">scrypt</code> e
                    sessão via token Bearer em memória, funcionando fora do Netlify ou via{' '}
                    <code className="font-mono text-xs">/.netlify/functions/independent-auth</code>.
                  </p>
                </div>
                <div className="p-5 bg-white border border-[#E4E0D8] rounded-lg space-y-2">
                  <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                    02. Netlify Identity Integrado
                  </h3>
                  <p className="text-sm text-[#52525B] leading-relaxed">
                    Conexão direta com <code className="font-mono text-xs">netlify-identity-widget</code> e
                    endpoint GoTrue, validando tokens JWT em{' '}
                    <code className="font-mono text-xs">/.netlify/functions/identity-validate</code>.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      <footer id="sobre" className="border-t border-[#E4E0D8] bg-[#F5F2EB] mt-16">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#52525B]">
          <p>{settings.footerNote}</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="font-medium text-[#18181B] hover:text-[#0D5C63] transition-colors cursor-pointer"
            >
              {user ? 'Abrir Painel CMS' : 'Login Editorial'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
