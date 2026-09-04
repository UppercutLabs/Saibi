import { useMemo, useState } from 'react';
import { CheckCircleIcon, MagnifyingGlassIcon, SealIcon } from '@phosphor-icons/react';

import { checkIn } from '../../adapters/passport';
import { members as allMembers, memberById } from '../../data/members';
import { usePermissions } from '../../hooks/usePermissions';
import { membershipOf, stampForEvent } from '../../state/selectors';
import { useStore } from '../../state/store';
import type { ID, StampShape } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, Modal } from '../ui/primitives';
import { Stamp, PassportWord } from './Stamp';
// The door borrows the shared field styles rather than restating them.
import '../settings/roles.css';
import './passport.css';

const SHAPES: { id: StampShape; label: string }[] = [
  { id: 'round', label: 'Round' },
  { id: 'oval', label: 'Oval' },
  { id: 'shield', label: 'Shield' },
  { id: 'hex', label: 'Hexagon' },
  { id: 'diamond', label: 'Diamond' },
];

/**
 * The door.
 *
 * RSVPs are intentions; this is the register of who actually walked in. Only
 * the person running the event can open it, and the act of ticking somebody off
 * is the act that puts the stamp in their passport — there is no second screen
 * where stamps are handed out, because a stamp nobody had to turn up for is not
 * worth collecting.
 */
export function DoorModal({ eventId, onClose }: { eventId: ID; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const permissions = usePermissions();
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<ID | null>(null);
  const [error, setError] = useState<string | null>(null);

  const event = state.events.find((candidate) => candidate.id === eventId);
  const stamp = stampForEvent(state, eventId);

  const mayRun =
    !!event &&
    (event.hostId === state.currentMemberId ||
      event.proposedById === state.currentMemberId ||
      permissions.can('events.checkIn') ||
      permissions.can('events.approve'));

  const expected = useMemo(() => {
    if (!event) return [];
    const ids = [...new Set([...event.attendeeIds, ...event.waitlistIds, ...event.attendedIds])];
    return ids
      .map((id) => memberById(id))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [event]);

  // Somebody who never RSVPed still turns up. They are only offered once the
  // register has been searched, so the list stays the guest list by default.
  const walkIns = useMemo(() => {
    if (!event || query.trim().length < 2) return [];
    const known = new Set(expected.map((member) => member.id));
    const needle = query.trim().toLowerCase();
    return allMembers
      .filter((member) => !known.has(member.id))
      .filter((member) => membershipOf(member.id, event.serverId))
      .filter(
        (member) =>
          member.displayName.toLowerCase().includes(needle) ||
          member.handle.toLowerCase().includes(needle),
      )
      .slice(0, 6);
  }, [event, expected, query]);

  if (!event) return null;

  const needle = query.trim().toLowerCase();
  const listed = needle
    ? expected.filter(
        (member) =>
          member.displayName.toLowerCase().includes(needle) ||
          member.handle.toLowerCase().includes(needle),
      )
    : expected;

  const stamped = event.attendedIds.length;

  const register = async (memberId: ID, attended: boolean) => {
    if (!stamp) {
      setError('This event has no stamp yet. Reload and try again.');
      return;
    }
    setBusyId(memberId);
    setError(null);
    try {
      const stampId = await checkIn(event.id, memberId, attended);
      dispatch({
        type: 'set-attendance',
        eventId: event.id,
        memberId,
        stampId: stampId ?? stamp.id,
        attended,
      });
      if (attended) {
        dispatch({
          type: 'push-toast',
          toast: {
            title: `${memberById(memberId).displayName} stamped in`,
            detail: `${stamp.name} is now in their passport.`,
            tone: 'success',
          },
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not register that.');
    } finally {
      setBusyId(null);
    }
  };

  const restyle = (patch: Partial<{ shape: StampShape; ink: string; glyph: string }>) => {
    if (!stamp) return;
    dispatch({ type: 'upsert-stamp', stamp: { ...stamp, ...patch } });
  };

  return (
    <Modal
      title="Run the door"
      description={
        mayRun
          ? 'Register the people who actually turned up. Each one is stamped as you go.'
          : 'Only the host, or somebody who can run the door, may register attendance.'
      }
      onClose={onClose}
      width={640}
    >
      <div className="door__lead">
        {stamp ? (
          <Stamp stamp={stamp} size={116} detail={event.venue} />
        ) : (
          <SealIcon size={64} />
        )}
        <div className="door__leadtext">
          <p className="door__title">{event.title}</p>
          <p className="door__sub">
            {event.venue}. Everybody registered here collects the{' '}
            <strong>{stamp?.name ?? event.title}</strong> stamp in their <PassportWord />.
          </p>
          <p className="door__tally">
            {stamped}
            <span> of {expected.length} expected stamped in</span>
          </p>
        </div>
      </div>

      {stamp && mayRun && (
        <div className="door__design">
          <div className="field">
            <span className="field__label">Shape</span>
            <div className="door__shapes">
              {SHAPES.map((shape) => (
                <button
                  key={shape.id}
                  type="button"
                  className="door__shape"
                  data-active={stamp.shape === shape.id || undefined}
                  aria-label={shape.label}
                  aria-pressed={stamp.shape === shape.id}
                  onClick={() => restyle({ shape: shape.id })}
                >
                  <ShapeGlyph shape={shape.id} />
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span className="field__label">Ink</span>
            <input
              className="door__ink"
              type="color"
              value={stamp.ink}
              aria-label="Stamp ink colour"
              onChange={(input) => restyle({ ink: input.target.value })}
            />
          </label>
          <label className="field">
            <span className="field__label">Monogram</span>
            <input
              className="field__input field__input--short"
              value={stamp.glyph}
              maxLength={4}
              placeholder="none"
              onChange={(input) => restyle({ glyph: input.target.value.toUpperCase() })}
            />
          </label>
        </div>
      )}

      <label className="field door__search">
        <span className="field__label">
          <MagnifyingGlassIcon size={12} /> Find somebody
        </span>
        <input
          className="field__input"
          value={query}
          placeholder="Name or handle"
          onChange={(input) => setQuery(input.target.value)}
        />
      </label>

      <div className="door__list">
        {listed.map((member) => {
          const attended = event.attendedIds.includes(member.id);
          const waiting = event.waitlistIds.includes(member.id);
          return (
            <div key={member.id} className="door__row" data-stamped={attended || undefined}>
              <Avatar member={member} size={30} presence={false} />
              <div className="door__who">
                <p className="door__name">{member.displayName}</p>
                <p className="door__state">
                  {attended
                    ? 'Stamped in'
                    : waiting
                      ? 'On the waiting list'
                      : 'RSVPed'}
                </p>
              </div>
              {attended ? (
                <>
                  <CheckCircleIcon size={18} weight="fill" color="var(--positive)" />
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!mayRun || busyId === member.id}
                    onClick={() => void register(member.id, false)}
                  >
                    Undo
                  </Button>
                </>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  loading={busyId === member.id}
                  disabled={!mayRun || busyId === member.id}
                  onClick={() => void register(member.id, true)}
                >
                  Stamp in
                </Button>
              )}
            </div>
          );
        })}

        {listed.length === 0 && walkIns.length === 0 && (
          <p className="door__state" style={{ padding: 'var(--space-5)' }}>
            Nobody here by that name.
          </p>
        )}

        {walkIns.map((member) => (
          <div key={member.id} className="door__row">
            <Avatar member={member} size={30} presence={false} />
            <div className="door__who">
              <p className="door__name">{member.displayName}</p>
              <p className="door__state">Did not RSVP</p>
            </div>
            <Chip tone="warning">Walk-in</Chip>
            <Button
              variant="secondary"
              size="sm"
              loading={busyId === member.id}
              disabled={!mayRun || busyId === member.id}
              onClick={() => void register(member.id, true)}
            >
              Stamp in
            </Button>
          </div>
        ))}
      </div>

      {error && <p className="addserver__error">{error}</p>}
    </Modal>
  );
}

/** A miniature of each silhouette, for the shape picker. */
function ShapeGlyph({ shape }: { shape: StampShape }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 12 };
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {shape === 'round' && <circle cx="50" cy="50" r="42" {...common} />}
      {shape === 'oval' && <ellipse cx="50" cy="50" rx="44" ry="33" {...common} />}
      {shape === 'shield' && (
        <path d="M10 12 H90 V50 C90 72 74 84 50 92 C26 84 10 72 10 50 Z" {...common} />
      )}
      {shape === 'hex' && <path d="M28 8 H72 L94 50 L72 92 H28 L6 50 Z" {...common} />}
      {shape === 'diamond' && <path d="M50 6 L94 50 L50 94 L6 50 Z" {...common} />}
    </svg>
  );
}
