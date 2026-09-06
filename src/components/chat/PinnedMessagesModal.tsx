import { memberById } from '../../data/members';
import { spaceById } from '../../data/servers';
import { renderRichText } from '../../lib/richText';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import type { ID } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { EmptyState, Modal } from '../ui/primitives';

export function PinnedMessagesModal({ spaceId, onClose }: { spaceId: ID; onClose: () => void }) {
  const { state } = useStore();
  const space = spaceById(spaceId);
  const pinned = state.messages
    .filter((message) => message.spaceId === spaceId && message.pinned)
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));

  return (
    <Modal title={`Pinned in #${space?.name ?? 'space'}`} description="The messages this community kept close." onClose={onClose} width={620}>
      {pinned.length ? (
        <ol className="pins">
          {pinned.map((message) => {
            const author = memberById(message.authorId);
            return (
              <li key={message.id} className="pins__item">
                <Avatar member={author} size={32} presence={false} />
                <div>
                  <p className="pins__meta"><strong>{author.displayName}</strong><span>{formatRelative(message.sentAt)}</span></p>
                  <div className="pins__body">{renderRichText(message.body)}</div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <EmptyState title="Nothing pinned yet" body="Pinned messages will collect here for everyone who can see this space." />
      )}
    </Modal>
  );
}
