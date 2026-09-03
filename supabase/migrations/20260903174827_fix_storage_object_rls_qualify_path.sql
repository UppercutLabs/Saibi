-- storage.objects.name is the object path. servers also has a name column, so any
-- EXISTS (SELECT ... FROM servers s WHERE foldername(name) ...) binds to s.name
-- ("Saibi") instead of the file path. Compare the outer object path to owned ids.

drop policy if exists public_assets_insert on storage.objects;
drop policy if exists public_assets_update on storage.objects;
drop policy if exists public_assets_delete on storage.objects;

create policy public_assets_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'public-assets'
  and (
    (
      (storage.foldername(name))[1] = 'avatars'
      and (storage.foldername(name))[2] = (auth.uid())::text
    )
    or (
      (storage.foldername(name))[1] = 'servers'
      and (storage.foldername(name))[2] in (
        select s.id::text from public.servers s where s.owner_id = auth.uid()
      )
    )
  )
);

create policy public_assets_update
on storage.objects
for update
to authenticated
using (
  bucket_id = 'public-assets'
  and (
    (
      (storage.foldername(name))[1] = 'avatars'
      and (storage.foldername(name))[2] = (auth.uid())::text
    )
    or (
      (storage.foldername(name))[1] = 'servers'
      and (storage.foldername(name))[2] in (
        select s.id::text from public.servers s where s.owner_id = auth.uid()
      )
    )
  )
)
with check (
  bucket_id = 'public-assets'
  and (
    (
      (storage.foldername(name))[1] = 'avatars'
      and (storage.foldername(name))[2] = (auth.uid())::text
    )
    or (
      (storage.foldername(name))[1] = 'servers'
      and (storage.foldername(name))[2] in (
        select s.id::text from public.servers s where s.owner_id = auth.uid()
      )
    )
  )
);

create policy public_assets_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'public-assets'
  and (
    (
      (storage.foldername(name))[1] = 'avatars'
      and (storage.foldername(name))[2] = (auth.uid())::text
    )
    or (
      (storage.foldername(name))[1] = 'servers'
      and (storage.foldername(name))[2] in (
        select s.id::text from public.servers s where s.owner_id = auth.uid()
      )
    )
  )
);
