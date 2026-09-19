import { useState } from 'react';
import { TrashIcon } from '@phosphor-icons/react';

import { createSpace, deleteSpace, updateSpace } from '../../adapters/shell';
import {
  removeSpace as removeCachedSpace,
  serverById,
  spaceById,
  spaces as allSpaces,
  upsertSpace,
} from '../../data/servers';
import { useStore } from '../../state/store';
import { hasTeamAccess } from '../../state/permissions';
import { activeSpaceId, membershipOf, rolesForServer } from '../../state/selectors';
import type { Audience, ID, SpaceType } from '../../types/domain';
import { Button, Modal } from '../ui/primitives';
import { SpaceIcon } from '../shell/spaceIcon';
import { isPlatformAdminSpace } from '../../lib/platform';

const SPACE_TYPES: { type: SpaceType; label: string; blurb: string }[] = [
  { type: 'updates', label: 'Share updates', blurb: 'Product news, releases and founder notes.' },
  { type: 'chat', label: 'Discuss', blurb: 'Chat, share code and keep a conversation going.' },
  { type: 'forum', label: 'Get help', blurb: 'Questions, answers and useful solutions.' },
  { type: 'knowledge', label: 'Knowledge', blurb: 'Kept answers a moderator approved.' },
  { type: 'project', label: 'Project', blurb: 'Work with a status and milestones.' },
  { type: 'event', label: 'Host gatherings', blurb: 'Online or in person, with RSVPs and attendance.' },
  { type: 'chapter', label: 'Chapter', blurb: 'A local group meeting in person.' },
  { type: 'repository', label: 'Repository', blurb: 'Code as a first-class object.' },
  { type: 'audio', label: 'Audio room preview', blurb: 'Room and moderation preview. Audio is not connected yet.' },
  { type: 'video', label: 'Video room preview', blurb: 'Room and moderation preview. Video is not connected yet.' },
  { type: 'custom', label: 'Build a custom space', blurb: 'An interactive tool for your team or community.' },
];

/**
 * Creating and editing a space.
 *
 * Type is settable on an existing space because the canvas allows it — "owners
 * may change a space type when the conversion works cleanly" — but the warning
 * below is shown whenever the change would strand content, since a forum's
 * questions do not become chat messages.
 */
export function SpaceEditor({
  spaceId,
  categoryId,
  onClose,
}: {
  spaceId: ID | null;
  categoryId: ID | null;
  onClose: () => void;
}) {
  const { state, dispatch } = useStore();
  const server = serverById(state.activeServerId);
  const existing = spaceId ? spaceById(spaceId) : undefined;
  const protectedSpace = isPlatformAdminSpace(existing?.id);
  const coreSpace = existing?.type === 'home' || existing?.type === 'updates';

  const teamAccess = hasTeamAccess({ memberId: state.currentMemberId, server, membership: membershipOf(state.currentMemberId, server.id), roles: rolesForServer(server.id) });
  const [audience, setAudience] = useState<Audience>(existing?.audience ?? spaceById(activeSpaceId(state))?.audience ?? 'community');
  const [audienceConfirmed, setAudienceConfirmed] = useState(false);
  const audienceChanged = Boolean(existing) && (existing?.audience ?? 'community') !== audience;
  const [name, setName] = useState(existing?.name ?? '');
  const [topic, setTopic] = useState(existing?.topic ?? '');
  const [type, setType] = useState<SpaceType>(existing?.type ?? 'chat');
  const [category, setCategory] = useState<ID | null>(
    existing
      ? (server.categories.find((c) => c.spaceIds.includes(existing.id))?.id ?? null)
      : categoryId,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const typeChanged = Boolean(existing) && existing?.type !== type;

  const submit = async () => {
    const clean = name.trim().replace(/^#/, '');
    if (!clean || (audienceChanged && !audienceConfirmed)) return;
    setBusy(true);
    setError(null);
    try {
      const saved = existing
        ? await updateSpace(existing.id, {
            name: clean,
            topic: topic.trim(),
            type,
            category_id: category,
            audience,
          })
        : await createSpace({
            serverId: server.id,
            categoryId: category,
            audience,
            type,
            name: clean,
            topic: topic.trim(),
            position: allSpaces.filter((space) => space.serverId === server.id).length,
          });
      upsertSpace(saved, category);
      dispatch({ type: 'upsert-space', space: saved });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the space.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    setBusy(true);
    try {
      await deleteSpace(existing.id);
      dispatch({ type: 'remove-space', spaceId: existing.id });
      removeCachedSpace(existing.id);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete the space.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={existing ? `Edit ${server.terminology.space}` : `New ${server.terminology.space}`}
      description={
        existing
          ? undefined
          : 'What would you like people to do here?'
      }
      onClose={onClose}
      width={620}
    >
      <form
        className="addserver__form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {!existing&&<Button type="button" onClick={()=>dispatch({type:'set-overlay',overlay:{kind:'space-library'}})}>Browse the Custom Space Library</Button>}
        {teamAccess && <label className="field">
          <span className="field__label">Who is this for?</span>
          <select className="field__input" value={audience} onChange={(event) => { setAudience(event.target.value as Audience); setAudienceConfirmed(false); }}>
            <option value="community">Community — your members</option>
            <option value="team">Team — assigned staff only</option>
          </select>
          <span className="field__hint">Role restrictions still apply within either audience. A private beta group can stay in Community.</span>
        </label>}
        {audienceChanged && <label className="field field--row">
          <input type="checkbox" checked={audienceConfirmed} onChange={(event) => setAudienceConfirmed(event.target.checked)} />
          <span>I’ve reviewed the content and attachments. {audience === 'community' ? 'Community members with access to this space will be able to read its history.' : 'Community members will lose access to this space and its history.'}</span>
        </label>}
        <label className="field">
          <span className="field__label">Name</span>
          <input
            className="field__input"
            value={name}
            autoFocus
            maxLength={40}
            placeholder="general"
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">Topic</span>
          <input
            className="field__input"
            value={topic}
            maxLength={140}
            placeholder="One line saying what belongs here."
            onChange={(event) => setTopic(event.target.value)}
          />
        </label>

        <div className="field">
          <span className="field__label">Category</span>
          <select
            className="field__input"
            value={category ?? ''}
            onChange={(event) => setCategory(event.target.value || null)}
          >
            <option value="">No category</option>
            {server.categories.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <span className="field__label">Type</span>
          <div className="spacetypes">
            {SPACE_TYPES.map((option) => (
              <button
                key={option.type}
                type="button"
                className="spacetype"
                data-active={type === option.type || undefined}
                disabled={coreSpace}
                onClick={() => setType(option.type)}
              >
                <span className="spacetype__icon">
                  <SpaceIcon type={option.type} size={15} />
                </span>
                <span className="spacetype__label">{option.label}</span>
                <span className="spacetype__blurb">{option.blurb}</span>
              </button>
            ))}
          </div>
        </div>

        {protectedSpace && (
          <p className="addserver__warning">
            The platform control center is managed by Saibi and cannot be changed or deleted here.
          </p>
        )}

        {coreSpace && (
          <p className="addserver__warning">
            Community Home and Updates are part of every community. You can rename this space, but its type cannot be changed or deleted.
          </p>
        )}

        {typeChanged && !protectedSpace && (
          <p className="addserver__warning">
            Changing the type keeps the space and its permissions, but content that only makes sense
            under the old type — a forum’s questions, a room’s participants — will no longer be
            shown. Nothing is deleted.
          </p>
        )}

        {error && <p className="addserver__error">{error}</p>}

        <div className="addserver__actions">
          {existing && !protectedSpace && !coreSpace &&
            (confirmDelete ? (
              <>
                <span className="field__hint">Delete #{existing.name} and everything in it?</span>
                <Button type="button" size="sm" variant="danger" onClick={() => void remove()}>
                  Delete
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="ghost"
                icon={<TrashIcon size={13} />}
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </Button>
            ))}
          <Button type="submit" variant="primary" loading={busy} disabled={!name.trim() || busy || protectedSpace}>
            {existing ? 'Save' : 'Create'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
