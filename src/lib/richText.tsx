import { Fragment, type ReactNode } from 'react';

import { PrivateAttachment } from '../components/chat/PrivateAttachment';
import { members } from '../data/members';

/**
 * A deliberately small message formatter: bold, inline code, mentions and
 * issue references. Everything is produced as React nodes rather than HTML, so
 * message text can never introduce markup.
 */
const PATTERN = /(saibi-file:[0-9a-f-]{36}|https?:\/\/[^\s<]+|\*\*[^*]+\*\*|`[^`]+`|@[a-z0-9_-]+|#\d{2,5})/gi;

/**
 * Handles the renderer should paint as a mention even though no member holds
 * them — the server's agent. Registered rather than looked up so this module
 * keeps knowing nothing about servers.
 */
const extraHandles = new Map<string, string>();

export function registerMentionHandle(handle: string, displayName: string): void {
  extraHandles.set(handle.toLowerCase(), displayName);
}

export function renderRichText(body: string, currentMemberId?: string): ReactNode[] {
  return body.split('\n').flatMap((line, lineIndex, lines) => {
    const nodes: ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    PATTERN.lastIndex = 0;

    while ((match = PATTERN.exec(line)) !== null) {
      if (match.index > lastIndex) nodes.push(line.slice(lastIndex, match.index));
      const token = match[0];
      const key = `${lineIndex}-${match.index}`;

      if (token.startsWith('saibi-file:')) {
        nodes.push(<PrivateAttachment key={key} id={token.slice(11)} />);
      } else if (token.startsWith('http://') || token.startsWith('https://')) {
        nodes.push(<a key={key} href={token} target="_blank" rel="noreferrer noopener" className="msg__link">{token}</a>);
      } else if (token.startsWith('**')) {
        nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
      } else if (token.startsWith('`')) {
        nodes.push(
          <code key={key} className="msg__inlinecode">
            {token.slice(1, -1)}
          </code>,
        );
      } else if (token.startsWith('@')) {
        const handle = token.slice(1).toLowerCase();
        const member = members.find((m) => m.handle.toLowerCase() === handle);
        const agentName = member ? undefined : extraHandles.get(handle);
        nodes.push(
          <span
            key={key}
            className="msg__mention"
            data-self={member?.id === currentMemberId || undefined}
            data-agent={agentName ? true : undefined}
          >
            @{member?.displayName ?? agentName ?? handle}
          </span>,
        );
      } else {
        nodes.push(
          <span key={key} className="msg__ref">
            {token}
          </span>,
        );
      }

      lastIndex = match.index + token.length;
    }

    if (lastIndex < line.length) nodes.push(line.slice(lastIndex));
    if (lineIndex < lines.length - 1) nodes.push(<br key={`br-${lineIndex}`} />);
    return nodes.map((node, i) => <Fragment key={`${lineIndex}-n-${i}`}>{node}</Fragment>);
  });
}

/** True when the message addresses the given member by handle. */
export function mentions(body: string, handle: string): boolean {
  return new RegExp(`@${handle}\\b`, 'i').test(body);
}
