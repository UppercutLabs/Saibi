import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';

import { forgetGitHubToken, hasGitHubToken, rememberGitHubToken } from '../adapters/github-token';
import { supabase } from '../lib/supabase';

/**
 * Signing in asks for the least GitHub can give: identity, and read access to
 * public repositories, which needs no scope at all. Linking a private
 * repository asks again with `repo`, so the wide scope is something a member
 * opts into at the moment it buys them something rather than a condition of
 * having an account.
 */
const BASE_SCOPES = 'read:user user:email';
export const PRIVATE_REPO_SCOPES = `${BASE_SCOPES} repo`;

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  pending: boolean;
  error: string | null;
  /** whether this tab still holds a GitHub token it can read repositories with */
  githubConnected: boolean;
  signInWithGitHub: (scopes?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [githubConnected, setGithubConnected] = useState(hasGitHubToken);

  useEffect(() => {
    let active = true;

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      // The provider token is only ever on the session Supabase built from the
      // OAuth callback, so it is copied out the moment it is seen.
      rememberGitHubToken(data.session?.provider_token);
      setGithubConnected(hasGitHubToken());
      setSession(data.session);
      setError(sessionError?.message ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      rememberGitHubToken(nextSession?.provider_token);
      if (event === 'SIGNED_OUT') forgetGitHubToken();
      setGithubConnected(hasGitHubToken());
      setSession(nextSession);
      setLoading(false);
      setPending(false);

      if (nextSession && window.location.pathname === '/auth') {
        window.history.replaceState({}, '', '/');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGitHub = useCallback(async (scopes: string = BASE_SCOPES) => {
    setPending(true);
    setError(null);

    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: {
        redirectTo: `${window.location.origin}/auth`,
        scopes,
      },
    });

    if (signInError) {
      setError(signInError.message);
      setPending(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setPending(true);
    setError(null);

    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    forgetGitHubToken();
    setGithubConnected(false);
    setPending(false);
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      pending,
      error,
      githubConnected,
      signInWithGitHub,
      signOut,
    }),
    [error, githubConnected, loading, pending, session, signInWithGitHub, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
