import { useState } from 'react';
import { GithubLogoIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';

import { createCommunityUpdate } from '../../adapters/updates';
import { useStore } from '../../state/store';
import type { CommunityUpdate, CommunityUpdateAudience, ID } from '../../types/domain';
import { Button, Modal } from '../ui/primitives';

export function UpdateEditor({
  serverId,
  onClose,
  onCreated,
}: {
  serverId: ID;
  onClose: () => void;
  onCreated: (update: CommunityUpdate) => void;
}) {
  const { state } = useStore();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<CommunityUpdateAudience>('everyone');
  const [githubUrl, setGithubUrl] = useState('');
  const [eventId, setEventId] = useState('');
  const [busy, setBusy] = useState<'draft' | 'published' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const events = state.events.filter((event) => event.serverId === serverId);

  const submit = async (status: 'draft' | 'published') => {
    if (!title.trim()) return;
    setBusy(status);
    setError(null);
    try {
      const update = await createCommunityUpdate({
        serverId,
        authorId: state.currentMemberId,
        title,
        body,
        audience,
        status,
        githubUrl: githubUrl || undefined,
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
      title="Share an update"
      description="Give members a reason to stay close: what changed, why it matters, and what they can do next."
      onClose={onClose}
      width={640}
    >
      <form
        className="updateeditor"
        onSubmit={(event) => {
          event.preventDefault();
          void submit('published');
        }}
      >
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
            <select className="field__input" value={audience} onChange={(event) => setAudience(event.target.value as CommunityUpdateAudience)}>
              <option value="everyone">Everyone</option>
              <option value="members">Members</option>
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
        <label className="field">
          <span className="field__label"><GithubLogoIcon size={14} /> GitHub link</span>
          <input className="field__input" type="url" value={githubUrl} onChange={(event) => setGithubUrl(event.target.value)} placeholder="https://github.com/…/releases/…" />
        </label>
        {error && <p className="addserver__error">{error}</p>}
        <div className="updateeditor__actions">
          <Button type="button" variant="ghost" loading={busy === 'draft'} disabled={!title.trim() || busy !== null} onClick={() => void submit('draft')}>Save draft</Button>
          <Button type="submit" variant="primary" icon={<PaperPlaneTiltIcon size={15} />} loading={busy === 'published'} disabled={!title.trim() || busy !== null}>Publish update</Button>
        </div>
      </form>
    </Modal>
  );
}
