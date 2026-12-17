-- 학장교회 전용으로 바꾸기: 이름만으로 가입 · 관리자 · 성도 읽기 진도 · 알림 정리
-- ※ 예전(이메일) 계정을 이름 아이디로 바꾸고, 숫자 이름 계정이 이름을 바꿀 수 있게 하려면 name-id.sql도 실행하세요.
-- ※ hide-log.sql(읽기 기록 숨기기)을 실행한 뒤 이 파일을 다시 실행했다면, hide-log.sql도 한 번 더 실행해 주세요.
-- Supabase → SQL Editor에 통째로 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요.
-- (Authentication → Sign In / Providers → Email 의 "Confirm email"은 꺼져 있어야 해요)

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from anon, authenticated;

-- 1) 프로필: 로그인 아이디(kim1)와 역할(member/admin/super = 최고 관리자)
alter table public.profiles add column if not exists login text unique;
alter table public.profiles add column if not exists role text not null default 'member';
alter table public.profiles drop constraint if exists profiles_role_ok;
alter table public.profiles add constraint profiles_role_ok check (role in ('member', 'admin', 'super'));
-- 스스로 관리자가 되지 못하게: 앱에서는 이름만 고칠 수 있어요
revoke insert, update on public.profiles from authenticated, anon;
grant insert (id, nickname) on public.profiles to authenticated;
grant update (nickname) on public.profiles to authenticated;

-- 2) 학장교회 그룹 하나 (초대 코드 HAKJANG)
alter table public.groups alter column owner drop not null;
insert into public.groups (name, code, owner) select '학장교회', 'HAKJANG', null
  where not exists (select 1 from public.groups where code = 'HAKJANG');
create or replace function public.church_id() returns uuid language sql stable security definer set search_path = public as $$
  select id from groups where code = 'HAKJANG' $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('admin', 'super')) $$;

-- 3) 성마다 번호표: kim → kim1, kim2 … (동시에 가입해도 겹치지 않아요)
create table if not exists private.login_seq (prefix text primary key, n int not null default 0);
create or replace function public.claim_login(p_prefix text) returns text
language plpgsql security definer set search_path = public as $$
declare k int;
begin
  if p_prefix !~ '^[a-z]{1,16}$' then raise exception 'bad prefix'; end if;
  insert into private.login_seq as s (prefix, n) values (p_prefix, 1)
    on conflict (prefix) do update set n = s.n + 1 returning s.n into k;
  return p_prefix || k;
end $$;

-- 4) @hakjang.kr 로 가입하면: 프로필(이름·아이디) 만들고 학장교회에 넣어요
create or replace function public.on_hakjang_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email like '%@hakjang.kr' then
    insert into profiles (id, nickname, login)
      values (new.id, left(coalesce(trim(new.raw_user_meta_data->>'name'), ''), 20), split_part(new.email, '@', 1))
      on conflict (id) do update set nickname = excluded.nickname, login = excluded.login;
    insert into group_members (group_id, user_id) values (church_id(), new.id) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists hakjang_user on auth.users;
create trigger hakjang_user after insert on auth.users for each row execute function public.on_hakjang_user();

-- 5) 로그인할 때 이름 → 아이디 목록 (같은 이름이 여럿이면 고르게)
create or replace function public.login_names(p_name text) returns setof text
language sql stable security definer set search_path = public as $$
  select login from profiles where nickname = trim(p_name) and login is not null order by created_at $$;

-- 6) 관리자: 다른 성도에게 관리자 자격 주기·빼기
create or replace function public.set_admin(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_user = auth.uid() and not p_on then raise exception 'cannot drop self'; end if;
  if exists (select 1 from profiles where id = p_user and role = 'super') then raise exception 'super'; end if;   -- 최고 관리자는 못 바꿔요
  update profiles set role = case when p_on then 'admin' else 'member' end where id = p_user;
end $$;

-- 7) 관리자: 비밀번호를 0000으로 되돌리기 (앱은 숫자 4자리 뒤에 '-hakjang'을 붙여 보내요)
create or replace function public.reset_pin(p_user uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  update auth.users set encrypted_password = extensions.crypt('0000-hakjang', extensions.gen_salt('bf')), updated_at = now()
   where id = p_user and email like '%@hakjang.kr';
end $$;

-- 8) 읽기 진도: 장마다 본 절 수 (읽기·듣기·필사·낭독 모두) (관리자는 학장교회 성도 모두, 나머지는 나만)
create or replace function public.read_chapters() returns table(user_id uuid, b int, c int, n int, last bigint)
language sql stable security definer set search_path = public as $$
  select i.user_id, (i.data->>'b')::int, (i.data->>'c')::int, count(distinct v)::int, max((i.data->>'end')::bigint)
    from items i cross join lateral jsonb_array_elements_text(i.data->'verses') v
   where i.kind = 'log' and not i.deleted and i.data->>'reviewOf' is null
     and (i.user_id = auth.uid()
          or (is_admin() and i.user_id in (select m.user_id from group_members m where m.group_id = church_id())))
   group by 1, 2, 3 order by 1, 2, 3 $$;

revoke all on function public.claim_login(text), public.login_names(text) from public;
grant execute on function public.claim_login(text), public.login_names(text) to anon, authenticated;
revoke all on function public.set_admin(uuid, boolean), public.reset_pin(uuid), public.read_chapters() from public, anon;
grant execute on function public.set_admin(uuid, boolean), public.reset_pin(uuid), public.read_chapters() to authenticated;
revoke all on function public.on_hakjang_user() from public, anon, authenticated;

-- 9) 알림 기능 정리
drop function if exists public.push_due(text, text);
drop function if exists public.push_group(uuid);
drop function if exists public.push_gone(text, text);
drop table if exists public.push_subs;
drop table if exists private.push_key;
drop table if exists private.push_sent;
alter table public.groups drop column if exists read_time;

-- 10) 최고 관리자 정하기: 아래 이메일 자리를 바꿔 실행하세요 (학장교회 그룹에도 넣어요)
-- insert into public.profiles (id, nickname, role)
--   select id, coalesce(nullif(trim(raw_user_meta_data->>'name'), ''), '관리자'), 'super' from auth.users where email = '이메일'
--   on conflict (id) do update set role = 'super';
-- insert into public.group_members (group_id, user_id) select public.church_id(), id from auth.users where email = '이메일' on conflict do nothing;
