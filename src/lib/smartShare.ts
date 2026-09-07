import type { CodeAttachment } from '../types/domain';
import { normaliseLanguage } from './highlight';
import { parseGitHubChangeUrl } from './githubChange';

export function fencedSnippet(text: string): CodeAttachment | undefined {
  const match = text.trim().match(/^```([\w+-]*)\r?\n([\s\S]*?)\r?\n```$/);
  if (!match || !match[2].trim() || match[2].length > 50000) return;
  const language = normaliseLanguage(match[1] || 'text');
  const extension: Record<string, string> = { typescript: 'ts', javascript: 'js', python: 'py', rust: 'rs', bash: 'sh', markup: 'html', text: 'txt' };
  return { filename: `snippet.${extension[language] ?? language}`, language, code: match[2], startLine: 1 };
}

export function githubLinks(text: string): string[] {
  return [...new Set((text.match(/https?:\/\/[^\s<>]+/g) ?? [])
    .map((url) => url.replace(/[.,;!?)]+$/, ''))
    .filter((url) => parseGitHubChangeUrl(url)))].slice(0, 3);
}
