import {useInbox} from '../inbox/InboxProvider';
import {
  CalendarBlankIcon,
  CaretDownIcon,
  CodeIcon,
  GearSixIcon,
  HeadphonesIcon,
  LifebuoyIcon,
  LockSimpleIcon,
  MicrophoneIcon,
  MicrophoneSlashIcon,
  PhoneDisconnectIcon,
  PlusIcon,
  PuzzlePieceIcon,
  RocketLaunchIcon,
  SparkleIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';

import { memberById } from '../../data/members';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { isRestricted } from '../../state/spaceAccess';
import { useStore } from '../../state/store';
import { activeSpaceId, visibleSpaces } from '../../state/selectors';
import type { Audience, PrimaryAction, Space } from '../../types/domain';
import { useContextMenu } from '../menu/ContextMenu';
import { spaceMenu } from '../menu/menus';
import { Avatar } from '../ui/Avatar';
import { IconButton } from '../ui/primitives';
import { AccountFooter } from './AccountFooter';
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
  const permissions = usePermissions();
  const {attention:inboxAttention}=useInbox();

  const server = serverById(state.activeServerId);
  const currentSpaceId = activeSpaceId(state);
  // Only what this member may see. A space they cannot view is not listed here
  // and its rows are refused by the database, so the two agree.
  const allVisible = visibleSpaces(state, server.id);
  const audience = allVisible.find((space) => space.id === currentSpaceId)?.audience ?? 'community';
  const spaces = allVisible.filter((space) => (space.audience ?? 'community') === audience);
  const categoryIds = new Set(server.categories.flatMap(category=>category.spaceIds));
  const ungrouped = spaces.filter(space=>!categoryIds.has(space.id));
  const hasTeam = allVisible.some((space) => space.audience === 'team');
  const chooseAudience = (next: Audience) => {
    const candidates = allVisible.filter((space) => (space.audience ?? 'community') === next);
    const remembered = state.lastSpaceByAudience[`${server.id}:${next}`];
    const target = candidates.find((space) => space.id === remembered) ?? candidates.find((space) => space.type === 'home') ?? candidates[0];
    if (target) dispatch({ type: 'select-space', spaceId: target.id });
  };

  const joinedRoom = state.joinedRoomSpaceId ? state.rooms[state.joinedRoomSpaceId] : null;
  const joinedSpace = allVisible.find((s) => s.id === state.joinedRoomSpaceId);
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

      {hasTeam && <div className="sidebar__audiences" role="group" aria-label="Team or community">
        {(['team', 'community'] as const).map((item) => {
          const own = allVisible.filter((space) => (space.audience ?? 'community') === item);
          const attention = state.currentMemberId==='demo-viewer' ? own.reduce((sum, space) => sum + (state.unread[space.id]?.mentions ?? 0), 0) : inboxAttention.filter(row=>row.server_id===server.id&&row.audience===item).reduce((sum,row)=>sum+Number(row.unread_count),0);
          const unread = own.some((space) => state.unread[space.id]?.hasUnread);
          return <button key={item} type="button" aria-pressed={audience === item} onClick={() => chooseAudience(item)}
            aria-label={`${item === 'team' ? 'Team' : 'Community'}${attention ? `, ${attention} items needing attention` : unread ? ', unread activity' : ''}`}>
            {item === 'team' ? 'Team' : 'Community'}
            {attention > 0 ? <span className="sidebar__attention" aria-hidden="true">{attention > 9 ? '9+' : attention}</span> : unread ? <span className="sidebar__unread-dot" aria-hidden="true" /> : null}
          </button>;
        })}
      </div>}
      <nav className="sidebar__nav" aria-label={`${server.name} ${server.terminology.spacePlural}`}>
        {ungrouped.length>0&&<section className="sidebar__category"><h2 className="sidebar__category-head">{audience==='team'?'Your workplace':'Spaces'}</h2>{permissions.can('manage.spaces')&&<IconButton label="Add a space" className="sidebar__category-add" onClick={()=>dispatch({type:'set-overlay',overlay:{kind:'space-editor',spaceId:null,categoryId:null}})}><PlusIcon size={14}/></IconButton>}<ul>{ungrouped.map(space=><SpaceRow key={space.id} space={space} active={space.id===currentSpaceId}/>)}</ul></section>}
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

          // A category whose spaces are all private to somebody else is not an
          // empty heading; it is not there at all.
          if (categorySpaces.length === 0) return null;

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
                      type: 'set-overlay',
                      overlay: { kind: 'space-editor', spaceId: null, categoryId: category.id },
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
        <button type="button" className="spacerow sidebar__library" onClick={()=>dispatch({type:'set-overlay',overlay:{kind:'space-library'}})}><PuzzlePieceIcon size={16}/><span>Custom Space Library</span></button>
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

      <AccountFooter />
    </div>
  );
}

function SpaceRow({ space, active }: { space: Space; active: boolean }) {
  const { state, dispatch } = useStore();
  const {attention:inboxAttention}=useInbox();
  const attention=state.currentMemberId==='demo-viewer'?(state.unread[space.id]?.mentions??0):inboxAttention.filter(row=>row.space_id===space.id).reduce((sum,row)=>sum+Number(row.unread_count),0);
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
        {isRestricted(space) && (
          <LockSimpleIcon
            size={11}
            weight="fill"
            className="spacerow__lock"
            aria-label="Private space"
          />
        )}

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
        {attention > 0 ? (
          <span className="spacerow__mentions">
            <span aria-hidden="true">{attention > 9 ? '9+' : attention}</span>
            <span className="sr-only">{attention} items needing attention</span>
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
