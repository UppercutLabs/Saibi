import { lazy, Suspense, useEffect } from 'react';
import { useAuth } from './auth/AuthContext';
import { entryIntentFromUrl, navigate, saveEntryIntent, useLocation } from './auth/navigation';
import { AuthGate } from './components/auth/AuthGate';
import { LandingPage } from './components/marketing/LandingPage';

// Public visitors do not download the community shell, fixtures or editor code.
const AuthenticatedApp = lazy(() => import('./AuthenticatedApp'));

export function App() {
  const location = useLocation();
  const { session, loading } = useAuth();
  const path = location.split('?')[0];
  const publicPage = path === '/';

  useEffect(() => {
    if (!session || publicPage || path === '/app') return;
    const intent = entryIntentFromUrl(location);
    if (intent) saveEntryIntent(intent);
    navigate('/app', true);
  }, [session, path, location, publicPage]);

  useEffect(() => {
    document.title = publicPage
      ? 'Saibi | Build your product. Bring your people.'
      : session
        ? 'Saibi'
        : 'Welcome to Saibi';
    // The workspace controls its own scrolling. Public pages use the document.
    document.body.classList.toggle('public-page', publicPage || !session);
    return () => document.body.classList.remove('public-page');
  }, [publicPage, session]);

  if (publicPage) return <LandingPage />;
  if (loading) return <AuthGate statusMessage="Getting things ready…" />;
  if (!session) return <AuthGate />;
  return (
    <Suspense fallback={<AuthGate statusMessage="Opening your workspace…" />}>
      <AuthenticatedApp key={session.user.id} />
    </Suspense>
  );
}
