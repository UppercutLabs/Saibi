import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useStore } from '../../state/store';
import { hasTeamAccess } from '../../state/permissions';
import { memberships,roles } from '../../data/roles';
import { serverById,spaces } from '../../data/servers';
import { loadCommunityUpdates } from '../../adapters/updates';
import type { CommunityUpdate,SupportQuestion } from '../../types/domain';
import { Button } from '../ui/primitives';
const statuses=[['received','Acknowledged'],['planned','Planned'],['in-progress','In progress'],['shipped','Shipped'],['not-planned','Not planned']] as const;
export function FeedbackFollowUp({question}:{question:SupportQuestion}) {
  const {state,reload,dispatch}=useStore();
  const serverId=state.activeServerId;
  const staff=hasTeamAccess({memberId:state.currentMemberId,server:serverById(serverId),roles,membership:memberships.find((m)=>m.serverId===serverId&&m.memberId===state.currentMemberId)});
  const [following,setFollowing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[editing,setEditing]=useState(false);
  const [status,setStatus]=useState(question.feedbackStatus ?? 'received'),[response,setResponse]=useState(question.teamResponse ?? ''),[update,setUpdate]=useState(question.shippedUpdateId ?? '');
  const [updates,setUpdates]=useState<CommunityUpdate[]>([]);
  const live=/^[0-9a-f-]{36}$/i.test(question.id);
  useEffect(()=>{
    let active=true;
    if(live) void supabase.from('question_follows').select('question_id').eq('question_id',question.id).eq('user_id',state.currentMemberId).maybeSingle().then(({data,error})=>{if(active){if(error)setError('Could not load your follow preference.');else setFollowing(Boolean(data));}});
    if(staff) void loadCommunityUpdates(serverId).then((rows)=>{if(active)setUpdates(rows.filter((u)=>u.status==='published'));}).catch(()=>{});
    return ()=>{active=false;};
  },[question.id,state.currentMemberId,live,staff,serverId]);
  const follow=async()=>{
    setBusy(true);setError('');
    try{
      if(live){const result=following?await supabase.from('question_follows').delete().eq('question_id',question.id).eq('user_id',state.currentMemberId):await supabase.from('question_follows').insert({question_id:question.id,user_id:state.currentMemberId});if(result.error)throw result.error;}
      setFollowing(!following);
    }catch(e){setError(e instanceof Error?e.message:'Could not save your preference.');}finally{setBusy(false);}
  };
  const save=async()=>{
    setBusy(true);setError('');
    try{
      if(live){const {error}=await supabase.rpc('set_feedback_status',{p_question:question.id,p_status:status,p_response:response,p_update:update||null});if(error)throw error;reload();}
      else dispatch({type:'add-question',question:{...question,feedbackStatus:status,teamResponse:response,shippedUpdateId:update||undefined}});
      setEditing(false);
    }catch(e){setError(e instanceof Error?e.message:'Feedback did not save.');}finally{setBusy(false);}
  };
  return <section className="feedback-followup" aria-label="Feedback follow-through">
    <div className="feedback-followup__actions"><Button size="sm" disabled={busy} onClick={()=>void follow()}>{following?'Following · Stop updates':'Follow what happens next'}</Button>{staff&&<Button size="sm" onClick={()=>setEditing(!editing)}>Update feedback status</Button>}</div>
    {question.feedbackStatus&&<><strong>{statuses.find(([key])=>key===question.feedbackStatus)?.[1]}</strong><p>{question.teamResponse}</p>{question.shippedUpdateId&&<Button size="sm" onClick={()=>{const target=spaces.find((s)=>s.serverId===serverId&&s.type==='updates');if(target)dispatch({type:'open-destination',destination:{serverId,spaceId:target.id,target:{kind:'update',id:question.shippedUpdateId!}}});}}>See what shipped</Button>}</>}
    {editing&&<div className="feedback-followup__editor"><label>Status<select value={status} onChange={(e)=>setStatus(e.target.value as NonNullable<SupportQuestion['feedbackStatus']>)}>{statuses.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>Tell people what happens next<textarea rows={3} maxLength={5000} value={response} onChange={(e)=>setResponse(e.target.value)} /></label><label>Related published update<select value={update} onChange={(e)=>setUpdate(e.target.value)}><option value="">None</option>{updates.map((u)=><option key={u.id} value={u.id}>{u.title}</option>)}</select></label><Button disabled={busy||!response.trim()} onClick={()=>void save()}>Save and notify followers</Button></div>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
