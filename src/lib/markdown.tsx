import type { ReactNode } from 'react';

/** Small markdown renderer for knowledge articles. Not a full CommonMark parser. */
export function MarkdownBody({ source }: { source: string }) {
  const blocks = splitFences(source);
  return (
    <div className="md">
      {blocks.map((block, index) =>
        block.kind === 'code' ? (
          <pre key={index} className="md__code">
            <code>{block.body}</code>
          </pre>
        ) : (
          <div key={index} className="md__block">
            {block.body.split('\n').map((line, lineIndex) => renderLine(line, `${index}-${lineIndex}`))}
          </div>
        ),
      )}
    </div>
  );
}

function splitFences(source: string): { kind: 'text' | 'code'; body: string }[] {
  const parts = source.replace(/\r\n/g, '\n').split('```');
  return parts.map((body, index) => {
    if (index % 2 === 1) {
      const newline = body.indexOf('\n');
      const code = newline === -1 ? body : body.slice(newline + 1);
      return { kind: 'code' as const, body: code.replace(/\n$/, '') };
    }
    return { kind: 'text' as const, body };
  });
}

function renderLine(line: string, key: string): ReactNode {
  if (!line.trim()) return <div key={key} className="md__gap" />;
  if (line.startsWith('### ')) return <h4 key={key}>{inline(line.slice(4))}</h4>;
  if (line.startsWith('## ')) return <h3 key={key}>{inline(line.slice(3))}</h3>;
  if (line.startsWith('# ')) return <h2 key={key}>{inline(line.slice(2))}</h2>;
  if (line.startsWith('- ')) return <li key={key}>{inline(line.slice(2))}</li>;
  return <p key={key}>{inline(line)}</p>;
}

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('**')) nodes.push(<strong key={match.index}>{token.slice(2, -2)}</strong>);
    else nodes.push(<code key={match.index}>{token.slice(1, -1)}</code>);
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}
