import { useState } from 'react';
import { CheckCircleIcon, CircleDashedIcon, KanbanIcon } from '@phosphor-icons/react';

import { memberById } from '../../data/members';
import { joinProject } from '../../adapters/community-objects';
import { repositoryById } from '../../data/repositories';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import { projectForSpace } from '../../state/selectors';
import type { Space } from '../../types/domain';
import { RepoCard } from '../repo/RepoCard';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, EmptyState } from '../ui/primitives';
import './events.css';

/**
 * A project space leads with the work: what it is, where it has got to, and
 * what is still open. No dashboard, no summary tiles.
 */
export function ProjectSpace({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const project = projectForSpace(state, space.id);
  const [joining, setJoining] = useState(false);

  if (!project) {
    return (
      <EmptyState
        icon={<KanbanIcon />}
        title="No project here yet"
        body="A project space holds one piece of work: a goal, the people on it, and what is still open."
      />
    );
  }

  const done = project.milestones.filter((m) => m.done).length;
  const joined = project.leadIds.includes(state.currentMemberId) || project.contributorIds.includes(state.currentMemberId);

  const join = async () => {
    if (joining || joined) return;
    setJoining(true);
    try {
      await joinProject(project.id, state.currentMemberId);
      dispatch({
        type: 'upsert-project',
        project: { ...project, contributorIds: [...project.contributorIds, state.currentMemberId] },
      });
      dispatch({ type: 'push-toast', toast: { title: 'You joined the project', detail: 'The project leads can now see you in the contributor list.', tone: 'success' } });
    } catch (cause) {
      dispatch({ type: 'push-toast', toast: { title: 'Could not join the project', detail: cause instanceof Error ? cause.message : undefined, tone: 'warning' } });
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="project">
      <header className="project__head">
        <div className="project__labels">
          <Chip tone={project.status === 'active' ? 'positive' : 'neutral'}>{project.status}</Chip>
          <span className="project__updated">Updated {formatRelative(project.updatedAt)}</span>
        </div>
        <h2 className="project__title">{project.name}</h2>
        <p className="project__summary">{project.summary}</p>
      </header>

      <div className="project__grid">
        <section className="project__section">
          <h3>
            Milestones
            <span className="project__progress">
              {done} of {project.milestones.length}
            </span>
          </h3>
          <ol className="project__milestones">
            {project.milestones.map((milestone) => (
              <li key={milestone.label} data-done={milestone.done || undefined}>
                {milestone.done ? (
                  <CheckCircleIcon size={16} weight="fill" />
                ) : (
                  <CircleDashedIcon size={16} />
                )}
                {milestone.label}
              </li>
            ))}
          </ol>
        </section>

        <section className="project__section">
          <h3>Open roles</h3>
          <ul className="project__roles">
            {project.openRoles.map((role) => (
              <li key={role}>
                <span>{role}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={joining}
                  disabled={joined}
                  onClick={() => void join()}
                >
                  {joined ? 'Joined' : 'Join project'}
                </Button>
              </li>
            ))}
          </ul>
        </section>

        <section className="project__section">
          <h3>People</h3>
          <ul className="project__people">
            {project.leadIds.map((id) => (
              <li key={id}>
                <Avatar member={memberById(id)} size={28} />
                <span>
                  <strong>{memberById(id).displayName}</strong>
                  <span>Lead</span>
                </span>
              </li>
            ))}
            {project.contributorIds.map((id) => (
              <li key={id}>
                <Avatar member={memberById(id)} size={28} />
                <span>
                  <strong>{memberById(id).displayName}</strong>
                  <span>Contributor</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="project__section">
          <h3>Repositories</h3>
          {project.repositoryIds.map((id) => {
            const repo = repositoryById(id);
            return repo ? <RepoCard key={id} repository={repo} /> : null;
          })}
        </section>
      </div>
    </div>
  );
}
