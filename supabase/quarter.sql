-- 분기 암송 구절: 관리자가 분기(26년 4분기, 27년 1분기 …)마다 암송 말씀 목록을 정해요. (memory.sql을 먼저 실행해 주세요)
-- Supabase → SQL Editor에 통째로 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요 (정해 둔 말씀은 그대로 있어요).

-- 1) 분기마다 한 줄. list = [[책, 장, 시작 절, 끝 절], …] 차례대로
create table if not exists public.memory_quarters (
  q    text  primary key check (q ~ '^20[0-9]{2}-[1-4]$'),
  list jsonb not null default '[]'
);
alter table public.memory_quarters enable row level security;
-- 학장교회 멤버는 보기만 해요. 정하기는 아래 함수로만 돼요 (관리자)
revoke all on public.memory_quarters from anon, authenticated;
grant select on public.memory_quarters to authenticated;
drop policy if exists quarter_select on public.memory_quarters;
create policy quarter_select on public.memory_quarters for select to authenticated using (public.is_member(public.church_id()));

-- 2) 관리자: 한 분기의 말씀 목록을 통째로 정해요
create or replace function public.set_memory_quarter(p_q text, p_list jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if jsonb_typeof(p_list) is distinct from 'array' or jsonb_array_length(p_list) > 200 then raise exception 'bad list'; end if;
  for e in select * from jsonb_array_elements(p_list) loop
    if jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 4 then raise exception 'bad verse'; end if;
    if not coalesce((e->>0)::int between 1 and 66 and (e->>1)::int between 1 and 150
       and (e->>2)::int >= 1 and (e->>3)::int between (e->>2)::int and 176, false) then raise exception 'bad verse'; end if;
  end loop;
  insert into memory_quarters (q, list) values (p_q, p_list) on conflict (q) do update set list = excluded.list;
end $$;
revoke all on function public.set_memory_quarter(text, jsonb) from public, anon;
grant execute on function public.set_memory_quarter(text, jsonb) to authenticated;

-- 3) 26년 4분기 말씀 17개 (이미 정해 두었으면 건드리지 않아요)
insert into public.memory_quarters (q, list) values ('2026-4',
  '[[43,15,5,5],[58,2,3,3],[46,15,34,34],[46,3,17,17],[24,29,11,11],[1,12,1,1],[19,1,1,1],[24,29,13,13],[19,4,1,1],[23,49,8,8],[62,4,11,11],[52,5,18,18],[2,23,17,17],[47,8,9,9],[49,4,13,13],[23,9,6,6],[62,4,9,9]]')
on conflict (q) do nothing;

-- 앱이 새 표와 함수를 바로 알아보게
notify pgrst, 'reload schema';
