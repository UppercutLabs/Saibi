import { useCallback, useEffect, useState } from 'react';
import { ArrowSquareOutIcon, MegaphoneSimpleIcon, PaperPlaneTiltIcon, PlusIcon } from '@phosphor-icons/react';

import { loadCommunityUpdates, publishCommunityUpdate } from '../../adapters/updates';
import { members } from '../../data/members';
import { spaces } from '../../data/servers';
import { formatRelative } from '../../lib/time';
import { renderRichText } from '../../lib/richText';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { CommunityUpdate, Space } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, EmptyState } from '../ui/primitives';
import { UpdateEditor } from './UpdateEditor';
import { GitHubChangeCard } from '../repo/GitHubChangeCard';
import './community-home.css';

export function UpdatesSpace({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const permissions = usePermissions(space.id);
  const canManage = permissions.can('manage.server');
  const [updates, setUpdates] = useState<CommunityUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [publishing, setPublishing] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setUpdates(await loadCommunityUpdates(space.serverId));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load updates.');
    } finally {
      setLoading(false);
    }
  }, [space.serverId]);

  useEffect(() => {
    let active = true;
    void loadCommunityUpdates(space.serverId)
      .then((items) => { if (active) setUpdates(items); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load updates.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [space.serverId]);

  const publish = async (id: string) => {
    setPublishing(id);
    try {
      const saved = await publishCommunityUpdate(id);
      setUpdates((current) => current.map((update) => update.id === id ? saved : update));
      dispatch({ type: 'push-toast', toast: { title: 'Update published', detail: 'Members can now see it on Community Home.', tone: 'success' } });
    } catch (cause) {
      dispatch({ type: 'push-toast', toast: { title: 'Could not publish', detail: cause instanceof Error ? cause.message : undefined, tone: 'warning' } });
    } finally {
      setPublishing(null);
    }
  };

  const visible = canManage ? updates : updates.filter((update) => update.status === 'published');

  return (
    <div className="updatespace">
      <header className="updatespace__intro">
        <div>
          <span className="updatespace__eyebrow">From the people building it</span>
          <h2>Follow the story, not just the changelog.</h2>
          <p>Releases, decisions, milestones and invitations to take part stay readable after chat moves on.</p>
        </div>
        {canManage && <Button variant="primary" icon={<PlusIcon size={15} />} onClick={() => setEditorOpen(true)}>New update</Button>}
      </header>

      {loading ? (
        <div className="updatespace__loading">Loading the latest updates…</div>
      ) : error ? (
        <EmptyState title="Updates could not load" body={error} action={<Button loading={loading} onClick={() => { setLoading(true); void refresh(); }}>Try again</Button>} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<MegaphoneSimpleIcon />}
          title={canManage ? 'Tell people what is taking shape' : 'No updates yet'}
          body={canManage ? 'Publish the first founder note, release, milestone or invitation. It will lead the community home.' : 'The team’s next release or founder note will appear here.'}
          action={canManage ? <Button variant="primary" onClick={() => setEditorOpen(true)}>Write the first update</Button> : undefined}
        />
      ) : (
        <div className="updatespace__feed">
          {visible.map((update, index) => {
            const author = members.find((member) => member.id === update.authorId);
            return (
              <article className="updatecard" data-lead={index === 0 && update.status === 'published' || undefined} key={update.id}>
                <div className="updatecard__meta">
                  {author && <Avatar member={author} size={30} />}
                  <span>{author?.displayName ?? 'Community team'}</span>
                  <span>·</span>
                  <time dateTime={update.publishedAt ?? update.createdAt}>{formatRelative(update.publishedAt ?? update.createdAt)}</time>
                  <Chip tone={update.status === 'published' ? 'positive' : 'warning'}>{update.status}</Chip>
                  <Chip>{update.audience}</Chip>
                </div>
                <h3>{update.title}</h3>
                {update.body && <div className="updatecard__body">{renderRichText(update.body, state.currentMemberId)}</div>}
                {update.githubChanges?.map((change) => <GitHubChangeCard key={change.url} url={change.url} title={change.title} />)}
                {update.githubUrl && <GitHubChangeCard url={update.githubUrl} />}
                <div className="updatecard__links">
                  {update.githubUrl && <a href={update.githubUrl} target="_blank" rel="noreferrer noopener"><ArrowSquareOutIcon size={15} /> Open change</a>}
                  {update.eventId && <button type="button" onClick={() => {
                    const eventSpace = spaces.find((item) => item.serverId === space.serverId && item.type === 'event');
                    if (eventSpace) dispatch({ type: 'select-space', spaceId: eventSpace.id });
                  }}>Related gathering</button>}
                  {canManage && update.status === 'draft' && <Button size="sm" variant="secondary" icon={<PaperPlaneTiltIcon size={14} />} loading={publishing === update.id} onClick={() => void publish(update.id)}>Publish</Button>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {editorOpen && <UpdateEditor serverId={space.serverId} onClose={() => setEditorOpen(false)} onCreated={(update) => setUpdates((current) => [update, ...current])} />}
    </div>
  );
}
