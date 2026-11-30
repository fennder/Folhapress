import { useCallback, useEffect, useState } from 'react';
import { AdminStudio } from './components/AdminStudio';
import { AuthGate } from './components/AuthGate';
import { PublicSite } from './components/PublicSite';
import { DEFAULT_SETTINGS, INITIAL_MEDIA, INITIAL_POSTS } from './data/seedData';
import {
  createMediaItem,
  createPost,
  deleteMediaItem,
  deletePost,
  fetchAllPosts,
  fetchAuthStatus,
  fetchMedia,
  fetchPublicBootstrap,
  setSessionToken,
  updatePost,
  updateSettings,
  verifyNetlifySession,
} from './services/cmsApi';
import {
  detectNetlifyHost,
  initNetlifyIdentityWidget,
  logoutNetlifyIdentity,
  subscribeNetlifyIdentity,
} from './services/netlifyIdentity';
import type { AuthStatus, AuthUser, MediaItem, Post, PostInput, SiteSettings } from './types/cms';

type AppView = 'public' | 'auth' | 'admin';

export default function App() {
  const [view, setView] = useState<AppView>('public');
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>(INITIAL_POSTS);
  const [media, setMedia] = useState<MediaItem[]>(INITIAL_MEDIA);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bootLoading, setBootLoading] = useState(true);

  const refreshPublic = useCallback(async () => {
    try {
      const boot = await fetchPublicBootstrap();
      setPosts(boot.posts);
      setSettings(boot.settings);
    } catch {
      // Keep seed data if network fails
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);
    } catch {
      // Fallback handled by cmsApi
    }
  }, []);

  const loadAdminWorkspaceData = useCallback(async () => {
    try {
      const [allPosts, mediaList] = await Promise.all([fetchAllPosts(), fetchMedia()]);
      setPosts(allPosts);
      setMedia(mediaList);
    } catch {
      // Errors surfaced in UI on mutations
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.all([refreshPublic(), refreshAuthStatus()]);
      if (active) setBootLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refreshPublic, refreshAuthStatus]);

  useEffect(() => {
    if (detectNetlifyHost() || settings.netlifySiteUrl) {
      initNetlifyIdentityWidget(settings.netlifySiteUrl);
    }
    const unsubscribe = subscribeNetlifyIdentity(
      async (netlifyUser, jwtToken) => {
        try {
          const verified = await verifyNetlifySession({
            netlifyToken: jwtToken,
            netlifySiteUrl: settings.netlifySiteUrl || window.location.origin,
          });
          setUser(verified.user);
          await loadAdminWorkspaceData();
          setView('admin');
        } catch {
          // If external server verification is unavailable, fall back when on Netlify host
          if (detectNetlifyHost()) {
            setSessionToken(jwtToken);
            setUser(netlifyUser);
            await loadAdminWorkspaceData();
            setView('admin');
          }
        }
      },
      () => {
        setSessionToken(null);
        setUser(null);
        setView('public');
        refreshPublic();
      }
    );
    return unsubscribe;
  }, [settings.netlifySiteUrl, loadAdminWorkspaceData, refreshPublic]);

  const handleOpenAdmin = () => {
    if (user) {
      loadAdminWorkspaceData();
      setView('admin');
    } else {
      refreshAuthStatus();
      setView('auth');
    }
  };

  const handleAuthenticated = async (loggedUser: AuthUser) => {
    setUser(loggedUser);
    await loadAdminWorkspaceData();
    setView('admin');
  };

  const handleLogout = async () => {
    if (user?.provider === 'netlify-identity') {
      logoutNetlifyIdentity();
    }
    setSessionToken(null);
    setUser(null);
    setView('public');
    await refreshPublic();
  };

  const handleSavePost = async (input: PostInput, existingId?: string): Promise<Post> => {
    const saved = existingId ? await updatePost(existingId, input) : await createPost(input);
    const updatedList = await fetchAllPosts();
    setPosts(updatedList);
    return saved;
  };

  const handleDeletePost = async (id: string) => {
    await deletePost(id);
    const updatedList = await fetchAllPosts();
    setPosts(updatedList);
  };

  const handleCreateMedia = async (input: {
    title: string;
    url: string;
    alt: string;
    dimensions: string;
  }) => {
    await createMediaItem(input);
    const updatedMedia = await fetchMedia();
    setMedia(updatedMedia);
  };

  const handleDeleteMedia = async (id: string) => {
    await deleteMediaItem(id);
    const updatedMedia = await fetchMedia();
    setMedia(updatedMedia);
  };

  const handleSaveSettings = async (nextSettings: SiteSettings) => {
    const updated = await updateSettings(nextSettings);
    setSettings(updated);
  };

  if (bootLoading) {
    return (
      <div className="min-h-screen bg-[#FBF9F5] flex items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <div className="w-8 h-8 border-2 border-[#0D5C63] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-[#52525B]">Carregando FolhaPress CMS...</p>
        </div>
      </div>
    );
  }

  if (view === 'auth' && !user) {
    return (
      <AuthGate
        authStatus={authStatus}
        defaultNetlifyUrl={settings.netlifySiteUrl}
        onAuthenticated={handleAuthenticated}
        onBackToSite={() => setView('public')}
        onStatusUpdated={refreshAuthStatus}
      />
    );
  }

  if (view === 'admin' && user) {
    return (
      <AdminStudio
        user={user}
        posts={posts}
        media={media}
        settings={settings}
        onSavePost={handleSavePost}
        onDeletePost={handleDeletePost}
        onCreateMedia={handleCreateMedia}
        onDeleteMedia={handleDeleteMedia}
        onSaveSettings={handleSaveSettings}
        onViewPublicSite={(slug) => {
          refreshPublic();
          setSelectedSlug(slug || null);
          setView('public');
        }}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <PublicSite
      posts={posts}
      settings={settings}
      user={user}
      selectedSlug={selectedSlug}
      onSelectSlug={setSelectedSlug}
      onOpenAdmin={handleOpenAdmin}
    />
  );
}
