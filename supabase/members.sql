-- 성도 관리: 관리자가 성도를 학장교회에서 내보내기. SQL Editor에 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요.
create or replace function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_user = auth.uid() then raise exception 'cannot remove self'; end if;
  if exists (select 1 from profiles where id = p_user and role = 'super') then raise exception 'super'; end if;
  delete from group_members where group_id = church_id() and user_id = p_user;
  update profiles set role = 'member' where id = p_user;
end $$;
revoke all on function public.remove_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;

-- 로그인할 때 이름 목록에는 학장교회에 있는 성도만 나와요 (내보낸 성도는 빠져요)
create or replace function public.login_names(p_name text) returns setof text
language sql stable security definer set search_path = public as $$
  select p.login from profiles p
   where p.nickname = trim(p_name) and p.login is not null
     and exists (select 1 from group_members m where m.group_id = church_id() and m.user_id = p.id)
   order by p.created_at $$;
