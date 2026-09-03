-- One +rep per member per message. Toggle by deleting the row.
-- A trigger keeps memberships.reputation in sync so scores don't drift.

create table if not exists public.message_reps (
  message_id uuid not null references public.messages (id) on delete cascade,
  from_user_id uuid not null references public.profiles (id) on delete cascade,
  to_user_id uuid not null references public.profiles (id) on delete cascade,
  server_id uuid not null references public.servers (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, from_user_id),
  constraint message_reps_not_self check (from_user_id <> to_user_id)
);

create index if not exists message_reps_to_user_idx
  on public.message_reps (server_id, to_user_id);

alter table public.message_reps enable row level security;

drop policy if exists message_reps_read on public.message_reps;
create policy message_reps_read on public.message_reps
  for select using (is_server_member(server_id));

drop policy if exists message_reps_insert on public.message_reps;
create policy message_reps_insert on public.message_reps
  for insert with check (
    from_user_id = auth.uid()
    and is_server_member(server_id)
    and exists (
      select 1
      from public.messages m
      join public.spaces s on s.id = m.space_id
      where m.id = message_id
        and m.author_id = to_user_id
        and s.server_id = message_reps.server_id
        and m.author_id <> auth.uid()
    )
  );

drop policy if exists message_reps_delete on public.message_reps;
create policy message_reps_delete on public.message_reps
  for delete using (from_user_id = auth.uid());

create or replace function public.apply_message_rep()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if tg_op = 'INSERT' then
    update public.memberships
      set reputation = reputation + 1
      where server_id = new.server_id and user_id = new.to_user_id;
    insert into public.reputation_ledger (server_id, user_id, delta, reason)
      values (new.server_id, new.to_user_id, 1, 'message-rep');
    return new;
  end if;

  update public.memberships
    set reputation = greatest(reputation - 1, 0)
    where server_id = old.server_id and user_id = old.to_user_id;
  delete from public.reputation_ledger l
  where l.id in (
    select id from public.reputation_ledger
    where server_id = old.server_id
      and user_id = old.to_user_id
      and reason = 'message-rep'
      and delta = 1
    order by created_at desc
    limit 1
  );
  return old;
end;
$$;

drop trigger if exists message_rep_apply on public.message_reps;
create trigger message_rep_apply
  after insert or delete on public.message_reps
  for each row execute function public.apply_message_rep();
