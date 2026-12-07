-- 문의 · 건의함: 들어온 문의를 앱에서 최고 관리자(super) 계정만 보고, 확인 표시하고, 지울 수 있게 해요.
-- Supabase → SQL Editor에 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요.
alter table public.feedback add column if not exists done boolean not null default false;

create or replace function public.is_super() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'super') $$;
revoke all on function public.is_super() from public, anon;
grant execute on function public.is_super() to authenticated;

drop policy if exists feedback_super_read on public.feedback;
create policy feedback_super_read on public.feedback for select to authenticated using (public.is_super());
drop policy if exists feedback_super_done on public.feedback;
create policy feedback_super_done on public.feedback for update to authenticated using (public.is_super()) with check (public.is_super());
drop policy if exists feedback_super_delete on public.feedback;
create policy feedback_super_delete on public.feedback for delete to authenticated using (public.is_super());

grant select, delete on public.feedback to authenticated;
grant update (done) on public.feedback to authenticated;
