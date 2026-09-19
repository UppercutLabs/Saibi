import { BellIcon, BookmarksIcon } from '@phosphor-icons/react';
import { ListIcon, PencilSimpleIcon, SignOutIcon, UsersThreeIcon } from '@phosphor-icons/react';

import { leaveConversation, unreadCount } from '../../adapters/direct';
import { memberById } from '../../data/members';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import { conversationTitle, presenceOf, sortedConversations } from '../../state/selectors';
import type { Conversation } from '../../types/domain';
import { useContextMenu } from '../menu/ContextMenu';
import { AccountFooter } from '../shell/AccountFooter';
import { Avatar } from '../ui/Avatar';
import { IconButton } from '../ui/primitives';
import './direct.css';

/**
 * The conversation list.
 *
 * It stands where the space sidebar stands, because a conversation is the same
 * size of thing as a space to a reader even though it is a different thing to
 * the database. Sorted by the newest message, which is the only order an inbox
 * reads well in.
 */
export function DirectSidebar() {
  const { state, dispatch, reloadDirect } = useStore();
  const { handler } = useContextMenu();

  const conversations = sortedConversations(state);

  return (
    <div className="sidebar">
      <header className="sidebar__banner dm__banner">
        <div className="sidebar__banner-row">
          <h1 className="sidebar__name">Direct messages</h1>
          <IconButton
            label="New conversation"
            onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'new-conversation' } })}
          >
            <PencilSimpleIcon size={16} />
          </IconButton>
        </div>
        <p className="sidebar__stats">
          <span>
            {conversations.length === 0
              ? 'No conversations yet'
              : `${conversations.length} conversation${conversations.length === 1 ? '' : 's'}`}
          </span>
        </p>
        <button
          type="button"
          className="sidebar__primary"
          onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'new-conversation' } })}
        >
          <PencilSimpleIcon size={15} weight="fill" />
          New conversation
        </button>
      </header>

      <nav className="sidebar__nav" aria-label="Conversations">
        {conversations.length === 0 && (
          <p className="dm__empty">
            Start one from anybody in a member list, or with the button above. You can message
            anyone you share a server with.
          </p>
        )}
        <ul className="dm__list">
          {conversations.map((conversation) => (
            <ConversationRow
              key={conversation.id}
              conversation={conversation}
              active={conversation.id === state.activeConversationId}
              onLeave={() => {
                void leaveConversation(conversation.id, state.currentMemberId)
                  .then(() => {
                    dispatch({ type: 'remove-conversation', conversationId: conversation.id });
                    reloadDirect();
                  })
                  .catch((error: unknown) =>
                    dispatch({
                      type: 'push-toast',
                      toast: {
                        title: 'Could not leave that conversation',
                        detail: error instanceof Error ? error.message : undefined,
                        tone: 'warning',
                      },
                    }),
                  );
              }}
              onOpenMenu={handler}
            />
          ))}
        </ul>
      </nav>

      <AccountFooter />
    </div>
  );
}

function ConversationRow({
  conversation,
  active,
  onLeave,
  onOpenMenu,
}: {
  conversation: Conversation;
  active: boolean;
  onLeave: () => void;
  onOpenMenu: ReturnType<typeof useContextMenu>['handler'];
}) {
  const { state, dispatch } = useStore();

  const title = conversationTitle(conversation, state.currentMemberId);
  const unread = unreadCount(conversation, state.messages, state.currentMemberId);
  const others = conversation.memberIds.filter((id) => id !== state.currentMemberId);
  const partner = others.length === 1 ? memberById(others[0]) : undefined;

  const last = state.messages
    .filter((message) => message.conversationId === conversation.id)
    .at(-1);

  return (
    <li>
      <button
        type="button"
        className="dmrow"
        data-active={active || undefined}
        data-unread={(!active && unread > 0) || undefined}
        aria-current={active ? 'page' : undefined}
        onClick={() =>
          dispatch({ type: 'select-conversation', conversationId: conversation.id })
        }
        onContextMenu={onOpenMenu(() => ({
          title,
          items: [
            {
              id: 'open',
              label: 'Open',
              onSelect: () =>
                dispatch({ type: 'select-conversation', conversationId: conversation.id }),
            },
            ...(partner
              ? [
                  {
                    id: 'profile',
                    label: `View ${partner.displayName}'s profile`,
                    onSelect: () =>
                      dispatch({
                        type: 'set-overlay',
                        overlay: { kind: 'profile', memberId: partner.id },
                      }),
                  } as const,
                ]
              : []),
            { kind: 'separator', id: 'sep' },
            {
              id: 'leave',
              label: conversation.kind === 'group' ? 'Leave group' : 'Close conversation',
              danger: true,
              onSelect: onLeave,
            },
          ],
        }))}
      >
        <span className="dmrow__avatar">
          {partner ? (
            <Avatar member={partner} size={30} presence={presenceOf(state, partner.id)} />
          ) : (
            <span className="dmrow__group" aria-hidden="true">
              <UsersThreeIcon size={16} weight="fill" />
            </span>
          )}
        </span>

        <span className="dmrow__text">
          <span className="dmrow__title">{title}</span>
          <span className="dmrow__preview">
            {last
              ? `${last.authorId === state.currentMemberId ? 'You: ' : ''}${last.body.split('\n')[0]}`
              : 'No messages yet'}
          </span>
        </span>

        {unread > 0 ? (
          <span className="dmrow__unread">
            {unread}
            <span className="sr-only"> unread</span>
          </span>
        ) : (
          <span className="dmrow__when">{formatRelative(conversation.lastMessageAt)}</span>
        )}
      </button>
    </li>
  );
}

/** Header above an open conversation, standing in for `SpaceHeader`. */
export function ConversationHeader({ conversation }: { conversation: Conversation }) {
  const { state, dispatch, reloadDirect } = useStore();
  const title = conversationTitle(conversation, state.currentMemberId);
  const others = conversation.memberIds.filter((id) => id !== state.currentMemberId);

  return (
    <header className="spacehead">
      <IconButton label="Open navigation" className="spacehead__mobile-menu" onClick={() => dispatch({ type: 'toggle-mobile-navigation' })}>
        <ListIcon size={19} />
      </IconButton>
      <span className="spacehead__icon" aria-hidden="true">
        <UsersThreeIcon size={18} />
      </span>
      <h2 className="spacehead__name">{title}</h2>
      <span className="spacehead__divider" role="presentation" />
      <p className="spacehead__topic">
        {conversation.kind === 'group'
          ? `${conversation.memberIds.length} members · private`
          : 'Private conversation'}
      </p>

      <div className="spacehead__tools"><IconButton label="Your inbox" onClick={()=>dispatch({type:'set-overlay',overlay:{kind:'inbox'}})}><BellIcon size={17}/></IconButton><IconButton label="Your collections" onClick={()=>dispatch({type:'set-overlay',overlay:{kind:'collections'}})}><BookmarksIcon size={17}/></IconButton>
        <ul className="dm__faces">
          {others.slice(0, 5).map((id) => (
            <li key={id}>
              <button
                type="button"
                title={memberById(id).displayName}
                onClick={() =>
                  dispatch({ type: 'set-overlay', overlay: { kind: 'profile', memberId: id } })
                }
              >
                <Avatar member={memberById(id)} size={24} presence={presenceOf(state, id)} />
                <span className="sr-only">{memberById(id).displayName}</span>
              </button>
            </li>
          ))}
        </ul>
        <IconButton
          label={conversation.kind === 'group' ? 'Leave this group' : 'Close this conversation'}
          onClick={() => {
            void leaveConversation(conversation.id, state.currentMemberId)
              .then(() => {
                dispatch({ type: 'remove-conversation', conversationId: conversation.id });
                reloadDirect();
              })
              .catch((error: unknown) =>
                dispatch({
                  type: 'push-toast',
                  toast: {
                    title: 'Could not leave that conversation',
                    detail: error instanceof Error ? error.message : undefined,
                    tone: 'warning',
                  },
                }),
              );
          }}
        >
          <SignOutIcon size={16} />
        </IconButton>
      </div>
    </header>
  );
}
