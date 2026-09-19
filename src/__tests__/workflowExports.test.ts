import {describe,it,expect} from 'vitest';
import {eventCalendar} from '../lib/calendar';
import {reviewPatch} from '../lib/review-patch';
import type {CommunityEvent,CodeComment} from '../types/domain';
describe('portable workflow exports',()=>{
  it('exports actual occurrence times and escapes calendar content',()=>{
    const result=eventCalendar({id:'event-1',title:'Meet, build; learn',summary:'Line one\nLine two',startsAt:'2026-10-25T18:00:00Z',durationMinutes:60,venue:'Online',address:'',joinUrl:'https://example.com/meet'} as CommunityEvent,new Date('2026-09-19T12:00:00Z'));
    expect(result).toContain('DTSTART:20261025T180000Z\r\nDTEND:20261025T190000Z');
    expect(result).toContain('SUMMARY:Meet\\, build\\; learn');
    expect(result).toContain('Line one\\nLine two');
    expect(result.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
  it('folds calendar lines by bytes without breaking unicode',()=>{
    const result=eventCalendar({id:'x',title:'🥳'.repeat(60),summary:'',startsAt:'2026-09-19',durationMinutes:30,venue:'',address:''} as CommunityEvent);
    for(const line of result.split('\r\n'))expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(result.replace(/\r\n /g,'')).toContain('🥳'.repeat(60));
  });
  it('a deletion patch removes the selected lines without inserting a blank line',()=>{
    const patch=reviewPatch('app.ts','one\ntwo\nthree',1,{lineStart:2,lineEnd:2,suggestedCode:''} as CodeComment);
    expect(patch).toBe('--- a/app.ts\n+++ b/app.ts\n@@ -1,3 +1,2 @@\n one\n-two\n three\n');
  });
});
