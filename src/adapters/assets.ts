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

export function assetPath(kind: 'server-icon' | 'server-banner' | 'avatar', id: string, file: File): string {
  const ext = extensionFor(file);
  if (kind === 'avatar') return `avatars/${id}/avatar.${ext}`;
  if (kind === 'server-icon') return `servers/${id}/icon.${ext}`;
  return `servers/${id}/banner.${ext}`;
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
