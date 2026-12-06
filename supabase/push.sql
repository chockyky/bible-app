-- 그룹 함께 읽는 시간 · 매일 읽을 시간 알림 · 그룹 알림 보내기
-- SQL Editor에서 한 번 실행하세요. '여기에_PUSH_KEY' 자리에는 Cloudflare에 넣은 PUSH_KEY와 같은 값을 넣어요.

-- 그룹: 함께 읽는 시간 (예: '21:00', 10분 단위)
alter table public.groups add column if not exists read_time text;
alter table public.groups drop constraint if exists groups_read_time_ok;
alter table public.groups add constraint groups_read_time_ok check (read_time is null or read_time ~ '^([01][0-9]|2[0-3]):[0-5]0$');

-- 휴대폰마다 알림 받을 주소와 '매일 읽을 시간'
create table if not exists public.push_subs (
  endpoint    text primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh      text not null,
  auth        text not null,
  remind_time text check (remind_time is null or remind_time ~ '^([01][0-9]|2[0-3]):[0-5]0$'),
  created_at  timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists push_own on public.push_subs;
create policy push_own on public.push_subs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 서버만 아는 열쇠 (앱에서는 읽을 수 없는 곳)
create schema if not exists private;
revoke all on schema private from anon, authenticated;
create table if not exists private.push_key (k text primary key);
insert into private.push_key values ('여기에_PUSH_KEY') on conflict do nothing;
create table if not exists private.push_sent (user_id uuid, group_id uuid, at timestamptz not null default now());

-- 10분마다 서버가 부르는 함수: 지금 시각에 알림 받을 사람들
create or replace function public.push_due(p_key text, p_time text)
returns table(endpoint text, p256dh text, auth text, title text, body text)
language sql security definer set search_path = public as $$
  select s.endpoint, s.p256dh, s.auth, '말씀동행', '성경 읽을 시간이에요'
    from push_subs s
   where exists (select 1 from private.push_key where k = p_key) and s.remind_time = p_time
  union all
  select s.endpoint, s.p256dh, s.auth, g.name, '함께 성경 읽을 시간이에요'
    from groups g join group_members m on m.group_id = g.id join push_subs s on s.user_id = m.user_id
   where exists (select 1 from private.push_key where k = p_key) and g.read_time = p_time
$$;

-- 그룹 멤버에게 알림 보내기: 보내는 사람이 그 그룹 멤버일 때만, 나를 뺀 멤버들 (1분에 한 번까지)
create or replace function public.push_group(p_group uuid)
returns table(endpoint text, p256dh text, auth text, title text, sender text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member(p_group) then return; end if;
  if exists (select 1 from private.push_sent x where x.user_id = auth.uid() and x.group_id = p_group and x.at > now() - interval '1 minute') then return; end if;
  insert into private.push_sent(user_id, group_id) values (auth.uid(), p_group);
  return query
    select s.endpoint, s.p256dh, s.auth, g.name, coalesce(p.nickname, '')
      from groups g join group_members m on m.group_id = g.id join push_subs s on s.user_id = m.user_id
      left join profiles p on p.id = auth.uid()
     where g.id = p_group and m.user_id <> auth.uid();
end $$;

-- 더 이상 없는 알림 주소 지우기 (서버가 부름)
create or replace function public.push_gone(p_key text, p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = p_endpoint and exists (select 1 from private.push_key where k = p_key)
$$;

revoke execute on function public.push_group(uuid) from anon, public;
grant execute on function public.push_group(uuid) to authenticated;
