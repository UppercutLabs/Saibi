do $$
begin
  begin
    alter publication supabase_realtime add table public.message_code_comments;
  exception when duplicate_object then null;
  end;
end;
$$;
