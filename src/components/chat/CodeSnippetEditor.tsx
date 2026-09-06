import { useEffect, useRef, useState } from 'react';
import { CheckIcon, CodeIcon, XIcon } from '@phosphor-icons/react';

import type { CodeAttachment } from '../../types/domain';
import { IconButton } from '../ui/primitives';

const LANGUAGES = [
  ['typescript', 'TypeScript'],
  ['javascript', 'JavaScript'],
  ['python', 'Python'],
  ['rust', 'Rust'],
  ['go', 'Go'],
  ['json', 'JSON'],
  ['bash', 'Shell'],
  ['html', 'HTML'],
  ['css', 'CSS'],
  ['sql', 'SQL'],
  ['text', 'Plain text'],
] as const;

interface CodeSnippetEditorProps {
  initial?: CodeAttachment;
  onAttach: (snippet: CodeAttachment) => void;
  onClose: () => void;
}

const extensionFor = (language: string) =>
  ({
    typescript: 'ts', javascript: 'js', python: 'py', rust: 'rs', go: 'go', json: 'json',
    bash: 'sh', html: 'html', css: 'css', sql: 'sql', text: 'txt',
  })[language] ?? 'txt';

/** A focused little editor instead of making people hand-author Markdown fences. */
export function CodeSnippetEditor({ initial, onAttach, onClose }: CodeSnippetEditorProps) {
  const [filename, setFilename] = useState(initial?.filename ?? 'snippet.ts');
  const [language, setLanguage] = useState(initial?.language ?? 'typescript');
  const [startLine, setStartLine] = useState(initial?.startLine ?? 1);
  const [code, setCode] = useState(initial?.code ?? '');
  const editor = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    editor.current?.focus();
  }, []);

  const changeLanguage = (next: string) => {
    const previousExtension = extensionFor(language);
    const nextExtension = extensionFor(next);
    setLanguage(next);
    setFilename((current) =>
      current === `snippet.${previousExtension}` ? `snippet.${nextExtension}` : current,
    );
  };

  const attach = () => {
    const cleanCode = code.replace(/\s+$/, '');
    if (!cleanCode) return;
    onAttach({
      filename: filename.trim() || `snippet.${extensionFor(language)}`,
      language,
      code: cleanCode,
      startLine: Math.max(1, Math.floor(startLine || 1)),
    });
  };

  return (
    <section className="snippet-editor" aria-label="Attach a code snippet">
      <header className="snippet-editor__header">
        <div>
          <span className="snippet-editor__eyebrow"><CodeIcon size={14} /> Code snippet</span>
          <p>Share readable code with real syntax highlighting and line numbers.</p>
        </div>
        <IconButton label="Close code editor" onClick={onClose}><XIcon size={17} /></IconButton>
      </header>

      <div className="snippet-editor__meta">
        <label>
          <span>Filename</span>
          <input
            value={filename}
            maxLength={180}
            onChange={(event) => setFilename(event.target.value)}
            placeholder="component.tsx"
          />
        </label>
        <label>
          <span>Language</span>
          <select value={language} onChange={(event) => changeLanguage(event.target.value)}>
            {LANGUAGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="snippet-editor__line">
          <span>Starts at</span>
          <input
            type="number"
            min={1}
            max={1_000_000}
            value={startLine}
            onChange={(event) => setStartLine(event.target.valueAsNumber || 1)}
          />
        </label>
      </div>

      <div className="snippet-editor__code">
        <div className="snippet-editor__gutter" aria-hidden="true">{startLine}</div>
        <textarea
          ref={editor}
          value={code}
          spellCheck={false}
          placeholder="Paste or write code here…"
          aria-label="Code"
          onChange={(event) => setCode(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              event.preventDefault();
              const node = event.currentTarget;
              const start = node.selectionStart;
              const end = node.selectionEnd;
              const next = `${code.slice(0, start)}  ${code.slice(end)}`;
              setCode(next);
              requestAnimationFrame(() => node.setSelectionRange(start + 2, start + 2));
            }
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') attach();
          }}
        />
      </div>

      <footer className="snippet-editor__footer">
        <span>{code ? `${code.split('\n').length} lines` : 'Paste code to attach'}</span>
        <button className="snippet-editor__attach" type="button" disabled={!code.trim()} onClick={attach}>
          <CheckIcon size={15} weight="bold" /> {initial ? 'Update snippet' : 'Attach snippet'}
        </button>
      </footer>
    </section>
  );
}
