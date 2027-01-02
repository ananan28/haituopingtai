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
 -- Use only the server-assigned provider at creation, never a profile field or a linked identity.
 if new.raw_app_meta_data->>'provider'='google' and new.invited_at is null
    and coalesce(new.is_anonymous,false)=false and not exists(select 1 from public.ht_users where id=new.id) then
   insert into ht_bonus.intent(uid,identity_key,name) values(new.id,h,'我的工作室');
 elsif new.raw_user_meta_data->>'ht_signup' is not null then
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
create function public.ht_my_logins() returns table(logged_at timestamptz,method text)
 language sql stable security definer set search_path='' as $$
 select s.created_at,
 case when exists(select 1 from auth.mfa_amr_claims a where a.session_id=s.id and a.authentication_method='oauth') then 'oauth'
      when exists(select 1 from auth.mfa_amr_claims a where a.session_id=s.id and a.authentication_method='password') then 'password'
      else 'other' end
 from auth.sessions s
 where s.user_id=(select auth.uid()) and exists(select 1 from public.ht_users u where u.id=s.user_id and u.enabled)
 order by s.created_at desc limit 20
$$;
revoke all on function public.ht_my_logins() from public,anon;
grant execute on function public.ht_my_logins() to authenticated;

