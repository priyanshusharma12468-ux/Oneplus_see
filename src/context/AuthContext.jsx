import { useCallback, useEffect, useMemo, useState } from 'react';
import { setAuthTokenGetter } from '../services/apiClient.js';
import { authService } from '../services/authService.js';
import { isSupabaseClientConfigured, supabase } from '../services/supabaseClient.js';
import { AuthContext } from './authContextValue.js';

const GUEST_PREVIEW_KEY = 'osee_guest_preview';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(supabase));
  const [guestPreview, setGuestPreview] = useState(() => {
    try {
      return !isSupabaseClientConfigured && sessionStorage.getItem(GUEST_PREVIEW_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const refreshProfile = useCallback(async (activeSession) => {
    if (!activeSession?.access_token) {
      setProfile(null);
      return;
    }
    try {
      const res = await authService.fetchProfile();
      setProfile(res.profile || null);
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    setAuthTokenGetter(async () => {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        return data?.session?.access_token || null;
      }
      return session?.access_token || null;
    });
  }, [session]);

  useEffect(() => {
    if (!supabase) return undefined;
    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const currentSession = data?.session || null;
      setSession(currentSession);
      setUser(currentSession?.user || null);
      if (currentSession) {
        await refreshProfile(currentSession);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user || null);
      if (nextSession) {
        refreshProfile(nextSession);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, [refreshProfile]);

  const signIn = useCallback(async ({ email, password }) => {
    const res = await authService.signIn({ email, password });
    if (!supabase && res?.session) {
      setSession(res.session);
      setUser(res.user);
      setProfile(res.profile || null);
    }
    return res;
  }, []);

  const signUp = useCallback(async ({ email, password, fullName }) => {
    const res = await authService.signUp({ email, password, fullName });
    if (!supabase && res?.session) {
      setSession(res.session);
      setUser(res.user);
    }
    return res;
  }, []);

  const signOut = useCallback(async () => {
    await authService.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setGuestPreview(false);
    try {
      sessionStorage.removeItem(GUEST_PREVIEW_KEY);
    } catch {
      // Ignore storage failure
    }
  }, []);

  const enableGuestPreview = useCallback(() => {
    if (isSupabaseClientConfigured) return;
    setGuestPreview(true);
    try {
      sessionStorage.setItem(GUEST_PREVIEW_KEY, 'true');
    } catch {
      // Ignore storage failure
    }
  }, []);

  const updatePreferences = useCallback(async (updates) => {
    const res = await authService.updateProfile(updates);
    if (res?.profile) {
      setProfile(res.profile);
    }
    return res;
  }, []);

  const value = useMemo(
    () => ({
      user,
      session,
      profile,
      loading,
      isAuthenticated: Boolean(user),
      isSupabaseConfigured: isSupabaseClientConfigured,
      guestPreview,
      signIn,
      signUp,
      signOut,
      enableGuestPreview,
      updatePreferences,
      refreshProfile: () => refreshProfile(session),
    }),
    [
      user,
      session,
      profile,
      loading,
      guestPreview,
      signIn,
      signUp,
      signOut,
      enableGuestPreview,
      updatePreferences,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
