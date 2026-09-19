import { supabase } from "../lib/supabase";
import type { ID } from "../types/domain";
export interface ManagedCustomSpace {
  id: ID;
  server_id: ID;
  name: string;
  server_name: string;
}
export interface CustomAgentGrant {
  user_id: ID;
  client_id: ID;
  space_id: ID;
  client_name: string;
  created_at: string;
}
export async function managedCustomSpaces(): Promise<ManagedCustomSpace[]> {
  const { data, error } = await supabase.rpc("managed_custom_spaces");
  if (error) throw error;
  return data ?? [];
}
export async function grantCustomSpaceAgent(clientId: ID, spaceId: ID) {
  const { error } = await supabase.rpc("grant_custom_space_agent", {
    p_client: clientId,
    p_space: spaceId,
  });
  if (error) throw error;
}
export async function revokeCustomSpaceAgent(
  clientId: ID,
  spaceId: ID,
  userId?: ID,
) {
  const { error } = await supabase.rpc("revoke_custom_space_agent", {
    p_client: clientId,
    p_space: spaceId,
    p_user: userId ?? null,
  });
  if (error) throw error;
}
export async function customSpaceAgentGrants(
  spaceId: ID,
): Promise<CustomAgentGrant[]> {
  const { data, error } = await supabase
    .from("custom_space_agent_grants")
    .select("user_id,client_id,space_id,client_name,created_at")
    .eq("space_id", spaceId)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
