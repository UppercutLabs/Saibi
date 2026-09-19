import type {CommunityEvent} from '../types/domain';
const escape=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
const stamp=(date:Date)=>date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
function fold(line:string):string {
  const encoder=new TextEncoder();let out='',part='',bytes=0;
  for(const char of line){const size=encoder.encode(char).length;if(bytes+size>74){out+=part+'\r\n ';part='';bytes=1;}part+=char;bytes+=size;}return out+part;
}
export function eventCalendar(event:CommunityEvent,now=new Date()):string {
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Saibi//Gatherings//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:${event.id}@saibi`,
    `DTSTAMP:${stamp(now)}`,`DTSTART:${stamp(new Date(event.startsAt))}`,`DTEND:${stamp(new Date(new Date(event.startsAt).getTime()+event.durationMinutes*60000))}`,
    `SUMMARY:${escape(event.title)}`,`DESCRIPTION:${escape([event.summary,event.joinUrl].filter(Boolean).join('\n\n'))}`,`LOCATION:${escape([event.venue,event.address].filter(Boolean).join(', '))}`,'END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n');
}
export function downloadCalendar(event:CommunityEvent) {
  const url=URL.createObjectURL(new Blob([eventCalendar(event)],{type:'text/calendar;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='saibi-gathering.ics';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
