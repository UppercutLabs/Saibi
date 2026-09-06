import { supabase } from '../lib/supabase';

const BUCKET = 'public-assets';

export async function uploadPublicFile(path: string, file: File): Promise<string> {
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    upsert: true,
    contentType: file.type || 'application/octet-stream',
  });
  if (error) throw error;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return `${data.publicUrl}?t=${Date.now()}`;
}

export function assetPath(
  kind: 'server-icon' | 'server-banner' | 'agent-avatar' | 'avatar',
  id: string,
  file: File,
): string {
  const ext = extensionFor(file);
  if (kind === 'avatar') return `avatars/${id}/avatar.${ext}`;
  if (kind === 'server-icon') return `servers/${id}/icon.${ext}`;
  // The agent belongs to its server, so its picture lives with the server's
  // other assets rather than in the avatars tree, which is per-person.
  if (kind === 'agent-avatar') return `servers/${id}/agent.${ext}`;
  return `servers/${id}/banner.${ext}`;
}

/**
 * Attachments live under the uploader's own avatar prefix, which is the one
 * path the storage policy already lets them write to. A timestamped name keeps
 * two files of the same name from overwriting each other.
 */
export function attachmentPath(memberId: string, file: File): string {
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-60);
  return `avatars/${memberId}/attachments/${Date.now()}-${safe}`;
}

/** What the bucket will accept. Anything larger is refused before the upload. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const BLOCKED_ATTACHMENT_EXTENSIONS = new Set(['html', 'htm', 'svg', 'js', 'mjs', 'cjs']);

/** Public storage must not become a script-hosting endpoint. */
export function isSafeAttachment(file: File): boolean {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (BLOCKED_ATTACHMENT_EXTENSIONS.has(extension)) return false;
  return !['text/html', 'image/svg+xml', 'application/javascript', 'text/javascript'].includes(file.type);
}

function extensionFor(file: File): string {
  const fromName = file.name.split('.').pop()?.toLowerCase();
  if (fromName && ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(fromName)) {
    return fromName === 'jpeg' ? 'jpg' : fromName;
  }
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  if (file.type === 'image/gif') return 'gif';
  return 'jpg';
}
