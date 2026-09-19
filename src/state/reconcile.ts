/** Revert only the rejected optimistic edit; preserve subsequent unrelated work. */
export function reconcileRejected<T>(before:T, optimistic:T, current:T):T {
  const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
  if(same(before,optimistic))return current;
  if(same(current,optimistic))return before;
  if(Array.isArray(before)&&Array.isArray(optimistic)&&Array.isArray(current)) {
    const key=(v:unknown):string|undefined=>{
      if(!v||typeof v!=='object')return undefined;
      const item=v as Record<string,unknown>;
      if(typeof item.id==='string')return item.id;
      if(typeof item.memberId==='string')return item.memberId;
      if(typeof item.emoji==='string')return `${item.emoji}:${item.customEmojiId??''}`;
    };
    if([...before,...optimistic,...current].some(v=>key(v)===undefined))return current;
    const prev=new Map(before.map(v=>[key(v),v])), expected=new Map(optimistic.map(v=>[key(v),v]));
    const rows=current.filter(v=>!(expected.has(key(v))&&!prev.has(key(v))&&same(v,expected.get(key(v)))))
      .map(v=>prev.has(key(v))&&expected.has(key(v))?reconcileRejected(prev.get(key(v)),expected.get(key(v)),v):v);
    for(const v of before)if(!expected.has(key(v))&&!current.some(c=>key(c)===key(v)))rows.push(v);
    return rows as T;
  }
  if(before&&optimistic&&current&&typeof before==='object'&&typeof optimistic==='object'&&typeof current==='object'&&!Array.isArray(current)) {
    const b=before as Record<string,unknown>,e=optimistic as Record<string,unknown>,c=current as Record<string,unknown>,out={...c};
    for(const key of new Set([...Object.keys(b),...Object.keys(e)])) {
      if(same(b[key],e[key]))continue;
      const next=reconcileRejected(b[key],e[key],c[key]);
      if(next===undefined)delete out[key];else out[key]=next;
    }
    return out as T;
  }
  return current;
}
