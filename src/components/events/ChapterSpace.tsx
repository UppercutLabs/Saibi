import { MapPinIcon } from '@phosphor-icons/react';

import { chapters, events as allEvents } from '../../data/events';
import { memberById } from '../../data/members';
import { useStore } from '../../state/store';
import type { Space } from '../../types/domain';
import { ChatSpace } from '../chat/ChatSpace';
import { Avatar } from '../ui/Avatar';
import { EmptyState } from '../ui/primitives';
import { EventCard } from './EventCard';
import './events.css';

/**
 * A local chapter is a place before it is a channel, so the space opens with
 * the chapter itself and its next ritual. The conversation runs underneath,
 * because a chapter without one is a calendar.
 */
export function ChapterSpace({ space }: { space: Space }) {
  const { state } = useStore();
  const chapter = chapters.find((c) => c.id === space.chapterId);

  if (!chapter) {
    return <EmptyState icon={<MapPinIcon />} title="No chapter linked" body="This space is not attached to a chapter yet." />;
  }

  const next = allEvents
    .filter((e) => e.chapterId === chapter.id)
    .filter((e) => (state.eventStatus[e.id] ?? e.proposalStatus) === 'approved')
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];

  return (
    <div className="chapter">
      <header className="chapter__head">
        <div className="chapter__identity">
          <p className="chapter__place">
            <MapPinIcon size={14} />
            {chapter.city}, {chapter.country}
          </p>
          <h2 className="chapter__name">{chapter.name}</h2>
          <p className="chapter__stats">
            {chapter.memberCount} members · founded{' '}
            {new Date(chapter.foundedOn).toLocaleDateString('en-GB', {
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>

        <div className="chapter__ambassadors">
          <p className="chapter__label">Ambassadors</p>
          <ul>
            {chapter.ambassadorIds.map((id) => {
              const member = memberById(id);
              return (
                <li key={id}>
                  <Avatar member={member} size={28} />
                  <span>
                    <strong>{member.displayName}</strong>
                    <span>Verified and briefed by the server team</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </header>

      {next && (
        <section className="chapter__next" aria-label="Next in this chapter">
          <EventCard event={next} variant="lead" />
        </section>
      )}

      <div className="chapter__chat">
        <ChatSpace space={space} embedded />
      </div>
    </div>
  );
}
