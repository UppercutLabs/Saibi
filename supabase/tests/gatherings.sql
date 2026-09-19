begin;
create function pg_temp.assert_true(value boolean,label text) returns void language plpgsql as $$ begin if value is distinct from true then raise exception 'FAILED: %',label; end if; end $$;
create function pg_temp.assert_denied(statement text,expected text) returns void language plpgsql as $$ begin begin execute statement; exception when others then if sqlerrm not ilike '%'||expected||'%' then raise exception 'Unexpected error: %',sqlerrm; end if; return; end; raise exception 'FAILED: unexpectedly allowed'; end $$;
insert into auth.users(id,email) values('a3000000-0000-4000-8000-000000000001','host@test.invalid'),('a3000000-0000-4000-8000-000000000002','guest@test.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000001',true);
select public.create_server('Gatherings test','GT','Gatherings') as server_id \gset
insert into public.spaces(server_id,name,type,audience) values(:'server_id','gatherings','event','community') returning id as space_id \gset
select (public.save_gathering(null,:'server_id',jsonb_build_object('spaceId',:'space_id','title','Build together','startsAt','2026-10-18T17:00:00Z','timezone','Europe/London','blueprint','build-night','capacity',30,'durationMinutes',60,'repeat','weekly','repeatCount',3))).id as event_id \gset
select pg_temp.assert_true((select count(*)=3 from public.events where server_id=:'server_id'),'real recurring occurrences');
select pg_temp.assert_true((select bool_and(extract(hour from starts_at at time zone 'Europe/London')=18) from public.events where server_id=:'server_id'),'local wall time survives DST');
select pg_temp.assert_true((public.save_gathering(:'event_id',:'server_id',jsonb_build_object('title','Edited occurrence','startsAt','2026-10-18T17:00:00Z','timezone','Europe/London','blueprint','build-night','capacity',20,'durationMinutes',90))).id=:'event_id','editing preserves event identity');
select pg_temp.assert_true((select count(*)=3 from public.events where server_id=:'server_id'),'editing does not create a duplicate event');
select pg_temp.assert_denied(format('select public.publish_event_recap(%L,%L)',:'event_id','Too early'),'after the gathering');
reset role;
insert into public.memberships(server_id,user_id) values(:'server_id','a3000000-0000-4000-8000-000000000002');
update public.events set starts_at=now()+interval '1 hour' where id=:'event_id';
set local role authenticated;
select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000002',true);
select public.set_rsvp(:'event_id','going');
select pg_temp.assert_denied(format('select public.publish_event_recap(%L,%L)',:'event_id','Spoofed recap'),'host');
reset role;
select pg_temp.assert_true(public.enqueue_event_reminders()=1,'going attendee receives reminder');
select pg_temp.assert_true(public.enqueue_event_reminders()=0,'reminder retries do not duplicate');
update public.events set starts_at=now()-interval '2 hours' where id=:'event_id';
set local role authenticated;
select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000001',true);
select public.publish_event_recap(:'event_id','Thanks for coming. Here is what we learned.');
select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select recap_published_at is not null from public.events where id=:'event_id'),'attendee can read approved host recap');
rollback;
