-- 내 읽기 기록 숨기기: 켜면 다른 멤버와 관리자가 그 사람의 날마다 기록(누가 언제 몇 장)을 못 봐요.
-- 관리자는 전체 진도(몇 %, 책별)만 봐요. 마지막으로 읽은 때도 안 보여요.
-- Supabase → SQL Editor에 통째로 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요. (hakjang.sql 다음에)

-- 1) 프로필에 '숨기기' 표시
alter table public.profiles add column if not exists hide_log boolean not null default false;

create or replace function public.hides_log(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select hide_log from profiles where id = u), false) $$;

-- 2) 내 것만 켜고 끌 수 있어요
create or replace function public.set_hide_log(p_on boolean) returns void
language sql security definer set search_path = public as $$
  update profiles set hide_log = p_on where id = auth.uid() $$;

-- 3) 날마다 기록(log): 나는 내 것을 다 보고, 다른 사람 것은 그 사람이 숨기지 않았을 때만 (관리자도 같아요)
drop policy if exists items_select on public.items;
create policy items_select on public.items for select to authenticated
  using (user_id = auth.uid() or (kind = 'log' and not deleted and public.shares_group(user_id) and not public.hides_log(user_id)));

-- 4) 멤버별 진도(관리자): 숨긴 멤버도 전체 진도는 세지만, 마지막으로 읽은 때(last)는 비워요
create or replace function public.read_chapters() returns table(user_id uuid, b int, c int, n int, last bigint)
language sql stable security definer set search_path = public as $$
  select i.user_id, (i.data->>'b')::int, (i.data->>'c')::int, count(distinct v)::int,
         case when i.user_id = auth.uid() or not hides_log(i.user_id) then max((i.data->>'end')::bigint) end
    from items i cross join lateral jsonb_array_elements_text(i.data->'verses') v
   where i.kind = 'log' and not i.deleted and i.data->>'reviewOf' is null
     and (i.user_id = auth.uid()
          or (is_admin() and i.user_id in (select m.user_id from group_members m where m.group_id = church_id())))
   group by 1, 2, 3 order by 1, 2, 3 $$;

revoke all on function public.set_hide_log(boolean), public.hides_log(uuid), public.read_chapters() from public, anon;
grant execute on function public.set_hide_log(boolean), public.hides_log(uuid), public.read_chapters() to authenticated;
