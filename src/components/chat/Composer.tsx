import { useRef, useState } from 'react';
import { CodeIcon, LockSimpleIcon, PaperPlaneRightIcon, PlusCircleIcon, SmileyIcon } from '@phosphor-icons/react';

import { uploadAdapter } from '../../adapters';
import { serverEmoji } from '../../data/cosmetics';
import { useStore } from '../../state/store';
import type { Space } from '../../types/domain';
import { IconButton } from '../ui/primitives';

interface ComposerProps {
  space: Space;
  value: string;
  onChange: (value: string) => void;
  onSend: (body: string) => Promise<void>;
  readOnly: boolean;
  readOnlyReason: string;
}

export function Composer({ space, value, onChange, onSend, readOnly, readOnlyReason }: ComposerProps) {
  const { state, dispatch } = useStore();
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const emoji = serverEmoji(state.activeServerId);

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

  return (
    <div className="composer">
      <div className="composer__box">
        <IconButton
          label="Attach a file"
          onClick={() =>
            uploadAdapter.upload({ name: 'trace.json', size: 0 }).catch(() =>
              dispatch({
                type: 'push-toast',
                toast: {
                  title: 'File upload is a mocked boundary',
                  detail: 'Nothing leaves the page in this prototype.',
                  tone: 'info',
                },
              }),
            )
          }
        >
          <PlusCircleIcon size={20} />
        </IconButton>

        <textarea
          ref={textarea}
          className="composer__input"
          rows={1}
          value={value}
          placeholder={`Message #${space.name}`}
          aria-label={`Message ${space.name}`}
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
