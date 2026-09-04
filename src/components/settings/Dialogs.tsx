
import { MOCK_BOUNDARIES } from '../../adapters';
import { spaceById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import { rolesForServer } from '../../state/selectors';
import {
  ALL_PERMISSIONS,
  PERMISSION_LABELS,
  type ID,
  type PermissionKey,
  type PermissionOverride,
} from '../../types/domain';
import { PendingBar } from './PendingBar';
import { useOverrideDraft } from './useOverrideDraft';
import { Chip, Modal } from '../ui/primitives';
import './settings.css';

/**
 * Every boundary that would become a network call in a real client. The list is
 * the same array the adapters export, so the interface cannot claim something
 * is mocked when it is not, or miss one that is.
 */
export function BoundariesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="What is mocked in this prototype"
      description="This is a frontend build. Everything below is local state or a fixture behind a typed adapter, ready for a real service to replace it."
      onClose={onClose}
      width={760}
    >
      {MOCK_BOUNDARIES.map((boundary) => (
        <div key={boundary.id} className="boundary">
          <p className="boundary__label">{boundary.label}</p>
          <div>
            <p className="boundary__today">{boundary.today}</p>
            <p className="boundary__replacement">{boundary.replacement}</p>
          </div>
        </div>
      ))}
    </Modal>
  );
}

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Keyboard"
      description="Every action in a right-click menu is reachable without a pointer. The menu itself opens from the keyboard, and the shortcuts below cover the rest."
      onClose={onClose}
      width={720}
    >
      <div className="shortcuts">
        <section>
          <h3>Anywhere</h3>
          <ul>
            <li>
              Search this server
              <span>
                <kbd>⌘</kbd>
                <kbd>K</kbd>
              </span>
            </li>
            <li>
              Open the context menu on the focused item
              <span>
                <kbd>Shift</kbd>
                <kbd>F10</kbd>
              </span>
            </li>
            <li>
              Open the context menu, alternative
              <span>
                <kbd>Menu</kbd>
              </span>
            </li>
            <li>
              Keep the browser's own menu
              <span>
                <kbd>Shift</kbd> + right click
              </span>
            </li>
            <li>
              Close a dialog, menu or card
              <span>
                <kbd>Esc</kbd>
              </span>
            </li>
            <li>
              Toggle the details panel
              <span>
                <kbd>⌘</kbd>
                <kbd>\</kbd>
              </span>
            </li>
          </ul>
        </section>

        <section>
          <h3>Inside a menu</h3>
          <ul>
            <li>
              Move between items
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd>
              </span>
            </li>
            <li>
              First or last item
              <span>
                <kbd>Home</kbd>
                <kbd>End</kbd>
              </span>
            </li>
            <li>
              Run the highlighted item
              <span>
                <kbd>Enter</kbd>
              </span>
            </li>
          </ul>

          <h3 style={{ marginTop: 'var(--space-7)' }}>Reading a space</h3>
          <ul>
            <li>
              Move through messages
              <span>
                <kbd>Tab</kbd>
              </span>
            </li>
            <li>
              Line actions in a code block
              <span>
                <kbd>Tab</kbd> to the line number, <kbd>Enter</kbd>
              </span>
            </li>
            <li>
              Move between tabs
              <span>
                <kbd>←</kbd>
                <kbd>→</kbd>
              </span>
            </li>
          </ul>
        </section>
      </div>
    </Modal>
  );
}

/**
 * Space permissions, showing inheritance honestly: every permission resolves
 * from the server unless this space overrides it, and the overridden rows say
 * so rather than presenting a flat list that hides where a value came from.
 */
export function SpacePermissionsModal({ spaceId, onClose }: { spaceId: ID; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const space = spaceById(spaceId);
  const permissions = usePermissions(spaceId);
  const roles = rolesForServer(state.activeServerId);
  const draft = useOverrideDraft();

  if (!space) return null;

  const mayEdit = permissions.can('manage.spaces');
  // Everything below reads the staged overrides, so the grid answers to the
  // clicks made in it rather than to what has been written so far.
  const staged = draft.overridesFor(space);

  // Closing with edits in hand throws them away, so it says so rather than
  // letting them vanish quietly.
  const closeAndSay = () => {
    if (draft.pending > 0) {
      dispatch({
        type: 'push-toast',
        toast: { title: 'Unsaved permission changes discarded', tone: 'info' },
      });
    }
    onClose();
  };

  /**
   * An override cycles inherit → allow → deny → inherit. Three states in one
   * control, because that is exactly the model: a space either says nothing
   * about a permission, or it says one specific thing.
   */
  const cycle = (permission: PermissionKey, roleId: ID | null) => {
    const current = staged.find((o) => o.permission === permission && o.roleId === roleId);
    const rest = staged.filter(
      (o) => !(o.permission === permission && o.roleId === roleId),
    );
    const next: PermissionOverride[] =
      current === undefined
        ? [...rest, { permission, roleId, effect: 'allow' }]
        : current.effect === 'allow'
          ? [...rest, { permission, roleId, effect: 'deny' }]
          : rest;

    draft.stage(space, next);
  };

  const effectFor = (permission: PermissionKey, roleId: ID | null) =>
    staged.find((o) => o.permission === permission && o.roleId === roleId)?.effect ?? 'inherit';

  return (
    <Modal
      title={`Permissions in ${space.name}`}
      description="Permissions inherit from the server. A space overrides only what it needs to, and everything else follows the server."
      onClose={closeAndSay}
      width={860}
    >
      <table className="permtable">
        <thead>
          <tr>
            <th>Permission</th>
            <th>You</th>
            <th>Where it comes from</th>
          </tr>
        </thead>
        <tbody>
          {ALL_PERMISSIONS.map((permission) => {
            const overridden = permissions.overridden.includes(permission);
            const override = space.permissionOverrides.find((o) => o.permission === permission);
            return (
              <tr key={permission} data-overridden={overridden || undefined}>
                <td>{PERMISSION_LABELS[permission]}</td>
                <td>
                  {permissions.can(permission) ? (
                    <Chip tone="positive">Allowed</Chip>
                  ) : (
                    <Chip tone="neutral">Not allowed</Chip>
                  )}
                </td>
                <td className="permtable__source">
                  {override ? (
                    <>
                      This space {override.effect === 'allow' ? 'allows' : 'denies'} it for{' '}
                      {override.roleId
                        ? (roles.find((r) => r.id === override.roleId)?.name ?? 'a role')
                        : 'everyone'}
                      {space.permissionOverrides.filter((o) => o.permission === permission).length >
                        1 && ', with a role-level exception above it'}
                    </>
                  ) : (
                    'Inherited from the server'
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {permissions.previewing && (
        <p className="settings__hint" style={{ marginTop: 'var(--space-6)' }}>
          You are previewing a role, so this table shows what that role would see rather than your
          own permissions.
        </p>
      )}

      {mayEdit && (
        <section className="overrides">
          <h3>Override for this space</h3>
          <p className="settings__hint">
            Click a cell to cycle it: inherited, allowed, denied. @everyone applies first and a
            higher role wins, so denying everyone and re-allowing one role is how a read-only space
            is built. Nothing is written until you save.
          </p>

          <div className="overrides__scroll">
            <table className="permtable overrides__table" aria-busy={draft.saving}>
              <thead>
                <tr>
                  <th>Permission</th>
                  <th>@everyone</th>
                  {roles.map((role) => (
                    <th key={role.id}>{role.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ALL_PERMISSIONS.map((permission) => (
                  <tr key={permission}>
                    <td>{PERMISSION_LABELS[permission]}</td>
                    {[null, ...roles.map((role) => role.id)].map((roleId) => {
                      const effect = effectFor(permission, roleId);
                      return (
                        <td key={roleId ?? 'everyone'}>
                          <button
                            type="button"
                            className="overrides__cell"
                            data-effect={effect}
                            disabled={draft.saving}
                            aria-label={`${PERMISSION_LABELS[permission]} for ${
                              roleId ? (roles.find((r) => r.id === roleId)?.name ?? 'role') : 'everyone'
                            }: ${effect}`}
                            onClick={() => cycle(permission, roleId)}
                          >
                            {effect === 'allow' ? '✓' : effect === 'deny' ? '✕' : '–'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PendingBar draft={draft} />
        </section>
      )}
    </Modal>
  );
}
