import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch, getToken, setToken } from '../api';
import { UserProfile } from '../types';

/**
 * Authentication and authorisation.
 *
 * Preserves the existing backend contract exactly: `/api/auth/status` tells the
 * client whether the instance still needs its first administrator,
 * `/api/auth/setup` creates that account, `/api/auth/login` returns a bearer
 * token which is kept in sessionStorage, and `/api/auth/logout` revokes it.
 * No preview credentials, no client-side role invention — `canWrite` and
 * `isAdmin` are read from the role the server returned.
 */

interface SetupPayload {
  username: string;
  full_name: string;
  email?: string | null;
  password: string;
}

interface AuthValue {
  user: UserProfile | null;
  loading: boolean;
  needsSetup: boolean;
  error: string | null;
  login: (username: string, password: string) => Promise<UserProfile>;
  createInitialAdmin: (payload: SetupPayload) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAdmin: boolean;
  canWrite: boolean;
  hasRole: (roles: string[]) => boolean;
}

const AuthContext = createContext<AuthValue | null>(null);

export const ADMIN_ROLE = 'Administrator';
export const OFFICER_ROLE = 'Cyber Patrolling Officer';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authLoading, setLoading] = useState(true);
  const [introDone, setIntroDone] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIntroDone(true);
    }, 2500);

    return () => window.clearTimeout(timer);
  }, []);

  const loading = authLoading || !introDone;
  const [error, setError] = useState<string | null>(null);

  /* Restore the session on load: the token lives in sessionStorage, so a
     refresh keeps the officer signed in but a new tab does not. */
  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      try {
        const status = await apiFetch<{ needs_initial_setup: boolean }>('/api/auth/status');
        if (cancelled) return;
        setNeedsSetup(Boolean(status.needs_initial_setup));

        if (!status.needs_initial_setup && getToken()) {
          const profile = await apiFetch<UserProfile>('/api/auth/me');
          if (!cancelled) setUser(profile);
        }
      } catch {
        // An invalid or expired token is not an error worth surfacing on load.
        if (!cancelled) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    setError(null);
    const response = await apiFetch<{ access_token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setToken(response.access_token);
    setUser(response.user);
    setNeedsSetup(false);
    return response.user;
  }, []);

  const createInitialAdmin = useCallback(async (payload: SetupPayload) => {
    await apiFetch('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        username: payload.username,
        full_name: payload.full_name,
        email: payload.email || null,
        password: payload.password,
      }),
    });
    setNeedsSetup(false);
    return login(payload.username, payload.password);
  }, [login]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // A revoked or already-expired token still signs the officer out locally.
    }
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getToken()) return;
    try {
      const profile = await apiFetch<UserProfile>('/api/auth/me');
      setUser(profile);
    } catch {
      setUser(null);
    }
  }, []);

  const isAdmin = user?.role === ADMIN_ROLE;
  const canWrite = isAdmin || user?.role === OFFICER_ROLE;

  const hasRole = useCallback(
    (roles: string[]) => (user ? roles.includes(user.role) : false),
    [user],
  );

  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      needsSetup,
      error,
      login,
      createInitialAdmin,
      logout,
      refreshUser,
      isAdmin,
      canWrite,
      hasRole,
    }),
    [user, loading, needsSetup, error, login, createInitialAdmin, logout, refreshUser, isAdmin, canWrite, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
