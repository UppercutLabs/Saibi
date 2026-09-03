import {
  ArrowsClockwiseIcon,
  CalendarBlankIcon,
  GitBranchIcon,
  MapPinIcon,
  MedalIcon,
  MicrophoneIcon,
  MicrophoneSlashIcon,
  VideoCameraIcon,
  VideoCameraSlashIcon,
} from '@phosphor-icons/react';

import { chapters, events as allEvents } from '../../data/events';
import { memberById } from '../../data/members';
import { repositoryById } from '../../data/repositories';
import { serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { formatCountdown, formatRelative } from '../../lib/time';
import { nextRoleUnlock } from '../../state/permissions';
import { useStore } from '../../state/store';
import { projectForSpace, reputationOf, rolesForServer } from '../../state/selectors';
import type { Member, Space } from '../../types/domain';
import { MemberList } from '../chat/MemberList';
import { Avatar } from '../ui/Avatar';
import { Chip, ReputationBadge, SectionLabel } from '../ui/primitives';

/**
 * The contextual panel.
 *
 * It is open by default and its contents follow the selected space. A chat
 * space gets the member list; a support space gets the standing that decides
 * what a helper can do; a repository gets the repository; a live room gets its
 * participants. The panel is never a duplicate of the main column.
 */
export function RightPanel({ space, onMention }: { space: Space; onMention: (member: Member) => void }) {
  const { state } = useStore();
  const wide = space.type === 'repository' || space.type === 'project' || space.type === 'event';

  return (
    <aside
      className={`panel${wide ? ' panel--wide' : ''}`}
      aria-label={`Details for ${space.name}`}
    >
      <div className="panel__scroll">
        <PanelContent space={space} onMention={onMention} key={space.id + state.activeServerId} />
      </div>
    </aside>
  );
}

function PanelContent({ space, onMention }: { space: Space; onMention: (member: Member) => void }) {
  const { state } = useStore();
  const server = serverById(state.activeServerId);

  switch (space.type) {
    case 'chat':
      return <MemberList onMention={onMention} />;

    case 'forum':
    case 'knowledge':
      return <SupportPanel />;

    case 'repository':
      return <RepositoryPanel space={space} />;

    case 'project':
      return <ProjectPanel space={space} />;

    case 'event':
    case 'chapter':
      return <EventsPanel space={space} />;

    case 'audio':
    case 'video':
      return <LivePanel space={space} />;

    default:
      return (
        <>
          <SectionLabel>About</SectionLabel>
          <div className="panel__block">
            <p>{space.topic ?? server.description}</p>
          </div>
        </>
      );
  }
}

/* ------------------------------------------------------------------ support */

function SupportPanel() {
  const { state } = useStore();
  const server = serverById(state.activeServerId);
  const permissions = usePermissions();
  const roles = rolesForServer(server.id);
  const myReputation = reputationOf(state, state.currentMemberId);
  const unlock = nextRoleUnlock(roles, server.id, myReputation);

  const questions = state.questions.filter((q) => q.spaceId === 'sp-help');
  const solved = questions.filter((q) => q.status === 'solved').length;

  // Helpers ranked by reputation earned in this server. Roles are shown beside
  // them but never mixed into the ranking, because they are separate systems.
  const helpers = Object.entries(state.reputation[server.id] ?? {})
    .sort(([, a], [, b]) => b - a)
    .slice(0, 6);

  return (
    <>
      <SectionLabel>Your standing here</SectionLabel>
      <div className="panel__block">
        <div className="panel__standing">
          <ReputationBadge value={myReputation} label={server.terminology.reputation} />
          {permissions.displayRole && <Chip tone="neutral">{permissions.displayRole.name}</Chip>}
        </div>
        <p className="panel__note">
          Roles are granted by the server team. Your {server.terminology.reputation} is earned here
          and does not travel to another server.
        </p>
        {unlock && (
          <div className="panel__unlock">
            <MedalIcon size={14} />
            <div>
              <p>
                <strong>{unlock.remaining}</strong> more unlocks {unlock.role.name}
              </p>
              <p className="panel__note">{unlock.role.earnedBy}</p>
            </div>
          </div>
        )}
      </div>

      <SectionLabel>This space</SectionLabel>
      <div className="panel__block">
        <dl>
          <div className="panel__stat">
            <dt>Questions</dt>
            <dd>{questions.length}</dd>
          </div>
          <div className="panel__stat">
            <dt>Solved</dt>
            <dd>{solved}</dd>
          </div>
          <div className="panel__stat">
            <dt>In the knowledge base</dt>
            <dd>{state.articles.filter((a) => a.serverId === server.id).length}</dd>
          </div>
        </dl>
      </div>

      <SectionLabel>Most {server.terminology.reputation} here</SectionLabel>
      <ul className="panel__block">
        {helpers.map(([memberId, score]) => {
          const member = memberById(memberId);
          return (
            <li key={memberId} className="memberrow" style={{ cursor: 'default' }}>
              <Avatar member={member} size={26} />
              <span className="memberrow__text">
                <span className="memberrow__name">{member.displayName}</span>
              </span>
              <ReputationBadge value={score} size="sm" />
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* --------------------------------------------------------------- repository */

function RepositoryPanel({ space }: { space: Space }) {
  const repository = space.repositoryId ? repositoryById(space.repositoryId) : undefined;
  if (!repository) return null;

  return (
    <>
      <SectionLabel>Repository</SectionLabel>
      <div className="panel__block">
        <p className="panel__reponame">
          {repository.owner}/{repository.name}
        </p>
        <p>{repository.description}</p>
        <dl style={{ marginTop: 'var(--space-5)' }}>
          <div className="panel__stat">
            <dt>Default branch</dt>
            <dd>{repository.defaultBranch}</dd>
          </div>
          <div className="panel__stat">
            <dt>Stars</dt>
            <dd>{repository.stars.toLocaleString('en-GB')}</dd>
          </div>
          <div className="panel__stat">
            <dt>Open issues</dt>
            <dd>{repository.openIssues}</dd>
          </div>
          <div className="panel__stat">
            <dt>Open reviews</dt>
            <dd>{repository.openPullRequests}</dd>
          </div>
        </dl>
      </div>

      <SectionLabel>Latest commit</SectionLabel>
      <div className="panel__block">
        <p className="panel__commit">
          <code>{repository.lastCommit.sha}</code> {repository.lastCommit.message}
        </p>
        <p className="panel__note">
          {memberById(repository.lastCommit.authorId).displayName},{' '}
          {formatRelative(repository.lastCommit.at)}
        </p>
      </div>

      <SectionLabel>Contributors</SectionLabel>
      <ul className="panel__block">
        {repository.contributors.map((contributor) => {
          const member = memberById(contributor.memberId);
          return (
            <li key={contributor.memberId} className="memberrow" style={{ cursor: 'default' }}>
              <Avatar member={member} size={26} />
              <span className="memberrow__text">
                <span className="memberrow__name">{member.displayName}</span>
                <span className="memberrow__status">
                  {contributor.commits.toLocaleString('en-GB')} commits
                </span>
              </span>
            </li>
          );
        })}
      </ul>

      <SectionLabel>Attached to</SectionLabel>
      <div className="panel__block">
        <p className="panel__note">
          A repository is its own object, not a kind of space. It can be attached to a server, a
          space, a profile, a project or an event, and this one is attached to four of them.
        </p>
        <ul className="panel__links">
          <li>
            <GitBranchIcon size={13} /> {space.name}, in this server
          </li>
          <li>
            <CalendarBlankIcon size={13} /> Release walkthrough, 9 September
          </li>
        </ul>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ project */

function ProjectPanel({ space }: { space: Space }) {
  const { state } = useStore();
  const project = projectForSpace(state, space.id);
  if (!project) return null;
  const done = project.milestones.filter((m) => m.done).length;

  return (
    <>
      <SectionLabel>Project</SectionLabel>
      <div className="panel__block">
        <p>{project.summary}</p>
        <dl style={{ marginTop: 'var(--space-5)' }}>
          <div className="panel__stat">
            <dt>Status</dt>
            <dd>{project.status}</dd>
          </div>
          <div className="panel__stat">
            <dt>Milestones done</dt>
            <dd>
              {done}/{project.milestones.length}
            </dd>
          </div>
          <div className="panel__stat">
            <dt>Open roles</dt>
            <dd>{project.openRoles.length}</dd>
          </div>
        </dl>
      </div>

      <SectionLabel>Leads</SectionLabel>
      <ul className="panel__block">
        {project.leadIds.map((id) => (
          <li key={id} className="memberrow" style={{ cursor: 'default' }}>
            <Avatar member={memberById(id)} size={26} />
            <span className="memberrow__text">
              <span className="memberrow__name">{memberById(id).displayName}</span>
            </span>
          </li>
        ))}
      </ul>

      <SectionLabel>Repositories</SectionLabel>
      <div className="panel__block">
        <ul className="panel__links">
          {project.repositoryIds.map((id) => {
            const repo = repositoryById(id);
            return repo ? (
              <li key={id}>
                <GitBranchIcon size={13} /> {repo.owner}/{repo.name}
              </li>
            ) : null;
          })}
        </ul>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------- events */

function EventsPanel({ space }: { space: Space }) {
  const { state } = useStore();
  const chapter = space.chapterId ? chapters.find((c) => c.id === space.chapterId) : undefined;

  const upcoming = allEvents
    .filter((e) => e.serverId === state.activeServerId)
    .filter((e) => !chapter || e.chapterId === chapter.id)
    .filter((e) => (state.eventStatus[e.id] ?? e.proposalStatus) === 'approved')
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const pending = allEvents.filter(
    (e) => (state.eventStatus[e.id] ?? e.proposalStatus) === 'awaiting-approval',
  );

  return (
    <>
      {chapter && (
        <>
          <SectionLabel>Chapter</SectionLabel>
          <div className="panel__block">
            <p className="panel__chaptername">{chapter.name}</p>
            <p className="panel__note">
              <MapPinIcon size={12} /> {chapter.city}, {chapter.country} · {chapter.memberCount}{' '}
              members
            </p>
          </div>
        </>
      )}

      <SectionLabel>Coming up</SectionLabel>
      <ul className="panel__block">
        {upcoming.map((event) => (
          <li key={event.id} className="panel__event">
            <span
              className="panel__eventbar"
              style={{ background: event.coverGradient[1] }}
              aria-hidden="true"
            />
            <span className="panel__eventtext">
              <span className="panel__eventtitle">{event.title}</span>
              <span className="panel__note">
                {formatCountdown(event.startsAt)} · {event.venue}
              </span>
              {event.recurrence && (
                <span className="panel__note">
                  <ArrowsClockwiseIcon size={11} /> {event.recurrence.rule}
                </span>
              )}
            </span>
            {state.rsvps[event.id] === 'going' && <Chip tone="positive">Going</Chip>}
          </li>
        ))}
        {upcoming.length === 0 && <p className="panel__note">Nothing scheduled.</p>}
      </ul>

      {pending.length > 0 && (
        <>
          <SectionLabel>Waiting for approval</SectionLabel>
          <div className="panel__block">
            {pending.map((event) => (
              <p key={event.id} className="panel__note">
                <strong>{event.title}</strong>, proposed by{' '}
                {memberById(event.proposedById).displayName}
              </p>
            ))}
          </div>
        </>
      )}

      {chapter && (
        <>
          <SectionLabel>Ambassadors</SectionLabel>
          <ul className="panel__block">
            {chapter.ambassadorIds.map((id) => (
              <li key={id} className="memberrow" style={{ cursor: 'default' }}>
                <Avatar member={memberById(id)} size={26} />
                <span className="memberrow__text">
                  <span className="memberrow__name">{memberById(id).displayName}</span>
                  <span className="memberrow__status">Verified host</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/* --------------------------------------------------------------------- live */

function LivePanel({ space }: { space: Space }) {
  const { state } = useStore();
  const room = state.rooms[space.id];
  if (!room) return null;

  return (
    <>
      <SectionLabel>
        In the room <span className="memberlist__count">{room.participants.length}</span>
      </SectionLabel>

      {room.state === 'closed' ? (
        <div className="panel__block">
          <p className="panel__note">
            This room is closed. Nobody is inside and nobody can join until a moderator or an
            ambassador opens it.
          </p>
        </div>
      ) : (
        <ul className="panel__block">
          {room.participants.map((participant) => {
            const member = memberById(participant.memberId);
            return (
              <li key={participant.memberId} className="livepanel__row">
                <Avatar member={member} size={26} presence={false} />
                <span className="livepanel__name">{member.displayName}</span>
                <span className="livepanel__icons">
                  {participant.muted ? (
                    <MicrophoneSlashIcon size={13} data-off="" aria-label="Muted" />
                  ) : (
                    <MicrophoneIcon size={13} data-on="" aria-label="Unmuted" />
                  )}
                  {room.medium === 'video' &&
                    (participant.videoOn ? (
                      <VideoCameraIcon size={13} data-on="" aria-label="Camera on" />
                    ) : (
                      <VideoCameraSlashIcon size={13} aria-label="Camera off" />
                    ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <SectionLabel>About this room</SectionLabel>
      <div className="panel__block">
        <p>{space.topic}</p>
        <dl style={{ marginTop: 'var(--space-5)' }}>
          <div className="panel__stat">
            <dt>Type</dt>
            <dd>{room.medium}</dd>
          </div>
          <div className="panel__stat">
            <dt>Capacity</dt>
            <dd>{room.capacity}</dd>
          </div>
          <div className="panel__stat">
            <dt>State</dt>
            <dd>{room.state}</dd>
          </div>
        </dl>
        <p className="panel__note">
          Opening, closing and who is in the room are live. No audio or video is carried — that
          needs a media service.
        </p>
      </div>
    </>
  );
}
