import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

// Track how many useSupabaseAuth instances are mounted.
// Supabase auto-refresh and the visibility-change listener are global —
// reference counting ensures they are started once (first hook) and stopped
// once (last hook unmounts).
let activeAuthHooksCount = 0;

// Guards against starting duplicate listeners (e.g. after HMR which resets
// the module but leaves the DOM listener attached).
let isListenerAttached = false;

const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    void supabase.auth
      .getSession()
      .catch(() => {
        // Ignore getSession errors; startAutoRefresh will still resume below.
      })
      .finally(() => {
        if (activeAuthHooksCount > 0) {
          supabase.auth.startAutoRefresh();
        }
      });
  } else {
    supabase.auth.stopAutoRefresh();
  }
};

export function useSupabaseAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Tracks whether this specific hook instance has already run its mount
  // setup. Prevents double-attaching after incomplete cleanup (e.g. StrictMode).
  const hasMounted = useRef(false);

  useEffect(() => {
    if (hasMounted.current) return;
    hasMounted.current = true;

    let initialCheckDone = false;

    // Step 1: Restore session from localStorage first.
    // This ensures isLoading is not false prematurely before the session is restored.
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setIsLoading(false);
      initialCheckDone = true;
    });

    // Step 2: Listen for subsequent session changes (login, logout, token refresh).
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        // Skip the first event if initial check hasn't finished yet —
        // getSession() already set the initial state.
        if (!initialCheckDone) return;
        setSession(session);
        setUser(session?.user ?? null);
      }
    );

    // Step 3: Start auto-refresh and visibility listener on first mount.
    // Stop them when the last hook instance unmounts.
    if (activeAuthHooksCount === 0) {
      // Safety guard: if count is 0 but a listener is already attached (HMR scenario),
      // clean up the stale state before re-attaching.
      if (isListenerAttached) {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        supabase.auth.stopAutoRefresh();
        isListenerAttached = false;
      }

      document.addEventListener('visibilitychange', handleVisibilityChange);
      supabase.auth.startAutoRefresh();
      isListenerAttached = true;
    }

    activeAuthHooksCount++;

    return () => {
      // Prevent duplicate cleanup in StrictMode (component mounts twice).
      if (!hasMounted.current) return;
      hasMounted.current = false;

      authListener.subscription.unsubscribe();

      activeAuthHooksCount = Math.max(0, activeAuthHooksCount - 1);

      if (activeAuthHooksCount <= 0) {
        activeAuthHooksCount = 0;
        if (isListenerAttached) {
          document.removeEventListener('visibilitychange', handleVisibilityChange);
          supabase.auth.stopAutoRefresh();
          isListenerAttached = false;
        }
      }
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string, captchaToken?: string) => {
    setIsLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken }
    });
    setIsLoading(false);
    return { error };
  }, []);

  const signUp = useCallback(async (email: string, password: string, userData?: { display_name: string; phone_number: string }, captchaToken?: string) => {
    setIsLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/confirm`,
        captchaToken,
        data: {
          display_name: userData?.display_name || '',
          phone_number: userData?.phone_number || '',
          phone: userData?.phone_number || '' // Supabase also uses 'phone' field
        }
      }
    });

    // If signup is successful and we have user data, also insert into profiles table
    if (!error && data.user && userData) {
      try {
        const { error: profileError } = await supabase
          .from('profiles')
          .insert({
            id: data.user.id,
            display_name: userData.display_name,
            phone_number: userData.phone_number
          });

        if (profileError) {
          if (import.meta.env.DEV) {
            console.log("[ERROR]",'[useSupabaseAuth] Error creating profile:', profileError);
          }
        }
      } catch (profileError) {
        if (import.meta.env.DEV) {
          console.log("[ERROR]",'[useSupabaseAuth] Error inserting profile:', profileError);
        }
      }
    }

    setIsLoading(false);
    return { error };
  }, []);

  const signOut = useCallback(async () => {
    setIsLoading(true);
    const { error } = await supabase.auth.signOut();
    setIsLoading(false);
    return { error };
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    setIsLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/confirm`
    });
    setIsLoading(false);
    return { error };
  }, []);

  const sendMagicLink = useCallback(async (email: string, captchaToken?: string) => {
    setIsLoading(true);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/app`,
        captchaToken
      }
    });
    setIsLoading(false);
    return { error };
  }, []);

  return {
    user,
    session,
    isLoading,
    signIn,
    signUp,
    signOut,
    resetPassword,
    sendMagicLink,
  };
}
