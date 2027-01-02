drop function if exists public.ht_my_logins();
CREATE OR REPLACE FUNCTION ht_bonus.signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i ht_bonus.intent;p ht_bonus.policy;mid uuid;h bytea;fresh boolean;begin
if new.email is null then return new;end if;
h:=ht_bonus.ident(new.email);
if tg_op='INSERT' then
 if new.raw_user_meta_data->>'ht_signup' is not null then
 update ht_bonus.intent set uid=new.id where code::text=new.raw_user_meta_data->>'ht_signup' and identity_key=h and uid is null and at>=clock_timestamp()-interval '30 minutes';
 end if;
elsif old.email_confirmed_at is not null and old.email is not distinct from new.email then return new;
end if;
if new.email_confirmed_at is null then return new;end if;
insert into ht_bonus.seen values(h) on conflict do nothing;fresh:=found;
delete from ht_bonus.intent where uid=new.id and identity_key=h returning * into i;
if not found or exists(select from public.ht_users where id=new.id) then return new;end if;
perform pg_advisory_xact_lock(437130);
select * into p from ht_bonus.policy order by ver desc limit 1;
insert into public.ht_merchants(name)values(i.name)returning id into mid;
insert into public.ht_users(id,name,role,merchant_id)values(new.id,i.name,'merchant',mid);
insert into ht_bonus.grants(customer,merchant,ver,status,reason) values(new.id,mid,p.ver,case when fresh and p.enabled then 'pending' else 'rejected' end,case when not fresh then 'identity_seen' when not p.enabled then 'disabled' end);
perform ht_bonus.issue(new.id);
return new;end$function$
;
