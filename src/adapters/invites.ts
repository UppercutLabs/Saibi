import { supabase } from '../lib/supabase';
import { normalizeInvite } from '../auth/navigation';

export interface InvitePreview {
  name: string;
  description: string;
  icon_url: string | null;
  member_count: number;
}

export async function previewInvite(code: string): Promise<InvitePreview | null> {
  const clean = normalizeInvite(code);
  if (!/^[A-Z2-9]{8}$/.test(clean)) return null;
  const { data, error } = await supabase.rpc('preview_invite', { p_code: clean });
  if (error) throw error;
  return data?.[0] ?? null;
}

export function inviteLink(code: string): string {
  return `${window.location.origin}/invite/${encodeURIComponent(normalizeInvite(code))}`;
}
