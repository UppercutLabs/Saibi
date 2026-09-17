import { useEffect, useState } from 'react';
import type { OAuthAuthorizationDetails } from '@supabase/supabase-js';
import { GithubLogoIcon, RobotIcon, ShieldCheckIcon } from '@phosphor-icons/react';

import { useAuth } from '../../auth/AuthContext';
import { saveOAuthAuthorization } from '../../auth/navigation';
import { supabase } from '../../lib/supabase';
import { Button } from '../ui/primitives';
import './oauth-consent.css';

export function OAuthConsent() {
  const { session, loading, pending, signInWithGitHub } = useAuth();
  const authorizationId = new URLSearchParams(window.location.search).get('authorization_id');
  const [details, setDetails] = useState<OAuthAuthorizationDetails | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session || !authorizationId) return;
    let cancelled = false;
    void supabase.auth.oauth.getAuthorizationDetails(authorizationId).then(({ data, error }) => {
      if (cancelled) return;
      if (error || !data) {
        setError(error?.message ?? 'This authorization request is no longer valid.');
        return;
      }
      if ('redirect_url' in data) {
        saveOAuthAuthorization(null);
        window.location.assign(data.redirect_url);
        return;
      }
      setDetails(data);
    });
    return () => {
      cancelled = true;
    };
  }, [authorizationId, session]);

  const signIn = async () => {
    if (!authorizationId) return;
    saveOAuthAuthorization(authorizationId);
    await signInWithGitHub();
  };

  const decide = async (decision: 'approve' | 'deny') => {
    if (!authorizationId) return;
    setBusy(true);
    setError(null);
    const result =
      decision === 'approve'
        ? await supabase.auth.oauth.approveAuthorization(authorizationId, {
            skipBrowserRedirect: true,
          })
        : await supabase.auth.oauth.denyAuthorization(authorizationId, {
            skipBrowserRedirect: true,
          });
    if (result.error || !result.data) {
      setError(result.error?.message ?? 'Could not complete authorization.');
      setBusy(false);
      return;
    }
    saveOAuthAuthorization(null);
    window.location.assign(result.data.redirect_url);
  };

  return (
    <main className="oauthconsent">
      <section className="oauthconsent__card" aria-labelledby="oauth-title">
        <a className="oauthconsent__brand" href="/" aria-label="Saibi home">
          <span>SAIBI</span>
        </a>
        <div className="oauthconsent__mark" aria-hidden="true">
          <RobotIcon size={24} />
        </div>
        <p className="oauthconsent__eyebrow">Agent connection</p>
        <h1 id="oauth-title">Connect an agent to Saibi</h1>

        {!authorizationId ? (
          <p className="oauthconsent__error">This authorization link is missing its request ID.</p>
        ) : loading ? (
          <p className="oauthconsent__status">Checking your Saibi session…</p>
        ) : !session ? (
          <>
            <p className="oauthconsent__lede">
              Sign in with the same GitHub account you use for Saibi. You will review the agent's
              access before anything is shared.
            </p>
            <Button
              variant="primary"
              icon={<GithubLogoIcon size={17} weight="fill" />}
              loading={pending}
              onClick={() => void signIn()}
            >
              Continue with GitHub
            </Button>
          </>
        ) : details ? (
          <>
            <p className="oauthconsent__lede">
              <strong>{details.client.name}</strong> wants to act as you in Saibi. The MCP endpoint
              still enforces your community roles, space permissions and row-level security.
            </p>
            <dl className="oauthconsent__facts">
              <div>
                <dt>Signed in as</dt>
                <dd>{details.user.email}</dd>
              </div>
              <div>
                <dt>Client</dt>
                <dd>{details.client.uri || details.redirect_uri}</dd>
              </div>
              <div>
                <dt>Identity scopes</dt>
                <dd>{details.scope || 'email'}</dd>
              </div>
            </dl>
            <div className="oauthconsent__notice">
              <ShieldCheckIcon size={18} />
              <p>
                Approving does not give the agent a database key. It receives a revocable,
                user-scoped token and can only use the tools Saibi exposes.
              </p>
            </div>
            {error && <p className="oauthconsent__error">{error}</p>}
            <div className="oauthconsent__actions">
              <Button disabled={busy} onClick={() => void decide('deny')}>Deny</Button>
              <Button variant="primary" loading={busy} onClick={() => void decide('approve')}>
                Approve connection
              </Button>
            </div>
          </>
        ) : error ? (
          <p className="oauthconsent__error">{error}</p>
        ) : (
          <p className="oauthconsent__status">Loading the client request…</p>
        )}
      </section>
    </main>
  );
}
