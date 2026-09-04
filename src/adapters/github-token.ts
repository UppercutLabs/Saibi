/**
 * The member's GitHub token.
 *
 * Supabase hands back a `provider_token` on the OAuth callback and then forgets
 * it: refreshing the Supabase session does not refresh GitHub's token, so it
 * disappears from the session object the first time the access token rotates.
 * Keeping a copy is what lets a reload still read private repositories.
 *
 * It lives in `sessionStorage`, never `localStorage`, so it dies with the tab
 * rather than sitting on disk. Nothing writes to GitHub with it — the adapter
 * only reads — and it never reaches Saibi's own database.
 */

const KEY = 'saibi.github.provider-token';

let memory: string | null = null;

export function githubToken(): string | null {
  if (memory) return memory;
  try {
    memory = sessionStorage.getItem(KEY);
  } catch {
    // Private browsing modes can refuse storage entirely. Public repositories
    // still work unauthenticated, so this is not fatal.
    memory = null;
  }
  return memory;
}

export function rememberGitHubToken(token: string | null | undefined): void {
  if (!token) return;
  memory = token;
  try {
    sessionStorage.setItem(KEY, token);
  } catch {
    /* memory copy is enough for this tab */
  }
}

export function forgetGitHubToken(): void {
  memory = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
}

export const hasGitHubToken = (): boolean => githubToken() !== null;
