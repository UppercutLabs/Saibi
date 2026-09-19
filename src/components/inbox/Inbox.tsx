import { useEffect, useState } from 'react';
import { loadInbox, markNotificationRead, notificationMode, setNotificationMode, type InboxItem, type NotificationMode } from '../../adapters/inbox';
import { useStore } from '../../state/store';
import { useInbox } from './InboxProvider';
import { serverById,spaces } from '../../data/servers';
import { formatRelative } from '../../lib/time';
import { Button, EmptyState, Modal } from '../ui/primitives';
import type { Destination } from '../../lib/destinations';
import './inbox.css';
export function Inbox({onClose}:{onClose:()=>void}) {
  const {state,dispatch}=useStore();
  const {revision,refresh}=useInbox();
  const [items,setItems]=useState<InboxItem[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [hasMore,setHasMore]=useState(false),[busy,setBusy]=useState(false),[unreadOnly,setUnreadOnly]=useState(false);
  const [mode,setMode]=useState<NotificationMode>('mentions');
  const live=/^[0-9a-f-]{36}$/i.test(state.activeServerId);
  useEffect(()=>{
    if(state.currentMemberId==='demo-viewer'){setLoading(false);return;}
    let active=true; setLoading(true); setError(''); setItems([]);
    void loadInbox().then((page)=>{if(active){setItems(page.items);setHasMore(page.hasMore);}}).catch((e)=>{if(active)setError(e instanceof Error ? e.message:'Could not load your inbox.');}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[state.currentMemberId,state.dataRevision,revision]);
  useEffect(()=>{
    let active=true;
    if(live) void notificationMode(state.activeServerId).then((m)=>{if(active)setMode(m);}).catch(()=>{if(active)setError('Could not load notification preferences.');});
    return ()=>{active=false;};
  },[live,state.activeServerId]);
  const mark=async(id?:string)=>{
    if(state.currentMemberId==='demo-viewer')return;
    setBusy(true);setError('');
    try{await markNotificationRead(id);refresh();}catch(e){setError(e instanceof Error?e.message:'Read state did not save.');}finally{setBusy(false);}
  };
  const open=(item:InboxItem)=>{
    const d:Destination={serverId:item.server_id ?? undefined,spaceId:item.space_id ?? undefined,conversationId:item.conversation_id ?? undefined};
    if(item.message_id) d.target={kind:'message',id:item.message_id};
    else if(item.question_id)d.target={kind:'question',id:item.question_id};
    else if(item.event_id){d.target={kind:'event',id:item.event_id};d.spaceId??=spaces.find((s)=>s.serverId===item.server_id && s.type==='event')?.id;}
    else if(item.kind==='update'){d.target={kind:'update',id:item.source_id};d.spaceId??=spaces.find((s)=>s.serverId===item.server_id && s.type==='updates')?.id;}
    void mark(item.id);dispatch({type:'open-destination',destination:d});onClose();
  };
  const older=async()=>{
    if(!items.length)return; setBusy(true);
    try{const page=await loadInbox(items.at(-1));setItems((old)=>[...old,...page.items]);setHasMore(page.hasMore);}catch(e){setError(e instanceof Error?e.message:'Could not load older activity.');}finally{setBusy(false);}
  };
  const changeMode=async(next:NotificationMode)=>{
    setBusy(true);setError('');try{await setNotificationMode(state.currentMemberId,state.activeServerId,next);setMode(next);refresh();}catch(e){setError(e instanceof Error?e.message:'Preferences did not save.');}finally{setBusy(false);}
  };
  const visible=items.filter((i)=>!unreadOnly||!i.read_at);
  return <Modal title="Your inbox" width={720} onClose={onClose}>
    <p className="inbox__intro">Mentions, replies, code discussions and invitations that need your attention.</p>
    <div className="inbox__tools"><label><input type="checkbox" checked={unreadOnly} onChange={(e)=>setUnreadOnly(e.target.checked)} /> Unread only</label><Button size="sm" disabled={busy} onClick={()=>void mark()}>Mark all read</Button></div>
    {live && <label className="inbox__preferences">{serverById(state.activeServerId)?.name} notifications<select value={mode} disabled={busy} onChange={(e)=>void changeMode(e.target.value as NotificationMode)}><option value="mentions">Mentions, replies & followed activity</option><option value="all">Also notify me about new updates</option><option value="muted">Muted</option></select></label>}
    {error && <p role="alert">{error} <Button size="sm" onClick={refresh}>Try again</Button></p>}
    {loading?<p role="status">Loading your inbox…</p>:!error&&visible.length===0?<EmptyState title="You're caught up" body="When someone mentions you, replies to you or discusses your code, it will appear here."/>:<ul className="inbox__list">{visible.map((item)=><li key={item.id}><button type="button" data-unread={!item.read_at||undefined} onClick={()=>open(item)}><span className="inbox__dot"/><span><strong>{item.title}</strong><small>{item.server_id?serverById(item.server_id)?.name:'Private conversation'} · {item.kind} · {formatRelative(item.created_at)}</small></span></button></li>)}</ul>}
    {hasMore&&<Button disabled={busy} onClick={()=>void older()}>Earlier activity</Button>}
  </Modal>;
}
