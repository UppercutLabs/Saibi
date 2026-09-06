import { supabase } from '../lib/supabase';
import type { CommunityAffiliation, ID } from '../types/domain';

interface AffiliationRow {
  member_id?: string;
  id?: string;
  server_id?: string;
  server_name?: string;
  name?: string;
  server_tag?: string;
  tag?: string;
  icon_color: string;
  icon_url: string | null;
}

function mapAffiliation(row: AffiliationRow): CommunityAffiliation {
  return {
    serverId: row.server_id ?? row.id ?? '',
    name: row.server_name ?? row.name ?? 'Community',
    tag: row.server_tag ?? row.tag ?? '',
    iconColor: row.icon_color,
    iconUrl: row.icon_url ?? undefined,
  };
}

export async function loadMemberAffiliations(memberIds: ID[]): Promise<Map<ID, CommunityAffiliation>> {
  if (!memberIds.length) return new Map();
  const { data, error } = await supabase.rpc('member_affiliations', { p_members: memberIds });
  if (error) {
    if (['PGRST202', '42883'].includes(error.code ?? '')) return new Map();
    throw error;
  }
  return new Map(((data ?? []) as AffiliationRow[]).map((row) => [row.member_id as ID, mapAffiliation(row)]));
}

export async function loadEligibleAffiliations(): Promise<CommunityAffiliation[]> {
  const { data, error } = await supabase.rpc('eligible_profile_affiliations');
  if (error) {
    if (['PGRST202', '42883'].includes(error.code ?? '')) return [];
    throw error;
  }
  return ((data ?? []) as AffiliationRow[]).map(mapAffiliation);
}

export async function setProfileAffiliation(serverId: ID | null): Promise<void> {
  const { error } = await supabase.rpc('set_profile_affiliation', { p_server: serverId });
  if (error) throw error;
}
