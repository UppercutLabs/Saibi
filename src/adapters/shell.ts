/**
 * Writes for the shell: servers, categories, spaces, invites and membership.
 *
 * These are the operations that were dead buttons — "Add a server", the `+`
 * beside a category, "Edit space", "Leave server". Everything here goes through
 * RLS or a definer function, so the browser never decides who may do what.
 */

import { supabase } from '../lib/supabase';
import type { ID, PermissionOverride, SpaceType } from '../types/domain';
import { mapSpace, type SpaceRow } from './communityMap';

/* --------------------------------------------------------------- servers */

/** Creates the server, its first category, its first space and the membership. */
export async function createServer(input: {
  name: string;
  tag: string;
  description?: string;
}): Promise<ID> {
  const { data, error } = await supabase.rpc('create_server', {
    p_name: input.name,
    p_tag: input.tag,
    p_description: input.description ?? '',
  });
  if (error) throw error;
  return data as ID;
}

export async function updateServer(
  serverId: ID,
  patch: {
    name?: string;
    tag?: string;
    description?: string;
    terminology?: Record<string, string>;
    primary_action_label?: string;
    primary_action_kind?: string;
    primary_action_target?: ID | null;
    primary_action_icon?: string;
  },
): Promise<void> {
  const { error } = await supabase.from('servers').update(patch).eq('id', serverId);
  if (error) throw error;
}

/**
 * Closing a server for good.
 *
 * The name is passed back and checked in the database rather than only in the
 * dialog, so the confirmation is part of the operation instead of a step the
 * interface happens to put in front of it. Everything the community holds
 * cascades off this row.
 */
export async function deleteServer(serverId: ID, confirmName: string): Promise<void> {
  const { error } = await supabase.rpc('delete_server', {
    p_server: serverId,
    p_confirm: confirmName,
  });
  if (error) throw error;
}

/** Leaving is a membership delete; RLS allows it only for your own row, and never the owner's. */
export async function leaveServer(serverId: ID, memberId: ID): Promise<void> {
  const { error } = await supabase
    .from('memberships')
    .delete()
    .eq('server_id', serverId)
    .eq('user_id', memberId);
  if (error) throw error;
}

/* --------------------------------------------------------------- invites */

export interface InviteRow {
  code: string;
  server_id: string;
  created_by: string;
  created_at: string;
  expires_at: string | null;
  max_uses: number | null;
  uses: number;
  revoked: boolean;
}

/**
 * Invite codes are generated client-side from a 26-character alphabet with the
 * easily-confused glyphs removed, so a code can be read aloud without
 * ambiguity. Collisions are caught by the primary key rather than guessed at.
 */
function inviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((byte) => alphabet[byte % alphabet.length]).join('');
}

export async function listInvites(serverId: ID): Promise<InviteRow[]> {
  const { data, error } = await supabase
    .from('invites')
    .select('*')
    .eq('server_id', serverId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as InviteRow[];
}

export async function createInvite(input: {
  serverId: ID;
  createdBy: ID;
  expiresInHours: number | null;
  maxUses: number | null;
}): Promise<InviteRow> {
  const expires =
    input.expiresInHours === null
      ? null
      : new Date(Date.now() + input.expiresInHours * 3_600_000).toISOString();

  const { data, error } = await supabase
    .from('invites')
    .insert({
      code: inviteCode(),
      server_id: input.serverId,
      created_by: input.createdBy,
      expires_at: expires,
      max_uses: input.maxUses,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as InviteRow;
}

export async function revokeInvite(code: string): Promise<void> {
  const { error } = await supabase.from('invites').update({ revoked: true }).eq('code', code);
  if (error) throw error;
}

/**
 * Redeeming reads a row the caller cannot see yet and writes a membership for a
 * server they are not in, so it runs as a definer function. Returns the server
 * joined, including when they were already a member.
 */
export async function redeemInvite(code: string): Promise<ID> {
  const { data, error } = await supabase.rpc('redeem_invite', {
    p_code: code.trim().toUpperCase(),
  });
  if (error) throw error;
  return data as ID;
}

/* ------------------------------------------------------------ categories */

export async function createCategory(serverId: ID, name: string, position: number) {
  const { data, error } = await supabase
    .from('server_categories')
    .insert({ server_id: serverId, name, position })
    .select('*')
    .single();
  if (error) throw error;
  return data as { id: string; server_id: string; name: string; position: number };
}

export async function renameCategory(categoryId: ID, name: string): Promise<void> {
  const { error } = await supabase.from('server_categories').update({ name }).eq('id', categoryId);
  if (error) throw error;
}

/** Spaces fall back to uncategorised rather than being deleted with the category. */
export async function deleteCategory(categoryId: ID): Promise<void> {
  const { error } = await supabase.from('server_categories').delete().eq('id', categoryId);
  if (error) throw error;
}

/* ---------------------------------------------------------------- spaces */

export async function createSpace(input: {
  serverId: ID;
  categoryId: ID | null;
  type: SpaceType;
  name: string;
  topic?: string;
  position: number;
  audience?: 'team' | 'community';
}) {
  if (input.type === 'custom') {
    const { data: spaceId, error: createError } = await supabase.rpc('create_custom_space', {
      p_server: input.serverId,
      p_category: input.categoryId,
      p_name: input.name,
      p_topic: input.topic ?? '',
      p_position: input.position,
      p_audience: input.audience ?? 'community',
    });
    if (createError) throw createError;


    const { data, error } = await supabase.from('spaces').select('*').eq('id', spaceId).single();
    if (error) throw error;
    return mapSpace(data as SpaceRow);
  }

  const { data, error } = await supabase
    .from('spaces')
    .insert({
      server_id: input.serverId,
      category_id: input.categoryId,
      type: input.type,
      name: input.name,
      topic: input.topic ?? '',
      position: input.position,
      audience: input.audience ?? 'community',
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapSpace(data as SpaceRow);
}

export async function updateSpace(
  spaceId: ID,
  patch: {
    name?: string;
    topic?: string;
    type?: SpaceType;
    category_id?: ID | null;
    position?: number;
    archived?: boolean;
    audience?: 'team' | 'community';
  },
) {
  const { data, error } = await supabase
    .from('spaces')
    .update(patch)
    .eq('id', spaceId)
    .select('*')
    .single();
  if (error) throw error;
  return mapSpace(data as SpaceRow);
}

export async function deleteSpace(spaceId: ID): Promise<void> {
  const { error } = await supabase.from('spaces').delete().eq('id', spaceId);
  if (error) throw error;
}

/**
 * Space overrides are stored as one jsonb array rather than a row per rule.
 * The resolver reads the whole list on every check anyway, and keeping it in a
 * single column means a space's permissions change atomically.
 */
export async function setSpaceOverrides(spaceId: ID, overrides: PermissionOverride[]) {
  const { data, error } = await supabase
    .from('spaces')
    .update({ permission_overrides: overrides })
    .eq('id', spaceId)
    .select('*')
    .single();
  if (error) throw error;
  return mapSpace(data as SpaceRow);
}

/**
 * Restricts a space to the roles given, denying @everyone.
 *
 * A definer function rather than a client write, so "private" cannot be set by
 * anybody who could not already manage the space — and so the three overrides
 * it takes move together rather than leaving a half-private space behind if one
 * write fails.
 */
export async function setSpacePrivate(spaceId: ID, roleIds: ID[]): Promise<void> {
  const { error } = await supabase.rpc('set_space_private', {
    p_space: spaceId,
    p_role_ids: roleIds,
  });
  if (error) throw error;
}

/* ------------------------------------------------------------ moderation */

export async function setNickname(
  serverId: ID,
  memberId: ID,
  nickname: string | null,
): Promise<void> {
  const { error } = await supabase
    .from('memberships')
    .update({ nickname })
    .eq('server_id', serverId)
    .eq('user_id', memberId);
  if (error) throw error;
}

/** A timeout keeps the membership row and mutes it until the given moment. */
export async function timeoutMember(
  serverId: ID,
  memberId: ID,
  until: Date | null,
): Promise<void> {
  const { error } = await supabase.rpc('timeout_member', {
    p_server: serverId, p_member: memberId, p_until: until?.toISOString() ?? null,
  });
  if (error) throw error;
}

export async function kickMember(serverId: ID, memberId: ID): Promise<void> {
  const { error } = await supabase
    .from('memberships')
    .delete()
    .eq('server_id', serverId)
    .eq('user_id', memberId);
  if (error) throw error;
}

export async function banMember(
  serverId: ID,
  memberId: ID,
  bannedBy: ID,
  reason?: string,
): Promise<void> {
  void bannedBy;
  const { error } = await supabase.rpc('ban_member', {
    p_server: serverId,
    p_member: memberId,
    p_reason: reason ?? null,
  });
  if (error) throw error;
}

/** Awards reputation directly, outside the support loop. Needs reputation.award. */
export async function awardReputation(input: {
  serverId: ID;
  memberId: ID;
  amount: number;
  detail: string;
  currentReputation: number;
}): Promise<void> {
  void input.currentReputation;
  const { error } = await supabase.rpc('award_reputation', {
    p_server: input.serverId,
    p_member: input.memberId,
    p_amount: input.amount,
    p_detail: input.detail,
  });
  if (error) throw error;
}
