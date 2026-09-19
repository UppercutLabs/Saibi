import type { ID } from '../types/domain';
export interface FocusTarget { kind: 'message' | 'question' | 'article' | 'event' | 'update'; id: ID }
export interface Destination { serverId?: ID; spaceId?: ID; conversationId?: ID; target?: FocusTarget }
const kinds = new Set(['message','question','article','event','update']);
const validId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,90}$/.test(v);
export function destinationUrl(d: Destination): string {
  const q = new URLSearchParams();
  if (d.serverId) q.set('server',d.serverId);
  if (d.spaceId) q.set('space',d.spaceId);
  if (d.conversationId) q.set('conversation',d.conversationId);
  if (d.target) { q.set('kind',d.target.kind); q.set('item',d.target.id); }
  return `/app?${q}`;
}
export function destinationFromUrl(url: string): Destination | null {
  const q = new URL(url,'https://saibi.invalid').searchParams;
  const spaceId=q.get('space'), serverId=q.get('server'), conversationId=q.get('conversation'), kind=q.get('kind'), id=q.get('item');
  const target=kind && kinds.has(kind) && validId(id) ? { kind: kind as FocusTarget['kind'], id } : undefined;
  if (validId(conversationId)) return { conversationId,target };
  if (validId(serverId) && validId(spaceId)) return { serverId,spaceId,target };
  return null;
}
export function readNavigation(userId: ID): Destination | null {
  try { return destinationFromUrl(localStorage.getItem(`saibi.navigation.${userId}`) ?? ''); } catch { return null; }
}
export function saveNavigation(userId: ID,d: Destination): void {
  try { localStorage.setItem(`saibi.navigation.${userId}`,destinationUrl({ ...d,target: undefined })); } catch { /* Navigation still works without storage. */ }
}
export interface NavigationHistory {byServer:Record<ID,ID>;byAudience:Record<string,ID>}
export function readNavigationHistory(userId:ID):NavigationHistory {
 try { const value=JSON.parse(localStorage.getItem(`saibi.locations.${userId}`)??'{}');
 const clean=(v:unknown)=>Object.fromEntries(v&&typeof v==='object'?Object.entries(v).filter(([key,id])=>key.length<190&&validId(id)):[]);
 return {byServer:clean(value.byServer),byAudience:clean(value.byAudience)};
 } catch{return {byServer:{},byAudience:{}};}
}
export function rememberSpace(userId:ID,serverId:ID,spaceId:ID,audience:string) {
 const history=readNavigationHistory(userId);history.byServer[serverId]=spaceId;history.byAudience[`${serverId}:${audience}`]=spaceId;
 try{localStorage.setItem(`saibi.locations.${userId}`,JSON.stringify(history));}catch{/* navigation remains usable */}
}
