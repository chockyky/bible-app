-- 말씀동행 database schema. Paste into Supabase → SQL Editor → Run (safe to run once on a new project).

-- Everything a user creates (highlights, 필사 verses, records, settings) is one row here.
create table if not exists public.items (
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  kind      text not null check (kind in ('hl','ps','log','set')),
  key       text not null,
  data      jsonb not null,
  updated   bigint not null,               -- client edit time (ms); newer edit wins
  deleted   boolean not null default false,
  synced_at timestamptz not null default now(),  -- server time; devices pull rows newer than their last pull
  primary key (user_id, kind, key)
);
create index if not exists items_sync_idx on public.items (user_id, synced_at);
create index if not exists items_log_idx on public.items (user_id, kind) where kind = 'log';

create or replace function public.touch_synced_at() returns trigger language plpgsql as $$
begin new.synced_at := clock_timestamp(); return new; end $$;
drop trigger if exists items_touch on public.items;
create trigger items_touch before insert or update on public.items for each row execute function public.touch_synced_at();

create table if not exists public.profiles (
  id         uuid primary key default auth.uid() references auth.users on delete cascade,
  nickname   text not null default '' check (char_length(nickname) <= 20),
  created_at timestamptz not null default now()
);

create table if not exists public.groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 30),
  code       text not null unique,
  owner      uuid not null default auth.uid() references auth.users on delete cascade,
  plan       jsonb,                         -- optional shared reading plan
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id  uuid not null references public.groups on delete cascade,
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.reactions (
  group_id  uuid not null references public.groups on delete cascade,
  item_user uuid not null,                  -- whose record
  item_key  text not null,                  -- the record's key
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, item_user, item_key, user_id)
);

-- helpers (security definer so policies don't recurse)
create or replace function public.is_member(g uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid()) $$;
create or replace function public.shares_group(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members a join group_members b on a.group_id = b.group_id
                 where a.user_id = auth.uid() and b.user_id = u) $$;

alter table public.items enable row level security;
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.reactions enable row level security;

-- items: your own rows; group members may read each other's records ('log') only — never highlights, memos or 필사 text
drop policy if exists items_select on public.items;
create policy items_select on public.items for select to authenticated
  using (user_id = auth.uid() or (kind = 'log' and not deleted and public.shares_group(user_id)));
drop policy if exists items_insert on public.items;
create policy items_insert on public.items for insert to authenticated with check (user_id = auth.uid());
drop policy if exists items_update on public.items;
create policy items_update on public.items for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists items_delete on public.items;
create policy items_delete on public.items for delete to authenticated using (user_id = auth.uid());

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.shares_group(id));
drop policy if exists profiles_upsert on public.profiles;
create policy profiles_upsert on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups for select to authenticated using (public.is_member(id));
drop policy if exists groups_update on public.groups;
create policy groups_update on public.groups for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists groups_delete on public.groups;
create policy groups_delete on public.groups for delete to authenticated using (owner = auth.uid());

drop policy if exists members_select on public.group_members;
create policy members_select on public.group_members for select to authenticated using (public.is_member(group_id));
drop policy if exists members_leave on public.group_members;
create policy members_leave on public.group_members for delete to authenticated using (user_id = auth.uid());

drop policy if exists reactions_select on public.reactions;
create policy reactions_select on public.reactions for select to authenticated using (public.is_member(group_id));
drop policy if exists reactions_insert on public.reactions;
create policy reactions_insert on public.reactions for insert to authenticated with check (user_id = auth.uid() and public.is_member(group_id));
drop policy if exists reactions_delete on public.reactions;
create policy reactions_delete on public.reactions for delete to authenticated using (user_id = auth.uid());

-- create a group with a 6-character invite code and join it
create or replace function public.create_group(group_name text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare g groups; c text; i int;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  loop
    c := '';
    for i in 1..6 loop c := c || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1); end loop;
    exit when not exists (select 1 from groups where code = c);
  end loop;
  insert into groups (name, code, owner) values (group_name, c, auth.uid()) returning * into g;
  insert into group_members (group_id, user_id) values (g.id, auth.uid());
  return g;
end $$;

-- join a group by its invite code
create or replace function public.join_group(invite text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare g groups;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select * into g from groups where code = upper(trim(invite));
  if g.id is null then raise exception 'no such group'; end if;
  insert into group_members (group_id, user_id) values (g.id, auth.uid()) on conflict do nothing;
  return g;
end $$;

revoke all on function public.create_group(text) from public, anon;
revoke all on function public.join_group(text) from public, anon;
grant execute on function public.create_group(text) to authenticated;
grant execute on function public.join_group(text) to authenticated;
