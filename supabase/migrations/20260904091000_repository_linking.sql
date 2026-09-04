-- Linking a real GitHub repository to a space.
--
-- The repositories table already existed but nothing could reach it: creating a
-- repository space left `spaces.repository_id` null for ever, and there was no
-- column for anything the GitHub API actually returns. These are the fields the
-- client now writes when a member links a repo, plus the ones a re-sync
-- refreshes.

alter table public.repositories
  -- GitHub's own id, so a repository renamed or transferred on GitHub is still
  -- recognised as the same row on the next sync.
  add column if not exists github_id bigint,
  add column if not exists html_url text not null default '',
  add column if not exists homepage text not null default '',
  add column if not exists visibility text not null default 'public',
  add column if not exists watchers integer not null default 0,
  add column if not exists license text not null default '',
  add column if not exists pushed_at timestamptz;

create unique index if not exists repositories_server_github_idx
  on public.repositories (server_id, github_id)
  where github_id is not null;

-- Private repositories are linked by a member who could see them; everybody
-- else in the server sees the card without being able to reach the code, which
-- is what the visibility column is for on the client.
alter table public.repositories
  drop constraint if exists repository_visibility_known;
alter table public.repositories
  add constraint repository_visibility_known check (visibility in ('public', 'private', 'internal'));

/* --------------------------------------------------------- space ownership */

-- Attaching a repository to a space is an update on `spaces`, and the write
-- policy there was still owner-only from the first migration even though the
-- interface has gated every space control on manage.spaces since roles landed.
-- A member with manage.spaces could open the editor and then be refused by the
-- database.
drop policy if exists spaces_write on public.spaces;
create policy spaces_write on public.spaces
  for all using (has_server_permission(server_id, 'manage.spaces'))
  with check (has_server_permission(server_id, 'manage.spaces'));
