import { useClock } from '../../hooks/useClock';
import { CalendarPlusIcon } from '@phosphor-icons/react';

import { chapters } from '../../data/events';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { Space } from '../../types/domain';
import { Button, EmptyState } from '../ui/primitives';
import { EventCard } from './EventCard';
import './events.css';

/**
 * The events space opens on the next thing happening, not on a dashboard.
 * Everything else is a plain list beneath it, and the approval queue only
 * appears for members who can act on it.
 */
export function EventSpace({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const now = useClock();
  const permissions = usePermissions(space.id);

  const scoped = state.events
    .filter((e) => e.serverId === state.activeServerId && (e.audience ?? 'community') === (space.audience ?? 'community') && (!e.spaceId || e.spaceId === space.id))
    .filter((e) => !space.chapterId || e.chapterId === space.chapterId)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const statusOf = (id: string) => state.eventStatus[id] ?? 'approved';
  const approved = scoped.filter((e) => statusOf(e.id) === 'approved');
  const pending = scoped.filter((e) => statusOf(e.id) === 'awaiting-approval');
  const [next, ...rest] = approved.filter((e)=>new Date(e.startsAt).getTime()+e.durationMinutes*60000>=now);
  const past=approved.filter((e)=>new Date(e.startsAt).getTime()+e.durationMinutes*60000<now).reverse();

  const chapter = space.chapterId ? chapters.find((c) => c.id === space.chapterId) : undefined;

  return (
    <div className="eventspace">
      {next ? (
        <section className="eventspace__lead" aria-label="Next event">
          <EventCard event={next} variant="lead" />
        </section>
      ) : (
        <EmptyState
          icon={<CalendarPlusIcon />}
          title="Nothing on the calendar"
          body={
            permissions.can('events.propose')
              ? 'Propose something. A member of the server team reviews every proposal before it is published.'
              : 'When an event is approved it will appear here.'
          }
        />
      )}

      {pending.length > 0 && (
        <section className="eventspace__section">
          <div className="eventspace__sectionhead">
            <h2>Waiting for approval</h2>
            <p>
              {permissions.can('events.approve')
                ? 'Members proposed these. Nothing appears on the calendar until someone on the team approves it.'
                : 'These have been proposed and are with the server team.'}
            </p>
          </div>
          <div className="eventspace__list">
            {pending.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      )}

      {rest.length > 0 && (
        <section className="eventspace__section">
          <div className="eventspace__sectionhead">
            <h2>Also coming up{chapter ? ` in ${chapter.city}` : ''}</h2>
          </div>
          <div className="eventspace__list">
            {rest.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      )}

      {past.length>0&&<section className="eventspace__section"><h2>Past gatherings & recaps</h2><div className="eventspace__list">{past.map((event)=><EventCard key={event.id} event={event}/>)}</div></section>}
      <div className="eventspace__propose">
        <div>
          <p className="eventspace__propose-title">Want to run something?</p>
          <p className="eventspace__propose-body">
            Anyone can propose an event. A member of the server team approves it before it is
            published, and ambassadors can help you run it.
          </p>
        </div>
        <Button
          variant="secondary"
          icon={<CalendarPlusIcon size={15} />}
          disabled={!permissions.can('events.propose')}
          title={
            permissions.can('events.propose')
              ? undefined
              : 'Proposing an event needs the Propose events permission.'
          }
          onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'event-editor', eventId: null } })}
        >
          Propose an event
        </Button>
      </div>
    </div>
  );
}
