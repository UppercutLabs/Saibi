import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../auth/AuthContext';
import { AuthGate } from '../components/auth/AuthGate';
import {
  readEntryIntent,
  readOAuthAuthorization,
  saveOAuthAuthorization,
  takeReturnDestination,
  saveReturnDestination,
} from '../auth/navigation';

const mocks = vi.hoisted(() => ({
  previewInvite: vi.fn(),
  getSession: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
  unsubscribe: vi.fn(),
}));
vi.mock('../adapters/invites', () => ({ previewInvite: mocks.previewInvite }));
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      signInWithOAuth: mocks.signInWithOAuth,
      signOut: mocks.signOut,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: mocks.unsubscribe } } }),
    },
  },
}));
let host: HTMLDivElement;
let root: Root;
const mount = async () => {
  await act(async () =>
    root.render(
      <AuthProvider>
        <AuthGate />
      </AuthProvider>,
    ),
  );
};
const clickGithub = async () => {
  await act(async () =>
    [...host.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Continue with GitHub'))!
      .click(),
  );
};

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.resetAllMocks();
  sessionStorage.clear();
  window.history.replaceState({}, '', '/login');
  mocks.previewInvite.mockResolvedValue({ name: 'Builder Club', description: 'Build together', icon_url: null, member_count: 12 });
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.signInWithOAuth.mockResolvedValue({ error: null });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('GitHub login', () => {
  it('preserves an exact destination through sign-in and consumes it once',async()=>{
    window.history.replaceState({},'', '/app?server=server-1&space=space-1&kind=message&item=message-1');
    await mount();await clickGithub();
    expect(takeReturnDestination()).toBe('/app?server=server-1&space=space-1&kind=message&item=message-1');
    expect(takeReturnDestination()).toBeNull();
    saveReturnDestination('https://untrusted.invalid');
    expect(takeReturnDestination()).toBeNull();
  });
  it('preserves an MCP authorization request across GitHub sign-in', () => {
    saveOAuthAuthorization('authorization_123');
    expect(readOAuthAuthorization()).toBe('authorization_123');
    saveOAuthAuthorization(null);
    expect(readOAuthAuthorization()).toBeNull();
  });

  it('preserves invite intent and the existing callback/scopes', async () => {
    window.history.replaceState({}, '', '/invite/ABCD2345');
    await mount();
    await clickGithub();
    expect(readEntryIntent()).toEqual({ mode: 'join', code: 'ABCD2345' });
    expect(mocks.signInWithOAuth).toHaveBeenCalledExactlyOnceWith({
      provider: 'github',
      options: {
        redirectTo: `${window.location.origin}/auth`,
        scopes: 'read:user user:email',
      },
    });
    expect(host.textContent).toContain('Taking you to GitHub');
    expect(host.querySelector<HTMLButtonElement>('.welcome__github')?.disabled).toBe(true);
  });
  it('shows the invited server and explains access before launch', async () => {
    window.history.replaceState({}, '', '/invite/ABCD2345');
    await mount();
    expect(host.textContent).toContain('Builder Club');
    expect(host.textContent).toContain('12 members');
    expect(host.textContent).toContain('access before launch');
    expect(host.textContent).toContain('create your account');
  });
  it('blocks expired invitations before sending a visitor to GitHub', async () => {
    mocks.previewInvite.mockResolvedValue(null);
    window.history.replaceState({}, '', '/invite/ABCD2345');
    await mount();
    expect(host.textContent).toContain('This invite is unavailable');
    expect(host.querySelector<HTMLButtonElement>('.welcome__github')?.disabled).toBe(true);
    expect(mocks.signInWithOAuth).not.toHaveBeenCalled();
  });
  it('offers retry after an invite preview network failure', async () => {
    mocks.previewInvite.mockRejectedValueOnce(new Error('offline'));
    window.history.replaceState({}, '', '/invite/ABCD2345');
    await mount();
    expect(host.textContent).toContain('couldn’t check this invitation');
    await act(async () => [...host.querySelectorAll('button')].find((button) => button.textContent === 'Try again')!.click());
    expect(host.textContent).toContain('Builder Club');
    expect(host.querySelector<HTMLButtonElement>('.welcome__github')?.disabled).toBe(false);
  });
  it('recovers from thrown OAuth errors without leaving the button stuck', async () => {
    mocks.signInWithOAuth.mockRejectedValueOnce(new Error('network failure'));
    await mount();
    await clickGithub();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('couldn’t open GitHub');
    expect(host.querySelector<HTMLButtonElement>('.welcome__github')?.disabled).toBe(false);
  });
  it('handles a rejected session lookup with a usable sign-in screen', async () => {
    mocks.getSession.mockRejectedValueOnce(new Error('offline'));
    await mount();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Check your connection');
    expect(host.textContent).toContain('Continue with GitHub');
  });
  it('explains a cancelled callback without exposing provider query details', async () => {
    window.history.replaceState(
      {},
      '',
      '/auth?error=access_denied&error_description=private-provider-details',
    );
    await mount();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('cancelled');
    expect(host.textContent).not.toContain('private-provider-details');
  });
  it('unlocks the sign-in button when returning from GitHub using browser back', async () => {
    await mount();
    await clickGithub();
    await act(async () => window.dispatchEvent(new Event('pageshow')));
    expect(host.textContent).toContain('Continue with GitHub');
    expect(host.querySelector<HTMLButtonElement>('.welcome__github')?.disabled).toBe(false);
  });
  it('retains optional repository scopes for the existing reconnect flow', async () => {
    function Reconnect() {
      const auth = useAuth();
      return (
        <button onClick={() => void auth.signInWithGitHub('read:user user:email repo')}>
          Connect
        </button>
      );
    }
    await act(async () =>
      root.render(
        <AuthProvider>
          <Reconnect />
        </AuthProvider>,
      ),
    );
    await act(async () => host.querySelector('button')!.click());
    expect(mocks.signInWithOAuth.mock.calls[0][0].options.scopes).toContain('repo');
  });
});
