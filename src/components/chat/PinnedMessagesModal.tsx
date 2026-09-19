import { useEffect, useState } from 'react';
import {
  loadPinnedMessages,
  type MessageCursor,
} from '../../adapters/message-history';
import { memberById } from '../../data/members';
import { spaceById } from '../../data/servers';
import { renderRichText } from '../../lib/richText';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import type { ID, Message } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, EmptyState, Modal } from '../ui/primitives';

export function PinnedMessagesModal({
  spaceId,
  onClose,
}: {
  spaceId: ID;
  onClose: () => void;
}) {
  const { state, dispatch } = useStore();
  const space = spaceById(spaceId);
  const live = /^[0-9a-f-]{36}$/i.test(spaceId);
  const [saved, setSaved] = useState<Message[]>([]);
  const [loading, setLoading] = useState(live),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  const [cursor, setCursor] = useState<MessageCursor>(),
    [hasMore, setHasMore] = useState(false);
  useEffect(() => {
    if (!live) return;
    let active = true;
    setLoading(true);
    setError('');
    void loadPinnedMessages(spaceId)
      .then((page) => {
        if (active) {
          setSaved(page.messages);
          setCursor(page.cursor);
          setHasMore(page.hasMore);
        }
      })
      .catch((e) => {
        if (active) setError(e.message ?? 'Could not load pinned messages');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [spaceId, live, state.dataRevision, revision]);
  const more = async () => {
    setLoading(true);
    setError('');
    try {
      const page = await loadPinnedMessages(spaceId, cursor);
      setSaved((old) => [
        ...old,
        ...page.messages.filter((m) => !old.some((v) => v.id === m.id)),
      ]);
      setCursor(page.cursor);
      setHasMore(page.hasMore);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not load pinned messages',
      );
    } finally {
      setLoading(false);
    }
  };
  const pinned = (
    live
      ? saved
      : state.messages.filter((m) => m.spaceId === spaceId && m.pinned)
  ).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return (
    <Modal
      title={`Pinned in #${space?.name ?? 'space'}`}
      description="The messages this community kept close."
      onClose={onClose}
      width={620}
    >
      {error && (
        <p role="alert">
          {error}{' '}
          <Button size="sm" onClick={() => setRevision((v) => v + 1)}>
            Retry
          </Button>
        </p>
      )}
      {loading && !pinned.length ? (
        <p role="status">Loading pins…</p>
      ) : pinned.length ? (
        <ol className="pins">
          {pinned.map((message) => (
            <li key={message.id} className="pins__item">
              <Avatar
                member={memberById(message.authorId)}
                size={32}
                presence={false}
              />
              <div>
                <p className="pins__meta">
                  <strong>{memberById(message.authorId).displayName}</strong>
                  <span>{formatRelative(message.sentAt)}</span>
                </p>
                <div className="pins__body">{renderRichText(message.body)}</div>
                <Button
                  size="sm"
                  onClick={() => {
                    onClose();
                    dispatch({
                      type: 'open-destination',
                      destination: {
                        serverId: space?.serverId,
                        spaceId,
                        target: { kind: 'message', id: message.id },
                      },
                    });
                  }}
                >
                  Open message
                </Button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        !error && (
          <EmptyState
            title="Nothing pinned yet"
            body="Pinned messages will collect here for everyone who can see this space."
          />
        )
      )}
      {hasMore && (
        <Button loading={loading} onClick={() => void more()}>
          Load more pins
        </Button>
      )}
    </Modal>
  );
}
