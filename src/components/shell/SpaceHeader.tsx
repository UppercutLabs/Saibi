import { serverById } from '../../data/servers';
import { useInbox } from '../inbox/InboxProvider';
import {
  BellIcon,
  BookmarksIcon,
  EyeIcon,
  KeyboardIcon,
  LockSimpleIcon,
  MagnifyingGlassIcon,
  PushPinIcon,
  SidebarSimpleIcon,
  UsersThreeIcon,
  ListIcon,
} from '@phosphor-icons/react';

import { usePermissions } from '../../hooks/usePermissions';
import { isRestricted } from '../../state/spaceAccess';
import { useStore } from '../../state/store';
import { rolesForServer } from '../../state/selectors';
import type { Space } from '../../types/domain';
import { useContextMenu } from '../menu/ContextMenu';
import { spaceMenu } from '../menu/menus';
import { Chip, IconButton } from '../ui/primitives';
import { SPACE_TYPE_LABEL, SpaceIcon } from './spaceIcon';

export function SpaceHeader({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const { count } = useInbox();
  const { handler } = useContextMenu();
  const permissions = usePermissions(space.id);
  const roles = rolesForServer(state.activeServerId);
  const previewRole = state.viewAsRoleId ? roles.find((r) => r.id === state.viewAsRoleId) : null;

  return (
    <header className="spacehead" onContextMenu={handler(() => spaceMenu(space, dispatch, permissions))}>
      <IconButton label="Open navigation" className="spacehead__mobile-menu" onClick={() => dispatch({ type: 'toggle-mobile-navigation' })}>
        <ListIcon size={19} />
      </IconButton>
      <span className="spacehead__icon" aria-hidden="true">
        <SpaceIcon type={space.type} size={18} />
      </span>
      <h2 className="spacehead__name">{space.name}</h2>
      <Chip>{SPACE_TYPE_LABEL[space.type]}</Chip>
      {isRestricted(space) && (
        <Chip tone="warning">
          <LockSimpleIcon size={11} weight="fill" /> Private
        </Chip>
      )}
      <span className="spacehead__divider" role="presentation" />
      <p className="spacehead__topic">{space.topic}</p>

      <div className="spacehead__tools">
        {/* Permission preview. Real products ship this as an admin tool; here it
         * is the fastest way to see that every gated control is genuinely
         * gated rather than always on. */}
        {serverById(space.serverId).ownerId===state.currentMemberId && <label className="spacehead__viewas">
          <EyeIcon size={14} />
          <span className="sr-only">Preview the interface as a role</span>
          <select
            value={state.viewAsRoleId ?? ''}
            onChange={(event) =>
              dispatch({ type: 'set-view-as', roleId: event.target.value || null })
            }
          >
            <option value="">View as yourself</option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                View as {role.name}
              </option>
            ))}
          </select>
        </label>}

        {previewRole && <Chip tone="warning">Previewing {previewRole.name}</Chip>}

        <button
          type="button"
          className="spacehead__search"
          onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'search' } })}
        >
          <MagnifyingGlassIcon size={14} />
          <span>Search</span>
          <kbd>⌘K</kbd>
        </button>

        {space.type === 'chat' && <IconButton label="Pinned messages" onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'pinned-messages', spaceId: space.id } })}>
          <PushPinIcon size={17} />
        </IconButton>}
        <IconButton label="Your collections and weekly catch-up" onClick={()=>dispatch({type:'set-overlay',overlay:{kind:'collections'}})}><BookmarksIcon size={17}/></IconButton>
        <IconButton style={{position: 'relative'}} label={`Your inbox${count ? `, ${count} unread` : ''}`} onClick={() => dispatch({type:'set-overlay',overlay:{kind:'inbox'}})}>
          <BellIcon size={17} />{count > 0 && <span className="inbox-badge" aria-hidden="true">{count > 9 ? '9+' : count}</span>}
        </IconButton>
        {!['admin', 'home', 'updates'].includes(space.type) && <IconButton
          label="Keyboard shortcuts"
          onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'shortcuts' } })}
        >
          <KeyboardIcon size={17} />
        </IconButton>}
        <IconButton
          label={state.rightPanelOpen ? 'Close the details panel' : 'Open the details panel'}
          active={state.rightPanelOpen}
          onClick={() => dispatch({ type: 'toggle-panel' })}
        >
          {space.type === 'chat' ? <UsersThreeIcon size={17} /> : <SidebarSimpleIcon size={17} />}
        </IconButton>
      </div>
    </header>
  );
}
