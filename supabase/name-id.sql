-- 이름 아이디 정리. SQL Editor에 통째로 붙여 넣고 Run 한 번. 여러 번 실행해도 괜찮아요.
--  1) 예전(이메일) 계정 → 성을 딴 이름 아이디(kim1)로 바꿔요. 비밀번호는 0000이 돼요. 쓰던 기록은 그대로예요.
--     (최고 관리자 계정은 건드리지 않아요)
--  2) '0000'처럼 숫자로 가입한 분이 내 정보에서 실제 이름으로 바꿀 수 있어요. 아이디도 성을 따서 새로 받아요.
-- 맨 아래 결과 표에 새로 아이디를 받은 분이 나와요.

-- 1) 이름 바꾸기 (한글이 하나도 없는 이름만). 성이 바뀌면 새 아이디 → 새 아이디
create or replace function public.rename_me(p_name text, p_prefix text) returns text
language plpgsql security definer set search_path = public as $$
declare n text := replace(trim(p_name), ' ', ''); cur text; nl text;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  if n !~ '^[가-힣]{2,20}$' then raise exception 'bad name'; end if;
  if p_prefix !~ '^[a-z]{1,16}$' then raise exception 'bad prefix'; end if;
  if not exists (select 1 from auth.users where id = auth.uid() and email like '%@hakjang.kr') then raise exception 'not name account'; end if;
  select login, nickname into cur, nl from profiles where id = auth.uid();
  if nl ~ '[가-힣]' then raise exception 'has name'; end if;
  nl := cur;
  if cur is null or regexp_replace(cur, '\d+$', '') <> p_prefix then
    nl := claim_login(p_prefix);
    update auth.users set email = nl || '@hakjang.kr', updated_at = now() where id = auth.uid();
    update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(nl || '@hakjang.kr')), updated_at = now()
     where user_id = auth.uid() and provider = 'email';
  end if;
  update profiles set nickname = n, login = nl where id = auth.uid();
  return nl;
end $$;
revoke all on function public.rename_me(text, text) from public, anon;
grant execute on function public.rename_me(text, text) to authenticated;

-- 2) 예전(이메일) 계정에 이름 아이디 만들기
create temp table if not exists _sn (k text primary key, e text);
insert into _sn values
  ('남궁','namgung'), ('제갈','jegal'), ('황보','hwangbo'), ('선우','sunwoo'), ('독고','dokgo'), ('사공','sagong'), ('서문','seomun'), ('동방','dongbang'),
  ('어금','eogeum'), ('망절','mangjeol'), ('김','kim'), ('이','lee'), ('리','lee'), ('박','park'), ('최','choi'), ('정','jung'), ('강','kang'), ('조','cho'),
  ('윤','yoon'), ('장','jang'), ('임','lim'), ('림','lim'), ('한','han'), ('오','oh'), ('서','seo'), ('신','shin'), ('권','kwon'), ('황','hwang'), ('안','ahn'),
  ('송','song'), ('류','ryu'), ('유','yoo'), ('전','jeon'), ('홍','hong'), ('고','ko'), ('문','moon'), ('양','yang'), ('손','son'), ('배','bae'), ('백','baek'),
  ('허','heo'), ('남','nam'), ('심','shim'), ('노','noh'), ('로','noh'), ('하','ha'), ('곽','kwak'), ('성','sung'), ('차','cha'), ('주','joo'), ('우','woo'),
  ('구','koo'), ('민','min'), ('진','jin'), ('지','ji'), ('엄','eom'), ('채','chae'), ('원','won'), ('천','cheon'), ('방','bang'), ('공','kong'), ('현','hyun'),
  ('함','ham'), ('변','byun'), ('염','yeom'), ('여','yeo'), ('추','choo'), ('도','do'), ('소','so'), ('석','seok'), ('선','sun'), ('설','seol'), ('마','ma'),
  ('길','gil'), ('연','yeon'), ('위','wi'), ('표','pyo'), ('명','myung'), ('기','ki'), ('반','ban'), ('나','na'), ('라','na'), ('왕','wang'), ('금','keum'),
  ('옥','ok'), ('육','yook'), ('인','in'), ('맹','maeng'), ('제','je'), ('모','mo'), ('탁','tak'), ('국','kook'), ('어','eo'), ('은','eun'), ('편','pyun'),
  ('용','yong'), ('예','ye'), ('경','kyung'), ('봉','bong'), ('사','sa'), ('부','boo'), ('가','ka'), ('복','bok'), ('태','tae'), ('목','mok'), ('형','hyung'),
  ('피','pi'), ('두','doo'), ('감','kam'), ('빈','bin'), ('동','dong'), ('온','on'), ('호','ho'), ('범','bum'), ('승','seung'), ('상','sang'), ('시','si'),
  ('갈','kal'), ('간','kan'), ('견','kyun'), ('계','kye'), ('단','dan'), ('당','dang'), ('대','dae'), ('독','dok'), ('돈','don'), ('묵','muk'), ('미','mi'),
  ('판','pan'), ('팽','paeng'), ('풍','pung'), ('학','hak'), ('해','hae'), ('화','hwa'), ('후','hoo'), ('흥','heung'), ('아','ah'), ('야','ya'), ('저','jeo'),
  ('좌','jwa'), ('증','jeung'), ('즙','jeup')
on conflict do nothing;
create temp table if not exists _done (이름 text, 새_아이디 text, 비밀번호 text);
truncate _done;
do $$
declare r record; nm text; pf text; nl text;
begin
  for r in select u.id, p.nickname from auth.users u
             join profiles p on p.id = u.id
             join group_members m on m.user_id = u.id and m.group_id = church_id()
            where u.email not like '%@hakjang.kr' and p.role <> 'super'
  loop
    nm := replace(trim(r.nickname), ' ', '');
    if nm !~ '^[가-힣]{2,20}$' then raise notice '건너뜀(한글 이름 아님): %', r.nickname; continue; end if;
    pf := coalesce(case when length(nm) >= 3 then (select e from _sn where k = left(nm, 2)) end, (select e from _sn where k = left(nm, 1)));
    if pf is null then raise notice '건너뜀(성 표기 없음): %', nm; continue; end if;
    nl := claim_login(pf);
    update auth.users set email = nl || '@hakjang.kr', encrypted_password = extensions.crypt('0000-hakjang', extensions.gen_salt('bf')), updated_at = now()
     where id = r.id;
    update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(nl || '@hakjang.kr')), updated_at = now()
     where user_id = r.id and provider = 'email';
    update profiles set nickname = nm, login = nl where id = r.id;
    insert into _done values (nm, nl, '0000');
  end loop;
end $$;
select * from _done;
