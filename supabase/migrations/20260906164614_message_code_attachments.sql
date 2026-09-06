alter table public.messages
  add column if not exists code jsonb;

alter table public.messages
  add constraint messages_code_shape_check
  check (
    code is null or (
      jsonb_typeof(code) = 'object'
      and jsonb_typeof(code -> 'filename') = 'string'
      and char_length(code ->> 'filename') between 1 and 180
      and jsonb_typeof(code -> 'language') = 'string'
      and char_length(code ->> 'language') between 1 and 40
      and jsonb_typeof(code -> 'code') = 'string'
      and char_length(code ->> 'code') between 1 and 50000
      and jsonb_typeof(code -> 'startLine') = 'number'
      and (code ->> 'startLine')::numeric between 1 and 1000000
    )
  );

comment on column public.messages.code is
  'A structured, syntax-highlighted code snippet attached to this message.';
