import { useState } from 'react';
import { TrashIcon } from '@phosphor-icons/react';

import { createSpace, deleteSpace, updateSpace } from '../../adapters/shell';
import { patchServer, serverById, spaceById, spaces as allSpaces } from '../../data/servers';
import { useStore } from '../../state/store';
import type { ID, SpaceType } from '../../types/domain';
import { Button, Modal } from '../ui/primitives';
import { SpaceIcon } from '../shell/spaceIcon';
import { isPlatformAdminSpace } from '../../lib/platform';

const SPACE_TYPES: { type: SpaceType; label: string; blurb: string }[] = [
  { type: 'chat', label: 'Chat', blurb: 'A continuous conversation.' },
  { type: 'forum', label: 'Forum', blurb: 'One question per thread, with solutions.' },
  { type: 'knowledge', label: 'Knowledge', blurb: 'Kept answers a moderator approved.' },
  { type: 'project', label: 'Project', blurb: 'Work with a status and milestones.' },
  { type: 'event', label: 'Events', blurb: 'What is happening and who is going.' },
  { type: 'chapter', label: 'Chapter', blurb: 'A local group meeting in person.' },
  { type: 'repository', label: 'Repository', blurb: 'Code as a first-class object.' },
  { type: 'audio', label: 'Audio room', blurb: 'A room that can be opened and closed.' },
  { type: 'video', label: 'Video room', blurb: 'The same, with tiles.' },
  { type: 'custom', label: 'Custom', blurb: 'Build a data-backed space with an agent.' },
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
  const { state, dispatch, reload } = useStore();
  const server = serverById(state.activeServerId);
  const existing = spaceId ? spaceById(spaceId) : undefined;
  const protectedSpace = isPlatformAdminSpace(existing?.id);
  const coreSpace = existing?.type === 'home' || existing?.type === 'updates';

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
    if (!clean) return;
    setBusy(true);
    setError(null);
    try {
      if (existing) {
        await updateSpace(existing.id, {
          name: clean,
          topic: topic.trim(),
          type,
          category_id: category,
        });
      } else {
        const position = allSpaces.filter((space) => space.serverId === server.id).length;
        await createSpace({
          serverId: server.id,
          categoryId: category,
          type,
          name: clean,
          topic: topic.trim(),
          position,
        });
      }
      onClose();
      reload();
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
      // Drop it out of the category before the reload so the sidebar does not
      // flash a space that no longer exists.
      patchServer(server.id, {
        categories: server.categories.map((c) => ({
          ...c,
          spaceIds: c.spaceIds.filter((id) => id !== existing.id),
        })),
      });
      onClose();
      reload();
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
          : 'Pick what kind of space it is. The layout, not just the label, follows the type.'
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
