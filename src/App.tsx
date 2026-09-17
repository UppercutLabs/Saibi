import { lazy, Suspense, useEffect } from 'react';
import { useAuth } from './auth/AuthContext';
import {
  entryIntentFromUrl,
  navigate,
  readOAuthAuthorization,
  saveEntryIntent,
  saveOAuthAuthorization,
  useLocation,
} from './auth/navigation';
import { AuthGate } from './components/auth/AuthGate';
import { LandingPage } from './components/marketing/LandingPage';
import { DocsPage } from './components/marketing/DocsPage';
import { PrivacyPage } from './components/marketing/PrivacyPage';
import { OAuthConsent } from './components/auth/OAuthConsent';

// Public visitors do not download the community shell, fixtures or editor code.
const CommunityConcept = lazy(() => import('./components/concept/CommunityConcept'));
const AuthenticatedApp = lazy(() => import('./AuthenticatedApp'));

export function App() {
  const location = useLocation();
  const { session, loading } = useAuth();
  const path = location.split('?')[0];
  const publicPage = path === '/';
  const conceptPage = path === '/concept';
  const docsPage = path === '/docs';
  const privacyPage = path === '/privacy';
  const oauthConsentPage = path === '/oauth/consent';

  useEffect(() => {
    if (
      !session ||
      publicPage ||
      conceptPage ||
      docsPage ||
      privacyPage ||
      oauthConsentPage ||
      path === '/app'
    ) return;
    const pendingAuthorization = readOAuthAuthorization();
    if (pendingAuthorization) {
      saveOAuthAuthorization(null);
      navigate(`/oauth/consent?authorization_id=${encodeURIComponent(pendingAuthorization)}`, true);
      return;
    }
    const intent = entryIntentFromUrl(location);
    if (intent) saveEntryIntent(intent);
    navigate('/app', true);
  }, [session, path, location, publicPage, conceptPage, docsPage, privacyPage, oauthConsentPage]);

  useEffect(() => {
    document.title = privacyPage
      ? 'Waitlist privacy · Saibi'
      : oauthConsentPage
      ? 'Authorize agent · Saibi'
      : docsPage
      ? 'Docs · Saibi'
      : conceptPage
        ? 'Orbit community · Saibi concept'
        : publicPage
          ? 'Saibi | Your team and product community, connected.'
          : session
            ? 'Saibi'
            : 'Welcome to Saibi';
    // The workspace controls its own scrolling. Public pages use the document.
    document.body.classList.toggle(
      'public-page',
      publicPage || conceptPage || docsPage || privacyPage || oauthConsentPage || !session,
    );
    return () => document.body.classList.remove('public-page');
  }, [publicPage, conceptPage, docsPage, privacyPage, oauthConsentPage, session]);

  if (conceptPage)
    return (
      <Suspense fallback={<div style={{ padding: 40 }}>Opening the community concept…</div>}>
        <CommunityConcept />
      </Suspense>
    );
  if (docsPage) return <DocsPage />;
  if (privacyPage) return <PrivacyPage />;
  if (oauthConsentPage) return <OAuthConsent />;
  if (publicPage) return <LandingPage />;
  if (loading) return <AuthGate statusMessage="Getting things ready…" />;
  if (!session) return <AuthGate />;
  return (
    <Suspense fallback={<AuthGate statusMessage="Opening your workspace…" />}>
      <AuthenticatedApp key={session.user.id} />
    </Suspense>
  );
}
