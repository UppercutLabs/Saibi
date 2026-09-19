import { useEffect, useRef, type RefObject } from 'react';
const dialogStack:symbol[]=[];
/** Only the top dialog handles Escape/Tab; updates don't steal focus from inputs. */
export function useDialogFocus(ref:RefObject<HTMLElement | null>,onClose:()=>void,active=true) {
  const close=useRef(onClose);
  useEffect(()=>{close.current=onClose;},[onClose]);
  useEffect(()=>{
    if(!active)return;
    const token=Symbol('dialog'),previous=document.activeElement as HTMLElement|null;
    dialogStack.push(token);
    if(!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const keydown=(event:KeyboardEvent)=>{
      if(dialogStack.at(-1)!==token||!ref.current)return;
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close.current();return;}
      if(event.key!=='Tab')return;
      const nodes=[...ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((e)=>!e.hidden&&e.getAttribute('aria-hidden')!=='true');
      const first=nodes[0],last=nodes.at(-1);
      if(!first){event.preventDefault();ref.current.focus();return;}
      if(event.shiftKey && (document.activeElement===first||document.activeElement===ref.current)){event.preventDefault();last?.focus();}
      else if(!event.shiftKey && (document.activeElement===last||!ref.current.contains(document.activeElement))){event.preventDefault();first.focus();}
    };
    document.addEventListener('keydown',keydown,true);
    return ()=>{const i=dialogStack.indexOf(token);if(i>=0)dialogStack.splice(i,1);document.removeEventListener('keydown',keydown,true);if(previous?.isConnected)previous.focus();};
  },[active,ref]);
}
