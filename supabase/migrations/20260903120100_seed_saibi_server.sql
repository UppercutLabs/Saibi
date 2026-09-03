-- First live server. Matches the applied seed on iihhokxuotokipksmqvw.

insert into public.profiles (id, handle, display_name)
select id,
       coalesce(raw_user_meta_data->>'user_name', split_part(email, '@', 1)),
       coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'user_name', 'Member')
from auth.users
on conflict (id) do nothing;

insert into public.servers (id, name, tag, description, icon_color, owner_id, active_theme_id)
select
  '94e1254e-82fc-468f-a89e-ecb9cd127dc9',
  'Saibi',
  'SB',
  'The real Saibi server.',
  '#ef143e',
  u.id,
  'theme-ember'
from auth.users u
order by u.created_at
limit 1
on conflict (id) do nothing;

insert into public.server_categories (id, server_id, name, position) values
  ('4c236228-70e4-433d-b5d4-274c87f1cafc', '94e1254e-82fc-468f-a89e-ecb9cd127dc9', 'Start here', 0),
  ('faf232d2-d0a5-45f2-b472-20e4408e9f9a', '94e1254e-82fc-468f-a89e-ecb9cd127dc9', 'Community', 1),
  ('10d143c3-28a6-41d0-817f-92914d4fe7b8', '94e1254e-82fc-468f-a89e-ecb9cd127dc9', 'Support', 2)
on conflict (id) do nothing;

insert into public.spaces (id, server_id, category_id, type, name, topic, position, permission_overrides) values
  ('21ef2008-99fd-4357-85ae-2bbd964b7fca', '94e1254e-82fc-468f-a89e-ecb9cd127dc9', '4c236228-70e4-433d-b5d4-274c87f1cafc', 'chat', 'welcome', 'Read this first. Everything else is optional.', 0, '[{"effect":"deny","roleId":null,"permission":"message.send"}]'::jsonb),
  ('bafc63ef-4b6a-4eae-9bf6-84febe6e58e0', '94e1254e-82fc-468f-a89e-ecb9cd127dc9', 'faf232d2-d0a5-45f2-b472-20e4408e9f9a', 'chat', 'general', 'Anything Saibi. Product talk lives here.', 1, '[]'::jsonb),
  ('44864b4f-e9d3-4dfd-ab4f-b142cd1dd635', '94e1254e-82fc-468f-a89e-ecb9cd127dc9', 'faf232d2-d0a5-45f2-b472-20e4408e9f9a', 'chat', 'showcase', 'Show what you built.', 2, '[]'::jsonb),
  ('5cc5d1f2-85c2-4313-99b1-7058a445a7b4', '94e1254e-82fc-468f-a89e-ecb9cd127dc9', '10d143c3-28a6-41d0-817f-92914d4fe7b8', 'forum', 'help-forum', 'One question per thread.', 3, '[]'::jsonb),
  ('24f25908-b8c9-4885-b6bc-d326bf1255e4', '94e1254e-82fc-468f-a89e-ecb9cd127dc9', '10d143c3-28a6-41d0-817f-92914d4fe7b8', 'knowledge', 'knowledge-base', 'Solved answers a moderator has kept.', 4, '[]'::jsonb)
on conflict (id) do nothing;

insert into public.memberships (server_id, user_id, reputation)
select '94e1254e-82fc-468f-a89e-ecb9cd127dc9', owner_id, 0
from public.servers
where id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9'
on conflict (server_id, user_id) do nothing;

insert into public.messages (space_id, author_id, body)
select 'bafc63ef-4b6a-4eae-9bf6-84febe6e58e0', owner_id, 'This is the real Saibi server. Messages here persist in Supabase.'
from public.servers
where id = '94e1254e-82fc-468f-a89e-ecb9cd127dc9'
  and not exists (
    select 1 from public.messages m where m.space_id = 'bafc63ef-4b6a-4eae-9bf6-84febe6e58e0'
  );
