-- Live schema for Saibi community data. Applied to project iihhokxuotokipksmqvw.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text,
  display_name text not null,
  avatar_url text,
  bio text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.servers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tag text not null,
  description text not null default '',
  icon_color text not null default '#ef143e',
  owner_id uuid not null references public.profiles (id),
  active_theme_id text not null default 'theme-ember',
  terminology jsonb not null default '{"space":"space","spacePlural":"spaces","member":"member","memberPlural":"members","reputation":"reputation"}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.server_categories (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  name text not null,
  position integer not null default 0
);

create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  category_id uuid references public.server_categories (id) on delete set null,
  type text not null,
  name text not null,
  topic text not null default '',
  position integer not null default 0,
  permission_overrides jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  server_id uuid not null references public.servers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reputation integer not null default 0,
  joined_at timestamptz not null default now(),
  primary key (server_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  body text not null,
  reply_to_id uuid references public.messages (id) on delete set null,
  sent_at timestamptz not null default now(),
  edited_at timestamptz
);

create table if not exists public.support_questions (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.support_answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.support_questions (id) on delete cascade,
  author_id uuid references public.profiles (id),
  body text not null,
  is_agent boolean not null default false,
  marked_as_solution boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.knowledge_articles (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  title text not null,
  body text not null,
  promoted_from_answer_id uuid references public.support_answers (id) on delete set null,
  promoted_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.reputation_ledger (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  delta integer not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.is_server_member(p_server uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.memberships m
    where m.server_id = p_server and m.user_id = auth.uid()
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.profiles (id, handle, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'user_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'user_name', 'Member'),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.servers enable row level security;
alter table public.server_categories enable row level security;
alter table public.spaces enable row level security;
alter table public.memberships enable row level security;
alter table public.messages enable row level security;
alter table public.support_questions enable row level security;
alter table public.support_answers enable row level security;
alter table public.knowledge_articles enable row level security;
alter table public.reputation_ledger enable row level security;

create policy profiles_read_members on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from public.memberships mine
    join public.memberships theirs on mine.server_id = theirs.server_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  )
);
create policy profiles_self_insert on public.profiles for insert with check (id = auth.uid());
create policy profiles_self_update on public.profiles for update using (id = auth.uid());

create policy servers_read on public.servers for select using (is_server_member(id) or owner_id = auth.uid());
create policy servers_insert on public.servers for insert with check (owner_id = auth.uid());
create policy servers_update on public.servers for update using (owner_id = auth.uid());

create policy categories_read on public.server_categories for select using (is_server_member(server_id));
create policy categories_write on public.server_categories for all using (
  exists (select 1 from public.servers s where s.id = server_categories.server_id and s.owner_id = auth.uid())
);

create policy spaces_read on public.spaces for select using (is_server_member(server_id));
create policy spaces_write on public.spaces for all using (
  exists (select 1 from public.servers s where s.id = spaces.server_id and s.owner_id = auth.uid())
);

create policy memberships_read on public.memberships for select using (is_server_member(server_id) or user_id = auth.uid());
create policy memberships_self on public.memberships for insert with check (user_id = auth.uid());

create policy messages_read on public.messages for select using (
  exists (select 1 from public.spaces sp where sp.id = messages.space_id and is_server_member(sp.server_id))
);
create policy messages_insert on public.messages for insert with check (
  author_id = auth.uid() and exists (
    select 1 from public.spaces sp where sp.id = messages.space_id and is_server_member(sp.server_id)
  )
);
create policy messages_update on public.messages for update using (author_id = auth.uid());
create policy messages_delete on public.messages for delete using (author_id = auth.uid());

create policy questions_read on public.support_questions for select using (
  exists (select 1 from public.spaces sp where sp.id = support_questions.space_id and is_server_member(sp.server_id))
);
create policy questions_insert on public.support_questions for insert with check (author_id = auth.uid());

create policy answers_read on public.support_answers for select using (
  exists (
    select 1 from public.support_questions q
    join public.spaces sp on sp.id = q.space_id
    where q.id = support_answers.question_id and is_server_member(sp.server_id)
  )
);
create policy answers_insert on public.support_answers for insert with check (author_id = auth.uid() or is_agent);

create policy kb_read on public.knowledge_articles for select using (is_server_member(server_id));
create policy ledger_read on public.reputation_ledger for select using (is_server_member(server_id));

alter publication supabase_realtime add table public.messages;
