import Prism from 'prismjs';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-rust';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-go';
import 'prismjs/components/prism-markup';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-sql';

/**
 * Syntax highlighting.
 *
 * Prism emits class names rather than inline colours, which is the reason it is
 * used here: the code token palette is part of the theme token set, so changing
 * the server theme recolours every code block along with everything else. A
 * highlighter that baked colours into the output would leave code blocks
 * stranded in the previous theme.
 */

// Nothing in the app relies on Prism finding elements for itself.
Prism.manual = true;

const ALIASES: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  py: 'python',
  rs: 'rust',
  sh: 'bash',
  shell: 'bash',
  html: 'markup',
  htm: 'markup',
  plaintext: 'text',
  txt: 'text',
};

export function normaliseLanguage(language: string): string {
  const key = language.toLowerCase();
  return ALIASES[key] ?? key;
}

export const LANGUAGE_LABEL: Record<string, string> = {
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  python: 'Python',
  rust: 'Rust',
  json: 'JSON',
  bash: 'Shell',
  go: 'Go',
  markup: 'HTML',
  css: 'CSS',
  sql: 'SQL',
  text: 'Plain text',
};

export function languageLabel(language: string): string {
  const key = normaliseLanguage(language);
  return LANGUAGE_LABEL[key] ?? language;
}

/**
 * Highlight `code`, returning one HTML string per line. Splitting after
 * highlighting rather than before keeps multi-line tokens (block comments,
 * template literals) correctly coloured, and gives the renderer the per-line
 * strings it needs for line numbers and line-level actions.
 */
export function highlightLines(code: string, language: string): string[] {
  const key = normaliseLanguage(language);
  const grammar = Prism.languages[key];
  if (!grammar) return code.split('\n').map(escapeHtml);

  const html = Prism.highlight(code, grammar, key);
  return splitHighlightedLines(html);
}

/**
 * Split highlighted HTML into lines, reopening any span that straddles a
 * newline so every line is a self-contained fragment.
 */
export function splitHighlightedLines(html: string): string[] {
  const lines: string[] = [];
  const open: string[] = [];
  let current = '';

  const tagOrText = /<\/?span[^>]*>|[^<]+/g;
  let match: RegExpExecArray | null;

  while ((match = tagOrText.exec(html)) !== null) {
    const piece = match[0];

    if (piece.startsWith('</span')) {
      open.pop();
      current += piece;
      continue;
    }
    if (piece.startsWith('<span')) {
      open.push(piece);
      current += piece;
      continue;
    }

    const parts = piece.split('\n');
    parts.forEach((part, index) => {
      if (index > 0) {
        lines.push(current + '</span>'.repeat(open.length));
        current = open.join('');
      }
      current += part;
    });
  }

  lines.push(current + '</span>'.repeat(open.length));
  return lines;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
