import { supabase } from '../lib/supabase';
import type { CodeComment, ID } from '../types/domain';

interface CodeCommentRow {
  id: string;
  message_id: string;
  author_id: string;
  line_start: number;
  line_end: number;
  body: string;
  suggested_code: string | null;
  created_at: string;
}

const mapCodeComment = (row: CodeCommentRow): CodeComment => ({
  id: row.id,
  messageId: row.message_id,
  authorId: row.author_id,
  lineStart: row.line_start,
  lineEnd: row.line_end,
  body: row.body,
  suggestedCode: row.suggested_code ?? undefined,
  createdAt: row.created_at,
});

export async function loadCodeComments(messageId: ID): Promise<CodeComment[]> {
  const { data, error } = await supabase
    .from('message_code_comments')
    .select('*')
    .eq('message_id', messageId)
    .order('created_at');
  if (error) throw error;
  return ((data ?? []) as CodeCommentRow[]).map(mapCodeComment);
}

export async function createCodeComment(input: {
  messageId: ID;
  authorId: ID;
  lineStart: number;
  lineEnd: number;
  body: string;
  suggestedCode?: string;
}): Promise<CodeComment> {
  const { data, error } = await supabase
    .from('message_code_comments')
    .insert({
      message_id: input.messageId,
      author_id: input.authorId,
      line_start: input.lineStart,
      line_end: input.lineEnd,
      body: input.body.trim(),
      suggested_code: input.suggestedCode ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapCodeComment(data as CodeCommentRow);
}

export function subscribeCodeComments(
  messageId: ID,
  onComment: (comment: CodeComment) => void,
): () => void {
  const channel = supabase
    .channel(`code-review:${messageId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'message_code_comments',
        filter: `message_id=eq.${messageId}`,
      },
      (payload) => onComment(mapCodeComment(payload.new as CodeCommentRow)),
    )
    .subscribe();

  return () => { void supabase.removeChannel(channel); };
}
