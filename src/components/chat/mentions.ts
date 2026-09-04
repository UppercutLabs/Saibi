/**
 * @-mention matching.
 *
 * Kept apart from the component because the fiddly part is not the popup, it is
 * deciding whether the caret is inside a mention at all — and that is worth
 * testing rather than eyeballing.
 */

import type { ID } from '../../types/domain';

export interface MentionCandidate {
  /** member id, or `agent:<serverId>` for a server's agent */
  id: ID;
  handle: string;
  displayName: string;
  kind: 'member' | 'agent';
  /** avatar url for a member; agents render a glyph instead */
  avatarUrl?: string;
  /** short line under the name: a role, or what the agent is */
  detail?: string;
}

export interface ActiveMention {
  /** what has been typed after the "@", lowercased; "" right after the @ */
  query: string;
  /** index of the "@" in the text */
  start: number;
  /** index just past the typed query, which is where the caret is */
  end: number;
}

/** Handles are lowercase letters, digits, underscore and hyphen. */
const HANDLE_CHAR = /[a-z0-9_-]/i;

/**
 * The mention the caret is sitting in, if any.
 *
 * A mention only opens at the start of the text or after whitespace, so an
 * email address or a `foo@bar` in prose does not summon the menu. Anything
 * non-handle between the "@" and the caret closes it.
 */
export function activeMention(text: string, caret: number): ActiveMention | null {
  if (caret < 1 || caret > text.length) return null;

  let index = caret - 1;
  while (index >= 0 && HANDLE_CHAR.test(text[index])) index -= 1;

  if (index < 0 || text[index] !== '@') return null;

  // The character before the "@" has to be nothing, or a space.
  const before = index === 0 ? '' : text[index - 1];
  if (before !== '' && !/\s/.test(before)) return null;

  return {
    query: text.slice(index + 1, caret).toLowerCase(),
    start: index,
    end: caret,
  };
}

/**
 * Candidates for a query, best first.
 *
 * A handle that starts with what was typed beats one that merely contains it,
 * and a handle match beats a display-name match — typing "ma" should offer
 * `@marguerite` before somebody called "Emma".
 */
export function rankCandidates(
  candidates: MentionCandidate[],
  query: string,
  limit = 8,
): MentionCandidate[] {
  const needle = query.toLowerCase();

  const scored = candidates
    .map((candidate) => {
      const handle = candidate.handle.toLowerCase();
      const name = candidate.displayName.toLowerCase();
      if (!needle) return { candidate, score: 0 };
      if (handle.startsWith(needle)) return { candidate, score: 4 };
      if (name.startsWith(needle)) return { candidate, score: 3 };
      if (handle.includes(needle)) return { candidate, score: 2 };
      if (name.includes(needle)) return { candidate, score: 1 };
      return { candidate, score: -1 };
    })
    .filter((entry) => entry.score >= 0);

  return scored
    .sort(
      (a, b) =>
        b.score - a.score ||
        // The agent sorts last on an equal score: a person is the more likely
        // thing to be addressing.
        Number(a.candidate.kind === 'agent') - Number(b.candidate.kind === 'agent') ||
        a.candidate.handle.localeCompare(b.candidate.handle),
    )
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

/** Replaces the mention under the caret with the chosen handle. */
export function applyMention(
  text: string,
  mention: ActiveMention,
  handle: string,
): { text: string; caret: number } {
  const before = text.slice(0, mention.start);
  const after = text.slice(mention.end);
  // A trailing space at the end of the message, so the next word can just be
  // typed — but not in front of punctuation the sentence already has, which is
  // what turns "@priya, are you around" into "@priya , are you around".
  const spacer = after === '' || /^\w/.test(after) ? ' ' : '';
  const inserted = `@${handle}${spacer}`;
  return { text: `${before}${inserted}${after}`, caret: before.length + inserted.length };
}

/** True when the body addresses this handle. Used to decide if the agent replies. */
export function addressesHandle(body: string, handle: string): boolean {
  if (!handle) return false;
  const escaped = handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)@${escaped}(?![a-z0-9_-])`, 'i').test(body);
}
