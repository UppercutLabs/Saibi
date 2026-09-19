import { supabase } from '../lib/supabase';

export interface PrivateAttachment {
  id: string;
  object_path: string;
  filename: string;
  byte_size: number;
  mime_type: string;
}

export async function uploadMessageAttachment(file: File, destination: { spaceId?: string; conversationId?: string }): Promise<string> {
  const { data, error } = await supabase.rpc('prepare_message_attachment', {
    p_space: destination.spaceId ?? null,
    p_conversation: destination.conversationId ?? null,
    p_filename: file.name,
    p_mime: file.type || 'application/octet-stream',
    p_bytes: file.size,
  });
  if (error) throw error;
  const attachment = data as PrivateAttachment;
  const body=new FormData();body.set('attachment',attachment.id);body.set('file',file);
  const uploaded=await supabase.functions.invoke('attachments',{body});
  if (uploaded.error) {
    // A failed upload must release the reservation so retries don't consume capacity.
    await supabase.rpc('discard_message_attachment', { p_attachment: attachment.id });
    throw uploaded.error;
  }
  return `saibi-file:${attachment.id}`;
}

export async function getAttachment(id: string): Promise<PrivateAttachment | null> {
  const { data, error } = await supabase.from('message_attachments').select('id,object_path,filename,byte_size,mime_type').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

/** Authorization is checked again on every download; no public URL is persisted. */
export async function downloadAttachment(attachment: PrivateAttachment): Promise<void> {
  const { data, error } = await supabase.storage.from('message-attachments').download(attachment.object_path);
  if (error) throw error;
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = attachment.filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function listOwnAttachments(): Promise<PrivateAttachment[]> {
  const {data,error}=await supabase.rpc('my_message_attachments');if(error)throw error;return data??[];
}
export async function removeOwnAttachment(id:string):Promise<void> {
  const {data,error}=await supabase.functions.invoke('attachments',{body:{action:'delete',id}});
  if(error||data?.error)throw new Error(data?.error??'Could not remove this file. Try again.');
}
