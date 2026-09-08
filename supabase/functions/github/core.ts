/** Pure validation shared by the Edge Function and regression tests. */
export function positiveId(value: unknown): number {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) throw new Error('Invalid GitHub identifier.');
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid GitHub identifier.');
  return id;
}
export function safeGitHubPath(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('://') || path.includes('..') || path.includes('\\')) throw new Error('Invalid GitHub API path.');
  return path;
}
export function repositoryPath(owner: string, name: string): string {
  if (!/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(name) || /^\.+$/.test(name)) throw new Error('Invalid repository name.');
  return `/repos/${owner}/${name}`;
}
export function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
export async function verifySignature(body: string, signature: string | null, secret: string): Promise<boolean> {
  if (!signature || !/^sha256=[0-9a-f]{64}$/.test(signature) || !secret) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const bytes = Uint8Array.from(signature.slice(7).match(/../g)!, (hex) => parseInt(hex, 16));
  return crypto.subtle.verify('HMAC', key, bytes, new TextEncoder().encode(body));
}
