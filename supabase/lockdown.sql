-- 보안 정리: 앱에서 쓰지 않는 예전 기능을 막아요. SQL Editor에 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요.
-- (먼저 hakjang.sql · members.sql 을 실행한 뒤에 실행하세요)

-- 1) 초대 코드로 그룹에 들어가기·그룹 만들기: 예전 기능이에요.
--    남겨 두면 내보낸 멤버가 앱 밖에서 'HAKJANG' 코드로 다시 들어올 수 있어요.
drop function if exists public.join_group(text);
drop function if exists public.create_group(text);

-- 2) 프로필(이름·역할)은 서버만 만들고 바꿔요. 앱 밖에서 이름을 다른 사람처럼 바꾸지 못하게.
revoke insert, update on public.profiles from authenticated, anon;

-- 3) 쓰지 않는 반응(reactions) 표는 아무도 못 쓰게
revoke all on public.reactions from authenticated, anon;

-- 4) 로그인할 때 이름에 띄어쓰기가 달라도 찾아요 ('홍 길동' = '홍길동')
create or replace function public.login_names(p_name text) returns setof text
language sql stable security definer set search_path = public as $$
  select p.login from profiles p
   where replace(p.nickname, ' ', '') = replace(trim(p_name), ' ', '') and p.login is not null
     and exists (select 1 from group_members m where m.group_id = church_id() and m.user_id = p.id)
   order by p.created_at $$;
revoke all on function public.login_names(text) from public;
grant execute on function public.login_names(text) to anon, authenticated;
