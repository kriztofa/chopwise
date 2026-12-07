import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, onSessionChange, refreshSession, setAccessToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | authenticated | anonymous
  const queryClient = useQueryClient();

  useEffect(() => onSessionChange((u) => { setUser(u); setStatus(u ? 'authenticated' : 'anonymous'); }), []);

  // Restore the session from the refresh cookie on first load.
  useEffect(() => { refreshSession().catch(() => {}); }, []);

  const startSession = useCallback(({ user: u, accessToken }) => {
    setAccessToken(accessToken);
    setUser(u);
    setStatus('authenticated');
    return u;
  }, []);

  const value = useMemo(() => ({
    user,
    status,
    isAuthenticated: status === 'authenticated',
    login: async (body) => startSession((await api.post('/auth/login', body)).data.data),
    register: async (body) => startSession((await api.post('/auth/register', body)).data.data),
    registerVendor: async (body) => startSession((await api.post('/auth/register/vendor', body)).data.data),
    registerRider: async (body) => startSession((await api.post('/auth/register/rider', body)).data.data),
    logout: async () => {
      try { await api.post('/auth/logout'); } finally {
        setAccessToken(null);
        setUser(null);
        setStatus('anonymous');
        queryClient.clear();
      }
    },
    setUser,
  }), [user, status, startSession, queryClient]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Where each role lands after signing in. */
export const homeFor = (role) => ({ VENDOR: '/vendor', RIDER: '/rider', ADMIN: '/admin' })[role] ?? '/';
