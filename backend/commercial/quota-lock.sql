create or replace function public.ht_translation_reserve(p_actor uuid,p_request uuid,p_port uuid,p_fingerprint text,p_chars integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.ht_users;j public.ht_translation_jobs;mer public.ht_merchants;held bigint;lease uuid:=gen_random_uuid();expired public.ht_translation_jobs;begin
select * into u from public.ht_users where id=p_actor and enabled;if not found or u.role not in('merchant','staff') then raise exception 'Translation role denied';end if;
-- Merchant row serializes all its quota reservations and recoveries.
select * into mer from public.ht_merchants where id=u.merchant_id and enabled for update;if not found then raise exception 'Merchant disabled';end if;
select * into u from public.ht_users where id=p_actor and enabled;if not found then raise exception 'Actor disabled';end if;
if not exists(select 1 from public.ht_ports p where p.id=p_port and p.enabled and p.merchant_id=u.merchant_id and(u.role='merchant' or exists(select 1 from public.ht_port_staff s where s.port_id=p.id and s.user_id=u.id))) then raise exception 'Port denied';end if;
for expired in select * from public.ht_translation_jobs where merchant_id=mer.id and state='pending' and expires_at<now() for update loop update public.ht_merchants set characters=characters+expired.chars where id=mer.id;update public.ht_translation_jobs set state='failed',lease=null where id=expired.id;end loop;
select * into j from public.ht_translation_jobs where id=p_request for update;
if found then
if j.actor_id<>u.id or j.fingerprint<>p_fingerprint or j.port_id<>p_port or j.chars<>p_chars then raise exception 'Idempotency mismatch';end if;
if j.state='pending' then raise exception 'Request in progress';end if;
if j.attempts>=5 then raise exception 'Replay limit';end if;
if j.state='succeeded' then update public.ht_translation_jobs set attempts=attempts+1 where id=j.id;return jsonb_build_object('state','replay','lease',null);end if;
end if;
if p_chars not between 1 and 20000 or p_fingerprint!~'^[a-f0-9]{64}$' then raise exception 'Invalid request';end if;
if(select count(*) from public.ht_translation_jobs where actor_id=u.id and created_at>now()-interval '1 minute')>=60 then raise exception 'Rate limit';end if;
select coalesce(sum(chars),0) into held from public.ht_translation_jobs where actor_id=u.id and state='pending';
if u.role='staff' and u.char_used+held+p_chars>u.char_limit then raise exception 'Staff quota exceeded';end if;
update public.ht_merchants set characters=characters-p_chars where id=mer.id and characters>=p_chars;if not found then raise exception 'Merchant quota exceeded';end if;
insert into public.ht_translation_jobs(id,actor_id,merchant_id,port_id,fingerprint,chars,state,lease,expires_at) values(p_request,u.id,mer.id,p_port,p_fingerprint,p_chars,'pending',lease,now()+interval '120 seconds') on conflict(id) do update set state='pending',lease=excluded.lease,expires_at=excluded.expires_at,attempts=public.ht_translation_jobs.attempts+1;
return jsonb_build_object('state','execute','lease',lease);end$$;
