import { useState } from 'react';

import { activeSpaceId } from '../../state/selectors';
import { spaceById } from '../../data/servers';
import { createEvent, deleteEvent } from '../../adapters/community-objects';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { CommunityEvent, ID } from '../../types/domain';
import { Button, Modal } from '../ui/primitives';

const BLUEPRINTS: { id: CommunityEvent['blueprint']; label: string; blurb: string }[] = [
  { id: 'run-club', label: 'Run club', blurb: 'A route, a pace and a coffee after.' },
  { id: 'build-night', label: 'Build night', blurb: 'Bring what you are working on.' },
  { id: 'breakfast', label: 'Breakfast', blurb: 'Early, short, and every month.' },
  { id: 'coworking', label: 'Coworking', blurb: 'A room and a whole day.' },
  { id: 'talk', label: 'Talk', blurb: 'One person, one subject, questions after.' },
];

function defaultStart(): string {
  const date = new Date(Date.now() + 7 * 24 * 3_600_000);
  date.setMinutes(0, 0, 0);
  // datetime-local wants a local ISO string with no zone suffix.
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

/**
 * Proposing an event.
 *
 * The canvas is specific about the shape: members propose, server owners
 * approve. So anybody with events.propose can fill this in, but the event lands
 * as awaiting-approval unless the person filling it in also holds
 * events.approve — in which case there is nobody left to wait for.
 */
export function EventEditor({ eventId, onClose }: { eventId: ID | null; onClose: () => void }) {
  const { state, dispatch, reload } = useStore();
  const server = serverById(state.activeServerId);
  const permissions = usePermissions();
  const existing = eventId ? state.events.find((event) => event.id === eventId) : undefined;

  const [title, setTitle] = useState(existing?.title ?? '');
  const [summary, setSummary] = useState(existing?.summary ?? '');
  const [blueprint, setBlueprint] = useState<CommunityEvent['blueprint']>(
    existing?.blueprint ?? 'build-night',
  );
  const [startsAt, setStartsAt] = useState(
    existing ? existing.startsAt.slice(0, 16) : defaultStart(),
  );
  const [duration, setDuration] = useState(existing?.durationMinutes ?? 120);
  const [venue, setVenue] = useState(existing?.venue ?? '');
  const [address, setAddress] = useState(existing?.address ?? '');
  const [joinUrl,setJoinUrl]=useState(existing?.joinUrl??'');
  const [repeat,setRepeat]=useState<'once'|'weekly'|'monthly'>('once');
  const [repeatCount,setRepeatCount]=useState(4);
  const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [capacity, setCapacity] = useState(existing?.capacity ?? 30);
  const [chapterId, setChapterId] = useState<ID | null>(existing?.chapterId ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mayApprove = permissions.can('events.approve');
  const mayPropose = permissions.can('events.propose');

  const submit = async () => {
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const event = await createEvent({
        id:existing?.id,
        timezone,joinUrl,repeat,repeatCount,
        serverId: server.id,
        spaceId: existing?.spaceId ?? (['event','chapter'].includes(spaceById(activeSpaceId(state))?.type ?? '') ? activeSpaceId(state) : undefined),
        audience: existing?.audience ?? spaceById(activeSpaceId(state))?.audience ?? 'community',
        chapterId,
        title: title.trim(),
        summary: summary.trim(),
        blueprint,
        startsAt: new Date(startsAt).toISOString(),
        durationMinutes: duration,
        venue: venue.trim(),
        address: address.trim(),
        capacity,
        proposedBy: state.currentMemberId,
        autoApprove: mayApprove,
      });
      dispatch({ type: 'upsert-event', event });
      dispatch({
        type: 'push-toast',
        toast: {
          title: existing ? 'Gathering updated' : repeat!=='once' ? `${repeatCount} gatherings scheduled` : mayApprove ? 'Event scheduled' : 'Proposal sent',
          detail: mayApprove
            ? 'It is on the calendar and open for RSVPs.'
            : 'Somebody with approval rights will see it in the events space.',
          tone: 'success',
        },
      });
      onClose();
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the event.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    try {
      await deleteEvent(existing.id);
      dispatch({ type: 'remove-event', eventId: existing.id });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete the event.');
    }
  };

  return (
    <Modal
      title={existing ? 'Edit event' : 'Propose an event'}
      description={
        mayApprove
          ? 'You can approve events, so this goes straight onto the calendar.'
          : 'Members propose; the server team approves. Yours will wait for a decision.'
      }
      onClose={onClose}
      width={640}
    >
      <form
        className="addserver__form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p className="field__hint">Times are shown in {timezone}.{existing?.seriesId ? ' Editing changes this occurrence only.' : ''}</p>
        {!existing&&<div className="field"><label className="field__label" htmlFor="gathering-repeat">Repeat</label><select id="gathering-repeat" className="field__input" value={repeat} onChange={(e)=>setRepeat(e.target.value as typeof repeat)}><option value="once">Once</option><option value="weekly">Every week</option><option value="monthly">Every month</option></select>{repeat!=='once'&&<label className="field__hint">Number of occurrences <input type="number" min={2} max={12} value={repeatCount} onChange={(e)=>setRepeatCount(Number(e.target.value))}/></label>}</div>}
        <label className="field"><span className="field__label">Online meeting link (optional)</span><input className="field__input" type="url" placeholder="https://…" value={joinUrl} onChange={(e)=>setJoinUrl(e.target.value)}/></label>
        <label className="field">
          <span className="field__label">Title</span>
          <input
            className="field__input"
            value={title}
            autoFocus
            maxLength={100}
            placeholder="Thursday build night"
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>

        <div className="field">
          <span className="field__label">Blueprint</span>
          <div className="spacetypes">
            {BLUEPRINTS.map((option) => (
              <button
                key={option.id}
                type="button"
                className="spacetype"
                data-active={blueprint === option.id || undefined}
                onClick={() => setBlueprint(option.id)}
              >
                <span className="spacetype__label">{option.label}</span>
                <span className="spacetype__blurb">{option.blurb}</span>
              </button>
            ))}
          </div>
          <span className="field__hint">
            A blueprint is a ritual the server already knows how to run. Repeating one is what turns
            an audience into people who recognise each other.
          </span>
        </div>

        <label className="field">
          <span className="field__label">What happens</span>
          <textarea
            className="thread__answerinput"
            rows={3}
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
          />
        </label>

        <div className="eventeditor__row">
          <label className="field">
            <span className="field__label">Starts</span>
            <input
              className="field__input"
              type="datetime-local"
              value={startsAt}
              onChange={(event) => setStartsAt(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Minutes</span>
            <input
              className="field__input field__input--short"
              type="number"
              min={15}
              step={15}
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value) || 60)}
            />
          </label>
          <label className="field">
            <span className="field__label">Capacity</span>
            <input
              className="field__input field__input--short"
              type="number"
              min={1}
              value={capacity}
              onChange={(event) => setCapacity(Number(event.target.value) || 1)}
            />
          </label>
        </div>

        <div className="eventeditor__row">
          <label className="field">
            <span className="field__label">Venue</span>
            <input
              className="field__input"
              value={venue}
              onChange={(event) => setVenue(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Address</span>
            <input
              className="field__input"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          </label>
        </div>

        {state.chapters.length > 0 && (
          <div className="field">
            <span className="field__label">Chapter</span>
            <select
              className="field__input"
              value={chapterId ?? ''}
              onChange={(event) => setChapterId(event.target.value || null)}
            >
              <option value="">Not tied to a chapter</option>
              {state.chapters
                .filter((chapter) => chapter.serverId === server.id)
                .map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>
                    {chapter.name}
                  </option>
                ))}
            </select>
          </div>
        )}

        <p className="field__hint">
          Capacity is enforced when people RSVP: past it they join a waitlist, and the first person
          on it moves up automatically when somebody drops out.
        </p>

        {!mayPropose && (
          <p className="addserver__warning">
            Proposing an event needs the Propose events permission.
          </p>
        )}
        {error && <p className="addserver__error">{error}</p>}

        <div className="addserver__actions">
          {existing && (
            <Button type="button" variant="ghost" onClick={() => void remove()}>
              Delete
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            disabled={!title.trim() || !mayPropose || busy}
          >
            {mayApprove ? 'Schedule' : 'Send proposal'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
