-- 통독 탭: 최고 관리자와, 최고 관리자가 허락한 멤버에게만 보여요. 처음에는 백봉석 님만 허락해요.
-- Supabase → SQL Editor에 통째로 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요.

-- 1) 프로필에 '통독 보기' 표시 (멤버가 스스로 켤 수는 없어요: profiles는 nickname만 직접 고칠 수 있어요)
alter table public.profiles add column if not exists tongdok boolean not null default false;

create or replace function public.is_super() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'super') $$;
revoke all on function public.is_super() from public, anon;
grant execute on function public.is_super() to authenticated;

-- 2) 최고 관리자만 다른 멤버의 통독 보기를 켜고 꺼요
create or replace function public.set_tongdok(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_super() then raise exception 'super only'; end if;
  update profiles set tongdok = p_on where id = p_user;
end $$;
revoke all on function public.set_tongdok(uuid, boolean) from public, anon;
grant execute on function public.set_tongdok(uuid, boolean) to authenticated;

-- 3) 처음 허락: 백봉석
update public.profiles set tongdok = true where replace(nickname, ' ', '') = '백봉석';

-- 결과 확인: 통독이 보이는 멤버
select nickname as 이름, login as 아이디 from public.profiles where tongdok order by nickname;
