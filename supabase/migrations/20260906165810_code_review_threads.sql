create table if not exists public.message_code_comments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  line_start integer not null check (line_start between 1 and 1000000),
  line_end integer not null check (line_end between line_start and 1000000),
  body text not null check (char_length(body) between 1 and 5000),
  suggested_code text check (suggested_code is null or char_length(suggested_code) between 0 and 50000),
  created_at timestamptz not null default now()
);

create index if not exists message_code_comments_message_created_idx
  on public.message_code_comments (message_id, created_at);

alter table public.message_code_comments enable row level security;

-- A review has exactly the visibility of the message it is attached to. This
-- intentionally does not require message.send: anybody who can see a snippet
-- can review it, including members reading a locked announcement space.
create policy message_code_comments_read on public.message_code_comments
  for select using (
    exists (
      select 1
      from public.messages m
      where m.id = message_code_comments.message_id
        and (
          (
            m.space_id is not null
            and exists (
              select 1 from public.spaces sp
              where sp.id = m.space_id
                and is_server_member(sp.server_id)
                and has_space_permission(sp.id, 'space.view')
            )
          )
          or (m.conversation_id is not null and is_conversation_member(m.conversation_id))
        )
    )
  );

create policy message_code_comments_insert on public.message_code_comments
  for insert with check (
    author_id = auth.uid()
    and exists (
      select 1
      from public.messages m
      where m.id = message_code_comments.message_id
        and m.code is not null
        and (
          (
            m.space_id is not null
            and exists (
              select 1 from public.spaces sp
              where sp.id = m.space_id
                and is_server_member(sp.server_id)
                and has_space_permission(sp.id, 'space.view')
            )
          )
          or (m.conversation_id is not null and is_conversation_member(m.conversation_id))
        )
    )
  );

create policy message_code_comments_update on public.message_code_comments
  for update using (author_id = auth.uid())
  with check (author_id = auth.uid());

create policy message_code_comments_delete on public.message_code_comments
  for delete using (author_id = auth.uid());

comment on table public.message_code_comments is
  'Line-anchored discussion and proposed replacements for code attached to messages.';
