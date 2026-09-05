import { ChatCircleDotsIcon, CompassIcon, PlusIcon } from '@phosphor-icons/react';

import { leaveServer } from '../../adapters/shell';
import { ORBIT_SERVER_ID } from '../../data/orbit';
import { servers } from '../../data/servers';
import { useTheme } from '../../hooks/useTheme';
import { useStore } from '../../state/store';
import { directUnreadTotal, visibleSpaces } from '../../state/selectors';
import { useContextMenu } from '../menu/ContextMenu';
import { ServerMark } from './ServerMark';

/**
 * The server rail.
 *
 * Unread state is shown the ordinary way: a pill on the left edge for anything
 * unread, a counted badge for direct mentions. No summary stands in for it.
 */
export function ServerRail() {
  const { state, dispatch, reload } = useStore();
  const { handler } = useContextMenu();
  // The mark has a light and a dark cut; pick the one the active theme needs.
  const theme = useTheme();
  const mark = theme.appearance === 'light' ? '/saibi-icon-light.png' : '/saibi-icon-dark.png';

  const directUnread = directUnreadTotal(state);

  const unreadFor = (serverId: string) => {
    // Counting a space the member cannot open would put a badge on the rail
    // that nothing they can reach explains.
    const own = visibleSpaces(state, serverId);
    let hasUnread = false;
    let mentions = 0;
    for (const space of own) {
      const unread = state.unread[space.id];
      if (!unread) continue;
      if (unread.hasUnread) hasUnread = true;
      mentions += unread.mentions;
    }
    return { hasUnread, mentions };
  };

  return (
    <nav className="rail" aria-label="Servers">
      <a className="rail__brand" href="#main" title="Saibi">
        <img src={mark} alt="Saibi" width={28} height={19} />
      </a>

      {/* Private conversations sit above the servers because they belong to
       * none of them. Selecting one leaves the current server selected
       * underneath, so coming back lands where it left off. */}
      <button
        type="button"
        className="rail__utility rail__dm"
        data-active={state.scope === 'direct' || undefined}
        aria-current={state.scope === 'direct' ? 'true' : undefined}
        aria-label={`Direct messages${directUnread > 0 ? `, ${directUnread} unread` : ''}`}
        onClick={() => dispatch({ type: 'set-scope', scope: 'direct' })}
      >
        <ChatCircleDotsIcon size={18} weight={state.scope === 'direct' ? 'fill' : 'regular'} />
        {directUnread > 0 && (
          <span className="rail__mentions rail__mentions--dm" aria-hidden="true">
            {directUnread}
          </span>
        )}
        <span className="rail__tooltip" role="tooltip">
          Direct messages
        </span>
      </button>

      <div className="rail__rule" role="presentation" />

      <ul className="rail__list">
        {servers.map((server) => {
          const active = state.scope === 'server' && server.id === state.activeServerId;
          const { hasUnread, mentions } = unreadFor(server.id);
          return (
            <li key={server.id} className="rail__item">
              <span
                className="rail__pip"
                data-state={active ? 'active' : hasUnread ? 'unread' : 'idle'}
                aria-hidden="true"
              />
              <button
                type="button"
                className="rail__server"
                data-active={active || undefined}
                style={{ '--server-color': server.iconColor } as React.CSSProperties}
                aria-current={active ? 'true' : undefined}
                aria-label={`${server.name}${mentions > 0 ? `, ${mentions} mentions` : hasUnread ? ', unread' : ''}`}
                onClick={() => dispatch({ type: 'select-server', serverId: server.id })}
                onContextMenu={handler(() => ({
                  title: server.name,
                  items: [
                    {
                      id: 'open',
                      label: 'Open server',
                      onSelect: () => dispatch({ type: 'select-server', serverId: server.id }),
                    },
                    {
                      id: 'settings',
                      label: 'Server settings',
                      onSelect: () => {
                        dispatch({ type: 'select-server', serverId: server.id });
                        dispatch({
                          type: 'set-overlay',
                          overlay: { kind: 'server-settings', tab: 'overview' },
                        });
                      },
                    },
                    { kind: 'separator', id: 'sep' },
                    {
                      id: 'copy',
                      label: 'Copy invite link',
                      onSelect: () =>
                        dispatch({
                          type: 'push-toast',
                          toast: {
                            title: 'Invite link copied',
                            detail: `saibi.app/${server.tag.toLowerCase()}`,
                            tone: 'success',
                          },
                        }),
                    },
                    {
                      id: 'leave',
                      label: 'Leave server',
                      danger: true,
                      // The owner's membership is the server's anchor and the
                      // policy refuses to delete it, so the menu says so first
                      // rather than letting the click fail.
                      disabled: server.ownerId === state.currentMemberId,
                      disabledReason: 'You own this server. Close it in server settings instead.',
                      onSelect: () => {
                        void leaveServer(server.id, state.currentMemberId)
                          .then(() => {
                            dispatch({
                              type: 'push-toast',
                              toast: { title: `Left ${server.name}`, tone: 'info' },
                            });
                            reload();
                          })
                          .catch((error: unknown) => {
                            dispatch({
                              type: 'push-toast',
                              toast: {
                                title: 'Could not leave',
                                detail: error instanceof Error ? error.message : undefined,
                                tone: 'warning',
                              },
                            });
                          });
                      },
                    },
                  ],
                }))}
              >
                <ServerMark server={server} size={44} className="rail__mark" />
                <span className="rail__tooltip" role="tooltip">
                  {server.name}
                </span>
              </button>
              {mentions > 0 && (
                <span className="rail__mentions" aria-hidden="true">
                  {mentions}
                </span>
              )}
            </li>
          );
        })}
        {servers.some((server) => server.id === ORBIT_SERVER_ID) &&
          ['prism', 'notch', 'cinder', 'looma'].map((name) => (
            <li className="rail__item" key={`demo-${name}`}>
              <span
                className="rail__server"
                title={`${name[0].toUpperCase() + name.slice(1)} · demo community`}
                style={{ display: 'grid', placeItems: 'center' }}
              >
                <img
                  src={`/concept/communities/${name}.svg`}
                  alt={`${name} community logo`}
                  width="44"
                  height="44"
                  style={{ borderRadius: 14 }}
                />
              </span>
            </li>
          ))}
      </ul>

      <div className="rail__rule" role="presentation" />

      <button
        type="button"
        className="rail__utility"
        aria-label="Add a server"
        onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'add-server' } })}
      >
        <PlusIcon size={18} />
        <span className="rail__tooltip" role="tooltip">
          Add a server
        </span>
      </button>
      <button
        type="button"
        className="rail__utility"
        aria-label="Discover communities"
        onClick={() =>
          dispatch({
            type: 'push-toast',
            toast: {
              title: 'Discovery needs public servers',
              detail:
                'Servers are invite-only until an owner opts into a public directory. Join with a code for now.',
              tone: 'info',
            },
          })
        }
      >
        <CompassIcon size={18} />
        <span className="rail__tooltip" role="tooltip">
          Discover communities
        </span>
      </button>
    </nav>
  );
}
