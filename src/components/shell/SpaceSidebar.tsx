import {
  CalendarBlankIcon,
  CaretDownIcon,
  CodeIcon,
  GearSixIcon,
  GithubLogoIcon,
  HeadphonesIcon,
  LifebuoyIcon,
  MicrophoneIcon,
  MicrophoneSlashIcon,
  PhoneDisconnectIcon,
  PlusIcon,
  RocketLaunchIcon,
  SignOutIcon,
  SparkleIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';

import { useAuth } from '../../auth/AuthContext';
import { memberById } from '../../data/members';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import { activeSpaceId, spacesForServer } from '../../state/selectors';
import type { PrimaryAction, Space } from '../../types/domain';
import { useContextMenu } from '../menu/ContextMenu';
import { spaceMenu } from '../menu/menus';
import { Avatar } from '../ui/Avatar';
import { IconButton } from '../ui/primitives';
import { SpaceIcon } from './spaceIcon';

const PRIMARY_ACTION_ICON: Record<PrimaryAction['icon'], ReactNode> = {
  rocket: <RocketLaunchIcon size={15} weight="fill" />,
  calendar: <CalendarBlankIcon size={15} weight="fill" />,
  lifebuoy: <LifebuoyIcon size={15} weight="fill" />,
  code: <CodeIcon size={15} weight="bold" />,
  sparkle: <SparkleIcon size={15} weight="fill" />,
};

export function SpaceSidebar() {
  const { state, dispatch } = useStore();
  const { user, pending: authPending, signOut } = useAuth();
  const { handler } = useContextMenu();
  const permissions = usePermissions();

  const server = serverById(state.activeServerId);
  const currentSpaceId = activeSpaceId(state);
  const spaces = spacesForServer(server.id);
  const me = memberById(state.currentMemberId);
  const accountName = me.displayName;
  const githubHandle = (user?.user_metadata.user_name as string | undefined) ?? me.githubHandle;
  const avatarUrl = me.avatarUrl ?? (user?.user_metadata.avatar_url as string | undefined);

  const joinedRoom = state.joinedRoomSpaceId ? state.rooms[state.joinedRoomSpaceId] : null;
  const joinedSpace = spaces.find((s) => s.id === state.joinedRoomSpaceId);
  const self = joinedRoom?.participants.find((p) => p.memberId === state.currentMemberId);

  const runPrimaryAction = () => {
    const action = server.primaryAction;
    if (action.kind === 'space' && action.targetId) {
      dispatch({ type: 'select-space', spaceId: action.targetId });
      return;
    }
    if (action.kind === 'repo' && action.targetId) {
      const target = spaces.find((s) => s.repositoryId === action.targetId);
      if (target) dispatch({ type: 'select-space', spaceId: target.id });
      return;
    }
    dispatch({ type: 'push-toast', toast: { title: action.label, tone: 'info' } });
  };

  return (
    <div className="sidebar">
      <header
        className="sidebar__banner"
        style={
          {
            '--banner-from': server.bannerGradient[0],
            '--banner-to': server.bannerGradient[1],
            backgroundImage: server.bannerUrl
              ? `linear-gradient(rgb(0 0 0 / 0.28), rgb(0 0 0 / 0.5)), url(${server.bannerUrl})`
              : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          } as React.CSSProperties
        }
      >
        <div className="sidebar__banner-row">
          <h1 className="sidebar__name">{server.name}</h1>
          <IconButton
            label="Server settings"
            onClick={() =>
              dispatch({ type: 'set-overlay', overlay: { kind: 'server-settings', tab: 'overview' } })
            }
          >
            <GearSixIcon size={16} />
          </IconButton>
        </div>
        <p className="sidebar__stats">
          <span className="sidebar__online">
            <span className="sidebar__dot" aria-hidden="true" />
            {server.onlineCount.toLocaleString('en-GB')} online
          </span>
          <span>{server.memberCount.toLocaleString('en-GB')} {server.terminology.memberPlural}</span>
        </p>
        <button type="button" className="sidebar__primary" onClick={runPrimaryAction}>
          {PRIMARY_ACTION_ICON[server.primaryAction.icon]}
          {server.primaryAction.label}
        </button>
      </header>

      <nav className="sidebar__nav" aria-label={`${server.name} ${server.terminology.spacePlural}`}>
        {server.categories.map((category) => {
          const collapsed = state.collapsedCategories[category.id] ?? false;
          const categorySpaces = category.spaceIds
            .map((id) => spaces.find((s) => s.id === id))
            .filter((s): s is Space => Boolean(s));

          // A collapsed category still shows anything unread, so collapsing
          // never hides the thing the indicator exists to surface.
          const shown = collapsed
            ? categorySpaces.filter(
                (s) => s.id === currentSpaceId || state.unread[s.id]?.hasUnread,
              )
            : categorySpaces;

          return (
            <section key={category.id} className="sidebar__category">
              <h2>
                <button
                  type="button"
                  className="sidebar__category-head"
                  aria-expanded={!collapsed}
                  onClick={() => dispatch({ type: 'toggle-category', categoryId: category.id })}
                >
                  <CaretDownIcon size={11} weight="bold" data-collapsed={collapsed || undefined} />
                  {category.name}
                </button>
              </h2>
              {permissions.can('manage.spaces') && !collapsed && (
                <IconButton
                  label={`Add a ${server.terminology.space} to ${category.name}`}
                  className="sidebar__category-add"
                  onClick={() =>
                    dispatch({
                      type: 'push-toast',
                      toast: { title: 'Space creation is not wired up in this prototype', tone: 'info' },
                    })
                  }
                >
                  <PlusIcon size={14} />
                </IconButton>
              )}

              <ul>
                {shown.map((space) => (
                  <SpaceRow key={space.id} space={space} active={space.id === currentSpaceId} />
                ))}
              </ul>
            </section>
          );
        })}
      </nav>

      {joinedRoom && joinedSpace && (
        <div className="sidebar__live" role="status">
          <div className="sidebar__live-head">
            <HeadphonesIcon size={14} weight="fill" />
            <span>Connected</span>
          </div>
          <p className="sidebar__live-space">
            {joinedSpace.name} <span>in {server.name}</span>
          </p>
          <div className="sidebar__live-controls">
            <IconButton
              label={self?.muted ? 'Unmute yourself' : 'Mute yourself'}
              active={self?.muted}
              onClick={() => dispatch({ type: 'toggle-self-mute' })}
            >
              {self?.muted ? <MicrophoneSlashIcon size={16} /> : <MicrophoneIcon size={16} />}
            </IconButton>
            <IconButton
              label="Leave the room"
              className="sidebar__live-leave"
              onClick={() => dispatch({ type: 'leave-room' })}
            >
              <PhoneDisconnectIcon size={16} />
            </IconButton>
          </div>
        </div>
      )}

      <footer className="sidebar__me">
        <div
          className="sidebar__me-identity"
          role="button"
          tabIndex={0}
          aria-label={`Edit profile, ${accountName}`}
          title="Edit your profile"
          onClick={() =>
            dispatch({ type: 'set-overlay', overlay: { kind: 'profile', memberId: state.currentMemberId } })
          }
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              dispatch({ type: 'set-overlay', overlay: { kind: 'profile', memberId: state.currentMemberId } });
            }
          }}
          onContextMenu={handler(() => ({
            title: accountName,
            items: [
              {
                id: 'inventory',
                label: 'Cosmetic inventory',
                onSelect: () => dispatch({ type: 'set-overlay', overlay: { kind: 'inventory' } }),
              },
              { kind: 'separator', id: 'sep' },
              {
                id: 'shortcuts',
                label: 'Keyboard shortcuts',
                shortcut: '⌘/',
                onSelect: () => dispatch({ type: 'set-overlay', overlay: { kind: 'shortcuts' } }),
              },
              {
                id: 'boundaries',
                label: 'What is mocked in this prototype',
                onSelect: () => dispatch({ type: 'set-overlay', overlay: { kind: 'boundaries' } }),
              },
            ],
          }))}
        >
          {avatarUrl ? (
            <img className="sidebar__account-avatar" src={avatarUrl} alt="" />
          ) : (
            <Avatar member={me} size={30} frameId={state.equipped.frameId} />
          )}
          <span className="sidebar__me-text">
            <span className="sidebar__me-name">{accountName}</span>
            <span className="sidebar__me-sub">
              <span className="sidebar__github-handle">
                <GithubLogoIcon size={12} weight="fill" />
                {githubHandle ? `@${githubHandle}` : 'GitHub'}
              </span>
            </span>
          </span>
        </div>
        <IconButton label="Sign out" disabled={authPending} onClick={() => void signOut()}>
          <SignOutIcon size={16} />
        </IconButton>
        <IconButton
          label="Cosmetics and inventory"
          onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'inventory' } })}
        >
          <SparkleIcon size={16} />
        </IconButton>
      </footer>
    </div>
  );
}

function SpaceRow({ space, active }: { space: Space; active: boolean }) {
  const { state, dispatch } = useStore();
  const { handler } = useContextMenu();
  const permissions = usePermissions(space.id);
  const unread = state.unread[space.id];
  const room = state.rooms[space.id];
  const isLive = Boolean(room);

  return (
    <li>
      <button
        type="button"
        className="spacerow"
        data-active={active || undefined}
        data-unread={(!active && unread?.hasUnread) || undefined}
        aria-current={active ? 'page' : undefined}
        onClick={() => dispatch({ type: 'select-space', spaceId: space.id })}
        onContextMenu={handler(() => spaceMenu(space, dispatch, permissions))}
      >
        <span className="spacerow__icon" aria-hidden="true">
          <SpaceIcon type={space.type} size={15} />
        </span>
        <span className="spacerow__name">{space.name}</span>

        {isLive && room?.state === 'open' && room.participants.length > 0 && (
          <span className="spacerow__count" title={`${room.participants.length} in the room`}>
            {room.participants.length}
          </span>
        )}
        {isLive && room?.state === 'closed' && (
          <span className="spacerow__closed" title="Room is closed">
            closed
          </span>
        )}
        {unread?.mentions ? (
          <span className="spacerow__mentions">
            {unread.mentions}
            <span className="sr-only"> mentions</span>
          </span>
        ) : null}
      </button>

      {/* Live rooms show who is inside without needing to open the space. */}
      {isLive && room && room.participants.length > 0 && (
        <ul className="spacerow__participants">
          {room.participants.slice(0, 6).map((participant) => {
            const member = memberById(participant.memberId);
            return (
              <li key={participant.memberId}>
                <Avatar member={member} size={20} presence={false} />
                <span className="spacerow__participant-name">{member.displayName}</span>
                {participant.muted && (
                  <MicrophoneSlashIcon size={12} aria-label="Muted" className="spacerow__muted" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}
