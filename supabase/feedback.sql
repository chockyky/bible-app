-- 문의 · 건의하기. SQL Editor에서 한 번 실행하세요. 들어온 내용은 Table Editor → feedback 에서 봐요.
create table if not exists public.feedback (
  id         bigserial primary key,
  user_id    uuid default auth.uid() references auth.users on delete set null,
  email      text,
  kind       text,
  body       text not null check (char_length(body) between 1 and 2000),
  page       text,
  ua         text,
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
drop policy if exists feedback_insert on public.feedback;
create policy feedback_insert on public.feedback for insert to authenticated with check (user_id = auth.uid());
