import { useRef, useState } from 'react';
import { CodeIcon, LockSimpleIcon, PaperPlaneRightIcon, PlusCircleIcon, SmileyIcon } from '@phosphor-icons/react';

import { MAX_ATTACHMENT_BYTES, attachmentPath, uploadPublicFile } from '../../adapters/assets';
import { serverEmoji } from '../../data/cosmetics';
import { useStore } from '../../state/store';
import { IconButton } from '../ui/primitives';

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
}

export function Composer({
  target,
  value,
  onChange,
  onSend,
  readOnly,
  readOnlyReason,
}: ComposerProps) {
  const { state, dispatch } = useStore();
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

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
          onChange={(event) => {
            onChange(event.target.value);
            const node = event.target;
            node.style.height = 'auto';
            node.style.height = `${Math.min(node.scrollHeight, 220)}px`;
          }}
          onKeyDown={(event) => {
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
