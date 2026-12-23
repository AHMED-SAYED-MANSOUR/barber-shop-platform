import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, refresh, setAccessToken, type Me } from './api';

type AuthState = {
  user: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { name: string; email: string; password: string; phone?: string }) => Promise<void>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    try {
      const res = await api.get<{ user: Me }>('/auth/me');
      setUser(res.user);
    } catch {
      setUser(null);
    }
  };

  useEffect(() => {
    (async () => {
      const ok = await refresh();
      if (ok) await reload();
      setLoading(false);
    })();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.post<{ accessToken: string }>('/auth/login', { email, password });
    setAccessToken(res.accessToken);
    await reload();
  };

  const register = async (input: { name: string; email: string; password: string; phone?: string }) => {
    const res = await api.post<{ accessToken: string }>('/auth/register', input);
    setAccessToken(res.accessToken);
    await reload();
  };

  const logout = async () => {
    await api.post('/auth/logout').catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  };

  const value = useMemo(() => ({ user, loading, login, register, logout, reload }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
