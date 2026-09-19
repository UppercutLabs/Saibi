import { FirstWeek } from './FirstWeek';
import { visibleSpaces } from '../../state/selectors';
import { useEffect, useState } from 'react';
import { ArrowRightIcon, CalendarBlankIcon, ChatCircleDotsIcon, MegaphoneSimpleIcon, UsersThreeIcon } from '@phosphor-icons/react';

import { loadCommunityUpdates } from '../../adapters/updates';
import { members } from '../../data/members';
import { serverById } from '../../data/servers';
import { formatCountdown, formatEventTime, formatRelative } from '../../lib/time';
import { renderRichText } from '../../lib/richText';
import { useStore } from '../../state/store';
import type { CommunityUpdate, Space } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, Chip } from '../ui/primitives';
import './community-home.css';

export function CommunityHome({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const server = serverById(space.serverId);
  const [updates, setUpdates] = useState<CommunityUpdate[]>([]);
  const [openedAt] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    void loadCommunityUpdates(space.serverId).then((items) => {
      if (active) setUpdates(items.filter((update) => update.status === 'published' && update.audience !== 'team'));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [space.serverId]);

  const latest = updates[0];
  const nextEvent = state.events
    .filter((event) => event.audience !== 'team' && event.serverId === space.serverId && (state.eventStatus[event.id] ?? event.proposalStatus) === 'approved')
    .filter((event) => new Date(event.startsAt).getTime() >= openedAt)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const serverSpaces = visibleSpaces(state, space.serverId).filter((item) => item.audience !== 'team');
  const updatesSpace = serverSpaces.find((item) => item.type === 'updates');
  const eventsSpace = serverSpaces.find((item) => item.type === 'event');
  const chatSpace = serverSpaces.find((item) => item.type === 'chat' && item.name === 'general') ?? serverSpaces.find((item) => item.type === 'chat');
  const serverSpaceIds = new Set(serverSpaces.map((item) => item.id));
  const memberIds = Array.from(new Set(state.messages.filter((message) => message.spaceId && serverSpaceIds.has(message.spaceId)).slice(-80).map((message) => message.authorId))).slice(0, 6);

  const open = (target?: Space) => target && dispatch({ type: 'select-space', spaceId: target.id });

  return (
    <div className="communityhome">
      <section className="communityhome__hero" style={{ '--home-brand': server.iconColor } as React.CSSProperties}>
        <div className="communityhome__identity">
          <div className="communityhome__servericon">{server.iconUrl ? <img src={server.iconUrl} alt="" /> : server.tag}</div>
          <div><span>You’re in</span><h2>{server.name}</h2><p>{server.description}</p></div>
        </div>
        <div className="communityhome__pulse">
          <div><strong>{server.memberCount.toLocaleString('en-GB')}</strong><span>members</span></div>
          <div><strong>{server.onlineCount.toLocaleString('en-GB')}</strong><span>here now</span></div>
        </div>
      </section>

      {server.ownerId !== state.currentMemberId && <FirstWeek key={`${state.currentMemberId}:${space.serverId}`} space={space} hasUpdates={updates.length > 0} onUpdate={() => {
        void loadCommunityUpdates(space.serverId).then((items) => setUpdates(items.filter((item) => item.status === 'published'))).catch(() => undefined);
      }} />}
      <div className="communityhome__grid">
        <section className="homecard homecard--update">
          <header><span><MegaphoneSimpleIcon size={16} /> Latest from the team</span>{updatesSpace && <button onClick={() => open(updatesSpace)}>All updates <ArrowRightIcon size={13} /></button>}</header>
          {latest ? <>
            <Chip tone="positive">New · {formatRelative(latest.publishedAt ?? latest.createdAt)}</Chip>
            <h3>{latest.title}</h3>
            <div className="homecard__copy">{renderRichText(latest.body, state.currentMemberId)}</div>
            {updatesSpace && <Button variant="ghost" size="sm" onClick={() => open(updatesSpace)}>Read the full story</Button>}
          </> : <div className="homecard__empty"><h3>The next chapter starts here.</h3><p>Founder notes, releases and invitations will appear here as the community grows.</p>{updatesSpace && <Button size="sm" onClick={() => open(updatesSpace)}>Open updates</Button>}</div>}
        </section>

        <section className="homecard homecard--event">
          <header><span><CalendarBlankIcon size={16} /> Next gathering</span>{eventsSpace && <button onClick={() => open(eventsSpace)}>Calendar <ArrowRightIcon size={13} /></button>}</header>
          {nextEvent ? <>
            <span className="homecard__countdown">{formatCountdown(nextEvent.startsAt)}</span>
            <h3>{nextEvent.title}</h3>
            <p>{formatEventTime(nextEvent.startsAt)} · {nextEvent.venue}</p>
            <div className="homecard__attendees">{nextEvent.attendeeIds.slice(0, 4).map((id) => { const member = members.find((item) => item.id === id); return member ? <Avatar key={id} member={member} size={28} /> : null; })}<span>{nextEvent.attendeeIds.length} going</span></div>
            {eventsSpace && <Button variant="secondary" size="sm" onClick={() => open(eventsSpace)}>See gathering</Button>}
          </> : <div className="homecard__empty"><h3>Nothing scheduled yet</h3><p>Digital and in-person gatherings will show up here.</p>{eventsSpace && <Button size="sm" onClick={() => open(eventsSpace)}>Browse gatherings</Button>}</div>}
        </section>
      </div>

      <section className="communityhome__belong">
        <div><span className="updatespace__eyebrow">People make the place</span><h3>Build familiarity, then belonging.</h3><p>Follow what the team is making, turn up for shared moments, and recognise the people who keep showing up.</p></div>
        <div className="communityhome__faces">{memberIds.map((id) => { const member = members.find((item) => item.id === id); return member ? <Avatar key={id} member={member} size={38} /> : null; })}</div>
      </section>

      <nav className="communityhome__paths" aria-label="Community shortcuts">
        {updatesSpace && <button onClick={() => open(updatesSpace)}><MegaphoneSimpleIcon /><span><strong>Stay in the loop</strong><small>Founder notes and releases</small></span><ArrowRightIcon /></button>}
        {eventsSpace && <button onClick={() => open(eventsSpace)}><UsersThreeIcon /><span><strong>Show up together</strong><small>Online and local gatherings</small></span><ArrowRightIcon /></button>}
        {chatSpace && <button onClick={() => open(chatSpace)}><ChatCircleDotsIcon /><span><strong>Meet the community</strong><small>Join today’s conversation</small></span><ArrowRightIcon /></button>}
      </nav>
    </div>
  );
}
