begin;
do $test$
declare uid uuid:=gen_random_uuid(); provisional uuid:=gen_random_uuid(); mail text:=uid::text||'@example.invalid'; existing uuid;begin
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data)values(uid,mail,'{"provider":"google"}','{}');
if exists(select from public.ht_users where id=uid) then raise exception 'unconfirmed'; end if;
update auth.users set email_confirmed_at=now() where id=uid;
update auth.users set email_confirmed_at=now() where id=uid;
if (select count(*) from public.ht_users where id=uid and role='merchant')<>1 or (select count(*) from ht_bonus.grants where customer=uid)<>1 then raise exception 'missing';end if;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)values(provisional,provisional::text||'@example.invalid',now(),'{"provider":"email"}','{"provider":"google"}');
if exists(select from public.ht_users where id=provisional) then raise exception 'profile role';end if;
select id into existing from auth.users where email='merchant@haituo-test.example';
perform set_config('request.jwt.claim.sub',existing::text,true);
if (select count(*) from public.ht_my_logins()) <> least(20,(select count(*) from auth.sessions where user_id=existing)) then raise exception 'session isolation';end if;
end $test$;
select 'pass' as signup_and_session_isolation;
rollback;
