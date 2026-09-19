import { spaces, serverById } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { MarkdownBody } from '../../lib/markdown';
import { useState } from 'react';
import { GithubLogoIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';

import { createCommunityUpdate } from '../../adapters/updates';
import { GitHubChangePicker } from './GitHubChangePicker';
import { useStore } from '../../state/store';
import type { CommunityUpdate, CommunityUpdateAudience, ID, PublishedGitHubChange } from '../../types/domain';
import { Button, Modal } from '../ui/primitives';
import { parseGitHubChangeUrl } from '../../lib/githubChange';
import { GitHubChangeCard } from '../repo/GitHubChangeCard';

export function UpdateEditor({
  serverId,
  existing,
  onClose,
  onCreated,
}: {
  serverId: ID;
  existing?: CommunityUpdate;
  onClose: () => void;
  onCreated: (update: CommunityUpdate) => void;
}) {
  const { state } = useStore();
  const [title, setTitle] = useState(existing?.title ?? '');
  const [stage,setStage] = useState<'compose'|'review'>('compose');
  const permissions = usePermissions();
  const canPublish = permissions.can('manage.server');
  const [discussionSpaceId,setDiscussionSpaceId] = useState(existing?.discussionSpaceId ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [audience, setAudience] = useState<CommunityUpdateAudience>(existing?.audience === 'everyone' ? 'members' : existing?.audience ?? 'members');
  const [selectedChanges, setSelectedChanges] = useState<PublishedGitHubChange[]>(existing?.githubChanges ?? []);
  const [privateApproved, setPrivateApproved] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [githubUrl, setGithubUrl] = useState(existing?.githubUrl ?? '');
  const [eventId, setEventId] = useState(existing?.eventId ?? '');
  const [busy, setBusy] = useState<'draft' | 'published' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const events = state.events.filter((event) => event.serverId === serverId && event.proposalStatus === 'approved' && (event.audience ?? 'community') === (audience === 'team' ? 'team' : 'community'));
  const conversations = spaces.filter((space) => space.serverId === serverId && space.type === 'chat' && (space.audience ?? 'community') === (audience === 'team' ? 'team' : 'community'));

  const submit = async (status: 'draft' | 'published') => {
    if (!title.trim()) return;
    if (status === 'published' && selectedChanges.some((change) => change.private) && !privateApproved) { setError('Review the selected private repository titles and links before sharing them.'); return; }
    if (selectedChanges.some((change) => !change.title.trim())) { setError('Give every selected change a title.'); return; }
    if (githubUrl.trim() && !parseGitHubChangeUrl(githubUrl)) {
      setError('Attach a valid github.com link, or leave the product change empty.');
      return;
    }
    setBusy(status);
    setError(null);
    try {
      const update = await createCommunityUpdate({
        id:existing?.id,
        reviewed:stage === 'review',
        discussionSpaceId:discussionSpaceId || undefined,
        serverId,
        authorId: state.currentMemberId,
        title,
        body,
        audience,
        status,
        githubUrl: githubUrl || undefined,
        githubChanges: selectedChanges,
        eventId: eventId || undefined,
      });
      onCreated(update);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this update.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      title={stage === 'review' ? 'Review before publishing' : existing ? 'Edit your update' : 'Prepare an update'}
      description="Give members a reason to stay close: what changed, why it matters, and what they can do next."
      onClose={onClose}
      width={640}
    >
      <form
        className="updateeditor"
        onSubmit={(event) => {
          event.preventDefault();
          if (stage === 'compose') setStage('review'); else void submit('published');
        }}
      >
        {stage === 'compose' ? <>
        <label className="field">
          <span className="field__label">Headline</span>
          <input className="field__input" autoFocus maxLength={140} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What just changed?" />
        </label>
        <label className="field">
          <span className="field__label">The story</span>
          <textarea className="field__input updateeditor__body" maxLength={20000} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Tell people why this matters, what went into it, and how they can take part." />
        </label>
        <div className="updateeditor__row">
          <label className="field">
            <span className="field__label">Audience</span>
            <select className="field__input" value={audience} onChange={(event) => { setAudience(event.target.value as CommunityUpdateAudience); setEventId(''); setDiscussionSpaceId(''); setPrivateApproved(false); }}>

              <option value="members">Community members</option>
              <option value="team">Team</option>
            </select>
          </label>
          <label className="field">
            <span className="field__label">Related event</span>
            <select className="field__input" value={eventId} onChange={(event) => setEventId(event.target.value)}>
              <option value="">None</option>
              {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
            </select>
          </label>
        </div>
        <label className="field"><span className="field__label">Discuss it in</span><select className="field__input" value={discussionSpaceId} onChange={(e) => setDiscussionSpaceId(e.target.value)}><option value="">No discussion attached</option>{conversations.map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}</select><small>A conversation will be created when you publish.</small></label>
        <label className="field">
          <span className="field__label"><GithubLogoIcon size={14} /> Product change</span>
          <input className="field__input" type="url" value={githubUrl} onChange={(event) => setGithubUrl(event.target.value)} placeholder="Paste a commit, pull request or release URL" />
        </label>
        <Button type="button" variant="secondary" onClick={() => setPickerOpen((open) => !open)}>{pickerOpen ? 'Hide change picker' : 'Attach changes from connected GitHub'}</Button>
        {pickerOpen && <GitHubChangePicker serverId={serverId} value={selectedChanges} onChange={(changes) => { setSelectedChanges(changes); setPrivateApproved(false); }} />}
        {selectedChanges.length > 0 && <div aria-label="Published change preview">{selectedChanges.map((change) => <GitHubChangeCard key={change.url} url={change.url} title={change.title} />)}</div>}
        {githubUrl && (parseGitHubChangeUrl(githubUrl)
          ? <GitHubChangeCard url={githubUrl} title={title || undefined} />
          : <p className="updateeditor__url-error">Use a link from github.com.</p>)}
        </> : <section className="updateeditor__preview">
          <p><strong>{audience === 'team' ? 'Team only' : 'Community members'} · {serverById(serverId).name}</strong></p>
          <h2>{title}</h2><MarkdownBody source={body} />
          {selectedChanges.map((change) => <GitHubChangeCard key={change.url} url={change.url} title={change.title} />)}
          {githubUrl && <GitHubChangeCard url={githubUrl} />}
          {eventId && <p>Gathering: {events.find((e) => e.id === eventId)?.title}</p>}
          {discussionSpaceId && <p>Discussion: {conversations.find((s) => s.id === discussionSpaceId)?.name}</p>}
          <p className="field__hint">Only the text and links above will be published. Check names, plans and private repository details before sharing.</p>
        </section>}
        {selectedChanges.some((change) => change.private) && <label className="field__hint"><input type="checkbox" checked={privateApproved} onChange={(event) => setPrivateApproved(event.target.checked)} /> I have reviewed these private repository titles and links and want to share them with the selected audience. Source code stays private.</label>}
        {error && <p className="addserver__error">{error}</p>}
        <div className="updateeditor__actions">
          <Button type="button" variant="ghost" hidden={existing?.status === 'published'} loading={busy === 'draft'} disabled={!title.trim() || busy !== null} onClick={() => void submit('draft')}>Save draft</Button>
          {stage === 'review' && <Button type="button" onClick={() => setStage('compose')}>Back to editing</Button>}
          {canPublish && <Button type="submit" variant="primary" icon={<PaperPlaneTiltIcon size={15} />} loading={busy === 'published'} disabled={!title.trim() || busy !== null}>{stage === 'compose' ? 'Review update' : existing?.status === 'published' ? 'Publish reviewed changes' : 'Publish update'}</Button>}
        </div>
        {!canPublish && <p className="field__hint">Save your draft for a server manager to review and publish.</p>}
      </form>
    </Modal>
  );
}
