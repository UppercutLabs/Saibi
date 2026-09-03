-- Testing: allow +rep on your own messages. Drop once there are other members.
alter table public.message_reps drop constraint if exists message_reps_not_self;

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
    )
  );
