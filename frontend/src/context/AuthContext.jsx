import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/authApi.js';
import { onboardingApi } from '../api/onboardingApi.js';

const AuthContext = createContext(null);

export function AuthProvider({ children, initialUser = undefined }) {
  const [user, setUser] = useState(initialUser ?? null);
  const [justRegistered, setJustRegistered] = useState(false);
  const [status, setStatus] = useState(
    initialUser === undefined ? 'loading' : initialUser ? 'authenticated' : 'unauthenticated'
  );

  const refreshUser = useCallback(async () => {
    setStatus('loading');
    try {
      const data = await authApi.getCurrentUser();
      setUser(data.user);
      setStatus('authenticated');
      return data.user;
    } catch {
      setUser(null);
      setStatus('unauthenticated');
      return null;
    }
  }, []);

  useEffect(() => {
    if (initialUser !== undefined) return;
    let cancelled = false;

    async function hydrate() {
      try {
        const data = await authApi.getCurrentUser();
        if (!cancelled) {
          setUser(data.user);
          setStatus('authenticated');
        }
      } catch {
        if (!cancelled) {
          setUser(null);
          setStatus('unauthenticated');
        }
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [initialUser]);

  const register = useCallback(async ({ fullName, email, password, confirmPassword }) => {
    const data = await authApi.register({ fullName, email, password, confirmPassword });
    setJustRegistered(true);
    setUser(data.user);
    setStatus('authenticated');
    return data.user;
  }, []);

  const clearJustRegistered = useCallback(() => {
    setJustRegistered(false);
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const data = await authApi.login({ email, password });
    setJustRegistered(false);
    setUser(data.user);
    setStatus('authenticated');
    return data.user;
  }, []);

  const completeOnboarding = useCallback(async ({ goal, routine }) => {
    const data = await onboardingApi.complete({ goal, routine });
    if (data?.user) {
      setUser(data.user);
      setStatus('authenticated');
    }
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setJustRegistered(false);
      setUser(null);
      setStatus('unauthenticated');
    }
  }, []);

  const clearSession = useCallback(() => {
    setJustRegistered(false);
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  const updateUser = useCallback((partial) => {
    setUser((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      justRegistered,
      isAuthenticated: status === 'authenticated' && Boolean(user),
      isLoading: status === 'loading',
      register,
      clearJustRegistered,
      login,
      completeOnboarding,
      logout,
      clearSession,
      updateUser,
      refreshUser
    }),
    [
      user,
      status,
      justRegistered,
      register,
      clearJustRegistered,
      login,
      completeOnboarding,
      logout,
      clearSession,
      updateUser,
      refreshUser
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
