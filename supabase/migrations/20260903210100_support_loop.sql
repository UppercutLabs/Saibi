-- The support and reputation loop.
--
-- Question → agent or community answers → asker or moderator accepts → the pool
-- is split → thresholds unlock roles → a moderator may promote the answer into
-- the knowledge base. The tables existed but carried none of the fields the loop
-- needs, and nothing read or wrote them.

/* ------------------------------------------------------------- questions */

alter table public.support_questions
  add column if not exists tags text[] not null default '{}',
  add column if not exists status text not null default 'open',
  -- reputation the asker or a moderator may distribute across the answers
  add column if not exists reputation_pool integer not null default 60,
  add column if not exists views integer not null default 0,
  add column if not exists promoted_article_id uuid references public.knowledge_articles (id) on delete set null,
  add column if not exists code jsonb,
  add column if not exists server_id uuid references public.servers (id) on delete cascade;

-- server_id is denormalised so RLS and the reputation writes do not have to
-- join through spaces on every row.
update public.support_questions q
set server_id = s.server_id
from public.spaces s
where s.id = q.space_id and q.server_id is null;

do $$
begin
  begin
    alter table public.support_questions
      add constraint support_questions_status_known
      check (status in ('open', 'answered', 'solved'));
  exception when duplicate_object then null;
  end;
end;
$$;

/* --------------------------------------------------------------- answers */

alter table public.support_answers
  add column if not exists awarded_reputation integer not null default 0,
  add column if not exists corrects_answer_id uuid references public.support_answers (id) on delete set null,
  add column if not exists agent_kind text,
  add column if not exists agent_confidence text,
  add column if not exists code jsonb;

-- Helpful signals only. The canvas rules out public downvotes, so there is no
-- sign column here and no way to add one without a schema change.
create table if not exists public.answer_helpful (
  answer_id uuid not null references public.support_answers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (answer_id, user_id)
);

alter table public.answer_helpful enable row level security;

drop policy if exists answer_helpful_read on public.answer_helpful;
create policy answer_helpful_read on public.answer_helpful
  for select using (
    exists (
      select 1 from public.support_answers a
      join public.support_questions q on q.id = a.question_id
      where a.id = answer_helpful.answer_id and is_server_member(q.server_id)
    )
  );

drop policy if exists answer_helpful_write on public.answer_helpful;
create policy answer_helpful_write on public.answer_helpful
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

/* --------------------------------------------------------------- article */

alter table public.knowledge_articles
  add column if not exists source_question_id uuid references public.support_questions (id) on delete set null;

/* ------------------------------------------------------------------- rls */

drop policy if exists questions_read on public.support_questions;
create policy questions_read on public.support_questions
  for select using (is_server_member(server_id));

drop policy if exists questions_insert on public.support_questions;
create policy questions_insert on public.support_questions
  for insert with check (
    author_id = auth.uid() and has_server_permission(server_id, 'message.send')
  );

drop policy if exists questions_update on public.support_questions;
create policy questions_update on public.support_questions
  for update using (
    author_id = auth.uid() or has_server_permission(server_id, 'solution.markAny')
  );

drop policy if exists questions_delete on public.support_questions;
create policy questions_delete on public.support_questions
  for delete using (
    author_id = auth.uid() or has_server_permission(server_id, 'moderate.messages')
  );

drop policy if exists answers_insert on public.support_answers;
create policy answers_insert on public.support_answers
  for insert with check (
    exists (
      select 1 from public.support_questions q
      where q.id = support_answers.question_id
        and has_server_permission(q.server_id, 'message.send')
    )
    and (author_id = auth.uid() or (is_agent and author_id is null))
  );

drop policy if exists answers_update on public.support_answers;
create policy answers_update on public.support_answers
  for update using (
    author_id = auth.uid()
    or exists (
      select 1 from public.support_questions q
      where q.id = support_answers.question_id
        and has_server_permission(q.server_id, 'moderate.messages')
    )
  );

drop policy if exists answers_delete on public.support_answers;
create policy answers_delete on public.support_answers
  for delete using (
    author_id = auth.uid()
    or exists (
      select 1 from public.support_questions q
      where q.id = support_answers.question_id
        and has_server_permission(q.server_id, 'moderate.messages')
    )
  );

drop policy if exists kb_write on public.knowledge_articles;
create policy kb_write on public.knowledge_articles
  for all using (has_server_permission(server_id, 'knowledge.promote'))
  with check (has_server_permission(server_id, 'knowledge.promote'));

/* --------------------------------------------------------------- accept */

-- Accepting is one decision with four effects: the answers are marked, the pool
-- is divided, the memberships move and the ledger records why. Splitting that
-- across four client calls would let a refresh land between them and leave a
-- question solved with nobody paid, so it is a single function.
--
-- `p_awards` is [{"answer_id": uuid, "amount": int}, ...].
create or replace function public.accept_solutions(
  p_question uuid,
  p_awards jsonb
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_question support_questions%rowtype;
  v_award jsonb;
  v_answer support_answers%rowtype;
  v_amount integer;
  v_total integer := 0;
  v_reason text;
begin
  select * into v_question from support_questions where id = p_question;
  if v_question is null then
    raise exception 'No such question';
  end if;

  -- The asker may accept on their own question; anybody else needs the
  -- permission. An agent can never accept itself, which is enforced below by
  -- rejecting agent answers outright.
  if v_question.author_id <> auth.uid()
     and not has_server_permission(v_question.server_id, 'solution.markAny') then
    raise exception 'Only the asker or a moderator can mark a solution';
  end if;

  for v_award in select * from jsonb_array_elements(p_awards) loop
    select * into v_answer from support_answers
    where id = (v_award->>'answer_id')::uuid and question_id = p_question;

    if v_answer is null then
      raise exception 'Answer does not belong to this question';
    end if;
    if v_answer.is_agent then
      raise exception 'An agent answer cannot be accepted as the solution';
    end if;

    v_amount := greatest(coalesce((v_award->>'amount')::integer, 0), 0);
    v_total := v_total + v_amount;

    update support_answers
      set marked_as_solution = true,
          awarded_reputation = awarded_reputation + v_amount
      where id = v_answer.id;

    if v_amount > 0 and v_answer.author_id is not null then
      v_reason := case
        when v_answer.corrects_answer_id is not null then 'agent-corrected'
        when jsonb_array_length(p_awards) > 1 then 'solution-split'
        else 'solution-accepted'
      end;

      update memberships
        set reputation = reputation + v_amount
        where server_id = v_question.server_id and user_id = v_answer.author_id;

      insert into reputation_ledger (server_id, user_id, delta, reason, detail)
      values (
        v_question.server_id,
        v_answer.author_id,
        v_amount,
        v_reason,
        'On "' || v_question.title || '"'
      );
    end if;
  end loop;

  if v_total > v_question.reputation_pool then
    raise exception 'The split is larger than the question''s reputation pool';
  end if;

  update support_questions set status = 'solved' where id = p_question;
end;
$$;

-- Promotion is deliberately a second, explicit action. The canvas is emphatic
-- that an answer never reaches the knowledge base automatically.
create or replace function public.promote_answer(
  p_answer uuid,
  p_title text,
  p_summary text,
  p_body text
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_answer support_answers%rowtype;
  v_question support_questions%rowtype;
  v_article uuid;
begin
  select * into v_answer from support_answers where id = p_answer;
  if v_answer is null then
    raise exception 'No such answer';
  end if;
  select * into v_question from support_questions where id = v_answer.question_id;

  if not has_server_permission(v_question.server_id, 'knowledge.promote') then
    raise exception 'Promoting to the knowledge base needs the Promote permission';
  end if;

  insert into knowledge_articles
    (server_id, title, body, summary, format, promoted_from_answer_id, source_question_id, promoted_by)
  values
    (v_question.server_id, p_title, p_body, p_summary, 'markdown', p_answer, v_question.id, auth.uid())
  returning id into v_article;

  update support_questions set promoted_article_id = v_article where id = v_question.id;

  -- Having an answer kept is itself reputable.
  if v_answer.author_id is not null then
    update memberships set reputation = reputation + 40
      where server_id = v_question.server_id and user_id = v_answer.author_id;
    insert into reputation_ledger (server_id, user_id, delta, reason, detail)
    values (v_question.server_id, v_answer.author_id, 40, 'knowledge-promoted',
            'Answer promoted to "' || p_title || '"');
  end if;

  return v_article;
end;
$$;

-- A question moves to "answered" as soon as anybody replies, so the forum
-- filters mean something without the client having to maintain the status.
create or replace function public.touch_question_status()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update support_questions
    set status = 'answered'
    where id = new.question_id and status = 'open';
  return new;
end;
$$;

drop trigger if exists answer_marks_question_answered on public.support_answers;
create trigger answer_marks_question_answered
  after insert on public.support_answers
  for each row execute function public.touch_question_status();

do $$
begin
  begin
    alter publication supabase_realtime add table public.support_answers;
  exception when duplicate_object then null;
  end;
end;
$$;
