import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authApi, AuthUser } from '../api/auth';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isImpersonating: boolean;
  login: (email: string, password: string, remember?: boolean) => Promise<void>;
  logout: () => void;
  exitImpersonation: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getToken() {
  if (sessionStorage.getItem('yt_impersonating') === 'true') {
    return sessionStorage.getItem('yt_impersonation_token');
  }
  return localStorage.getItem('yt_token') || sessionStorage.getItem('yt_token');
}
function clearAuth() {
  if (sessionStorage.getItem('yt_impersonating') === 'true') {
    sessionStorage.removeItem('yt_impersonation_token');
    return;
  }
  localStorage.removeItem('yt_token');
  localStorage.removeItem('yt_refresh');
  sessionStorage.removeItem('yt_token');
  sessionStorage.removeItem('yt_refresh');
}

const PORTAL_ROLES = new Set(['client_owner', 'client_super_admin', 'client_admin', 'client_user']);

function getAdminOrigin() {
  const configured = (import.meta.env.VITE_ADMIN_URL as string | undefined)?.trim();
  return new URL(configured || (window.location.hostname === 'localhost' ? 'http://localhost:5173' : 'https://app.trackvee.com')).origin;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [isImpersonating, setIsImpersonating] = useState(() => sessionStorage.getItem('yt_impersonating') === 'true');

  useEffect(() => {
    const adminOrigin = getAdminOrigin();
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== adminOrigin || event.source !== window.opener || !event.data || typeof event.data !== 'object') return;
      if (event.data.type !== 'trackvee:impersonation-token' || typeof event.data.accessToken !== 'string' || event.data.accessToken.length > 16_384) return;
      sessionStorage.setItem('yt_impersonation_token', event.data.accessToken);
      sessionStorage.setItem('yt_impersonating', 'true');
      setIsImpersonating(true);
      window.opener?.postMessage({ type: 'trackvee:impersonation-ready' }, adminOrigin);
      window.location.replace('/dashboard');
    };
    window.addEventListener('message', onMessage);
    if (window.opener && !window.opener.closed) window.opener.postMessage({ type: 'trackvee:portal-ready' }, adminOrigin);

    const token = getToken();
    if (!token) { setLoading(false); return () => window.removeEventListener('message', onMessage); }
    authApi.me()
      .then(r => {
        if (!PORTAL_ROLES.has(r.data.role)) { clearAuth(); return; }
        setUser(r.data);
      })
      .catch(() => clearAuth())
      .finally(() => setLoading(false));
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const login = async (email: string, password: string, remember = false) => {
    const r = await authApi.login(email, password);
    if (!PORTAL_ROLES.has(r.data.user.role)) {
      throw new Error('Invalid email or password');
    }
    sessionStorage.removeItem('yt_impersonation_token');
    sessionStorage.removeItem('yt_impersonating');
    setIsImpersonating(false);
    const store = remember ? localStorage : sessionStorage;
    store.setItem('yt_token', r.data.accessToken);
    if (r.data.refreshToken) store.setItem('yt_refresh', r.data.refreshToken);
    setUser(r.data.user);
  };

  const logout = () => {
    if (sessionStorage.getItem('yt_impersonating') === 'true') {
      exitImpersonation();
      return;
    }
    clearAuth();
    setUser(null);
  };

  const exitImpersonation = () => {
    sessionStorage.removeItem('yt_impersonation_token');
    sessionStorage.removeItem('yt_impersonating');
    setIsImpersonating(false);
    setUser(null);
    if (window.opener && !window.opener.closed) window.close();
    window.setTimeout(() => {
      if (!window.closed) window.location.replace('/login');
    }, 50);
  };

  return (
    <AuthContext.Provider value={{ user, loading, isImpersonating, login, logout, exitImpersonation }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
