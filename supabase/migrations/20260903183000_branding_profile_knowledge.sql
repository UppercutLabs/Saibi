-- Originally applied live on 2026-09-03. Recorded here so a clean database can
-- replay the same baseline; the September hardening migration is additive.
alter table public.servers
  add column if not exists icon_url text,
  add column if not exists banner_url text,
  add column if not exists banner_from text not null default '#3a1620',
  add column if not exists banner_to text not null default '#12070c';
alter table public.profiles
  add column if not exists pronouns text,
  add column if not exists location text;
alter table public.knowledge_articles
  add column if not exists summary text not null default '',
  add column if not exists tags text[] not null default '{}',
  add column if not exists format text not null default 'markdown',
  add column if not exists source_question_id uuid references public.support_questions(id) on delete set null;
insert into storage.buckets(id, name, public)
values ('public-assets', 'public-assets', true) on conflict(id) do nothing;
