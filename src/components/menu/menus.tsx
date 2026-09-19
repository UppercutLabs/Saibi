import { saveItem } from '../../adapters/collections';
import {
  ArrowBendUpLeftIcon,
  AtIcon,
  BookmarkSimpleIcon,
  CalendarPlusIcon,
  ChatTeardropTextIcon,
  CopyIcon,
  FlagIcon,
  GearSixIcon,
  GitBranchIcon,
  KanbanIcon,
  LinkSimpleIcon,
  MedalIcon,
  PencilSimpleIcon,
  ProhibitIcon,
  PushPinIcon,
  QuotesIcon,
  ShieldIcon,
  UserIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import type { Dispatch } from 'react';

import { CURRENT_MEMBER_ID } from '../../data/members';
import { markRead } from '../../adapters/presence';
import { destinationUrl } from '../../lib/destinations';
import { spaceById } from '../../data/servers';
import { deleteMessage, setMessagePinned } from '../../adapters/community';
import { linkRepositoryTo } from '../../adapters/community-objects';
import { banMember, kickMember, timeoutMember } from '../../adapters/shell';
import type { PermissionView } from '../../hooks/usePermissions';
import type { Action } from '../../state/appState';
import type { ID, Member, Message, Repository, Space } from '../../types/domain';
import type { MenuSpec } from './types';
import { isPlatformAdminSpace } from '../../lib/platform';

const copy = (text: string, dispatch: Dispatch<Action>, what: string) => {
  void navigator.clipboard.writeText(text).then(() => {
    dispatch({ type: 'push-toast', toast: { title: `${what} copied`, tone: 'success' } });
  }).catch(() => dispatch({type:'push-toast',toast:{title:'Could not copy',detail:'Your browser blocked clipboard access. Try again from a secure browser tab.',tone:'warning'}}));
};

/* ------------------------------------------------------------------ message */

export function messageMenu(
  message: Message,
  author: Member,
  dispatch: Dispatch<Action>,
  permissions: PermissionView,
  helpers: {
    onReply: () => void;
    onQuote: () => void;
    onAward: () => void;
    onEdit: () => void;
    isOwn: boolean;
    /**
     * A private conversation has no server behind it, so everything that is
     * really a server action — pinning, the knowledge base, reputation,
     * reporting to a moderation team, moderator deletion — is absent rather
     * than present and disabled. None of it would work if it were shown.
     */
    dm?: boolean;
  },
): MenuSpec {
  const serverOnly = <T,>(items: T[]): T[] => (helpers.dm ? [] : items);

  return {
    title: `Message from ${author.displayName}`,
    items: [
      { id: 'reply', label: 'Reply', icon: <ArrowBendUpLeftIcon />, shortcut: 'R', onSelect: helpers.onReply },
      { id: 'quote', label: 'Quote', icon: <QuotesIcon />, shortcut: 'Q', onSelect: helpers.onQuote },
      {
        id: 'copy-text',
        label: 'Copy text',
        icon: <CopyIcon />,
        onSelect: () => copy(message.body, dispatch, 'Message'),
      },
      {
        id: 'copy-link',
        label: 'Copy link to message',
        icon: <LinkSimpleIcon />,
        onSelect: () => copy(new URL(destinationUrl({serverId:message.spaceId ? spaceById(message.spaceId)?.serverId : undefined,spaceId:message.spaceId ?? undefined,conversationId:message.conversationId ?? undefined,target:{kind:'message',id:message.id}}),window.location.origin).toString(), dispatch, 'Link'),
      },
      {id:'save',label:'Save to collection',icon:<BookmarkSimpleIcon/>,onSelect:()=>{void saveItem(CURRENT_MEMBER_ID,'message',message.id).then(()=>dispatch({type:'push-toast',toast:{title:'Saved to your collection',tone:'success'}})).catch(e=>dispatch({type:'push-toast',toast:{title:'Could not save',detail:e.message,tone:'warning'}}));}},
      ...serverOnly([
      { kind: 'separator', id: 'sep-1' } as const,
      {
        id: 'pin',
        label: message.pinned ? 'Unpin from this space' : 'Pin to this space',
        icon: <PushPinIcon />,
        checked: message.pinned,
        disabled: !permissions.can('message.pin'),
        disabledReason: 'Pinning needs the Pin messages permission.',
        onSelect: () => {
          const pinned = !message.pinned;
          dispatch({ type: 'set-pinned', messageId: message.id, pinned });
          void setMessagePinned(message.id, pinned).catch((error: unknown) => {
            dispatch({ type: 'set-pinned', messageId: message.id, pinned: !pinned });
            dispatch({
              type: 'push-toast',
              toast: {
                title: 'Could not pin the message',
                detail: error instanceof Error ? error.message : undefined,
                tone: 'warning',
              },
            });
          });
        },
      },
      {
        id: 'award',
        label: '+rep',
        icon: <MedalIcon />,
        onSelect: helpers.onAward,
      },
      ]),
      { kind: 'separator', id: 'sep-2' },
      ...(helpers.isOwn
        ? [
            {
              id: 'edit',
              label: 'Edit message',
              icon: <PencilSimpleIcon />,
              onSelect: helpers.onEdit,
            } as const,
          ]
        : []),
      ...serverOnly([
        {
          id: 'report',
          label: 'Report message',
          icon: <FlagIcon />,
          danger: true,
          onSelect: () =>
            dispatch({
              type: 'push-toast',
              toast: { title: 'Report sent to the moderation team', tone: 'success' },
            }),
        } as const,
      ]),
      // Your own message, or anybody's if you moderate. RLS enforces the same
      // pair, so a menu item that shows here is one that will actually work.
      ...(helpers.isOwn || (!helpers.dm && permissions.can('moderate.messages'))
        ? [
            {
              id: 'delete',
              label: 'Delete message',
              icon: <ProhibitIcon />,
              danger: true,
              onSelect: () => {
                dispatch({ type: 'delete-message', messageId: message.id });
                void deleteMessage(message.id).catch((error: unknown) => {
                  dispatch({
                    type: 'push-toast',
                    toast: {
                      title: 'Could not delete the message',
                      detail: error instanceof Error ? error.message : undefined,
                      tone: 'warning',
                    },
                  });
                });
              },
            } as const,
          ]
        : []),
    ],
  };
}

/**
 * The menu on an agent's name.
 *
 * Everything on the member menu that assumes a person is absent rather than
 * disabled: there is no profile to open, no direct message to send, nothing to
 * time out or ban, and no reputation to look at. What remains is what actually
 * applies to a thing you talk to.
 */
export function agentMenu(
  name: string,
  handle: string,
  dispatch: Dispatch<Action>,
  permissions: PermissionView,
  helpers: { onMention: () => void },
): MenuSpec {
  return {
    title: name,
    items: [
      { id: 'mention', label: `Mention @${handle}`, icon: <AtIcon />, onSelect: helpers.onMention },
      {
        id: 'copy-handle',
        label: 'Copy handle',
        icon: <CopyIcon />,
        onSelect: () => copy(`@${handle}`, dispatch, 'Handle'),
      },
      { kind: 'separator', id: 'sep-1' },
      {
        id: 'configure',
        label: `Configure ${name}`,
        icon: <GearSixIcon />,
        disabled: !permissions.can('manage.agent'),
        disabledReason: 'Configuring the agent needs the Configure the support agent permission.',
        onSelect: () =>
          dispatch({ type: 'set-overlay', overlay: { kind: 'server-settings', tab: 'agent' } }),
      },
    ],
  };
}

/* ------------------------------------------------------------------- member */

export function memberMenu(
  member: Member,
  dispatch: Dispatch<Action>,
  permissions: PermissionView,
  helpers: {
    onMention: () => void;
    isSelf: boolean;
    serverId?: ID;
    currentMemberId?: ID;
    reload?: () => void;
    /** opens (or reopens) the private conversation with this member */
    onMessage?: () => void;
  },
): MenuSpec {
  const moderate = (
    title: string,
    run: () => Promise<unknown>,
  ) => () => {
    void run()
      .then(() => {
        dispatch({ type: 'push-toast', toast: { title, tone: 'success' } });
        helpers.reload?.();
      })
      .catch((error: unknown) => {
        dispatch({
          type: 'push-toast',
          toast: {
            title: 'That moderation action failed',
            detail: error instanceof Error ? error.message : undefined,
            tone: 'warning',
          },
        });
      });
  };

  return {
    title: member.displayName,
    items: [
      {
        id: 'profile',
        label: 'View profile',
        icon: <UserIcon />,
        onSelect: () => dispatch({ type: 'set-overlay', overlay: { kind: 'profile', memberId: member.id } }),
      },
      {
        id: 'message',
        label: 'Send a direct message',
        icon: <ChatTeardropTextIcon />,
        disabled: helpers.isSelf || !helpers.onMessage,
        disabledReason: helpers.isSelf
          ? 'This is you.'
          : 'Direct messages open from a member you share a server with.',
        onSelect: () => helpers.onMessage?.(),
      },
      { id: 'mention', label: 'Mention in this space', icon: <AtIcon />, onSelect: helpers.onMention },
      {
        id: 'copy-handle',
        label: 'Copy handle',
        icon: <CopyIcon />,
        onSelect: () => copy(`@${member.handle}`, dispatch, 'Handle'),
      },
      { kind: 'separator', id: 'sep-1' },
      {
        id: 'reputation',
        label: 'View reputation in this server',
        icon: <MedalIcon />,
        onSelect: () => dispatch({ type: 'set-overlay', overlay: { kind: 'profile', memberId: member.id } }),
      },
      // Each action is gated on its own permission rather than one blanket
      // "moderator" flag, and RLS checks the same three separately.
      ...(!helpers.isSelf && helpers.serverId
        ? ([
            { kind: 'separator', id: 'sep-2' },
            { kind: 'heading', id: 'mod', label: 'Moderation' },
            {
              id: 'timeout',
              label: 'Time out for one hour',
              icon: <ShieldIcon />,
              disabled: !permissions.can('moderate.members'),
              disabledReason: 'Timing out needs the Time members out permission.',
              onSelect: moderate(
                `${member.displayName} timed out for an hour`,
                () =>
                  timeoutMember(
                    helpers.serverId as ID,
                    member.id,
                    new Date(Date.now() + 3_600_000),
                  ),
              ),
            },
            {
              id: 'kick',
              label: 'Remove from server',
              icon: <WarningIcon />,
              danger: true,
              disabled: !permissions.can('moderate.kick'),
              disabledReason: 'Removing needs the Remove members permission.',
              onSelect: moderate(`${member.displayName} removed`, () =>
                kickMember(helpers.serverId as ID, member.id),
              ),
            },
            {
              id: 'ban',
              label: 'Ban from server',
              icon: <ProhibitIcon />,
              danger: true,
              disabled: !permissions.can('moderate.ban'),
              disabledReason: 'Banning needs the Ban members permission.',
              onSelect: moderate(`${member.displayName} banned`, () =>
                banMember(
                  helpers.serverId as ID,
                  member.id,
                  helpers.currentMemberId as ID,
                ),
              ),
            },
          ] as const)
        : []),
    ],
  };
}

/* --------------------------------------------------------------------- space */

export function spaceMenu(
  space: Space,
  dispatch: Dispatch<Action>,
  permissions: PermissionView,
): MenuSpec {
  return {
    title: space.name,
    items: [
      {
        id: 'open',
        label: 'Open',
        onSelect: () => dispatch({ type: 'select-space', spaceId: space.id }),
      },
      {
        id: 'mark-read',
        label: 'Mark as read',
        icon: <BookmarkSimpleIcon />,
        onSelect: () => {
          const at=new Date().toISOString();
          void markRead(CURRENT_MEMBER_ID,space.id,at).then(()=>dispatch({type:'mark-read',spaceId:space.id,at})).catch(()=>dispatch({type:'push-toast',toast:{title:'Could not mark this space as read',tone:'warning'}}));
        },
      },
      {
        id: 'copy-link',
        label: 'Copy link',
        icon: <LinkSimpleIcon />,
        onSelect: () => copy(new URL(destinationUrl({serverId:space.serverId,spaceId:space.id}),window.location.origin).toString(), dispatch, 'Link'),
      },
      { kind: 'separator', id: 'sep-1' },
      {
        id: 'edit',
        label: 'Edit space',
        icon: <PencilSimpleIcon />,
        disabled: isPlatformAdminSpace(space.id) || !permissions.can('manage.spaces'),
        disabledReason: isPlatformAdminSpace(space.id) ? 'The Saibi control center is managed by the platform.' : 'Editing a space needs the Manage spaces permission.',
        onSelect: () =>
          dispatch({
            type: 'set-overlay',
            overlay: { kind: 'space-editor', spaceId: space.id, categoryId: null },
          }),
      },
      {
        id: 'permissions',
        label: 'Manage permissions',
        icon: <GearSixIcon />,
        disabled: isPlatformAdminSpace(space.id) || !permissions.can('manage.spaces'),
        disabledReason: isPlatformAdminSpace(space.id) ? 'The Saibi control center is owner-only.' : 'Permissions need the Manage spaces permission.',
        onSelect: () =>
          dispatch({ type: 'set-overlay', overlay: { kind: 'space-permissions', spaceId: space.id } }),
      },
      ...(space.type === 'repository'
        ? [
            {
              id: 'link-repo',
              label: space.repositoryId ? 'Change the linked repository' : 'Link a repository',
              icon: <GitBranchIcon />,
              disabled: !permissions.can('repo.link'),
              disabledReason: 'Linking a repository needs the Link repositories permission.',
              onSelect: () =>
                dispatch({
                  type: 'set-overlay',
                  overlay: { kind: 'link-repository', spaceId: space.id },
                }),
            } as const,
          ]
        : []),
      {
        id: 'event',
        label: 'Create an event here',
        icon: <CalendarPlusIcon />,
        disabled: !permissions.can('events.propose'),
        disabledReason: 'Proposing an event needs the Propose events permission.',
        onSelect: () =>
          dispatch({ type: 'set-overlay', overlay: { kind: 'event-editor', eventId: null } }),
      },
    ],
  };
}

/* --------------------------------------------------------------- repository */

export function repositoryMenu(
  repo: Repository,
  dispatch: Dispatch<Action>,
  helpers: { spaceId?: ID; onViewIssues: () => void; onStartProject?: () => void },
): MenuSpec {
  return {
    title: `${repo.owner}/${repo.name}`,
    items: [
      {
        id: 'open',
        label: 'Open repository',
        icon: <GitBranchIcon />,
        disabled: !helpers.spaceId,
        disabledReason: 'This repository has no space in the current server.',
        onSelect: () => helpers.spaceId && dispatch({ type: 'select-space', spaceId: helpers.spaceId }),
      },
      {
        id: 'issues',
        label: `View issues (${repo.openIssues} open)`,
        icon: <WarningIcon />,
        onSelect: helpers.onViewIssues,
      },
      {
        id: 'link',
        label: 'Link to this space',
        icon: <LinkSimpleIcon />,
        disabled: !helpers.spaceId,
        disabledReason: 'Open a space first, then link the repository to it.',
        onSelect: () => {
          if (!helpers.spaceId) return;
          void linkRepositoryTo(repo.id, 'space', helpers.spaceId)
            .then(() =>
              dispatch({
                type: 'push-toast',
                toast: { title: `${repo.name} linked to this space`, tone: 'success' },
              }),
            )
            .catch((error: unknown) =>
              dispatch({
                type: 'push-toast',
                toast: {
                  title: 'Could not link the repository',
                  detail: error instanceof Error ? error.message : undefined,
                  tone: 'warning',
                },
              }),
            );
        },
      },
      {
        id: 'project',
        label: 'Start a project from this',
        icon: <KanbanIcon />,
        onSelect: () => helpers.onStartProject?.(),
        disabled: !helpers.onStartProject,
        disabledReason: 'Projects are started from a project space.',
      },
      { kind: 'separator', id: 'sep-1' },
      {
        id: 'copy',
        label: 'Copy repository URL',
        icon: <CopyIcon />,
        onSelect: () => copy(`github.com/${repo.owner}/${repo.name}`, dispatch, 'URL'),
      },
    ],
  };
}
