import type { CodeComment } from '../types/domain';
export function reviewPatch(filename:string,source:string,startLine:number,comment:CodeComment):string {
  const lines=source.split('\n'),from=comment.lineStart-startLine,to=comment.lineEnd-startLine+1;
  const begin=Math.max(0,from-3),end=Math.min(lines.length,to+3);
  const replacement=comment.suggestedCode ? comment.suggestedCode.split('\n') : [];
  const contextBefore=lines.slice(begin,from),contextAfter=lines.slice(to,end);
  const name=filename.replace(/[\r\n]/g,'').replace(/^\/+|\.\.\//g,'') || 'snippet';
  return [`--- a/${name}`,`+++ b/${name}`,`@@ -${startLine+begin},${end-begin} +${startLine+begin},${contextBefore.length+replacement.length+contextAfter.length} @@`,
    ...contextBefore.map((s)=>' '+s),...lines.slice(from,to).map((s)=>'-'+s),...replacement.map((s)=>'+'+s),...contextAfter.map((s)=>' '+s),''].join('\n');
}
