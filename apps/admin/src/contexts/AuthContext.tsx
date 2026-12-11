import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { AxiosResponse } from 'axios';
import { authApi, AuthUser } from '../api/auth';
import api from '../api/client';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string, remember?: boolean) => Promise<void>;
  logout: () => void;
  loginAs: (userId: string, portalWindow: Window) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getToken() {
  return localStorage.getItem('yt_token') || sessionStorage.getItem('yt_token');
}

function clearAuth() {
  localStorage.removeItem('yt_token');
  localStorage.removeItem('yt_refresh');
  sessionStorage.removeItem('yt_token');
  sessionStorage.removeItem('yt_refresh');
}

const ADMIN_ROLES = new Set(['super_admin', 'admin', 'ops', 'live_ops', 'agent', 'chat_support', 'viewer']);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) { setLoading(false); return; }
    authApi.me()
      .then((r: AxiosResponse<AuthUser>) => {
        if (!ADMIN_ROLES.has(r.data.role)) { clearAuth(); setLoading(false); return; }
        setUser(r.data);
      })
      .catch(() => clearAuth())
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string, remember = false) => {
    const r = await authApi.login(email, password);
    if (!ADMIN_ROLES.has(r.data.user.role)) {
      throw new Error('Invalid email or password');
    }
    const store = remember ? localStorage : sessionStorage;
    store.setItem('yt_token', r.data.accessToken);
    if (r.data.refreshToken) store.setItem('yt_refresh', r.data.refreshToken);
    setUser(r.data.user);
  };

  const logout = () => {
    clearAuth();
    setUser(null);
  };

  const loginAs = async (userId: string, portalWindow: Window) => {
    const r = await api.post<{ accessToken: string; user: AuthUser }>(`/auth/impersonate/${userId}`);
    const configuredPortalUrl = (import.meta.env.VITE_PORTAL_URL as string | undefined)?.trim();
    const portalOrigin = new URL(configuredPortalUrl || (window.location.hostname === 'localhost' ? 'http://localhost:5174' : 'https://portal.trackvee.com')).origin;

    await new Promise<void>((resolve, reject) => {
      let tokenSent = false;
      const cleanup = () => {
        window.clearTimeout(timeout);
        window.removeEventListener('message', onMessage);
      };
      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error('The Client Portal did not finish opening the support session.'));
      }, 20_000);
      const onMessage = (event: MessageEvent) => {
        if (event.origin !== portalOrigin || event.source !== portalWindow || !event.data || typeof event.data !== 'object') return;
        if (!tokenSent && event.data.type === 'trackvee:portal-ready') {
          tokenSent = true;
          portalWindow.postMessage({ type: 'trackvee:impersonation-token', accessToken: r.data.accessToken }, portalOrigin);
        } else if (tokenSent && event.data.type === 'trackvee:impersonation-ready') {
          cleanup();
          resolve();
        }
      };

      window.addEventListener('message', onMessage);
      portalWindow.location.replace(new URL('/login', portalOrigin).toString());
    });
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, loginAs }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
