import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LogOut,
  Plus,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import type { AuthUser, MediaItem, Post, PostInput, SiteSettings } from '../types/cms';
import {
  estimateReadTime,
  exportPostToMarkdown,
  formatPtDate,
  slugify,
  validatePostInput,
} from '../utils/cms';
import { EditorialImage } from './EditorialImage';
import { MarkdownRenderer } from './MarkdownRenderer';

type StudioTab = 'posts' | 'editor' | 'media' | 'settings';

interface AdminStudioProps {
  user: AuthUser;
  posts: Post[];
  media: MediaItem[];
  settings: SiteSettings;
  onSavePost: (input: PostInput, existingId?: string) => Promise<Post>;
  onDeletePost: (id: string) => Promise<void>;
  onCreateMedia: (input: { title: string; url: string; alt: string; dimensions: string }) => Promise<void>;
  onDeleteMedia: (id: string) => Promise<void>;
  onSaveSettings: (settings: SiteSettings) => Promise<void>;
  onViewPublicSite: (slug?: string) => void;
  onLogout: () => void;
}

const NETLIFY_TOML_SNIPPET = `[build]
  command = "npm run build"
  publish = "dist"
  functions = "netlify/functions"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200`;

export function AdminStudio({
  user,
  posts,
  media,
  settings,
  onSavePost,
  onDeletePost,
  onCreateMedia,
  onDeleteMedia,
  onSaveSettings,
  onViewPublicSite,
  onLogout,
}: AdminStudioProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('posts');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editor state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManual, setSlugManual] = useState(false);
  const [category, setCategory] = useState(settings.categories[0] || 'Netlify');
  const [author, setAuthor] = useState(user.name);
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [coverCaption, setCoverCaption] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('draft');
  const [featured, setFeatured] = useState(false);
  const [editorPreview, setEditorPreview] = useState(true);
  const [savingPost, setSavingPost] = useState(false);

  // Media form state
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaAlt, setMediaAlt] = useState('');
  const [savingMedia, setSavingMedia] = useState(false);

  // Settings form state
  const [siteTitle, setSiteTitle] = useState(settings.siteTitle);
  const [siteDescription, setSiteDescription] = useState(settings.siteDescription);
  const [footerNote, setFooterNote] = useState(settings.footerNote);
  const [netlifySiteUrl, setNetlifySiteUrl] = useState(settings.netlifySiteUrl);
  const [categoriesText, setCategoriesText] = useState(settings.categories.join(', '));
  const [savingSettings, setSavingSettings] = useState(false);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      const statusOk = statusFilter === 'all' || post.status === statusFilter;
      const queryOk =
        !q ||
        post.title.toLowerCase().includes(q) ||
        post.category.toLowerCase().includes(q) ||
        post.author.toLowerCase().includes(q);
      return statusOk && queryOk;
    });
  }, [posts, searchQuery, statusFilter]);

  const counts = useMemo(() => {
    const published = posts.filter((p) => p.status === 'published').length;
    const draft = posts.filter((p) => p.status === 'draft').length;
    return { total: posts.length, published, draft };
  }, [posts]);

  const editorStats = useMemo(() => estimateReadTime(content), [content]);

  const showNotice = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
  };

  const startNewArticle = () => {
    setEditingId(undefined);
    setTitle('');
    setSlug('');
    setSlugManual(false);
    setCategory(settings.categories[0] || 'Netlify');
    setAuthor(user.name);
    setExcerpt('');
    setContent('');
    setCoverImage('');
    setCoverCaption('');
    setStatus('draft');
    setFeatured(false);
    setErrorMsg(null);
    setNotice(null);
    setActiveTab('editor');
  };

  const openPostInEditor = (post: Post) => {
    setEditingId(post.id);
    setTitle(post.title);
    setSlug(post.slug);
    setSlugManual(true);
    setCategory(post.category);
    setAuthor(post.author);
    setExcerpt(post.excerpt);
    setContent(post.content);
    setCoverImage(post.coverImage);
    setCoverCaption(post.coverCaption || '');
    setStatus(post.status);
    setFeatured(Boolean(post.featured));
    setErrorMsg(null);
    setNotice(null);
    setActiveTab('editor');
  };

  const insertMarkdownSnippet = (snippet: string) => {
    setContent((prev) => (prev ? `${prev}\n${snippet}` : snippet));
  };

  const handleSaveEditor = async (e: FormEvent, overrideStatus?: 'published' | 'draft') => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);

    const targetStatus = overrideStatus || status;
    const payload: PostInput = {
      title,
      slug: slug || slugify(title),
      excerpt,
      content,
      category,
      status: targetStatus,
      author: author || user.name,
      coverImage,
      coverCaption,
      featured,
    };

    const validation = validatePostInput(payload);
    if (!validation.valid) {
      const firstError = Object.values(validation.errors)[0];
      setErrorMsg(firstError);
      return;
    }

    setSavingPost(true);
    try {
      const saved = await onSavePost(payload, editingId);
      setEditingId(saved.id);
      setSlug(saved.slug);
      setStatus(saved.status);
      showNotice(
        saved.status === 'published'
          ? 'Artigo publicado e atualizado no site público.'
          : 'Rascunho salvo com segurança.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar artigo.');
    } finally {
      setSavingPost(false);
    }
  };

  const handleToggleQuickStatus = async (post: Post) => {
    setErrorMsg(null);
    const nextStatus = post.status === 'published' ? 'draft' : 'published';
    try {
      await onSavePost(
        {
          title: post.title,
          slug: post.slug,
          excerpt: post.excerpt,
          content: post.content,
          category: post.category,
          status: nextStatus,
          author: post.author,
          coverImage: post.coverImage,
          coverCaption: post.coverCaption,
          featured: post.featured,
        },
        post.id
      );
      showNotice(
        nextStatus === 'published'
          ? `"${post.title}" publicado.`
          : `"${post.title}" movido para rascunhos.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao alterar status.');
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await onDeletePost(id);
      setConfirmDeleteId(null);
      showNotice('Artigo removido.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover artigo.');
    }
  };

  const handleAddMedia = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (mediaTitle.trim().length < 2 || !mediaUrl.trim()) {
      setErrorMsg('Informe o título e a URL da imagem.');
      return;
    }
    setSavingMedia(true);
    try {
      await onCreateMedia({
        title: mediaTitle.trim(),
        url: mediaUrl.trim(),
        alt: mediaAlt.trim() || mediaTitle.trim(),
        dimensions: '16:9',
      });
      setMediaTitle('');
      setMediaUrl('');
      setMediaAlt('');
      showNotice('Mídia adicionada à biblioteca.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao cadastrar mídia.');
    } finally {
      setSavingMedia(false);
    }
  };

  const handleSaveSettingsForm = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavingSettings(true);
    try {
      const parsedCats = categoriesText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      await onSaveSettings({
        siteTitle: siteTitle.trim(),
        siteDescription: siteDescription.trim(),
        footerNote: footerNote.trim(),
        netlifySiteUrl: netlifySiteUrl.trim(),
        categories: parsedCats.length > 0 ? parsedCats : settings.categories,
      });
      showNotice('Configurações do site e Netlify salvas.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSavingSettings(false);
    }
  };

  const downloadFile = (filename: string, data: string, mime: string) => {
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportBundle = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      settings,
      posts,
      media,
    };
    downloadFile('folhapress-netlify-export.json', JSON.stringify(bundle, null, 2), 'application/json');
    showNotice('Pacote JSON exportado para deploy estático.');
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showNotice(`${label} copiado para a área de transferência.`);
    } catch {
      setErrorMsg('Não foi possível copiar automaticamente.');
    }
  };

  const breadcrumbLabel =
    activeTab === 'posts'
      ? 'Artigos'
      : activeTab === 'editor'
        ? editingId
          ? 'Editar Artigo'
          : 'Novo Artigo'
        : activeTab === 'media'
          ? 'Biblioteca de Mídia'
          : 'Netlify & Configurações';

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#18181B] flex flex-col lg:flex-row">
      {/* Sidebar 260px */}
      <aside className="w-full lg:w-[260px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E4E0D8] flex flex-col justify-between">
        <div className="p-5 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <span className="font-serif text-xl font-semibold text-[#18181B]">
              {settings.siteTitle}
            </span>
            <div className="flex items-center gap-3 lg:hidden">
              <button
                type="button"
                onClick={() => onViewPublicSite()}
                className="text-xs font-medium text-[#0D5C63] hover:underline cursor-pointer"
              >
                Ver Site
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="text-xs font-medium text-[#52525B] hover:text-[#18181B] hover:underline cursor-pointer"
              >
                Sair
              </button>
            </div>
          </div>

          <nav aria-label="Navegação do painel" className="flex lg:flex-col gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className={`flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'posts'
                  ? 'bg-[#0D5C63]/10 text-[#0D5C63]'
                  : 'text-[#52525B] hover:bg-[#F5F2EB] hover:text-[#18181B]'
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Artigos</span>
            </button>

            <button
              type="button"
              onClick={startNewArticle}
              className={`flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'editor'
                  ? 'bg-[#0D5C63]/10 text-[#0D5C63]'
                  : 'text-[#52525B] hover:bg-[#F5F2EB] hover:text-[#18181B]'
              }`}
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Editor Markdown</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('media')}
              className={`flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'media'
                  ? 'bg-[#0D5C63]/10 text-[#0D5C63]'
                  : 'text-[#52525B] hover:bg-[#F5F2EB] hover:text-[#18181B]'
              }`}
            >
              <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Biblioteca de Mídia</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[#0D5C63]/10 text-[#0D5C63]'
                  : 'text-[#52525B] hover:bg-[#F5F2EB] hover:text-[#18181B]'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Netlify &amp; Config</span>
            </button>
          </nav>
        </div>

        {/* Account Footer */}
        <div className="hidden lg:block p-5 border-t border-[#E4E0D8] space-y-3">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-[#18181B] truncate">{user.name}</p>
            <p className="text-xs text-[#52525B] truncate">{user.email}</p>
            <p className="text-[11px] text-[#0D5C63] font-medium pt-0.5">
              {user.provider === 'netlify-identity'
                ? 'Sessão: Netlify Identity'
                : 'Sessão: Login Independente'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2 px-3 text-xs font-medium rounded-lg border border-[#E4E0D8] text-[#52525B] hover:text-[#18181B] hover:bg-[#F5F2EB] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Encerrar sessão</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract for Workspace */}
        <header className="h-16 bg-white border-b border-[#E4E0D8] px-6 flex items-center justify-between gap-6 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm text-[#52525B] min-w-0">
            <span className="hidden sm:inline whitespace-nowrap">Estúdio</span>
            <span className="hidden sm:inline" aria-hidden="true">
              /
            </span>
            <span className="font-medium text-[#18181B] truncate">{breadcrumbLabel}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onViewPublicSite()}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-[#E4E0D8] text-[#18181B] hover:bg-[#F5F2EB] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ver Site Público</span>
            </button>
            <button
              type="button"
              onClick={startNewArticle}
              className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#0D5C63] text-white hover:bg-[#0A494F] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Novo Artigo</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
          {notice ? (
            <div
              role="status"
              className="px-4 py-3 rounded-lg border border-[#0D5C63]/30 bg-[#0D5C63]/5 text-sm text-[#0D5C63] flex items-center justify-between gap-4"
            >
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-xs font-medium underline cursor-pointer"
              >
                Fechar
              </button>
            </div>
          ) : null}

          {errorMsg ? (
            <div
              role="alert"
              className="px-4 py-3 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] text-sm text-[#991B1B]"
            >
              {errorMsg}
            </div>
          ) : null}

          {activeTab === 'posts' ? (
            <div className="space-y-6">
              {/* Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white border border-[#E4E0D8] rounded-lg p-4">
                  <span className="text-xs text-[#52525B]">Total de artigos</span>
                  <p className="font-serif text-2xl font-semibold text-[#18181B] tabular-nums mt-1">
                    {counts.total}
                  </p>
                </div>
                <div className="bg-white border border-[#E4E0D8] rounded-lg p-4">
                  <span className="text-xs text-[#52525B]">Publicados no site</span>
                  <p className="font-serif text-2xl font-semibold text-[#15803D] tabular-nums mt-1">
                    {counts.published}
                  </p>
                </div>
                <div className="bg-white border border-[#E4E0D8] rounded-lg p-4">
                  <span className="text-xs text-[#52525B]">Rascunhos</span>
                  <p className="font-serif text-2xl font-semibold text-[#B45309] tabular-nums mt-1">
                    {counts.draft}
                  </p>
                </div>
              </div>

              {/* Filter Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div
                  role="tablist"
                  aria-label="Filtrar por status"
                  className="flex items-center gap-1 p-1 bg-[#EFECE5] rounded-lg border border-[#E4E0D8]"
                >
                  {(
                    [
                      ['all', 'Todos'],
                      ['published', 'Publicados'],
                      ['draft', 'Rascunhos'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === value}
                      onClick={() => setStatusFilter(value)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        statusFilter === value
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search
                    className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="admin-search" className="sr-only">
                    Buscar artigos no painel
                  </label>
                  <input
                    id="admin-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrar artigos..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>
              </div>

              {/* Posts Table */}
              {filteredPosts.length === 0 ? (
                <div className="bg-white border border-[#E4E0D8] rounded-lg p-12 text-center space-y-3">
                  <p className="font-serif text-lg text-[#18181B]">Nenhum artigo encontrado</p>
                  <p className="text-sm text-[#52525B]">
                    Crie seu primeiro artigo em Markdown ou ajuste os filtros acima.
                  </p>
                  <button
                    type="button"
                    onClick={startNewArticle}
                    className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0D5C63] text-white hover:bg-[#0A494F] cursor-pointer"
                  >
                    Criar primeiro artigo
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-[#E4E0D8] rounded-lg overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E4E0D8] text-xs font-medium text-[#52525B] bg-[#FAF9F6]">
                        <th className="py-3 px-4">Título</th>
                        <th className="py-3 px-4">Categoria</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Palavras</th>
                        <th className="py-3 px-4 text-right">Atualização</th>
                        <th className="py-3 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E0D8] text-sm">
                      {filteredPosts.map((post) => {
                        const stats = estimateReadTime(post.content);
                        const isConfirming = confirmDeleteId === post.id;
                        return (
                          <tr key={post.id} className="hover:bg-[#FAF9F6] transition-colors">
                            <td className="py-3.5 px-4 max-w-[360px]">
                              <button
                                type="button"
                                onClick={() => openPostInEditor(post)}
                                className="font-medium text-[#18181B] hover:text-[#0D5C63] text-left block truncate w-full cursor-pointer"
                              >
                                {post.title}
                              </button>
                              <span className="font-mono text-xs text-[#71717A] block truncate">
                                /{post.slug}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#52525B] whitespace-nowrap">
                              {post.category}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {post.status === 'published' ? (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Publicado
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309]">
                                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                  Rascunho
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs text-[#52525B] tabular-nums whitespace-nowrap">
                              {stats.words}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs text-[#52525B] tabular-nums whitespace-nowrap">
                              {formatPtDate(post.updatedAt)}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              {isConfirming ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDelete(post.id)}
                                    className="text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
                                  >
                                    Confirmar exclusão
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-xs text-[#52525B] hover:underline cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-3 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => openPostInEditor(post)}
                                    className="font-medium text-[#0D5C63] hover:underline cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleQuickStatus(post)}
                                    className="text-[#52525B] hover:text-[#18181B] hover:underline cursor-pointer"
                                  >
                                    {post.status === 'published' ? 'Despublicar' : 'Publicar'}
                                  </button>
                                  {post.status === 'published' ? (
                                    <button
                                      type="button"
                                      onClick={() => onViewPublicSite(post.slug)}
                                      className="text-[#52525B] hover:text-[#18181B] hover:underline cursor-pointer"
                                    >
                                      Ler
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(post.id)}
                                    aria-label={`Excluir "${post.title}"`}
                                    className="text-[#71717A] hover:text-[#DC2626] transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}

          {activeTab === 'editor' ? (
            <form onSubmit={(e) => handleSaveEditor(e)} className="space-y-6">
              <div className="bg-white border border-[#E4E0D8] rounded-lg p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label
                      htmlFor="editor-title"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Título do artigo
                    </label>
                    <input
                      id="editor-title"
                      type="text"
                      required
                      value={title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTitle(val);
                        if (!slugManual) {
                          setSlug(slugify(val));
                        }
                      }}
                      placeholder="Ex.: Guia de publicação estática no Netlify"
                      className="w-full px-3.5 py-2.5 text-base font-serif bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="editor-slug"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Slug da URL
                    </label>
                    <input
                      id="editor-slug"
                      type="text"
                      required
                      value={slug}
                      onChange={(e) => {
                        setSlugManual(true);
                        setSlug(slugify(e.target.value));
                      }}
                      placeholder="guia-publicacao-estatica"
                      className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="editor-category"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Categoria
                    </label>
                    <select
                      id="editor-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    >
                      {settings.categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="editor-author"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Autoria
                    </label>
                    <input
                      id="editor-author"
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="editor-status"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Status de publicação
                    </label>
                    <select
                      id="editor-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    >
                      <option value="draft">Rascunho (privado)</option>
                      <option value="published">Publicado (visível no site)</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label
                      htmlFor="editor-excerpt"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Resumo editorial (mín. 10 caracteres)
                    </label>
                    <textarea
                      id="editor-excerpt"
                      rows={2}
                      required
                      value={excerpt}
                      onChange={(e) => setExcerpt(e.target.value)}
                      placeholder="Breve descrição exibida nos cards e cabeçalho do artigo."
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="editor-cover"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Imagem de capa (URL ou biblioteca)
                    </label>
                    <input
                      id="editor-cover"
                      type="text"
                      value={coverImage}
                      onChange={(e) => setCoverImage(e.target.value)}
                      placeholder="/src/assets/images/..."
                      className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    />
                    {media.length > 0 ? (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {media.slice(0, 4).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setCoverImage(m.url)}
                            className="text-xs px-2.5 py-1 rounded border border-[#E4E0D8] bg-[#FAF9F6] hover:bg-[#EFECE5] text-[#52525B] cursor-pointer"
                          >
                            Usar: {m.title}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="editor-caption"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Legenda da imagem (opcional)
                    </label>
                    <input
                      id="editor-caption"
                      type="text"
                      value={coverCaption}
                      onChange={(e) => setCoverCaption(e.target.value)}
                      placeholder="Fig. 1 — Legenda descritiva"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    />
                    <label className="inline-flex items-center gap-2 mt-3 text-xs text-[#18181B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={featured}
                        onChange={(e) => setFeatured(e.target.checked)}
                        className="rounded border-[#E4E0D8] text-[#0D5C63]"
                      />
                      <span>Destacar este artigo na capa principal</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Markdown Editor + Preview */}
              <div className="bg-white border border-[#E4E0D8] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#E4E0D8] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => insertMarkdownSnippet('## Subtítulo')}
                      className="px-2.5 py-1 text-xs font-mono border border-[#E4E0D8] rounded bg-white hover:bg-[#F2EFE9] cursor-pointer"
                    >
                      H2
                    </button>
                    <button
                      type="button"
                      onClick={() => insertMarkdownSnippet('**texto em negrito**')}
                      className="px-2.5 py-1 text-xs font-medium border border-[#E4E0D8] rounded bg-white hover:bg-[#F2EFE9] cursor-pointer"
                    >
                      Negrito
                    </button>
                    <button
                      type="button"
                      onClick={() => insertMarkdownSnippet('> Citação editorial')}
                      className="px-2.5 py-1 text-xs border border-[#E4E0D8] rounded bg-white hover:bg-[#F2EFE9] cursor-pointer"
                    >
                      Citação
                    </button>
                    <button
                      type="button"
                      onClick={() => insertMarkdownSnippet('- Item da lista')}
                      className="px-2.5 py-1 text-xs border border-[#E4E0D8] rounded bg-white hover:bg-[#F2EFE9] cursor-pointer"
                    >
                      Lista
                    </button>
                    <button
                      type="button"
                      onClick={() => insertMarkdownSnippet('[Texto do link](https://docs.netlify.com)')}
                      className="px-2.5 py-1 text-xs border border-[#E4E0D8] rounded bg-white hover:bg-[#F2EFE9] cursor-pointer"
                    >
                      Link
                    </button>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[#52525B] tabular-nums">
                    <span>
                      {editorStats.words} palavras · {editorStats.minutes} min
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditorPreview((v) => !v)}
                      className="font-medium text-[#0D5C63] hover:underline cursor-pointer"
                    >
                      {editorPreview ? 'Ocultar prévia' : 'Mostrar prévia'}
                    </button>
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 ${
                    editorPreview ? 'lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E4E0D8]' : ''
                  }`}
                >
                  <div className="p-4">
                    <label htmlFor="editor-markdown" className="sr-only">
                      Conteúdo em Markdown
                    </label>
                    <textarea
                      id="editor-markdown"
                      rows={16}
                      required
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Escreva seu artigo em Markdown..."
                      className="w-full h-full min-h-[340px] font-mono text-sm leading-relaxed text-[#18181B] focus:outline-none resize-y"
                    />
                  </div>
                  {editorPreview ? (
                    <div className="p-6 bg-[#FBF9F5] overflow-y-auto max-h-[500px]">
                      <MarkdownRenderer content={content} compact />
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {editingId ? (
                    <button
                      type="button"
                      onClick={() => {
                        const md = exportPostToMarkdown({
                          id: editingId,
                          title,
                          slug: slug || slugify(title),
                          excerpt,
                          content,
                          category,
                          status,
                          author,
                          coverImage,
                          coverCaption,
                          featured,
                          publishedAt: new Date().toISOString(),
                          updatedAt: new Date().toISOString(),
                        });
                        downloadFile(`${slug || 'artigo'}.md`, md, 'text/markdown');
                      }}
                      className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-[#E4E0D8] bg-white hover:bg-[#F5F2EB] inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>Baixar .md</span>
                    </button>
                  ) : null}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingPost}
                    className="px-4 py-2 text-sm font-medium rounded-lg border border-[#E4E0D8] bg-white hover:bg-[#F5F2EB] cursor-pointer"
                  >
                    {savingPost ? 'Salvando...' : 'Salvar'}
                  </button>
                  <button
                    type="button"
                    disabled={savingPost}
                    onClick={(e) => handleSaveEditor(e, 'published')}
                    className="px-5 py-2 text-sm font-medium rounded-lg bg-[#0D5C63] text-white hover:bg-[#0A494F] cursor-pointer"
                  >
                    Publicar Artigo
                  </button>
                </div>
              </div>
            </form>
          ) : null}

          {activeTab === 'media' ? (
            <div className="space-y-6">
              <form
                onSubmit={handleAddMedia}
                className="bg-white border border-[#E4E0D8] rounded-lg p-6 space-y-4"
              >
                <h2 className="font-serif text-xl font-semibold text-[#18181B]">
                  Adicionar imagem à biblioteca
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="media-title"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Título
                    </label>
                    <input
                      id="media-title"
                      type="text"
                      required
                      value={mediaTitle}
                      onChange={(e) => setMediaTitle(e.target.value)}
                      placeholder="Ex.: Capa Arquitetura"
                      className="w-full px-3 py-2 text-sm border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="media-url"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      URL da imagem (https:// ou /)
                    </label>
                    <input
                      id="media-url"
                      type="text"
                      required
                      value={mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                      placeholder="https://... ou /src/assets/..."
                      className="w-full px-3 py-2 text-sm font-mono border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="media-alt"
                      className="block text-xs font-medium text-[#18181B] mb-1.5"
                    >
                      Texto alternativo (alt)
                    </label>
                    <input
                      id="media-alt"
                      type="text"
                      value={mediaAlt}
                      onChange={(e) => setMediaAlt(e.target.value)}
                      placeholder="Descrição acessível da imagem"
                      className="w-full px-3 py-2 text-sm border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingMedia}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0D5C63] text-white hover:bg-[#0A494F] cursor-pointer"
                >
                  {savingMedia ? 'Salvando...' : 'Registrar Mídia'}
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {media.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white border border-[#E4E0D8] rounded-lg overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <EditorialImage
                        src={item.url}
                        alt={item.alt}
                        title={item.title}
                        aspectClassName="aspect-[4/3]"
                      />
                      <div className="p-4 space-y-1">
                        <p className="font-medium text-sm text-[#18181B]">{item.title}</p>
                        <p className="text-xs text-[#52525B] line-clamp-2">{item.alt}</p>
                        <p className="font-mono text-[11px] text-[#71717A] truncate pt-1">
                          {item.url}
                        </p>
                      </div>
                    </div>
                    <div className="px-4 py-3 border-t border-[#E4E0D8] flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => handleCopyText(item.url, 'Caminho da imagem')}
                        className="inline-flex items-center gap-1.5 font-medium text-[#0D5C63] hover:underline cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copiar URL</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMedia(item.id)}
                        aria-label={`Remover ${item.title}`}
                        className="text-[#71717A] hover:text-[#DC2626] cursor-pointer"
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {activeTab === 'settings' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSaveSettingsForm}
                className="lg:col-span-7 bg-white border border-[#E4E0D8] rounded-lg p-6 space-y-4"
              >
                <h2 className="font-serif text-xl font-semibold text-[#18181B]">
                  Configurações do Portal e Netlify Identity
                </h2>

                <div>
                  <label
                    htmlFor="set-title"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    Nome da publicação
                  </label>
                  <input
                    id="set-title"
                    type="text"
                    required
                    value={siteTitle}
                    onChange={(e) => setSiteTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-desc"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    Descrição editorial
                  </label>
                  <textarea
                    id="set-desc"
                    rows={2}
                    value={siteDescription}
                    onChange={(e) => setSiteDescription(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-netlify"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    URL padrão do site no Netlify (para Netlify Identity externo)
                  </label>
                  <input
                    id="set-netlify"
                    type="url"
                    value={netlifySiteUrl}
                    onChange={(e) => setNetlifySiteUrl(e.target.value)}
                    placeholder="https://meu-site.netlify.app"
                    className="w-full px-3.5 py-2 text-sm font-mono border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-cats"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    Categorias (separadas por vírgula)
                  </label>
                  <input
                    id="set-cats"
                    type="text"
                    value={categoriesText}
                    onChange={(e) => setCategoriesText(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-footer"
                    className="block text-xs font-medium text-[#18181B] mb-1.5"
                  >
                    Texto do rodapé
                  </label>
                  <input
                    id="set-footer"
                    type="text"
                    value={footerNote}
                    onChange={(e) => setFooterNote(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-[#E4E0D8] rounded-lg focus:outline-none focus:border-[#0D5C63]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0D5C63] text-white hover:bg-[#0A494F] cursor-pointer"
                >
                  {savingSettings ? 'Salvando...' : 'Salvar Configurações'}
                </button>
              </form>

              <div className="lg:col-span-5 space-y-6">
                <div className="bg-white border border-[#E4E0D8] rounded-lg p-6 space-y-4">
                  <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                    Sessão autenticada
                  </h3>
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between gap-4 py-1.5 border-b border-[#E4E0D8]">
                      <dt className="text-[#52525B]">Provedor ativo</dt>
                      <dd className="font-medium text-[#0D5C63]">
                        {user.provider === 'netlify-identity'
                          ? 'Netlify Identity'
                          : 'Login Independente'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 py-1.5 border-b border-[#E4E0D8]">
                      <dt className="text-[#52525B]">E-mail</dt>
                      <dd className="font-mono text-[#18181B]">{user.email}</dd>
                    </div>
                    <div className="flex justify-between gap-4 py-1.5">
                      <dt className="text-[#52525B]">Papel</dt>
                      <dd className="font-medium text-[#18181B]">{user.role}</dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="w-full py-2 px-4 text-xs font-medium rounded-lg border border-[#E4E0D8] hover:bg-[#F5F2EB] cursor-pointer"
                  >
                    Sair da conta
                  </button>
                </div>

                <div className="bg-white border border-[#E4E0D8] rounded-lg p-6 space-y-4">
                  <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                    Pacote de Deploy Netlify
                  </h3>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    Os arquivos <code className="font-mono">netlify.toml</code>,{' '}
                    <code className="font-mono">public/_redirects</code> e as funções em{' '}
                    <code className="font-mono">netlify/functions/</code> já estão incluídos no
                    repositório.
                  </p>
                  <pre className="p-3 rounded-lg bg-[#18181B] text-[#F4F4F5] font-mono text-[11px] overflow-x-auto">
                    <code>{NETLIFY_TOML_SNIPPET}</code>
                  </pre>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleCopyText(NETLIFY_TOML_SNIPPET, 'netlify.toml')}
                      className="py-2 px-3 text-xs font-medium rounded-lg border border-[#E4E0D8] hover:bg-[#F5F2EB] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar toml</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportBundle}
                      className="py-2 px-3 text-xs font-medium rounded-lg bg-[#18181B] text-white hover:bg-[#27272A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Exportar JSON</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
