-- 새로 1독 시작: 멤버가 '새로 1독 시작'을 누르면, 관리자가 보는 멤버별 진도도 그때부터의 기록만 세요. (기록은 지우지 않아요)
-- Supabase → SQL Editor에 통째로 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요. (hide-log.sql 다음에)

create or replace function public.read_chapters() returns table(user_id uuid, b int, c int, n int, last bigint)
language sql stable security definer set search_path = public as $$
  select i.user_id, (i.data->>'b')::int, (i.data->>'c')::int, count(distinct v)::int,
         case when i.user_id = auth.uid() or not hides_log(i.user_id) then max((i.data->>'end')::bigint) end
    from items i cross join lateral jsonb_array_elements_text(i.data->'verses') v
   where i.kind = 'log' and not i.deleted and i.data->>'reviewOf' is null
     and (i.data->>'start')::bigint >= coalesce((select max((r.data->>'at')::bigint) from items r
           where r.user_id = i.user_id and r.kind = 'set' and r.key like 'round:%' and not r.deleted), 0)
     and (i.user_id = auth.uid()
          or (is_admin() and i.user_id in (select m.user_id from group_members m where m.group_id = church_id())))
   group by 1, 2, 3 order by 1, 2, 3 $$;

revoke all on function public.read_chapters() from public, anon;
grant execute on function public.read_chapters() to authenticated;
