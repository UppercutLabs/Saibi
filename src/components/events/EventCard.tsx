import { useState } from 'react';
import { setRsvp as saveRsvp } from '../../adapters/community-objects';
import { downloadCalendar } from '../../lib/calendar';
import { EventRecap } from './EventRecap';
import {
  ArrowsClockwiseIcon,
  CalendarBlankIcon,
  GitBranchIcon,
  MapPinIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';

import { memberById } from '../../data/members';
import { repositoryById } from '../../data/repositories';
import { usePermissions } from '../../hooks/usePermissions';
import { formatCountdown, formatDuration, formatEventTime } from '../../lib/time';
import { passportOf, stampForEvent } from '../../state/selectors';
import { useStore } from '../../state/store';
import type { CommunityEvent, RsvpState } from '../../types/domain';
import { Stamp } from '../passport/Stamp';
import { Avatar } from '../ui/Avatar';
import { Button, Chip } from '../ui/primitives';
import './events.css';

const BLUEPRINT_LABEL: Record<CommunityEvent['blueprint'], string> = {
  'run-club': 'Run club',
  'build-night': 'Build night',
  breakfast: 'Breakfast',
  coworking: 'Coworking',
  talk: 'Talk',
};

/**
 * One event, at one of three sizes. The lead variant is what an events or
 * chapter space opens with, so the first thing on screen is the next real
 * thing happening rather than a summary of everything.
 */
export function EventCard({
  event,
  variant = 'default',
  compact = false,
}: {
  event: CommunityEvent;
  variant?: 'lead' | 'default';
  compact?: boolean;
}) {
  const { state, dispatch, reload } = useStore();
  const [rsvpBusy,setRsvpBusy]=useState(false);
  const [rsvpError,setRsvpError]=useState('');
  const permissions = usePermissions();

  const rsvp = state.rsvps[event.id] ?? 'not-going';
  const status = state.eventStatus[event.id] ?? event.proposalStatus;
  const host = memberById(event.hostId);
  const repo = event.linkedRepositoryId ? repositoryById(event.linkedRepositoryId) : undefined;

  const attendees = rsvp === 'going' ? [...event.attendeeIds, state.currentMemberId] : event.attendeeIds;
  const unique = [...new Set(attendees)];
  const full = unique.length >= event.capacity;
  const approved = status === 'approved';

  // The stamp is shown before it is earned. Knowing what turning up is worth is
  // most of the reason to turn up.
  const stamp = stampForEvent(state, event.id);
  const collected =
    !!stamp && passportOf(state, state.currentMemberId).some((e) => e.stampId === stamp.id);
  const mayRunDoor =
    approved &&
    (event.hostId === state.currentMemberId ||
      event.proposedById === state.currentMemberId ||
      permissions.can('events.checkIn') ||
      permissions.can('events.approve'));

  const setRsvp = async (next: RsvpState) => {
    if(rsvpBusy)return;setRsvpBusy(true);setRsvpError('');
    try {
      const settled=/^[0-9a-f-]{36}$/i.test(event.id)?await saveRsvp(event.id,next):next==='going'&&full?'waitlisted':next;
      dispatch({type:'settled-rsvp',eventId:event.id,state:settled});
      dispatch({type:'push-toast',toast:{title:settled==='going'?`You're going to ${event.title}`:settled==='waitlisted'?'You’re on the waitlist':'Your place is cancelled',tone:'success'}});
      if(/^[0-9a-f-]{36}$/i.test(event.id))reload();
    }catch(e){setRsvpError(e instanceof Error?e.message:'Your RSVP did not save. Try again.');}
    finally{setRsvpBusy(false);}
  };

  return (
    <article className="event" data-variant={variant} data-compact={compact || undefined}>
      <div className="event__body">
        <div className="event__labels">
          <Chip tone="neutral">{BLUEPRINT_LABEL[event.blueprint]}</Chip>
          {approved ? (
            <Chip tone="positive">{formatCountdown(event.startsAt)}</Chip>
          ) : status === 'awaiting-approval' ? (
            <Chip tone="warning">Awaiting approval from the server team</Chip>
          ) : (
            <Chip tone="danger">Declined</Chip>
          )}
          {event.recurrence && (
            <span className="event__recurrence">
              <ArrowsClockwiseIcon size={12} />
              {event.recurrence.rule}
              {event.recurrence.occurrences > 0 && ` · ${event.recurrence.occurrences} so far`}
            </span>
          )}
        </div>

        <h3 className="event__title">{event.title}</h3>
        {!compact && <p className="event__summary">{event.summary}</p>}

        <dl className="event__details">
          <div>
            <dt>
              <CalendarBlankIcon size={14} />
              <span className="sr-only">When</span>
            </dt>
            <dd>
              {formatEventTime(event.startsAt)} · {formatDuration(event.durationMinutes)}
            </dd>
          </div>
          <div>
            <dt>
              <MapPinIcon size={14} />
              <span className="sr-only">Where</span>
            </dt>
            <dd>
              {event.venue}
              {!compact && <span className="event__address">{event.address}</span>}
            </dd>
          </div>
          <div>
            <dt>
              <UsersThreeIcon size={14} />
              <span className="sr-only">Attending</span>
            </dt>
            <dd>
              {unique.length} of {event.capacity} places
              {event.waitlistIds.length > 0 && ` · ${event.waitlistIds.length} waiting`}
            </dd>
          </div>
          {repo && (
            <div>
              <dt>
                <GitBranchIcon size={14} />
                <span className="sr-only">Linked repository</span>
              </dt>
              <dd className="event__repo">
                {repo.owner}/{repo.name}
              </dd>
            </div>
          )}
        </dl>

        {stamp && !compact && (
          <div className="event__stamp">
            <Stamp
              stamp={stamp}
              size={62}
              earned={collected}
              detail={collected ? 'In your passport' : 'Not collected yet'}
            />
            <p className="event__stamptext">
              <strong>{stamp.name}</strong>
              {collected
                ? 'Collected. It is in your passport.'
                : 'Turn up and whoever runs the door stamps you in.'}
            </p>
          </div>
        )}

        <footer className="event__foot">
          <div className="event__people">
            <div className="event__host">
              <Avatar member={host} size={26} presence={false} />
              <span>
                Hosted by <strong>{host.displayName}</strong>
              </span>
            </div>
            {!compact && unique.length > 1 && (
              <ul className="event__attendees">
                {unique.slice(0, 7).map((id) => (
                  <li key={id} title={memberById(id).displayName}>
                    <Avatar member={memberById(id)} size={24} presence={false} />
                  </li>
                ))}
                {unique.length > 7 && <li className="event__more">+{unique.length - 7}</li>}
              </ul>
            )}
          </div>

          <div className="event__actions" aria-busy={rsvpBusy}>
            {mayRunDoor && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  dispatch({
                    type: 'set-overlay',
                    overlay: { kind: 'event-door', eventId: event.id },
                  })
                }
              >
                Run the door
              </Button>
            )}
            {status === 'awaiting-approval' ? (
              permissions.can('events.approve') ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      dispatch({ type: 'set-event-status', eventId: event.id, status: 'declined' });
                      dispatch({
                        type: 'push-toast',
                        toast: { title: `Declined ${event.title}`, tone: 'info' },
                      });
                    }}
                  >
                    Decline
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      dispatch({ type: 'set-event-status', eventId: event.id, status: 'approved' });
                      dispatch({
                        type: 'push-toast',
                        toast: {
                          title: `${event.title} approved`,
                          detail: 'It is now on the calendar and members can join.',
                          tone: 'success',
                        },
                      });
                    }}
                  >
                    Approve
                  </Button>
                </>
              ) : (
                <span className="event__pending">Proposed by {memberById(event.proposedById).displayName}</span>
              )
            ) : approved ? (
              rsvp === 'going' ? (
                <Button variant="secondary" size="sm" disabled={rsvpBusy} onClick={() => void setRsvp('not-going')}>
                  Going
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={rsvpBusy} onClick={() => void setRsvp(full ? 'waitlisted' : 'going')}
                >
                  {full ? 'Join the waiting list' : 'Join'}
                </Button>
              )
            ) : null}
          </div>
        </footer>
      </div>
      {rsvpError&&<p role="alert">{rsvpError}</p>}
      {approved&&<div className="event__calendar-actions"><Button size="sm" onClick={()=>downloadCalendar(event)}>Add to calendar</Button>{event.joinUrl&&/^https:\/\//.test(event.joinUrl)&&<a className="btn btn--secondary btn--sm" href={event.joinUrl} target="_blank" rel="noopener noreferrer">Join online</a>}</div>}
      {!compact&&<EventRecap event={event} mayEdit={mayRunDoor}/>}
    </article>
  );
}
