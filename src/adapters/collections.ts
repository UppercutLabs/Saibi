import {supabase} from '../lib/supabase';
import type {Destination,FocusTarget} from '../lib/destinations';
export type SavedKind=Exclude<FocusTarget['kind'],'event'>;
export interface SavedItem {id:string;source_kind:SavedKind;source_id:string;collection:string;note:string;created_at:string;source:Destination&{title:string;body:string;code?:unknown}}
export async function saveItem(userId:string,kind:SavedKind,id:string):Promise<void> {
  const {error}=await supabase.from('saved_items').upsert({user_id:userId,source_kind:kind,source_id:id},{onConflict:'user_id,source_kind,source_id',ignoreDuplicates:true});if(error)throw error;
}
export async function loadCollection():Promise<SavedItem[]> {
  const {data,error}=await supabase.rpc('personal_collection');if(error)throw error;return data??[];
}
export async function editSavedItem(id:string,collection:string,note:string) {
  const {error}=await supabase.from('saved_items').update({collection:collection.trim()||'Saved',note}).eq('id',id);if(error)throw error;
}
export async function removeSavedItem(id:string) {
  const {error}=await supabase.from('saved_items').delete().eq('id',id);if(error)throw error;
}
export async function exportCollection() {
  // Re-fetch for export: an open panel may predate revoked source access.
  const items=await loadCollection();
  const file=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),items},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download='saibi-collections.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
