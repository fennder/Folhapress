export type PostStatus = 'published' | 'draft';

export type AuthProviderType = 'independent' | 'netlify-identity';

export interface Post {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  status: PostStatus;
  author: string;
  coverImage: string;
  coverCaption?: string;
  featured?: boolean;
  publishedAt: string;
  updatedAt: string;
}

export interface PostInput {
  title: string;
  slug?: string;
  excerpt: string;
  content: string;
  category: string;
  status: PostStatus;
  author: string;
  coverImage: string;
  coverCaption?: string;
  featured?: boolean;
}

export interface MediaItem {
  id: string;
  title: string;
  url: string;
  alt: string;
  dimensions: string;
  createdAt: string;
}

export interface SiteSettings {
  siteTitle: string;
  siteDescription: string;
  footerNote: string;
  netlifySiteUrl: string;
  categories: string[];
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'editor';
  provider: AuthProviderType;
}

export interface AuthStatus {
  needsInitialSetup: boolean;
  passcodeConfigured: boolean;
  adminEmail: string | null;
  netlifySiteUrlConfigured: string | null;
  serverMode: 'express' | 'static-netlify';
}
