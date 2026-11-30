declare module 'netlify-identity-widget' {
  export interface User {
    id: string;
    email: string;
    user_metadata?: {
      full_name?: string;
      [key: string]: unknown;
    };
    app_metadata?: {
      roles?: string[];
      [key: string]: unknown;
    };
    jwt(forceRefresh?: boolean): Promise<string>;
  }

  export interface InitOptions {
    container?: string;
    APIUrl?: string;
    namePlaceholder?: string;
    locale?: string;
  }

  const netlifyIdentity: {
    init(opts?: InitOptions): void;
    open(tabName?: 'login' | 'signup'): void;
    close(): void;
    currentUser(): User | null;
    logout(): Promise<void> | void;
    on(event: 'init' | 'login' | 'logout' | 'error' | 'open' | 'close', cb: (arg?: any) => void): void;
    off(event: 'init' | 'login' | 'logout' | 'error' | 'open' | 'close', cb?: (arg?: any) => void): void;
  };

  export default netlifyIdentity;
}
