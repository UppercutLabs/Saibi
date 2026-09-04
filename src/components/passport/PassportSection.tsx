import { serverById } from '../../data/servers';
import { useStore } from '../../state/store';
import { passportOf, showcaseOf, stampById } from '../../state/selectors';
import { SHOWCASE_LIMIT, type ID, type Stamp as StampModel } from '../../types/domain';
import { PassportWord, Stamp } from './Stamp';
import './passport.css';

function provenance(stamp: StampModel, awardedAt: string): string {
  // The server may be gone; the name it had when the stamp was cut is not.
  const server = stamp.serverId ? serverById(stamp.serverId) : undefined;
  const when = new Date(awardedAt).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
  return `${server?.name || stamp.issuer || 'Saibi'} · ${when}`;
}

/**
 * The passport itself, on the full profile.
 *
 * Reading somebody else's, it is a record: every stamp they hold, wherever they
 * earned it. Reading your own, it is also the editor — clicking a stamp puts it
 * on the mini profile or takes it off, because a separate "manage showcase"
 * screen would be one place too many to keep five choices.
 */
export function PassportSection({ memberId }: { memberId: ID }) {
  const { state, dispatch } = useStore();
  const isSelf = memberId === state.currentMemberId;

  const held = passportOf(state, memberId);
  const shown = showcaseOf(state, memberId).map((stamp) => stamp.id);
  const full = shown.length >= SHOWCASE_LIMIT;

  return (
    <section className="profile__section" style={{ gridColumn: '1 / -1' }}>
      <div className="passport__head">
        <h3>
          <PassportWord />
        </h3>
        {held.length > 0 && (
          <span className="passport__count" data-full={full || undefined}>
            {held.length} collected · {shown.length}/{SHOWCASE_LIMIT} on show
          </span>
        )}
      </div>

      <div className="passport">
        {held.length === 0 ? (
          <p className="passport__empty">
            {isSelf
              ? 'No stamps yet. RSVP to something, turn up, and whoever runs the door will stamp you in.'
              : 'This page is still empty.'}
          </p>
        ) : (
          <div className="passport__grid">
            {held.map((entry) => {
              const stamp = stampById(state, entry.stampId);
              if (!stamp) return null;
              const on = shown.includes(stamp.id);
              return (
                <div key={entry.stampId} className="passport__cell">
                  <Stamp
                    stamp={stamp}
                    size={92}
                    selected={on}
                    detail={provenance(stamp, entry.awardedAt)}
                    label={
                      isSelf
                        ? `${stamp.name}. ${on ? 'On show. Select to take it off.' : 'Select to put it on show.'}`
                        : stamp.name
                    }
                    onClick={
                      isSelf && (on || !full)
                        ? () => dispatch({ type: 'toggle-showcase-stamp', stampId: stamp.id })
                        : undefined
                    }
                  />
                  <span className="passport__caption">
                    {on ? 'On show' : provenance(stamp, entry.awardedAt)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="profilecard__note">
        {isSelf
          ? `A stamp is awarded at the door by whoever ran the event, never by you. Pick up to ${SHOWCASE_LIMIT} for your mini profile — take one off to make room for another.`
          : 'Stamps travel with the person. Unlike reputation, a stamp earned in one community still shows in every other.'}
      </p>
    </section>
  );
}

/** The five-stamp row on the compact profile card. */
export function PassportShowcase({ memberId }: { memberId: ID }) {
  const { state } = useStore();
  const shown = showcaseOf(state, memberId);
  const held = passportOf(state, memberId);
  const earnedAt = new Map(held.map((entry) => [entry.stampId, entry.awardedAt]));
  if (shown.length === 0) return null;

  return (
    <div className="profilecard__section">
      <p className="profilecard__label">
        <PassportWord suffix="Showcase" />
      </p>
      <div className="showcase showcase--card">
        {shown.map((stamp) => (
          <Stamp
            key={stamp.id}
            stamp={stamp}
            size={52}
            detail={provenance(stamp, earnedAt.get(stamp.id) ?? stamp.issuedOn)}
          />
        ))}
      </div>
      {held.length > shown.length && (
        <p className="profilecard__note">
          {held.length} stamps collected in all.
        </p>
      )}
    </div>
  );
}
