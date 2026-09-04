import { useMemo, useState } from 'react';
import { CheckIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';

import { createGroupConversation, openDirectConversation } from '../../adapters/direct';
import { members as allMembers } from '../../data/members';
import { memberships } from '../../data/roles';
import { useStore } from '../../state/store';
import { presenceOf } from '../../state/selectors';
import type { ID } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, EmptyState, Modal } from '../ui/primitives';
import './direct.css';

/**
 * Starting a conversation.
 *
 * Only people you already share a server with are listed, which is the same
 * rule the database enforces: a Saibi account is not a public inbox. Picking one
 * person opens (or reopens) the direct conversation with them; picking several
 * makes a group, and those are never deduplicated.
 */
export function NewConversationModal({ onClose }: { onClose: () => void }) {
  const { state, dispatch, reloadDirect } = useStore();
  const [term, setTerm] = useState('');
  const [picked, setPicked] = useState<ID[]>([]);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reachable = useMemo(() => {
    const myServers = new Set(
      memberships
        .filter((membership) => membership.memberId === state.currentMemberId)
        .map((membership) => membership.serverId),
    );
    const shared = new Set(
      memberships
        .filter((membership) => myServers.has(membership.serverId))
        .map((membership) => membership.memberId),
    );
    return allMembers.filter(
      (member) => member.id !== state.currentMemberId && shared.has(member.id),
    );
  }, [state.currentMemberId]);

  const shown = useMemo(() => {
    const needle = term.trim().toLowerCase();
    if (!needle) return reachable;
    return reachable.filter(
      (member) =>
        member.displayName.toLowerCase().includes(needle) ||
        member.handle.toLowerCase().includes(needle),
    );
  }, [reachable, term]);

  const toggle = (id: ID) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((other) => other !== id) : [...current, id],
    );

  const submit = async () => {
    if (picked.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const conversationId =
        picked.length === 1
          ? await openDirectConversation(picked[0])
          : await createGroupConversation(title.trim(), picked);
      dispatch({ type: 'select-conversation', conversationId });
      reloadDirect();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start that conversation.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="New conversation"
      description="Anyone you share a server with. Pick one person for a direct message, or several for a group."
      onClose={onClose}
      width={520}
    >
      <div className="newdm">
        <label className="field newdm__search">
          <span className="sr-only">Search members</span>
          <MagnifyingGlassIcon size={15} />
          <input
            className="field__input"
            value={term}
            autoFocus
            placeholder="Search by name or handle"
            onChange={(event) => setTerm(event.target.value)}
          />
        </label>

        {picked.length > 1 && (
          <label className="field">
            <span className="field__label">Group name (optional)</span>
            <input
              className="field__input"
              value={title}
              maxLength={60}
              placeholder="Release crew"
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
        )}

        {shown.length === 0 ? (
          <EmptyState
            title="Nobody to message yet"
            body="You can only message members of a server you are both in. Join a server, or invite somebody to yours."
          />
        ) : (
          <ul className="newdm__list">
            {shown.map((member) => {
              const on = picked.includes(member.id);
              return (
                <li key={member.id}>
                  <button
                    type="button"
                    className="newdm__row"
                    data-on={on || undefined}
                    aria-pressed={on}
                    onClick={() => toggle(member.id)}
                  >
                    <Avatar member={member} size={30} presence={presenceOf(state, member.id)} />
                    <span className="newdm__text">
                      <span className="newdm__name">{member.displayName}</span>
                      <span className="newdm__handle">@{member.handle}</span>
                    </span>
                    <span className="newdm__check" aria-hidden="true">
                      {on && <CheckIcon size={13} weight="bold" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {error && <p className="addserver__error">{error}</p>}

        <div className="addserver__actions">
          <span className="field__hint">
            {picked.length === 0
              ? 'Nobody selected'
              : picked.length === 1
                ? 'Opens your conversation with them'
                : `Creates a group with ${picked.length} people`}
          </span>
          <Button
            type="button"
            variant="primary"
            loading={busy}
            disabled={picked.length === 0 || busy}
            onClick={() => void submit()}
          >
            {picked.length > 1 ? 'Create group' : 'Message'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
