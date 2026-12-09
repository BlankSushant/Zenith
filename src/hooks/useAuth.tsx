import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest, getStoredToken, setStoredToken } from '@/src/lib/api';
import type { UserProfile } from '@/src/types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const loginDemo = useCallback(async () => {
    const data = await apiRequest<{ token: string; user: UserProfile }>(
      '/api/auth/demo',
      { method: 'POST' }
    );
    setStoredToken(data.token);
    setUser(data.user);
    queryClient.clear();
  }, [queryClient]);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }
      );
      setStoredToken(data.token);
      setUser(data.user);
      queryClient.clear();
    },
    [queryClient]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const data = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({ name, email, password }),
        }
      );
      setStoredToken(data.token);
      setUser(data.user);
      queryClient.clear();
    },
    [queryClient]
  );

  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener('zenith:unauthorized', handleUnauthorized);
    return () =>
      window.removeEventListener('zenith:unauthorized', handleUnauthorized);
  }, [logout]);

  useEffect(() => {
    let active = true;
    async function init() {
      const token = getStoredToken();
      const params = new URLSearchParams(window.location.search);
      const autostart = params.get('autostart') === '1';

      if (token) {
        try {
          const data = await apiRequest<{ user: UserProfile }>('/api/auth/me');
          if (active) setUser(data.user);
        } catch {
          setStoredToken(null);
          if (autostart) {
            try {
              await loginDemo();
            } catch {
              // ignore
            }
          }
        }
      } else if (autostart) {
        try {
          await loginDemo();
        } catch {
          // ignore
        }
      }
      if (active) setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [loginDemo]);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, loginDemo, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
