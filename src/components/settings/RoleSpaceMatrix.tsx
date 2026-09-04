import { useState } from 'react';
import { LockSimpleIcon } from '@phosphor-icons/react';

import { setSpaceOverrides } from '../../adapters/shell';
import { patchSpace } from '../../data/servers';
import { accessFor, withAccess } from '../../state/spaceAccess';
import { useStore } from '../../state/store';
import { visibleSpaces } from '../../state/selectors';
import {
  SPACE_ACCESS_HINTS,
  SPACE_ACCESS_LABELS,
  type ID,
  type Role,
  type Space,
  type SpaceAccess,
} from '../../types/domain';
import { SpaceIcon } from '../shell/spaceIcon';
import { Chip } from '../ui/primitives';
import './settings.css';

const STATES: SpaceAccess[] = ['none', 'read', 'write'];

/**
 * What a role may do in each space.
 *
 * The same three states the space editor writes, chosen from the role's side —
 * which is where somebody who has just created a role actually is. Nothing new
 * is stored: each choice writes `space.view` and `message.send` overrides onto
 * that space, so this and the per-space editor are two views of one thing.
 */
export function RoleSpaceMatrix({ role, editable }: { role: Role; editable: boolean }) {
  const { state, dispatch, reload } = useStore();
  const [busyId, setBusyId] = useState<ID | null>(null);

  // Only spaces the editor can see themselves. Handing somebody a switch for a
  // space that is private to a role above them would be a way to read its name.
  const spaces = visibleSpaces(state, role.serverId);

  const set = async (space: Space, access: SpaceAccess) => {
    if (!editable || accessFor(space, role) === access) return;
    const next = withAccess(space, role, access);

    setBusyId(space.id);
    // Applied locally first so the row does not sit still while it lands; the
    // reload below is what makes it true for everybody else.
    patchSpace(space.id, { permissionOverrides: next });
    dispatch({ type: 'revise' });

    try {
      await setSpaceOverrides(space.id, next);
      reload();
    } catch (error) {
      patchSpace(space.id, { permissionOverrides: space.permissionOverrides });
      dispatch({
        type: 'push-toast',
        toast: {
          title: `Could not change access to ${space.name}`,
          detail: error instanceof Error ? error.message : undefined,
          tone: 'warning',
        },
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="roleedit__body">
      <p className="settings__hint">
        What <strong>{role.name}</strong> can do in each {' '}
        {spaces.length === 1 ? 'space' : 'space'}. A space set to no access is not listed for this
        role and its messages are refused by the database, not merely hidden.
      </p>

      <ul className="spacematrix">
        {spaces.map((space) => {
          const current = accessFor(space, role);
          return (
            <li key={space.id} className="spacematrix__row" data-busy={busyId === space.id || undefined}>
              <span className="spacematrix__space">
                <span className="spacematrix__icon" aria-hidden="true">
                  <SpaceIcon type={space.type} size={14} />
                </span>
                <span className="spacematrix__name">{space.name}</span>
                {current === 'none' && (
                  <Chip tone="warning">
                    <LockSimpleIcon size={10} weight="fill" /> Hidden
                  </Chip>
                )}
              </span>

              <div
                className="spacematrix__states"
                role="radiogroup"
                aria-label={`${role.name} access to ${space.name}`}
              >
                {STATES.map((access) => (
                  <button
                    key={access}
                    type="button"
                    role="radio"
                    aria-checked={current === access}
                    className="spacematrix__state"
                    data-active={current === access || undefined}
                    disabled={!editable || busyId !== null}
                    title={SPACE_ACCESS_HINTS[access]}
                    onClick={() => void set(space, access)}
                  >
                    {SPACE_ACCESS_LABELS[access]}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      {spaces.length === 0 && (
        <p className="settings__hint">This server has no spaces yet.</p>
      )}

      <p className="settings__hint">
        A member holds several roles at once, and the highest-ranked one decides. Setting a role to
        no access does not hide a space from somebody who also holds a role that can see it.
      </p>
    </div>
  );
}
