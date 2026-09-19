import { supabase } from '../lib/supabase';
import type { CodeComment, ID } from '../types/domain';

const orbitReviewId = 'msg-orbit-review';
let orbitComments: CodeComment[] = [
  {
    id: 'review-orbit-1',
    messageId: orbitReviewId,
    authorId: 'm-orbit-jonah',
    lineStart: 24,
    lineEnd: 26,
    body: 'This is the right behaviour. Could we also keep the subscription callback stable across cache refreshes?',
    createdAt: '2026-09-08T08:34:00Z',
  },
  {
    id: 'review-orbit-2',
    messageId: orbitReviewId,
    authorId: 'm-orbit-amara',
    lineStart: 33,
    lineEnd: 33,
    body: 'Small cleanup before merge.',
    suggestedCode: '    return () => channel.unsubscribe();',
    createdAt: '2026-09-08T08:48:00Z',
  },
];

const isOrbitReview = (messageId: ID) => messageId.startsWith('msg-orbit-');

interface CodeCommentRow {
  resolved_at?: string | null;
  resolved_by?: string | null;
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
  resolvedAt:row.resolved_at ?? undefined,
  resolvedBy:row.resolved_by ?? undefined,
  messageId: row.message_id,
  authorId: row.author_id,
  lineStart: row.line_start,
  lineEnd: row.line_end,
  body: row.body,
  suggestedCode: row.suggested_code ?? undefined,
  createdAt: row.created_at,
});

export async function loadCodeComments(messageId: ID): Promise<CodeComment[]> {
  if (isOrbitReview(messageId)) {
    return orbitComments.filter((comment) => comment.messageId === messageId);
  }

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
  if (isOrbitReview(input.messageId)) {
    const comment: CodeComment = {
      id: `review-orbit-${crypto.randomUUID()}`,
      messageId: input.messageId,
      authorId: input.authorId,
      lineStart: input.lineStart,
      lineEnd: input.lineEnd,
      body: input.body.trim(),
      suggestedCode: input.suggestedCode,
      createdAt: new Date().toISOString(),
    };
    orbitComments = [...orbitComments, comment];
    return comment;
  }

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
  onRemove?:()=>void,
): () => void {
  if (isOrbitReview(messageId)) return () => undefined;

  const channel = supabase
    .channel(`code-review:${messageId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'message_code_comments',
        filter: `message_id=eq.${messageId}`,
      },
      (payload) => {
        if(payload.eventType==='DELETE')onRemove?.();
        else onComment(mapCodeComment(payload.new as CodeCommentRow));
      },
    )
    .subscribe();

  return () => { void supabase.removeChannel(channel); };
}

export async function resolveCodeComment(comment:CodeComment,resolved:boolean):Promise<CodeComment> {
  if(isOrbitReview(comment.messageId)) {
    const saved={...comment,resolvedAt:resolved?new Date().toISOString():undefined};
    orbitComments=orbitComments.map((c)=>c.id===comment.id?saved:c);return saved;
  }
  const {error}=await supabase.rpc('resolve_code_comment',{p_comment:comment.id,p_resolved:resolved});
  if(error)throw error;
  const {data,error:readError}=await supabase.from('message_code_comments').select('*').eq('id',comment.id).single();
  if(readError)throw readError;return mapCodeComment(data);
}
