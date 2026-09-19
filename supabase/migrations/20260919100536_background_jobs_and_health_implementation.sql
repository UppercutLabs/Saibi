-- Content-free operational records: no message text, invitation codes or credentials.
create table public.platform_action_log (
 id uuid primary key default gen_random_uuid(), actor_id uuid, server_id uuid,
 action text not null, target_id text, created_at timestamptz not null default now()
);
create index platform_action_recent on public.platform_action_log(created_at desc);
create table public.platform_maintenance_runs (
 id uuid primary key default gen_random_uuid(), kind text not null check(kind='attachment-cleanup'),
 succeeded boolean not null, affected integer not null default 0 check(affected>=0),
 created_at timestamptz not null default now()
);
create index platform_maintenance_recent on public.platform_maintenance_runs(created_at desc);
alter table public.platform_action_log enable row level security;
alter table public.platform_maintenance_runs enable row level security;
revoke all on public.platform_action_log,public.platform_maintenance_runs from public,anon,authenticated;
grant select,insert,delete on public.platform_action_log,public.platform_maintenance_runs to service_role;
create policy first_party_api on public.platform_action_log as restrictive for all to authenticated
 using((select nullif(auth.jwt()->>'client_id','')) is null) with check((select nullif(auth.jwt()->>'client_id','')) is null);
create policy first_party_api on public.platform_maintenance_runs as restrictive for all to authenticated
 using((select nullif(auth.jwt()->>'client_id','')) is null) with check((select nullif(auth.jwt()->>'client_id','')) is null);

create function public.record_platform_action() returns trigger language plpgsql security definer set search_path='' as $$
declare row_data jsonb; previous jsonb; target text;
begin
 row_data=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 previous=case when tg_op='UPDATE' then to_jsonb(old) end;
 -- Avoid logging cosmetic updates or routine invite usage as privileged changes.
 if tg_op='UPDATE' then
  if tg_table_name='spaces' and row_data->'audience' is not distinct from previous->'audience' and row_data->'permission_overrides' is not distinct from previous->'permission_overrides' then return new; end if;
  if tg_table_name='servers' and row_data->'owner_id' is not distinct from previous->'owner_id' then return new; end if;
  if tg_table_name='invites' and (row_data-'uses') is not distinct from (previous-'uses') then return new; end if;
 end if;
 target=case when tg_table_name='invites' then null else coalesce(row_data->>'id',row_data->>'role_id') end;
 insert into public.platform_action_log(actor_id,server_id,action,target_id)
 values(auth.uid(),case when tg_table_name='servers' then (row_data->>'id')::uuid else (row_data->>'server_id')::uuid end,
 tg_table_name||'.'||lower(tg_op),target);
 return case when tg_op='DELETE' then old else new end;
end $$;
revoke all on function public.record_platform_action() from public,anon,authenticated;
create trigger audit_roles after insert or update or delete on public.roles for each row execute function public.record_platform_action();
create trigger audit_member_roles after insert or delete on public.member_roles for each row execute function public.record_platform_action();
create trigger audit_invites after insert or update or delete on public.invites for each row execute function public.record_platform_action();
create trigger audit_space_access after update on public.spaces for each row execute function public.record_platform_action();
create trigger audit_ownership after update on public.servers for each row execute function public.record_platform_action();
create trigger audit_library_decisions after insert on public.space_library_reviews for each row execute function public.record_platform_action();

create function public.platform_operations_overview() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare jobs jsonb='[]';
begin
 if auth.uid() is null or not exists(select 1 from public.servers where id='94e1254e-82fc-468f-a89e-ecb9cd127dc9' and owner_id=auth.uid()) then
  raise exception 'Platform administration is restricted to the Saibi owner' using errcode='42501';
 end if;
 if to_regclass('cron.job') is not null then
  execute $q$select coalesce(jsonb_agg(jsonb_build_object('name',j.jobname,'active',j.active,'failures24h',
   (select count(*) from cron.job_run_details r where r.jobid=j.jobid and r.start_time>now()-interval '24 hours' and r.status='failed'))),'[]')
   from cron.job j where j.jobname like 'saibi-%'$q$ into jobs;
 end if;
 return jsonb_build_object(
  'github',jsonb_build_object('connected',(select count(*) from public.server_github_connections where status='connected'),
   'needsAttention',(select count(*) from public.server_github_connections where status<>'connected'),
   'notSynced7d',(select count(*) from public.server_github_connections where status='connected' and (synced_at is null or synced_at<now()-interval '7 days'))),
  'agent',jsonb_build_object('runs24h',(select count(*) from public.agent_runs where created_at>now()-interval '24 hours'),
   'errors24h',(select count(*) from public.agent_runs where created_at>now()-interval '24 hours' and error is not null),
   'tokens24h',(select coalesce(sum(prompt_tokens::bigint+response_tokens+router_prompt_tokens+router_response_tokens),0) from public.agent_runs where created_at>now()-interval '24 hours')),
  'files',jsonb_build_object('count',(select count(*) from public.message_attachments),
   'bytes',(select coalesce(sum(byte_size),0) from public.message_attachments),
   'orphaned',(select count(*) from public.attachment_cleanup_candidates()),
   'lastCleanup',(select created_at from public.platform_maintenance_runs where succeeded order by created_at desc limit 1),
   'cleanupFailures24h',(select count(*) from public.platform_maintenance_runs where not succeeded and created_at>now()-interval '24 hours')),
  'library',jsonb_build_object('pending',(select count(*) from public.space_library_versions where status='pending'),
   'approved',(select count(*) from public.space_library_versions where status='approved'),
   'installed',(select count(*) from public.space_library_installs)),
  'relationships',jsonb_build_object('returningParticipants7d',(select count(distinct m.author_id) from public.messages m where m.space_id is not null and m.sent_at>=now()-interval '7 days'
    and exists(select 1 from public.messages old where old.author_id=m.author_id and old.space_id is not null and old.sent_at>=now()-interval '14 days' and old.sent_at<now()-interval '7 days')),
   'repeatAttendees',(select count(*) from (select user_id from public.event_attendees where attended_at is not null group by user_id having count(*)>1) people),
   'feedbackResponded',(select count(*) from public.support_questions where feedback_status is not null and nullif(trim(team_response),'') is not null)),
  'jobs',jobs,
  'actions',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from (select actor_id,server_id,action,target_id,created_at from public.platform_action_log order by created_at desc limit 30) a)
 );
end $$;
revoke all on function public.platform_operations_overview() from public,anon;
grant execute on function public.platform_operations_overview() to authenticated;

-- Enable jobs on hosted Supabase; native policy-test environments may not ship these extensions.
do $$ begin
 if exists(select 1 from pg_available_extensions where name='pg_cron') then create extension if not exists pg_cron; end if;
 if exists(select 1 from pg_available_extensions where name='pg_net') then create extension if not exists pg_net with schema extensions; end if;
end $$;
create function public.run_attachment_maintenance() returns bigint language plpgsql security definer set search_path='' as $$
declare token text; base_url text; request_id bigint;
begin
 if to_regclass('vault.decrypted_secrets') is null or not exists(select 1 from pg_extension where extname='pg_net') then raise exception 'Maintenance infrastructure unavailable'; end if;
 execute 'select decrypted_secret from vault.decrypted_secrets where name=$1' into token using 'saibi_attachment_maintenance_key';
 execute 'select decrypted_secret from vault.decrypted_secrets where name=$1' into base_url using 'saibi_project_url';
 if nullif(token,'') is null or base_url !~ '^https://[a-z0-9]+\.supabase\.co$' or base_url is null then raise exception 'Maintenance configuration unavailable'; end if;
 execute 'select net.http_post(url:=$1,headers:=$2,body:=$3,timeout_milliseconds:=15000)' into request_id
 using base_url||'/functions/v1/attachments',jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),'{"action":"cleanup"}'::jsonb;
 return request_id;
end $$;
revoke all on function public.run_attachment_maintenance() from public,anon,authenticated;
grant execute on function public.run_attachment_maintenance() to service_role;

do $$ begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.schedule('saibi-event-reminders','*/5 * * * *','select public.enqueue_event_reminders();');
  perform cron.schedule('saibi-attachment-cleanup','15 3 * * *','select public.run_attachment_maintenance();');
  perform cron.schedule('saibi-operational-retention','45 3 * * *',
   'delete from public.platform_action_log where created_at<now()-interval ''90 days''; delete from public.platform_maintenance_runs where created_at<now()-interval ''90 days''; delete from cron.job_run_details where end_time<now()-interval ''30 days'' and jobid in(select jobid from cron.job where jobname like ''saibi-%'');');
 end if;
end $$;
