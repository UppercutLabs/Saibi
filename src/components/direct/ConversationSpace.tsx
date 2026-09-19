import { useMessageTimeline } from '../../hooks/useMessageTimeline';
import { HistoryControls } from '../chat/HistoryControls';
import { useState } from 'react';
import { ArrowBendUpLeftIcon, LockKeyIcon, XIcon } from '@phosphor-icons/react';

import { sendConversationMessage } from '../../adapters/direct';
import { memberById } from '../../data/members';
import { formatDayDivider, minutesBetween, sameDay } from '../../lib/time';
import { useStore } from '../../state/store';
import {
  conversationMentionCandidates,
  conversationTitle,
} from '../../state/selectors';
import type { CodeAttachment, Conversation, Message } from '../../types/domain';
import { Composer } from '../chat/Composer';
import { MessageRow } from '../chat/MessageRow';
import { EmptyState } from '../ui/primitives';
import '../chat/chat.css';
import './direct.css';

/** Messages from one person within this many minutes render as one block. */
const GROUP_WINDOW_MINUTES = 7;

/**
 * A private conversation.
 *
 * Deliberately the same reading surface as a space — the same rows, the same
 * grouping, the same composer — because a message is a message. What is gone is
 * everything that only means something inside a server: no permission gate on
 * posting (membership *is* the permission), no reputation, no pins, no
 * moderation.
 */
export function ConversationSpace({ conversation }: { conversation: Conversation }) {
  const { state, dispatch } = useStore();
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const { messages, firstUnreadId, scrollRef, onScroll, loading, olderLoading, error, hasMore, away, loadOlder, retry, jumpToLatest } = useMessageTimeline({ conversationId: conversation.id });

  const draft = state.drafts[conversation.id] ?? '';
  const setDraft = (value: string) =>
    dispatch({ type: 'set-draft', spaceId: conversation.id, value });

  const title = conversationTitle(conversation, state.currentMemberId);
  const others = conversation.memberIds.filter((id) => id !== state.currentMemberId);

  const send = async (body: string, code?: CodeAttachment) => {
    const message = await sendConversationMessage({
      conversationId: conversation.id, authorId: state.currentMemberId, body, replyToId: replyTo?.id, code,
    });
    dispatch({ type: 'send-message', message });
    setReplyTo(null);
  };

  return (
    <div className="chat">
      <div className="chat__scroll" ref={scrollRef} onScroll={onScroll}>
        <HistoryControls loading={loading} olderLoading={olderLoading} error={error} hasMore={hasMore} loadOlder={loadOlder} retry={retry} />
        <div className="chat__intro dm__intro">
          <h2>{title}</h2>
          <p>
            {conversation.kind === 'direct'
              ? `Your private conversation with ${
                  others.length === 1 ? memberById(others[0]).displayName : title
                }.`
              : `A private group with ${conversation.memberIds.length} people in it.`}
          </p>
          <p className="dm__privacy">
            <LockKeyIcon size={13} weight="fill" />
            Only the people in this conversation can read it. It belongs to no server, so no
            owner or moderator can reach it.
          </p>
        </div>

        {!loading && !error && messages.length === 0 && (
          <EmptyState title="Nothing here yet" body="Say something to get it started." />
        )}

        <ol className="chat__list">
          {messages.map((message, index) => {
            const previous = messages[index - 1];
            const author = memberById(message.authorId);
            const showDivider = !previous || !sameDay(previous.sentAt, message.sentAt);

            const grouped =
              !showDivider && message.id!==firstUnreadId &&
              previous !== undefined &&
              previous.authorId === message.authorId &&
              !message.replyToId &&
              minutesBetween(previous.sentAt, message.sentAt) < GROUP_WINDOW_MINUTES;

            return (
              <li key={message.id}>
                {message.id===firstUnreadId && <div className="chat__divider" role="separator" aria-label="New messages"><span>New messages</span></div>}
                {showDivider && (
                  <div className="chat__divider">
                    <span>{formatDayDivider(message.sentAt)}</span>
                  </div>
                )}
                <MessageRow
                  message={message}
                  author={author}
                  grouped={grouped}
                  dm
                  onReply={() => setReplyTo(message)}
                  onQuote={() =>
                    setDraft(`${draft}${draft ? '\n' : ''}> ${message.body.split('\n')[0]}\n`)
                  }
                  onMention={(member) =>
                    dispatch({
                      type: 'append-draft',
                      spaceId: conversation.id,
                      value: `@${member.handle} `,
                    })
                  }
                />
              </li>
            );
          })}
        </ol>

      </div>

      {away && <button className="chat__jump-latest" type="button" onClick={jumpToLatest}>Jump to latest messages ↓</button>}

      {replyTo && (
        <div className="chat__replying">
          <ArrowBendUpLeftIcon size={14} />
          <span>
            Replying to <strong>{memberById(replyTo.authorId).displayName}</strong>
          </span>
          <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
            <XIcon size={13} />
          </button>
        </div>
      )}

      <Composer
        target={{ name: title, kind: 'conversation' }}
        mentionCandidates={conversationMentionCandidates(conversation)}
        value={draft}
        onChange={setDraft}
        onSend={send}
        readOnly={false}
        readOnlyReason=""
      />
    </div>
  );
}
