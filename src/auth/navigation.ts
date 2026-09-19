import { useSyncExternalStore } from 'react';
import { destinationFromUrl, destinationUrl } from '../lib/destinations';

const NAVIGATION_EVENT = 'saibi:navigate';
const INTENT_KEY = 'saibi.entry-intent';
const OAUTH_AUTHORIZATION_KEY = 'saibi.oauth-authorization';

export interface EntryIntent {
  mode: 'create' | 'join';
  code?: string;
}

export function normalizeInvite(value: string): string {
  const trimmed = value.trim();
  // Accept a code or a link produced by Saibi. Never navigate to pasted URLs.
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      return (
        url.searchParams.get('invite') ??
        url.pathname.match(/^\/invite\/([^/]+)\/?$/)?.[1] ??
        ''
      ).toUpperCase();
    } catch {
      return '';
    }
  }
  return trimmed.toUpperCase();
}

export function entryIntentFromUrl(value: string): EntryIntent | null {
  const url = new URL(value, 'https://saibi.invalid');
  const code = url.searchParams.get('invite') ?? url.pathname.match(/^\/invite\/([^/]+)\/?$/)?.[1];
  if (code) return { mode: 'join', code: normalizeInvite(code) };
  const mode = url.searchParams.get('intent');
  return mode === 'create' || mode === 'join' ? { mode } : null;
}

export function saveEntryIntent(intent: EntryIntent | null): void {
  try {
    if (intent) sessionStorage.setItem(INTENT_KEY, JSON.stringify(intent));
    else sessionStorage.removeItem(INTENT_KEY);
  } catch {
    // Sign-in still works when browser storage is unavailable.
  }
}

export function readEntryIntent(): EntryIntent | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(INTENT_KEY) ?? 'null');
    if (typeof value !== 'object' || value === null || !('mode' in value)) return null;
    if (value.mode !== 'create' && value.mode !== 'join') return null;
    return {
      mode: value.mode,
      code:
        'code' in value && typeof value.code === 'string' ? normalizeInvite(value.code) : undefined,
    };
  } catch {
    return null;
  }
}

export function saveOAuthAuthorization(authorizationId: string | null): void {
  try {
    if (authorizationId) sessionStorage.setItem(OAUTH_AUTHORIZATION_KEY, authorizationId);
    else sessionStorage.removeItem(OAUTH_AUTHORIZATION_KEY);
  } catch {
    // The user can restart the authorization flow if browser storage is unavailable.
  }
}

export function readOAuthAuthorization(): string | null {
  try {
    const value = sessionStorage.getItem(OAUTH_AUTHORIZATION_KEY);
    return value && /^[a-zA-Z0-9_-]+$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

export function navigate(path: string, replace = false): void {
  // All destinations are app-owned paths, never provider or user-supplied URLs.
  if (!path.startsWith('/') || path.startsWith('//')) return;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  window.dispatchEvent(new Event(NAVIGATION_EVENT));
}

function subscribe(callback: () => void) {
  window.addEventListener('popstate', callback);
  window.addEventListener(NAVIGATION_EVENT, callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener(NAVIGATION_EVENT, callback);
  };
}

export function useLocation(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname + window.location.search);
}

export function callbackError(): string | null {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const error = query.get('error') ?? hash.get('error');
  if (!error) return null;
  return error === 'access_denied'
    ? 'GitHub sign-in was cancelled. You can try again whenever you’re ready.'
    : 'We couldn’t finish signing you in with GitHub. Please try again.';
}

const RETURN_DESTINATION_KEY='saibi.return-destination';
export function saveReturnDestination(url:string|null):void {
  try {
    const destination=url ? destinationFromUrl(url) : null;
    if(destination)sessionStorage.setItem(RETURN_DESTINATION_KEY,destinationUrl(destination));
    else sessionStorage.removeItem(RETURN_DESTINATION_KEY);
  } catch { /* Sign-in remains available without browser storage. */ }
}
export function takeReturnDestination():string|null {
  try {
    const value=sessionStorage.getItem(RETURN_DESTINATION_KEY);
    sessionStorage.removeItem(RETURN_DESTINATION_KEY);
    const destination=value?destinationFromUrl(value):null;
    return destination?destinationUrl(destination):null;
  } catch {return null;}
}
