import { useRef, useState } from 'react';
import { CodeIcon, LockSimpleIcon, PaperPlaneRightIcon, PlusCircleIcon, SmileyIcon } from '@phosphor-icons/react';

import { MAX_ATTACHMENT_BYTES, attachmentPath, uploadPublicFile } from '../../adapters/assets';
import { serverEmoji } from '../../data/cosmetics';
import { useStore } from '../../state/store';
import { IconButton } from '../ui/primitives';
import { MentionMenu } from './MentionMenu';
import { activeMention, applyMention, rankCandidates, type MentionCandidate } from './mentions';

interface ComposerProps {
  /**
   * What is being posted into. A space renders as `#name`; a conversation
   * renders as the person or group's name, and hides the server emoji picker
   * because a conversation has no server to draw emoji from.
   */
  target: { name: string; kind: 'space' | 'conversation' };
  value: string;
  onChange: (value: string) => void;
  onSend: (body: string) => Promise<void>;
  readOnly: boolean;
  readOnlyReason: string;
  /** who "@" can reach here: the people in this space, plus its agent */
  mentionCandidates?: MentionCandidate[];
}

export function Composer({
  target,
  value,
  onChange,
  onSend,
  readOnly,
  readOnlyReason,
  mentionCandidates = [],
}: ComposerProps) {
  const { state, dispatch } = useStore();
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // The mention under the caret, and which row of the menu is highlighted.
  // `dismissed` is what lets Escape close the menu without also clearing the
  // half-typed handle the member is still editing.
  const [mention, setMention] = useState<ReturnType<typeof activeMention>>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  const matches = mention && !dismissed ? rankCandidates(mentionCandidates, mention.query) : [];
  const menuOpen = matches.length > 0;

  /** Re-reads the mention after any change of text or caret. */
  const syncMention = (node: HTMLTextAreaElement) => {
    const next = activeMention(node.value, node.selectionStart ?? 0);
    setMention(next);
    if (!next) setDismissed(false);
    setMentionIndex(0);
  };

  const insertMention = (candidate: MentionCandidate) => {
    if (!mention) return;
    const { text, caret } = applyMention(value, mention, candidate.handle);
    onChange(text);
    setMention(null);
    setDismissed(false);
    // The value lands on the next render, so the caret is placed after it.
    requestAnimationFrame(() => {
      const node = textarea.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(caret, caret);
    });
  };

  const emoji = target.kind === 'space' ? serverEmoji(state.activeServerId) : [];
  const label = target.kind === 'space' ? `#${target.name}` : target.name;

  if (readOnly) {
    return (
      <div className="composer composer--locked">
        <LockSimpleIcon size={15} />
        <p>{readOnlyReason}</p>
      </div>
    );
  }

  const submit = async () => {
    const body = value.trim();
    if (!body || sending) return;
    setSending(true);
    setMention(null);
    await onSend(body);
    setSending(false);
    textarea.current?.focus();
  };

  /**
   * An attachment is uploaded to storage and its public URL appended to the
   * draft, so it travels as part of the message rather than as a second kind of
   * object the renderer would have to know about.
   */
  const attach = async (file: File) => {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      dispatch({
        type: 'push-toast',
        toast: {
          title: 'That file is too large',
          detail: 'Attachments are capped at 10MB.',
          tone: 'warning',
        },
      });
      return;
    }

    setUploading(true);
    try {
      const url = await uploadPublicFile(
        attachmentPath(state.currentMemberId, file),
        file,
      );
      onChange(`${value}${value && !value.endsWith(' ') ? ' ' : ''}${url} `);
      textarea.current?.focus();
    } catch (error) {
      dispatch({
        type: 'push-toast',
        toast: {
          title: 'Upload failed',
          detail: error instanceof Error ? error.message : undefined,
          tone: 'warning',
        },
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="composer">
      {menuOpen && (
        <MentionMenu
          candidates={matches}
          activeIndex={mentionIndex}
          onPick={insertMention}
          onHover={setMentionIndex}
        />
      )}
      <div className="composer__box">
        <IconButton
          label="Attach a file"
          disabled={uploading}
          onClick={() => fileInput.current?.click()}
        >
          <PlusCircleIcon size={20} />
        </IconButton>
        <input
          ref={fileInput}
          type="file"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void attach(file);
          }}
        />

        <textarea
          ref={textarea}
          className="composer__input"
          rows={1}
          value={value}
          placeholder={`Message ${label}`}
          aria-label={`Message ${target.name}`}
          role="combobox"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? 'mention-list' : undefined}
          aria-activedescendant={menuOpen ? `mention-${mentionIndex}` : undefined}
          aria-autocomplete="list"
          onChange={(event) => {
            onChange(event.target.value);
            const node = event.target;
            node.style.height = 'auto';
            node.style.height = `${Math.min(node.scrollHeight, 220)}px`;
            syncMention(node);
          }}
          // Moving the caret with the mouse or the arrows can put it inside a
          // mention that was already typed, so the menu is re-read there too.
          onClick={(event) => syncMention(event.currentTarget)}
          onKeyUp={(event) => {
            if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
              syncMention(event.currentTarget);
            }
          }}
          onBlur={() => setMention(null)}
          onKeyDown={(event) => {
            // The menu takes the keys first, or Enter would send the message
            // with a half-typed handle in it.
            if (menuOpen) {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const step = event.key === 'ArrowDown' ? 1 : -1;
                setMentionIndex((index) => (index + step + matches.length) % matches.length);
                return;
              }
              if (event.key === 'Enter' || event.key === 'Tab') {
                event.preventDefault();
                insertMention(matches[mentionIndex]);
                return;
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                setDismissed(true);
                return;
              }
            }

            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void submit();
            }
          }}
        />

        <div className="composer__tools">
          <IconButton
            label="Insert a code block"
            onClick={() => onChange(`${value}${value ? '\n' : ''}\`\`\`ts\n\n\`\`\``)}
          >
            <CodeIcon size={18} />
          </IconButton>
          {target.kind === 'space' && (
          <div className="composer__emoji-wrap">
            <IconButton
              label="Server emoji"
              active={emojiOpen}
              aria-expanded={emojiOpen}
              onClick={() => setEmojiOpen((v) => !v)}
            >
              <SmileyIcon size={18} />
            </IconButton>
            {emojiOpen && (
              <div className="composer__emoji" role="menu" aria-label="Custom server emoji">
                {emoji.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    title={`:${item.name}:`}
                    onClick={() => {
                      onChange(`${value}${item.glyph ?? ''}`);
                      setEmojiOpen(false);
                      textarea.current?.focus();
                    }}
                  >
                    {item.glyph}
                  </button>
                ))}
                {emoji.length === 0 && <p>This server has no custom emoji yet.</p>}
              </div>
            )}
          </div>
          )}
          <IconButton label="Send message" disabled={!value.trim() || sending} onClick={submit}>
            <PaperPlaneRightIcon size={18} weight={value.trim() ? 'fill' : 'regular'} />
          </IconButton>
        </div>
      </div>
      <p className="composer__hint">
        <kbd>Enter</kbd> to send, <kbd>Shift</kbd> <kbd>Enter</kbd> for a new line
      </p>
    </div>
  );
}
