-- 성도별 진도도 내 기록처럼 읽기·듣기·필사·낭독을 모두 합쳐서 세요. SQL Editor에 붙여 넣고 Run 한 번.
-- ※ hide-log.sql(읽기 기록 숨기기)을 실행한 뒤 이 파일을 다시 실행했다면, hide-log.sql도 한 번 더 실행해 주세요.
create or replace function public.read_chapters() returns table(user_id uuid, b int, c int, n int, last bigint)
language sql stable security definer set search_path = public as $$
  select i.user_id, (i.data->>'b')::int, (i.data->>'c')::int, count(distinct v)::int, max((i.data->>'end')::bigint)
    from items i cross join lateral jsonb_array_elements_text(i.data->'verses') v
   where i.kind = 'log' and not i.deleted and i.data->>'reviewOf' is null
     and (i.user_id = auth.uid()
          or (is_admin() and i.user_id in (select m.user_id from group_members m where m.group_id = church_id())))
   group by 1, 2, 3 order by 1, 2, 3 $$;
