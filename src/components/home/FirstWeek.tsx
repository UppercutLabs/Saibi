import { useState } from 'react';
import { ArrowRightIcon, CheckCircleIcon } from '@phosphor-icons/react';
import { memberById } from '../../data/members';
import { serverById } from '../../data/servers';
import { visibleSpaces } from '../../state/selectors';
import { useStore } from '../../state/store';
import { usePermissions } from '../../hooks/usePermissions';
import { formatRelative } from '../../lib/time';
import type { Space } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { UpdateEditor } from './UpdateEditor';

export function FirstWeek({ space, hasUpdates, onUpdate }: { space: Space; hasUpdates: boolean; onUpdate: () => void }) {
  const { state, dispatch } = useStore();
  const permissions = usePermissions(space.id);
  const server = serverById(space.serverId);
  const [editorOpen, setEditorOpen] = useState(false);
  const storageKey = `saibi:welcome:${state.currentMemberId}:${space.serverId}`;
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem(storageKey) === 'done'; } catch { return false; } });
  const available = visibleSpaces(state, space.serverId);
  const chats = available.filter((item) => item.type === 'chat');
  const chat = chats.find((item) => item.name === 'general') ?? chats[0];
  const updates = available.find((item) => item.type === 'updates');
  const events = available.find((item) => item.type === 'event');
  const introduced = state.messages.some((message) => message.authorId === state.currentMemberId && chats.some((item) => item.id === message.spaceId));
  const manage = permissions.can('manage.server');
  const open = (target: Space) => dispatch({ type: 'select-space', spaceId: target.id });
  return <>
    {!dismissed && <section className="first-week">
      <header><div><small>{manage ? 'MAKE YOURSELF AT HOME' : 'YOUR FIRST STEPS'}</small><h3>{manage ? 'Give people a reason to join in.' : `Welcome to ${server.name}.`}</h3></div><button onClick={() => { setDismissed(true); try { localStorage.setItem(storageKey, 'done'); } catch { /* Optional preference. */ } }}>Dismiss</button></header>
      {!manage && <p className="first-week__host"><Avatar member={memberById(server.ownerId)} size={26} /> Meet {memberById(server.ownerId).displayName}, the person behind this community.</p>}
      <div className="first-week__steps">
        {updates && <button onClick={() => manage ? setEditorOpen(true) : open(updates)}><CheckCircleIcon size={20} weight={hasUpdates ? 'fill' : 'regular'} /><span><strong>{manage ? 'Tell your product’s story' : 'See what the team is building'}</strong><small>{manage ? 'Share your first release or founder note.' : 'Start with the latest update.'}</small></span><ArrowRightIcon /></button>}
        {chat && <button onClick={() => open(chat)}><CheckCircleIcon size={20} weight={introduced ? 'fill' : 'regular'} /><span><strong>{manage ? 'Start a conversation' : 'Say hello'}</strong><small>{manage ? 'Ask an easy question your members can answer.' : 'Tell people what brought you here.'}</small></span><ArrowRightIcon /></button>}
        {permissions.can('manage.invites') ? <button onClick={() => dispatch({ type: 'set-overlay', overlay: { kind: 'server-settings', tab: 'invites' } })}><ArrowRightIcon /><span><strong>Bring your first people</strong><small>Create an invite for your team and early users.</small></span><ArrowRightIcon /></button> : events ? <button onClick={() => open(events)}><ArrowRightIcon /><span><strong>Find a moment to join</strong><small>Browse upcoming community gatherings.</small></span><ArrowRightIcon /></button> : null}
      </div>
    </section>}
    <CatchUp space={space} />
    {editorOpen && <UpdateEditor serverId={space.serverId} onClose={() => setEditorOpen(false)} onCreated={onUpdate} />}
  </>;
}

function CatchUp({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const available = visibleSpaces(state, space.serverId).filter((item) => item.id !== space.id);
  const ids = new Set(available.map((item) => item.id));
  const me = memberById(state.currentMemberId);
  const mine = new Set(state.messages.filter((message) => message.authorId === me.id).map((message) => message.id));
  const unread = state.messages.filter((message) => message.spaceId && ids.has(message.spaceId) && message.authorId !== me.id && message.sentAt > (state.reads[message.spaceId] ?? ''));
  const attention = unread.filter((message) => (message.replyToId && mine.has(message.replyToId)) || message.body.toLowerCase().split(/[^a-z0-9_@-]+/).includes(`@${me.handle.toLowerCase()}`)).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  const active = available.filter((item) => state.unread[item.id]?.hasUnread);
  return <section className="catch-up" aria-label="Your catch-up">
    <header><div><small>JUST FOR YOU · THIS COMMUNITY</small><h3>Catch up at your pace.</h3></div><span>{active.length} unread {active.length === 1 ? 'space' : 'spaces'}</span></header>
    {attention.length > 0 && <div className="catch-up__attention"><strong>Replies and mentions</strong>{attention.slice(0, 5).map((message) => <button key={message.id} onClick={() => dispatch({ type: 'select-space', spaceId: message.spaceId! })}><Avatar member={memberById(message.authorId)} size={25} /><span><b>{memberById(message.authorId).displayName}</b><small>{message.body || `Shared ${message.code?.filename ?? 'a snippet'}`}</small></span><time>{formatRelative(message.sentAt)}</time><ArrowRightIcon /></button>)}</div>}
    <div className="catch-up__spaces">{active.slice(0, 6).map((item) => <button key={item.id} onClick={() => dispatch({ type: 'select-space', spaceId: item.id })}><span>#{item.name}</span><small>{state.unread[item.id]?.count || 'New'} unread</small><ArrowRightIcon size={14} /></button>)}</div>
    {active.length === 0 && attention.length === 0 && <p>You’re caught up here. The latest team update and next gathering are below.</p>}
    {active.length > 6 && <p>{active.length - 6} more unread spaces are marked in your sidebar.</p>}
  </section>;
}
