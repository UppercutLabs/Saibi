import { useMessageTimeline } from '../../hooks/useMessageTimeline';
import { HistoryControls } from './HistoryControls';
import { useState } from 'react';
import { ArrowBendUpLeftIcon, XIcon } from '@phosphor-icons/react';

import { messagingAdapter } from '../../adapters';
import { askAgentInSpace } from '../../adapters/agent';
import { agentAsMember, memberById } from '../../data/members';
import { usePermissions } from '../../hooks/usePermissions';
import { formatDayDivider, minutesBetween, sameDay } from '../../lib/time';
import { useStore } from '../../state/store';
import { spaceMentionCandidates } from '../../state/selectors';
import type { CodeAttachment, Message, Space } from '../../types/domain';
import { EmptyState } from '../ui/primitives';
import { Composer } from './Composer';
import { MessageRow } from './MessageRow';
import { addressesHandle } from './mentions';
import './chat.css';

/** Messages from one person within this many minutes render as one block. */
const GROUP_WINDOW_MINUTES = 7;

/**
 * `embedded` is set when the chat runs underneath another view, as it does in a
 * chapter space. The intro block is the space's title card, and a second title
 * under the chapter's own heading reads as a mistake.
 */
export function ChatSpace({ space, embedded = false }: { space: Space; embedded?: boolean }) {
  const { state, dispatch } = useStore();
  const permissions = usePermissions(space.id);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [thinking, setThinking] = useState(false);
  const { messages, firstUnreadId, scrollRef, onScroll, loading, olderLoading, error, hasMore, away, loadOlder, retry, jumpToLatest } = useMessageTimeline({ spaceId: space.id });

  const draft = state.drafts[space.id] ?? '';
  const setDraft = (value: string) => dispatch({ type: 'set-draft', spaceId: space.id, value });

  const readOnly = !permissions.can('message.send');
  const agent = state.agents[space.serverId];
  const candidates = spaceMentionCandidates(state, space.serverId);

  const send = async (body: string, code?: CodeAttachment) => {
    const message = await messagingAdapter.send({
      spaceId: space.id,
      authorId: state.currentMemberId,
      body,
      replyToId: replyTo?.id,
      code,
    });
    dispatch({ type: 'send-message', message });
    setReplyTo(null);

    // Tagging the agent by name is how you talk to it. Not awaited: the message
    // is already sent, and the reply arrives as its own row — over Realtime for
    // everybody else in the space, and by this dispatch for the person who
    // asked, whichever lands first.
    if (agent?.enabled && permissions.can('agent.ask') && addressesHandle(body, agent.handle)) {
      setThinking(true);
      void askAgentInSpace({ serverId: space.serverId, spaceId: space.id })
        .then((result) => dispatch({ type: 'send-message', message: result.message }))
        .catch((error: unknown) =>
          dispatch({
            type: 'push-toast',
            toast: {
              title: `${agent.name} could not answer`,
              detail: error instanceof Error ? error.message : undefined,
              tone: 'warning',
            },
          }),
        )
        .finally(() => setThinking(false));
    }
  };

  return (
    <div className="chat">
      <div className="chat__scroll" ref={scrollRef} onScroll={onScroll}>
        <HistoryControls loading={loading} olderLoading={olderLoading} error={error} hasMore={hasMore} loadOlder={loadOlder} retry={retry} />
        {!embedded && (
          <div className="chat__intro">
            <h2>
              <span aria-hidden="true">#</span>
              {space.name}
            </h2>
            <p>
              {space.topic || `A place to talk in ${space.name}.`}
            </p>
          </div>
        )}

        {!loading && !error && messages.length === 0 && (
          <EmptyState
            title="Nothing here yet"
            body={space.audience === 'team' ? 'Start the conversation with your team.' : 'Say hello. People with access to this space can join the conversation.'}
          />
        )}

        <ol className="chat__list">
          {messages.map((message, index) => {
            const previous = messages[index - 1];
            // An agent message has no author row; it is rendered from the
            // server's live agent config, so renaming the agent renames it
            // everywhere it has spoken.
            const author =
              message.agent && agent ? agentAsMember(agent) : memberById(message.authorId);
            const showDivider = !previous || !sameDay(previous.sentAt, message.sentAt);

            const grouped =
              !showDivider && message.id!==firstUnreadId &&
              previous !== undefined &&
              previous.authorId === message.authorId &&
              !previous.agent === !message.agent &&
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
                  onReply={() => setReplyTo(message)}
                  onQuote={() =>
                    setDraft(`${draft}${draft ? '\n' : ''}> ${message.body.split('\n')[0]}\n`)
                  }
                  onMention={(member) =>
                    dispatch({ type: 'append-draft', spaceId: space.id, value: `@${member.handle} ` })
                  }
                />
              </li>
            );
          })}
        </ol>

        {thinking && agent && (
          <p className="chat__thinking" role="status">
            <span className="chat__thinkingdot" aria-hidden="true" />
            {agent.name} is thinking…
          </p>
        )}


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
        target={{ name: space.name, kind: 'space' }}
        mentionCandidates={candidates}
        value={draft}
        onChange={setDraft}
        onSend={send}
        readOnly={readOnly}
        allowAttachments={permissions.can('message.attach')}
        readOnlyReason={
          permissions.overridden.includes('message.send')
            ? `Only the server team can post in ${space.name}. This space overrides the server default.`
            : 'You do not have permission to post here.'
        }
      />
    </div>
  );
}
