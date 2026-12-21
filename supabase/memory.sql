-- 암송: 관리자가 주마다 외울 말씀을 정하고, 누가 외웠는지 확인해요.
-- Supabase → SQL Editor에 통째로 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요 (정해 둔 말씀은 그대로 있어요).

-- 1) 주마다 말씀 하나 (week = 그 주 일요일)
create table if not exists public.memory_verses (
  week date primary key check (extract(dow from week) = 0),
  b    int  not null check (b between 1 and 66),
  c    int  not null check (c between 1 and 150),
  v1   int  not null check (v1 >= 1),
  v2   int  not null check (v2 >= v1 and v2 <= 176)
);
alter table public.memory_verses enable row level security;
-- 학장교회 멤버는 보기만 해요. 정하기·지우기는 아래 함수로만 돼요 (관리자)
revoke all on public.memory_verses from anon, authenticated;
grant select on public.memory_verses to authenticated;
drop policy if exists memory_select on public.memory_verses;
create policy memory_select on public.memory_verses for select to authenticated using (public.is_member(public.church_id()));

-- 2) 관리자: 그 주 말씀 정하기(바꾸기) · 지우기
create or replace function public.set_memory(p_week date, p_b int, p_c int, p_v1 int, p_v2 int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  insert into memory_verses (week, b, c, v1, v2) values (p_week, p_b, p_c, p_v1, p_v2)
    on conflict (week) do update set b = excluded.b, c = excluded.c, v1 = excluded.v1, v2 = excluded.v2;
end $$;
create or replace function public.remove_memory(p_week date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  delete from memory_verses where week = p_week;
end $$;

-- 3) 관리자: 그 주 말씀을 외웠다고 체크한 멤버
--    체크는 멤버 본인의 items에 'mem:{일요일}:{책}:{장}:{시작절}-{끝절}'로 있어요 (말씀을 바꾸면 새 말씀은 다시 체크해요)
create or replace function public.memory_checks(p_week date) returns table(user_id uuid)
language sql stable security definer set search_path = public as $$
  select i.user_id
    from memory_verses m
    join group_members g on g.group_id = church_id()
    join items i on i.user_id = g.user_id and i.kind = 'set' and not i.deleted
     and i.key = 'mem:' || to_char(m.week, 'YYYY-MM-DD') || ':' || m.b || ':' || m.c || ':' || m.v1 || '-' || m.v2
   where m.week = p_week and is_admin() $$;

revoke all on function public.set_memory(date, int, int, int, int), public.remove_memory(date), public.memory_checks(date) from public, anon;
grant execute on function public.set_memory(date, int, int, int, int), public.remove_memory(date), public.memory_checks(date) to authenticated;

-- 앱이 새 표와 함수를 바로 알아보게
notify pgrst, 'reload schema';
