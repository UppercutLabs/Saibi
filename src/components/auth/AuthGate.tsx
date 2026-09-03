import { GithubLogoIcon, SpinnerGapIcon } from '@phosphor-icons/react';

import { useAuth } from '../../auth/AuthContext';
import './auth.css';

export function AuthGate({
  statusMessage,
  loadError,
}: {
  statusMessage?: string;
  loadError?: string | null;
} = {}) {
  const { loading, pending, error, signInWithGitHub, signOut } = useAuth();
  const busy = loading || Boolean(statusMessage) || Boolean(loadError);

  return (
    <main className="authgate">
      <div className="authgate__glow authgate__glow--crimson" aria-hidden="true" />
      <div className="authgate__glow authgate__glow--blue" aria-hidden="true" />

      <section className="authgate__card" aria-labelledby="authgate-title">
        <div className="authgate__brand" aria-label="Saibi">
          <img src="/saibi-icon-dark.png" alt="" />
          <span>Saibi</span>
        </div>

        {busy ? (
          <div className="authgate__loading" role="status">
            {!loadError && <SpinnerGapIcon size={24} className="authgate__spinner" />}
            <span>{loadError ? 'Could not load your community' : statusMessage ?? 'Restoring your session…'}</span>
            {loadError && (
              <>
                <p className="authgate__error" role="alert">
                  {loadError}
                </p>
                <button type="button" className="authgate__github" onClick={() => void signOut()}>
                  Sign out
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            <p className="authgate__eyebrow">Your communities, in one place</p>
            <h1 id="authgate-title">Welcome to Saibi</h1>
            <p className="authgate__lede">
              Sign in with GitHub to join communities, collaborate on projects, and carry your
              identity across Saibi.
            </p>

            <button
              type="button"
              className="authgate__github"
              onClick={() => void signInWithGitHub()}
              disabled={pending}
            >
              {pending ? (
                <SpinnerGapIcon size={20} className="authgate__spinner" />
              ) : (
                <GithubLogoIcon size={20} weight="fill" />
              )}
              {pending ? 'Opening GitHub…' : 'Continue with GitHub'}
            </button>

            {error && (
              <p className="authgate__error" role="alert">
                {error}
              </p>
            )}

            <p className="authgate__note">
              We use GitHub for your verified identity. Repository access is requested separately
              when you choose to connect a project.
            </p>
          </>
        )}
      </section>
    </main>
  );
}
