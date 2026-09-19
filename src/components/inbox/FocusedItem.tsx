import { saveItem } from '../../adapters/collections';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { destinationUrl } from '../../lib/destinations';
import { useStore } from '../../state/store';
import { loadQuestion } from '../../adapters/support';
import { mapArticle } from '../../adapters/community';
import { mapEvent } from '../../adapters/community-objects';
import { mapMember, mapMessage } from '../../adapters/communityMap';
import { memberById, mergeMembers } from '../../data/members';
import { loadReactions } from '../../adapters/presence';
import { messagingAdapter } from '../../adapters';
import { sendConversationMessage } from '../../adapters/direct';
import type { CodeAttachment, Message, CommunityEvent, KnowledgeArticle, SupportQuestion } from '../../types/domain';
import { Modal, Button, EmptyState } from '../ui/primitives';
import { QuestionThread } from '../forum/QuestionThread';
import { EventCard } from '../events/EventCard';
import { MessageRow } from '../chat/MessageRow';
import { Composer } from '../chat/Composer';
import { MarkdownBody } from '../../lib/markdown';

type Item = { kind:'message'; value:Message } | { kind:'question'; value:SupportQuestion } | { kind:'article'; value:KnowledgeArticle } | { kind:'event'; value:CommunityEvent };
/** Search/inbox links load the exact object through RLS, even outside the cached page. */
export function FocusedItem() {
  const { state,dispatch } = useStore();
  const target=state.focusTarget;
  const [item,setItem]=useState<Item | null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const [reply,setReply]=useState(false);
  const [draft,setDraft]=useState('');
  const close=() => dispatch({ type:'clear-focus-target' });
  useEffect(() => {
    if (!target || target.kind==='update') return;
    let active=true;
    setLoading(true); setError(''); setItem(null);
    const read=async (): Promise<Item | null> => {
      const demo=!/^[0-9a-f-]{36}$/i.test(target.id);
      if (target.kind==='message') {
        const result=demo ? { data: null,error:null } : await supabase.from('messages').select('*').eq('id',target.id).maybeSingle();
        if (result.error) throw result.error;
        const message=demo ? state.messages.find((m) => m.id===target.id) : result.data ? mapMessage(result.data) : undefined;
        if (!message) return null;
        if (!demo) {
          const reactions=await loadReactions([message.id]); message.reactions=reactions.get(message.id) ?? [];
          if (message.authorId) {
            const author=await supabase.from('profiles').select('*').eq('id',message.authorId).maybeSingle();
            if (author.data) mergeMembers([mapMember(author.data,[])]);
          }
        }
        return { kind:'message',value:message };
      }
      if (target.kind==='question') {
        const question=demo ? state.questions.find((q) => q.id===target.id) : await loadQuestion(target.id);
        if(question) dispatch({type:'add-question',question});
        return question ? { kind:'question',value:question } : null;
      }
      if (target.kind==='article') {
        const result=demo ? { data:null,error:null } : await supabase.from('knowledge_articles').select('*').eq('id',target.id).maybeSingle();
        if (result.error) throw result.error;
        const article=demo ? state.articles.find((a) => a.id===target.id) : result.data ? mapArticle(result.data) : null;
        return article ? { kind:'article',value:article } : null;
      }
      const result=demo ? { data:null,error:null } : await supabase.from('events').select('*').eq('id',target.id).maybeSingle();
      if (result.error) throw result.error;
      const attendees=demo ? { data:[],error:null } : await supabase.from('event_attendees').select('*').eq('event_id',target.id);
      if (attendees.error) throw attendees.error;
      const event=demo ? state.events.find((e) => e.id===target.id) : result.data ? mapEvent(result.data,attendees.data ?? []) : null;
      return event ? { kind:'event',value:event } : null;
    };
    void read().then((result) => { if (active) setItem(result); }).catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Could not open this item.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active=false; };
  // A permission revision rechecks the source while the panel is open.
  }, [target?.id,target?.kind,state.dataRevision,retry]);
  if (!target || target.kind==='update') return null;
  const share=async () => {
    const url=location.origin+destinationUrl({ serverId: state.scope==='server' ? state.activeServerId : undefined,spaceId:state.scope==='server' ? state.activeSpaceIdByServer[state.activeServerId] : undefined,conversationId:state.scope==='direct' ? state.activeConversationId ?? undefined : undefined,target });
    try { await navigator.clipboard.writeText(url); dispatch({type:'push-toast',toast:{title:'Link copied',tone:'success'}}); }
    catch { setError(`Copy this link: ${url}`); }
  };
  const send=async (body:string,code?:CodeAttachment) => {
    if (item?.kind!=='message') return;
    const m=item.value;
    const input={ authorId:state.currentMemberId,body,code,replyToId:m.id };
    const sent=m.conversationId ? await sendConversationMessage({...input,conversationId:m.conversationId}) : await messagingAdapter.send({...input,spaceId:m.spaceId!});
    dispatch({type:'send-message',message:sent}); setDraft(''); setReply(false);
  };
  return <Modal title={target.kind==='message' ? 'Conversation' : 'Open item'} width={880} onClose={close}>
    {loading ? <p role="status">Opening…</p> : error ? <EmptyState title="Could not open this item" body={error} action={<Button onClick={() => setRetry((v) => v+1)}>Try again</Button>} /> : !item ? <EmptyState title="This item is unavailable" body="It may have been removed, or you no longer have access." /> : <>
      <div className="focused-item__tools"><Button size="sm" onClick={() => void share()}>Copy link</Button>{target.kind!=='event'&&<Button size="sm" onClick={async()=>{try{await saveItem(state.currentMemberId,target.kind as 'message'|'question'|'article',target.id);dispatch({type:'push-toast',toast:{title:'Saved to your collection',tone:'success'}});}catch(e){setError(e instanceof Error?e.message:'Could not save');}}}>Save to collection</Button>}</div>
      {item.kind==='message' && <><MessageRow message={state.messages.find((m) => m.id===item.value.id) ?? item.value} author={memberById(item.value.authorId)} grouped={false} dm={Boolean(item.value.conversationId)} onReply={() => setReply(true)} onQuote={() => { setDraft(`> ${item.value.body.split('\n')[0]}\n`); setReply(true); }} onMention={(m) => { setDraft(`@${m.handle} `); setReply(true); }} />
        {reply && <Composer target={{name:'this message',kind:item.value.conversationId ? 'conversation':'space'}} value={draft} onChange={setDraft} onSend={send} readOnly={false} readOnlyReason="" />}</>}
      {item.kind==='question' && <QuestionThread question={state.questions.find((q) => q.id===item.value.id) ?? item.value} onBack={close} />}
      {item.kind==='article' && <section className="knowledge__article"><h2>{item.value.title}</h2><MarkdownBody source={item.value.body} /></section>}
      {item.kind==='event' && <EventCard event={item.value} variant="lead" />}
    </>}
  </Modal>;
}
