import {useInbox} from '../inbox/InboxProvider';
import {markServerHistoryRead} from '../../adapters/presence';
import { ChatCircleDotsIcon, PlusIcon } from '@phosphor-icons/react';

import { createInvite, listInvites, leaveServer } from '../../adapters/shell';
import { inviteLink } from '../../adapters/invites';
import { resolvePermissions } from '../../state/permissions';
import { ORBIT_SERVER_ID } from '../../data/orbitIdentity';
import { servers } from '../../data/servers';
import { useTheme } from '../../hooks/useTheme';
import { useStore } from '../../state/store';
import { directUnreadTotal, visibleSpaces, membershipOf, rolesForServer, reputationOf } from '../../state/selectors';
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
  const {attention}=useInbox();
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
        aria-label={`Direct messages${directUnread > 0 ? `, ${directUnread > 9 ? '9+' : directUnread} unread` : ''}`}
        onClick={() => dispatch({ type: 'set-scope', scope: 'direct' })}
      >
        <ChatCircleDotsIcon size={18} weight={state.scope === 'direct' ? 'fill' : 'regular'} />
        {directUnread > 0 && (
          <span className="rail__mentions rail__mentions--dm" aria-hidden="true">
            {directUnread > 9 ? '9+' : directUnread}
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
          const { hasUnread, mentions:demoMentions } = unreadFor(server.id);
          const mentions=state.currentMemberId==='demo-viewer'?demoMentions:attention.filter(row=>row.server_id===server.id).reduce((sum,row)=>sum+Number(row.unread_count),0);
          const mayInvite = server.id !== ORBIT_SERVER_ID && resolvePermissions({
            memberId: state.currentMemberId, server, roles: rolesForServer(server.id),
            membership: membershipOf(state.currentMemberId, server.id),
            reputation: reputationOf(state, state.currentMemberId, server.id),
          }).granted.has('manage.invites');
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
                aria-label={`${server.name}${mentions > 0 ? `, ${mentions > 9 ? '9+' : mentions} mentions` : hasUnread ? ', unread' : ''}`}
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
                    {id:'mark-all-read',label:'Mark all conversations read',onSelect:()=>{
                      void (async()=>{try{
                        const at=state.currentMemberId==='demo-viewer'?new Date().toISOString():await markServerHistoryRead(server.id);
                        for(const space of visibleSpaces(state,server.id))dispatch({type:'mark-read',spaceId:space.id,at});
                      }catch{dispatch({type:'push-toast',toast:{title:'Could not mark conversations read',tone:'warning'}});}})();
                    }},
                    { kind: 'separator', id: 'sep' },
                    {
                      id: 'copy',
                      label: 'Copy invite link',
                      disabled: !mayInvite,
                      disabledReason: 'Ask a server owner or someone who can manage invites.',
                      onSelect: () => {
                        void (async () => {
                          try {
                            const existing = await listInvites(server.id);
                            const invite = existing.find((item) => !item.revoked
                              && (!item.expires_at || Date.parse(item.expires_at) > Date.now() + 3_600_000)
                              && item.max_uses === null)
                              ?? await createInvite({ serverId: server.id, createdBy: state.currentMemberId, expiresInHours: 168, maxUses: null });
                            const link = inviteLink(invite.code);
                            try {
                              await navigator.clipboard.writeText(link);
                              dispatch({ type: 'push-toast', toast: { title: 'Invite link copied', detail: 'New members can join with GitHub before launch.', tone: 'success' } });
                            } catch {
                              dispatch({ type: 'select-server', serverId: server.id });
                              dispatch({ type: 'set-overlay', overlay: { kind: 'server-settings', tab: 'invites' } });
                              dispatch({ type: 'push-toast', toast: { title: 'Your invite is ready', detail: 'Clipboard access was blocked. Copy the link from Invites.', tone: 'info' } });
                            }
                          } catch {
                            dispatch({ type: 'push-toast', toast: { title: 'Could not create an invite', detail: 'Check your connection and invite permissions, then try again.', tone: 'warning' } });
                          }
                        })();
                      },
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
                  {mentions > 9 ? '9+' : mentions}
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

    </nav>
  );
}
