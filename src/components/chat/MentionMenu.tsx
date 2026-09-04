import { useEffect, useRef } from 'react';
import { SparkleIcon } from '@phosphor-icons/react';

import { memberById } from '../../data/members';
import { Avatar } from '../ui/Avatar';
import type { MentionCandidate } from './mentions';

/**
 * The @-mention picker.
 *
 * Sits above the composer rather than at the caret: a textarea gives no way to
 * measure where the caret is on screen without shadowing the whole field, and
 * the anchored-to-the-box version is what Discord and Slack both settle on.
 *
 * Keyboard is the primary path — the composer owns the key handling because the
 * keys have to be intercepted before Enter sends the message — so this is a
 * listbox the composer drives, not a menu with its own focus.
 */
export function MentionMenu({
  candidates,
  activeIndex,
  onPick,
  onHover,
}: {
  candidates: MentionCandidate[];
  activeIndex: number;
  onPick: (candidate: MentionCandidate) => void;
  onHover: (index: number) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);

  // Keep the highlighted row in view when it is moved by the keyboard.
  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[data-active]');
    active?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (candidates.length === 0) return null;

  return (
    <div className="mentions" role="presentation">
      <p className="mentions__head" id="mention-hint">
        Members {candidates.some((c) => c.kind === 'agent') && 'and agents '}·{' '}
        <kbd>↑</kbd> <kbd>↓</kbd> to choose, <kbd>Enter</kbd> to insert
      </p>
      <ul
        ref={listRef}
        id="mention-list"
        className="mentions__list"
        role="listbox"
        aria-label="Mention someone"
        aria-describedby="mention-hint"
      >
        {candidates.map((candidate, index) => (
          <li key={candidate.id} role="presentation">
            <button
              type="button"
              role="option"
              id={`mention-${index}`}
              aria-selected={index === activeIndex}
              className="mentions__row"
              data-active={index === activeIndex || undefined}
              // Mouse down rather than click: the textarea must not lose focus
              // before the insertion happens, or the caret is gone.
              onMouseDown={(event) => {
                event.preventDefault();
                onPick(candidate);
              }}
              onMouseEnter={() => onHover(index)}
            >
              {candidate.kind === 'agent' ? (
                <span className="mentions__agent" aria-hidden="true">
                  {candidate.avatarUrl ? (
                    <img src={candidate.avatarUrl} alt="" />
                  ) : (
                    <SparkleIcon size={14} weight="fill" />
                  )}
                </span>
              ) : (
                <Avatar member={memberById(candidate.id)} size={24} presence={false} />
              )}
              <span className="mentions__text">
                <span className="mentions__name">{candidate.displayName}</span>
                <span className="mentions__handle">@{candidate.handle}</span>
              </span>
              {candidate.detail && <span className="mentions__detail">{candidate.detail}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
