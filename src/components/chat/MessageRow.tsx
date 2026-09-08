import { githubLinks } from '../../lib/smartShare';
import { GitHubChangeCard } from '../repo/GitHubChangeCard';
import { useState } from 'react';
import {
  ArrowBendUpLeftIcon,
  DotsThreeIcon,
  PushPinIcon,
  SmileyIcon,
  SparkleIcon,
} from '@phosphor-icons/react';

import { cosmeticById, serverEmoji } from '../../data/cosmetics';
import { memberById } from '../../data/members';
import { repositoryById } from '../../data/repositories';
import { events } from '../../data/events';
import { isLiveCommunity, setMessageRep } from '../../adapters/community';
import { editMessage } from '../../adapters/community';
import { useMemberStanding, usePermissions } from '../../hooks/usePermissions';
import { renderRichText } from '../../lib/richText';
import { sibStickerFromMessage } from '../../data/sib';
import { formatTime } from '../../lib/time';
import { useStore } from '../../state/store';
import type { Member, Message } from '../../types/domain';
import { startDirectConversation } from '../direct/openConversation';
import { useContextMenu } from '../menu/ContextMenu';
import { agentMenu, memberMenu, messageMenu } from '../menu/menus';
import { AgentPopover } from '../profile/AgentPopover';
import { MemberPopover } from '../profile/MemberPopover';
import { CommunityAffiliation } from '../profile/CommunityAffiliation';
import { CodeBlock } from '../repo/CodeBlock';
import { RepoCard } from '../repo/RepoCard';
import { EventCard } from '../events/EventCard';
import { Avatar } from '../ui/Avatar';
import { Chip, IconButton, RoleBadge, RoleName, roleStyleVars } from '../ui/primitives';

const QUICK_REACTIONS = ['👍', '🙏', '👀', '🎉'];
const MORE_REACTIONS = ['❤️', '🔥', '😂', '🤝', '🚀', '💡', '✅', '❓', '💯', '🙌', '🫡', '🐛'];

interface MessageRowProps {
  message: Message;
  author: Member;
  /** rendered inside the previous author's block, without a repeated header */
  grouped: boolean;
  onReply: () => void;
  onQuote: () => void;
  onMention: (member: Member) => void;
  /**
   * Rendered inside a private conversation. Everything server-shaped —
   * reputation, custom server emoji, the moderator half of the menu — comes off,
   * because a conversation has no server for any of it to resolve against.
   */
  dm?: boolean;
}

export function MessageRow({
  message,
  author,
  grouped,
  onReply,
  onQuote,
  onMention,
  dm = false,
}: MessageRowProps) {
  const { state, dispatch, reload, reloadDirect } = useStore();
  const { handler, open } = useContextMenu();
  const permissions = usePermissions();
  // A role is a server fact. Inside a conversation the author is just a person,
  // so their name is painted the default way rather than in a colour that
  // belongs to whichever server happens to be selected behind the inbox.
  const standing = useMemberStanding(author.id);
  const displayRole = dm ? undefined : standing.displayRole;
  const [popover, setPopover] = useState<DOMRect | null>(null);
  const [playingRep, setPlayingRep] = useState(false);
  const [repBusy, setRepBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.body);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);

  const isOwn = author.id === state.currentMemberId;
  const givenRep = (message.repFromIds ?? []).includes(state.currentMemberId);
  const repliedTo = message.replyToId
    ? state.messages.find((m) => m.id === message.replyToId)
    : undefined;
  const repository = message.repositoryId ? repositoryById(message.repositoryId) : undefined;
  const event = message.eventId ? events.find((e) => e.id === message.eventId) : undefined;
  const sibSticker = sibStickerFromMessage(message.body);

  const toggleRep = () => {
    if (message.agent || repBusy) return;
    const next = !givenRep;
    dispatch({
      type: 'toggle-message-rep',
      messageId: message.id,
      authorId: author.id,
      given: next,
    });
    if (next) {
      setPlayingRep(true);
      window.setTimeout(() => setPlayingRep(false), 1600);
    }
    if (!isLiveCommunity) return;
    setRepBusy(true);
    void setMessageRep({
      messageId: message.id,
      fromUserId: state.currentMemberId,
      toUserId: author.id,
      serverId: state.activeServerId,
      given: next,
    })
      .catch(() => {
        dispatch({
          type: 'toggle-message-rep',
          messageId: message.id,
          authorId: author.id,
          given: givenRep,
        });
      })
      .finally(() => setRepBusy(false));
  };

  const beginEdit = () => {
    setDraft(message.body);
    setEditing(true);
  };

  const commitEdit = () => {
    const body = draft.trim();
    setEditing(false);
    if (!body || body === message.body) return;

    const editedAt = new Date().toISOString();
    dispatch({ type: 'edit-message', messageId: message.id, body, editedAt });
    void editMessage(message.id, body).catch((error: unknown) => {
      // Put the original back rather than leaving an edit that only this tab
      // can see.
      dispatch({
        type: 'edit-message',
        messageId: message.id,
        body: message.body,
        editedAt: message.editedAt ?? '',
      });
      dispatch({
        type: 'push-toast',
        toast: {
          title: 'Could not save the edit',
          detail: error instanceof Error ? error.message : undefined,
          tone: 'warning',
        },
      });
    });
  };

  const openMessageMenu = handler(() =>
    messageMenu(message, author, dispatch, permissions, {
      onReply,
      onQuote,
      onAward: toggleRep,
      onEdit: beginEdit,
      isOwn,
      dm,
    }),
  );

  return (
    <article
      className="msg"
      data-grouped={grouped || undefined}
      data-pinned={message.pinned || undefined}
      data-repping={playingRep || undefined}
      onContextMenu={openMessageMenu}
      tabIndex={0}
      aria-label={`Message from ${author.displayName} at ${formatTime(message.sentAt)}`}
    >
      {repliedTo && (
        <div className="msg__replyline">
          <span className="msg__replyline-hook" aria-hidden="true" />
          <Avatar member={memberById(repliedTo.authorId)} size={16} presence={false} />
          <span className="msg__replyline-name">{memberById(repliedTo.authorId).displayName}</span>
          <span className="msg__replyline-body">{repliedTo.body.split('\n')[0]}</span>
        </div>
      )}

      <div className="msg__gutter">
        {grouped ? (
          <time className="msg__hovertime" dateTime={message.sentAt}>
            {formatTime(message.sentAt)}
          </time>
        ) : (
          <button
            type="button"
            className="msg__avatarbtn"
            aria-label={`${author.displayName}, open profile card`}
            onClick={(e) => setPopover(e.currentTarget.getBoundingClientRect())}
          >
            <Avatar
              member={author}
              size={38}
              frameId={isOwn ? state.equipped.frameId : undefined}
              presence={false}
            />
          </button>
        )}
      </div>

      <div className="msg__main">
        {!grouped && (
          <header className="msg__head">
            <button
              type="button"
              className="msg__author"
              style={roleStyleVars(
                displayRole?.color ?? 'var(--text-primary)',
                displayRole?.colorSecondary,
              )}
              onClick={(e) => setPopover(e.currentTarget.getBoundingClientRect())}
              onContextMenu={handler(() =>
                message.agent
                  ? agentMenu(author.displayName, author.handle, dispatch, permissions, {
                      onMention: () => onMention(author),
                    })
                  : memberMenu(author, dispatch, permissions, {
                      onMention: () => onMention(author),
                      isSelf: isOwn,
                      serverId: dm ? undefined : state.activeServerId,
                      currentMemberId: state.currentMemberId,
                      reload,
                      onMessage: () =>
                        void startDirectConversation(author.id, dispatch, reloadDirect),
                    }),
              )}
            >
              <RoleName
                name={author.displayName}
                color={displayRole?.color ?? 'var(--text-primary)'}
                colorSecondary={displayRole?.colorSecondary}
                style={displayRole?.style ?? 'flat'}
              />
              <CommunityAffiliation affiliation={author.affiliation} size={17} />
            </button>
            {/* Only the highest role held is shown beside a name. */}
            {displayRole && displayRole.color && <RoleBadge role={displayRole} size="sm" />}
            {message.agent && (
              <Chip tone="agent">
                <SparkleIcon size={11} weight="fill" /> {message.agent.name}
              </Chip>
            )}
            <time className="msg__time" dateTime={message.sentAt}>
              {formatTime(message.sentAt)}
            </time>
            {message.pinned && !dm && (
              <span className="msg__pinned" title="Pinned in this space">
                <PushPinIcon size={12} weight="fill" />
              </span>
            )}
          </header>
        )}

        {editing ? (
          <div className="msg__edit">
            <textarea
              className="msg__editinput"
              value={draft}
              autoFocus
              rows={Math.min(8, draft.split('\n').length + 1)}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  commitEdit();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  setEditing(false);
                }
              }}
            />
            <p className="msg__edithint">
              <kbd>Enter</kbd> to save · <kbd>Esc</kbd> to cancel
            </p>
          </div>
        ) : sibSticker ? (
          <div className="msg__sticker">
            <img src={sibSticker.src} alt={sibSticker.name} width="176" height="176" />
          </div>
        ) : (
          <div className="msg__body">{renderRichText(message.body, state.currentMemberId)}</div>
        )}

        {githubLinks(message.body).map((url) => <GitHubChangeCard key={url} url={url} />)}
        {message.code && (
          <CodeBlock
            attachment={message.code}
            messageId={
              message.id.startsWith('msg-orbit-') ||
              (isLiveCommunity && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(message.id))
                ? message.id
                : undefined
            }
          />
        )}
        {repository && <RepoCard repository={repository} compact />}
        {event && <EventCard event={event} compact />}

        {message.reactions.length > 0 && (
          <ul className="msg__reactions">
            {message.reactions.map((reaction) => {
              const custom = reaction.customEmojiId ? cosmeticById(reaction.customEmojiId) : undefined;
              const mine = reaction.memberIds.includes(state.currentMemberId);
              const names = reaction.memberIds.map((id) => memberById(id).displayName).join(', ');
              return (
                <li key={`${reaction.emoji}-${reaction.customEmojiId ?? ''}`}>
                  <button
                    type="button"
                    className="msg__reaction"
                    data-mine={mine || undefined}
                    title={`${names} reacted with ${custom ? `:${custom.name}:` : reaction.emoji}`}
                    aria-pressed={mine}
                    onClick={() =>
                      dispatch({
                        type: 'toggle-reaction',
                        messageId: message.id,
                        emoji: reaction.emoji,
                        customEmojiId: reaction.customEmojiId,
                      })
                    }
                  >
                    <span aria-hidden="true">{custom?.glyph ?? reaction.emoji}</span>
                    <span className="msg__reaction-count">{reaction.memberIds.length}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="msg__tools">
        {(dm || permissions.can('message.react')) && QUICK_REACTIONS.map((emoji) => (
          <IconButton
            key={emoji}
            label={`React with ${emoji}`}
            className="msg__tool"
            onClick={() =>
              dispatch({ type: 'toggle-reaction', messageId: message.id, emoji })
            }
          >
            <span aria-hidden="true" className="msg__tool-emoji">
              {emoji}
            </span>
          </IconButton>
        ))}
        {permissions.can('message.react') && !dm && serverEmoji(state.activeServerId)[0] && (
          <IconButton
            label={`React with :${serverEmoji(state.activeServerId)[0].name}:`}
            className="msg__tool"
            onClick={() =>
              dispatch({
                type: 'toggle-reaction',
                messageId: message.id,
                emoji: '',
                customEmojiId: serverEmoji(state.activeServerId)[0].id,
              })
            }
          >
            <span aria-hidden="true" className="msg__tool-emoji">
              {serverEmoji(state.activeServerId)[0].glyph}
            </span>
          </IconButton>
        )}
        {(dm || permissions.can('message.react')) && (
          <>
            <IconButton label="Add a different reaction" active={reactionPickerOpen} className="msg__tool" onClick={() => setReactionPickerOpen((open) => !open)}>
              <SmileyIcon size={16} />
            </IconButton>
            {reactionPickerOpen && (
              <div className="msg__reaction-picker" role="menu" aria-label="Choose a reaction">
                {MORE_REACTIONS.map((emoji) => (
                  <button key={emoji} role="menuitem" onClick={() => { dispatch({ type: 'toggle-reaction', messageId: message.id, emoji }); setReactionPickerOpen(false); }}>
                    {emoji}
                  </button>
                ))}
                {!dm && serverEmoji(state.activeServerId).map((emoji) => (
                  <button key={emoji.id} role="menuitem" title={`:${emoji.name}:`} onClick={() => { dispatch({ type: 'toggle-reaction', messageId: message.id, emoji: '', customEmojiId: emoji.id }); setReactionPickerOpen(false); }}>
                    {emoji.glyph}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <IconButton label="Reply" className="msg__tool" onClick={onReply}>
          <ArrowBendUpLeftIcon size={16} />
        </IconButton>
        {!message.agent && !dm && (
          <button
            type="button"
            className="msg__rep"
            data-given={givenRep || undefined}
            aria-pressed={givenRep}
            aria-label={givenRep ? 'Remove reputation' : 'Give reputation'}
            title={givenRep ? 'Remove reputation' : 'Give reputation'}
            disabled={repBusy}
            onClick={toggleRep}
          >
            {playingRep && (
              <img src="/rep-animation.gif?v=2" alt="" className="msg__repanim" />
            )}
            <span>+rep</span>
          </button>
        )}
        <IconButton
          label="More actions"
          className="msg__tool"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const spec = messageMenu(message, author, dispatch, permissions, {
              onReply,
              onQuote,
              onAward: toggleRep,
              onEdit: beginEdit,
              isOwn,
              dm,
            });
            open(spec, { x: rect.left - 180, y: rect.bottom + 4 }, event.currentTarget);
          }}
        >
          <DotsThreeIcon size={18} weight="bold" />
        </IconButton>
      </div>

      {/* An agent is not a member, so it gets its own card rather than a
        * profile lookup that would come back "Unknown member". There is no full
        * profile behind it, which is the point. */}
      {popover && message.agent && (
        <AgentPopover
          serverId={state.activeServerId}
          anchor={popover}
          confidence={message.agent.confidence}
          sourceArticleIds={message.agent.sourceArticleIds}
          onClose={() => setPopover(null)}
        />
      )}
      {popover && !message.agent && (
        <MemberPopover memberId={author.id} anchor={popover} onClose={() => setPopover(null)} />
      )}
    </article>
  );
}
