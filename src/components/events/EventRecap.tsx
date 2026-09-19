import { useClock } from '../../hooks/useClock';
import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useStore } from '../../state/store';
import type {CommunityEvent} from '../../types/domain';
import { MarkdownBody } from '../../lib/markdown';
import { Button } from '../ui/primitives';
export function EventRecap({event,mayEdit}:{event:CommunityEvent;mayEdit:boolean}) {
  const {reload,dispatch}=useStore();
  const now = useClock();
  const [editing,setEditing]=useState(false),[body,setBody]=useState(event.recap??''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const save=async()=>{setBusy(true);setError('');try{if(/^[0-9a-f-]{36}$/i.test(event.id)){const {error}=await supabase.rpc('publish_event_recap',{p_event:event.id,p_body:body});if(error)throw error;reload();}else dispatch({type:'upsert-event',event:{...event,recap:body,recapPublishedAt:new Date().toISOString()}});setEditing(false);}catch(e){setError(e instanceof Error?e.message:'Recap did not save.');}finally{setBusy(false);}};
  return <section className="event__recap">
    {event.recap&&<><h3>From the gathering</h3><MarkdownBody source={event.recap}/></>}
    {mayEdit&&new Date(event.startsAt).getTime()<=now&&!editing&&<Button size="sm" onClick={()=>setEditing(true)}>{event.recap?'Edit recap':'Write a recap'}</Button>}
    {editing&&<><label className="field"><span className="field__label">What happened, who helped, and what comes next?</span><textarea className="field__input" rows={6} maxLength={20000} value={body} onChange={(e)=>setBody(e.target.value)}/><small>Visible to the same audience as this gathering. Attendance stamps are awarded separately through host check-in.</small></label><Button disabled={busy||!body.trim()} onClick={()=>void save()}>Publish recap</Button><Button onClick={()=>setEditing(false)}>Cancel</Button></>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
