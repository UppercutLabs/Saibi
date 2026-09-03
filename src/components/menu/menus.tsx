import {
  ArrowBendUpLeftIcon,
  AtIcon,
  BookmarkSimpleIcon,
  BookOpenTextIcon,
  CalendarPlusIcon,
  ChatTeardropTextIcon,
  CheckCircleIcon,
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

import type { PermissionView } from '../../hooks/usePermissions';
import type { Action } from '../../state/appState';
import type { ID, Member, Message, Repository, Space } from '../../types/domain';
import type { MenuSpec } from './types';

const copy = (text: string, dispatch: Dispatch<Action>, what: string) => {
  void navigator.clipboard?.writeText(text);
  dispatch({ type: 'push-toast', toast: { title: `${what} copied`, tone: 'success' } });
};

const notWired = (dispatch: Dispatch<Action>, title: string) =>
  dispatch({ type: 'push-toast', toast: { title, tone: 'info' } });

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
    isOwn: boolean;
  },
): MenuSpec {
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
        onSelect: () => copy(`saibi.app/m/${message.id}`, dispatch, 'Link'),
      },
      { kind: 'separator', id: 'sep-1' },
      {
        id: 'pin',
        label: message.pinned ? 'Unpin from this space' : 'Pin to this space',
        icon: <PushPinIcon />,
        checked: message.pinned,
        disabled: !permissions.can('message.pin'),
        disabledReason: 'Pinning needs the Pin messages permission.',
        onSelect: () => notWired(dispatch, message.pinned ? 'Message unpinned' : 'Message pinned'),
      },
      {
        id: 'solution',
        label: 'Mark as the solution',
        icon: <CheckCircleIcon />,
        disabled: true,
        disabledReason: 'Solutions are marked on a question in the support forum, not in chat.',
        onSelect: () => {},
      },
      {
        id: 'knowledge',
        label: 'Add to the knowledge base',
        icon: <BookOpenTextIcon />,
        disabled: !permissions.can('knowledge.promote'),
        disabledReason: 'Only moderators may promote content, and never automatically.',
        onSelect: () => notWired(dispatch, 'Promotion starts from a solved question'),
      },
      {
        id: 'award',
        label: 'Award reputation',
        icon: <MedalIcon />,
        disabled: helpers.isOwn,
        disabledReason: 'You cannot award reputation to yourself.',
        onSelect: helpers.onAward,
      },
      { kind: 'separator', id: 'sep-2' },
      ...(helpers.isOwn
        ? [
            {
              id: 'edit',
              label: 'Edit message',
              icon: <PencilSimpleIcon />,
              onSelect: () => notWired(dispatch, 'Editing is not wired up in this prototype'),
            } as const,
          ]
        : []),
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
      },
      ...(permissions.can('moderate.messages') && !helpers.isOwn
        ? [
            {
              id: 'delete',
              label: 'Delete message',
              icon: <ProhibitIcon />,
              danger: true,
              onSelect: () => notWired(dispatch, 'Deletion is not wired up in this prototype'),
            } as const,
          ]
        : []),
    ],
  };
}

/* ------------------------------------------------------------------- member */

export function memberMenu(
  member: Member,
  dispatch: Dispatch<Action>,
  permissions: PermissionView,
  helpers: { onMention: () => void; isSelf: boolean },
): MenuSpec {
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
        disabled: helpers.isSelf,
        disabledReason: 'This is you.',
        onSelect: () => notWired(dispatch, 'Direct messages are not wired up in this prototype'),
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
      ...(permissions.can('moderate.members') && !helpers.isSelf
        ? ([
            { kind: 'separator', id: 'sep-2' },
            { kind: 'heading', id: 'mod', label: 'Moderation' },
            {
              id: 'timeout',
              label: 'Time out for one hour',
              icon: <ShieldIcon />,
              onSelect: () => notWired(dispatch, `${member.displayName} would be timed out`),
            },
            {
              id: 'kick',
              label: 'Remove from server',
              icon: <WarningIcon />,
              danger: true,
              onSelect: () => notWired(dispatch, 'Moderation actions are not wired up in this prototype'),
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
        onSelect: () => dispatch({ type: 'select-space', spaceId: space.id }),
      },
      {
        id: 'copy-link',
        label: 'Copy link',
        icon: <LinkSimpleIcon />,
        onSelect: () => copy(`saibi.app/s/${space.id}`, dispatch, 'Link'),
      },
      { kind: 'separator', id: 'sep-1' },
      {
        id: 'edit',
        label: 'Edit space',
        icon: <PencilSimpleIcon />,
        disabled: !permissions.can('manage.spaces'),
        disabledReason: 'Editing a space needs the Manage spaces permission.',
        onSelect: () => notWired(dispatch, 'Space editing is not wired up in this prototype'),
      },
      {
        id: 'permissions',
        label: 'Manage permissions',
        icon: <GearSixIcon />,
        disabled: !permissions.can('manage.spaces'),
        disabledReason: 'Permissions need the Manage spaces permission.',
        onSelect: () =>
          dispatch({ type: 'set-overlay', overlay: { kind: 'space-permissions', spaceId: space.id } }),
      },
      {
        id: 'event',
        label: 'Create an event here',
        icon: <CalendarPlusIcon />,
        disabled: !permissions.can('events.propose'),
        disabledReason: 'Proposing an event needs the Propose events permission.',
        onSelect: () => {
          dispatch({ type: 'select-space', spaceId: 'sp-events' });
          notWired(dispatch, 'Start a proposal from the events space');
        },
      },
    ],
  };
}

/* --------------------------------------------------------------- repository */

export function repositoryMenu(
  repo: Repository,
  dispatch: Dispatch<Action>,
  helpers: { spaceId?: ID; onViewIssues: () => void },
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
        label: 'Link to a space',
        icon: <LinkSimpleIcon />,
        onSelect: () => notWired(dispatch, 'Repository linking is not wired up in this prototype'),
      },
      {
        id: 'project',
        label: 'Start a project from this',
        icon: <KanbanIcon />,
        onSelect: () => {
          dispatch({ type: 'select-space', spaceId: 'sp-eval-harness' });
          notWired(dispatch, 'Projects can be started from a repository');
        },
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
