import { fencedSnippet, githubLinks } from '../../lib/smartShare';
import { GitHubChangeCard } from '../repo/GitHubChangeCard';
import { useEffect, useRef, useState } from 'react';
import { CodeIcon, LockSimpleIcon, PaperPlaneRightIcon, PlusCircleIcon, SmileyIcon, XIcon } from '@phosphor-icons/react';

import { MAX_ATTACHMENT_BYTES, isSafeAttachment } from '../../adapters/assets';
import { spaceById } from '../../data/servers';
import { uploadMessageAttachment } from '../../adapters/attachments';
import { serverEmoji } from '../../data/cosmetics';
import { sibStickerMessage, sibStickers, type SibSticker } from '../../data/sib';
import { useStore } from '../../state/store';
import type { CodeAttachment } from '../../types/domain';
import { IconButton } from '../ui/primitives';
import { CodeSnippetEditor } from './CodeSnippetEditor';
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
  onSend: (body: string, code?: CodeAttachment) => Promise<void>;
  readOnly: boolean;
  readOnlyReason: string;
  /** who "@" can reach here: the people in this space, plus its agent */
  mentionCandidates?: MentionCandidate[];
  allowAttachments?: boolean;
}

export function Composer({
  target,
  value,
  onChange,
  onSend,
  readOnly,
  readOnlyReason,
  mentionCandidates = [],
  allowAttachments = true,
}: ComposerProps) {
  const { state, dispatch } = useStore();
  const suggestedSnippet = fencedSnippet(value);
  const previewLinks = githubLinks(value);
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [snippetOpen, setSnippetOpen] = useState(false);
  const [snippet, setSnippet] = useState<CodeAttachment | undefined>();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!emojiOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!picker.current?.contains(event.target as Node)) setEmojiOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEmojiOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [emojiOpen]);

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
    if ((!body && !snippet) || sending) return;
    setSending(true);
    setMention(null);
    try {
      await onSend(body, snippet);
      setSnippet(undefined);
      setSnippetOpen(false);
    } catch (error) {
      dispatch({ type: 'push-toast', toast: { title: 'Message did not send', detail: error instanceof Error ? error.message : 'Your draft is still here. Try again.', tone: 'warning' } });
    } finally {
      setSending(false);
      textarea.current?.focus();
    }
  };

  const sendSticker = async (sticker: SibSticker) => {
    if (sending) return;
    setSending(true);
    setEmojiOpen(false);
    try {
      await onSend(sibStickerMessage(sticker));
    } catch (error) {
      dispatch({ type: 'push-toast', toast: { title: 'Message did not send', detail: error instanceof Error ? error.message : 'Your draft is still here. Try again.', tone: 'warning' } });
    } finally {
      setSending(false);
      textarea.current?.focus();
    }
  };

  /**
   * The draft holds a private attachment reference. Sending the message binds
   * that reference to its destination; downloads recheck access each time.
   */
  const attach = async (file: File) => {
    if (!isSafeAttachment(file)) {
      dispatch({ type: 'push-toast', toast: { title: 'That file type cannot be shared', detail: 'Use a code snippet for HTML, SVG or JavaScript source.', tone: 'warning' } });
      return;
    }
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
      const url = await uploadMessageAttachment(file, target.kind === 'conversation'
        ? { conversationId: state.activeConversationId ?? undefined }
        : { spaceId: state.activeSpaceIdByServer[state.activeServerId] });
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
      {!snippet && suggestedSnippet && <button className="composer__smart-share" type="button" onClick={() => {
        setSnippet(suggestedSnippet); onChange('');
      }}><CodeIcon size={16} /> Turn this code into a highlighted snippet</button>}
      {previewLinks.length > 0 && <details className="composer__link-preview"><summary>GitHub preview · {previewLinks.length} {previewLinks.length === 1 ? 'link' : 'links'}</summary>{previewLinks.map((url) => <GitHubChangeCard key={url} url={url} />)}</details>}
      {snippetOpen && (
        <CodeSnippetEditor
          initial={snippet}
          onClose={() => setSnippetOpen(false)}
          onAttach={(next) => {
            setSnippet(next);
            setSnippetOpen(false);
            textarea.current?.focus();
          }}
        />
      )}
      <div className="composer__box">
        {snippet && !snippetOpen && (
          <div className="composer__snippet" role="group" aria-label={`Attached code: ${snippet.filename}`}>
            <button type="button" className="composer__snippet-main" onClick={() => setSnippetOpen(true)}>
              <CodeIcon size={17} />
              <span><strong>{snippet.filename}</strong><small>{snippet.language} · {snippet.code.split('\n').length} lines</small></span>
            </button>
            <IconButton label="Remove code snippet" onClick={() => setSnippet(undefined)}><XIcon size={15} /></IconButton>
          </div>
        )}
        {allowAttachments && (
          <>
            <IconButton label="Attach a file" disabled={uploading} onClick={() => fileInput.current?.click()}>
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
          </>
        )}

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
            label={snippet ? 'Edit code snippet' : 'Attach a code snippet'}
            active={snippetOpen || Boolean(snippet)}
            onClick={() => setSnippetOpen((open) => !open)}
          >
            <CodeIcon size={18} />
          </IconButton>
          {target.kind === 'space' && (
          <div className="composer__emoji-wrap" ref={picker}>
            <IconButton
              label="Emoji and stickers"
              active={emojiOpen}
              aria-expanded={emojiOpen}
              aria-controls={emojiOpen ? 'composer-expression-picker' : undefined}
              onClick={() => setEmojiOpen((v) => !v)}
            >
              <SmileyIcon size={18} />
            </IconButton>
            {emojiOpen && (
              <div
                className="composer__expression-picker"
                id="composer-expression-picker"
                role="dialog"
                aria-label="Emoji and stickers"
              >
                <section className="composer__expression-section" aria-labelledby="sib-sticker-title">
                  <header>
                    <span id="sib-sticker-title">Sib</span>
                    <small>Your stickers</small>
                  </header>
                  <div className="composer__sticker-row" role="list">
                    {sibStickers.map((sticker) => (
                      <button
                        className="composer__sticker"
                        key={sticker.id}
                        type="button"
                        role="listitem"
                        title={sticker.name}
                        aria-label={`Send ${sticker.name}`}
                        disabled={sending}
                        onClick={() => void sendSticker(sticker)}
                      >
                        <img src={sticker.src} alt="" width="96" height="96" />
                      </button>
                    ))}
                  </div>
                </section>
                <section className="composer__expression-section" aria-labelledby="server-emoji-title">
                  <header>
                    <span id="server-emoji-title">Emoji</span>
                    <small>This community</small>
                  </header>
                  <div className="composer__emoji-row" role="list">
                    {emoji.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="listitem"
                        title={`:${item.name}:`}
                        aria-label={`Insert ${item.name}`}
                        onClick={() => {
                          onChange(`${value}${item.glyph ?? ''}`);
                          setEmojiOpen(false);
                          textarea.current?.focus();
                        }}
                      >
                        {item.glyph}
                      </button>
                    ))}
                    {emoji.length === 0 && <p>This community has no custom emoji yet.</p>}
                  </div>
                </section>
              </div>
            )}
          </div>
          )}
          <IconButton label="Send message" disabled={(!value.trim() && !snippet) || sending} onClick={submit}>
            <PaperPlaneRightIcon size={18} weight={value.trim() || snippet ? 'fill' : 'regular'} />
          </IconButton>
        </div>
      </div>
      <p className="composer__hint">
        <span className="composer__audience"><LockSimpleIcon size={12} /> {target.kind === 'conversation' ? 'Private conversation' : spaceById(state.activeSpaceIdByServer[state.activeServerId])?.audience === 'team' ? 'Team only' : 'Community · space access rules apply'}</span>
        <kbd>Enter</kbd> to send, <kbd>Shift</kbd> <kbd>Enter</kbd> for a new line
      </p>
    </div>
  );
}
