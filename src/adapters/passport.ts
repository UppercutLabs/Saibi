/**
 * Pass[port]: stamp designs and the stamps people hold.
 *
 * Both tables are readable to anybody signed in, because a stamp is worn on a
 * global profile — somebody who has never joined the server that issued a stamp
 * still has to be able to see it on the person carrying it. Awarding is the
 * opposite: it happens only through `check_in_attendee`, so there is no write
 * path here that a member could point at their own passport.
 */

import { supabase } from '../lib/supabase';
import type { ID, PassportEntry, Stamp, StampMark, StampShape } from '../types/domain';

interface StampRow {
  id: string;
  server_id: string | null;
  issuer?: string | null;
  event_id: string | null;
  name: string;
  place: string;
  glyph: string;
  shape: string;
  mark: string;
  ink: string;
  ink_soft: string;
  issued_on: string;
}

interface PassportRow {
  stamp_id: string;
  user_id: string;
  event_id: string | null;
  awarded_at: string;
  awarded_by: string | null;
}

const SHAPES: StampShape[] = ['round', 'oval', 'shield', 'hex', 'diamond'];
const MARKS: StampMark[] = ['run-club', 'build-night', 'breakfast', 'coworking', 'talk', 'seal'];

export function mapStamp(row: StampRow): Stamp {
  return {
    id: row.id,
    serverId: row.server_id ?? '',
    issuer: row.issuer ?? '',
    eventId: row.event_id ?? undefined,
    name: row.name,
    place: row.place,
    glyph: row.glyph,
    shape: SHAPES.includes(row.shape as StampShape) ? (row.shape as StampShape) : 'round',
    mark: MARKS.includes(row.mark as StampMark) ? (row.mark as StampMark) : 'seal',
    ink: row.ink,
    inkSoft: row.ink_soft,
    issuedOn: row.issued_on,
  };
}

export function mapEntry(row: PassportRow): PassportEntry {
  return {
    stampId: row.stamp_id,
    memberId: row.user_id,
    eventId: row.event_id ?? undefined,
    awardedAt: row.awarded_at,
    awardedById: row.awarded_by ?? undefined,
  };
}

export interface PassportSnapshot {
  stamps: Stamp[];
  /** awarded stamps, keyed by member id */
  passport: Record<ID, PassportEntry[]>;
}

/** A deploy that lands before the migration is the one failure worth swallowing. */
function isMissingTable(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === 'PGRST205' || code === '42P01' || code === '42703';
}

/**
 * Every stamp these servers issue, plus every stamp these members hold — which
 * is not the same set. A member carries stamps from communities the viewer is
 * not in, and those designs have to come back too or their passport renders as
 * a row of holes.
 */
export async function loadPassport(
  serverIds: ID[],
  memberIds: ID[],
): Promise<PassportSnapshot> {
  const empty: PassportSnapshot = { stamps: [], passport: {} };
  if (memberIds.length === 0) return empty;

  try {
    const [ownRes, heldRes] = await Promise.all([
      serverIds.length
        ? supabase.from('stamps').select('*').in('server_id', serverIds)
        : Promise.resolve({ data: [] as StampRow[], error: null }),
      supabase.from('passport_stamps').select('*').in('user_id', memberIds),
    ]);
    if (ownRes.error) throw ownRes.error;
    if (heldRes.error) throw heldRes.error;

    const entries = ((heldRes.data ?? []) as PassportRow[]).map(mapEntry);
    const stamps = ((ownRes.data ?? []) as StampRow[]).map(mapStamp);

    const known = new Set(stamps.map((stamp) => stamp.id));
    const missing = [...new Set(entries.map((e) => e.stampId))].filter((id) => !known.has(id));
    if (missing.length > 0) {
      const { data, error } = await supabase.from('stamps').select('*').in('id', missing);
      if (error) throw error;
      stamps.push(...((data ?? []) as StampRow[]).map(mapStamp));
    }

    const passport: Record<ID, PassportEntry[]> = {};
    for (const entry of entries) {
      (passport[entry.memberId] ??= []).push(entry);
    }
    for (const held of Object.values(passport)) {
      held.sort((a, b) => b.awardedAt.localeCompare(a.awardedAt));
    }

    return { stamps, passport };
  } catch (error) {
    if (isMissingTable(error)) return empty;
    throw error;
  }
}

/**
 * The door. Marks the RSVP attended and awards the stamp in one call, because
 * a member stamped but not registered — or the reverse — is worse than neither.
 */
export async function checkIn(eventId: ID, memberId: ID, attended: boolean): Promise<ID> {
  const { data, error } = await supabase.rpc('check_in_attendee', {
    p_event: eventId,
    p_user: memberId,
    p_attended: attended,
  });
  if (error) throw error;
  return data as ID;
}

export async function updateStamp(
  stampId: ID,
  patch: Partial<Pick<Stamp, 'name' | 'place' | 'glyph' | 'shape' | 'mark' | 'ink' | 'inkSoft'>>,
): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.place !== undefined) row.place = patch.place;
  if (patch.glyph !== undefined) row.glyph = patch.glyph;
  if (patch.shape !== undefined) row.shape = patch.shape;
  if (patch.mark !== undefined) row.mark = patch.mark;
  if (patch.ink !== undefined) row.ink = patch.ink;
  if (patch.inkSoft !== undefined) row.ink_soft = patch.inkSoft;

  const { error } = await supabase.from('stamps').update(row).eq('id', stampId);
  if (error) throw error;
}

/** The showcase is the member's own edit of their profile, so it writes to it. */
export async function setShowcase(memberId: ID, stampIds: ID[]): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ showcase_stamp_ids: stampIds })
    .eq('id', memberId);
  if (error) throw error;
}
