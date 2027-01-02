-- Per-attempt measurements. Existing rows with no outcome stay unknown.
alter table public.ht_model_leases add column succeeded boolean, add column elapsed_ms integer;
create index ht_leases_by_time on public.ht_model_leases(created_at,model_id);
create index ht_jobs_by_finish on public.ht_translation_jobs(completed_at,provider_id) where state='succeeded';
alter table public.ht_models drop constraint ht_models_credential_slot_check;
alter table public.ht_models add constraint ht_models_credential_slot_check check (credential_slot>0);
create unique index ht_unique_model_slot on public.ht_models(provider,model,credential_slot);
create or replace function public.ht_model_release(p_actor uuid,p_lease uuid,p_ms integer,p_ok boolean,p_cooldown boolean default false)
returns void language plpgsql security invoker set search_path='' as $$
declare mid uuid; duration integer:=greatest(1,least(120000,p_ms));
begin
 update public.ht_model_leases set released_at=now(),succeeded=p_ok,elapsed_ms=duration
 where id=p_lease and actor_id=p_actor and released_at is null returning model_id into mid;
 if not found then return; end if;
 update public.ht_models set avg_latency_ms=case when p_ok then case when avg_latency_ms=0 then duration else(avg_latency_ms*7+duration)/8 end else avg_latency_ms end,
 cooldown_until=case when p_cooldown then now()+interval '15 seconds' else cooldown_until end where id=mid;
end$$;

create function public.ht_admin_center(p_actor uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 u public.ht_users; m public.ht_models; target text; detail jsonb; history jsonb; transitions jsonb; prefs jsonb;
 start_day timestamptz:=date_trunc('day',now(),'UTC');
begin
 select * into u from public.ht_users where enabled and id=p_actor;
 if not found or u.role<>'admin' then raise exception 'Administrator required';end if;
 if p_action='admin_metrics' then
  with attempts as (
   select model_id,count(*) filter(where released_at is null and expires_at>now()) as active,
    count(*) filter(where succeeded and created_at>=start_day) as ok,count(*) filter(where succeeded=false and created_at>=start_day) as failed,
    count(*) filter(where created_at>=now()-interval '1 minute') as rpm,
    max(created_at) filter(where succeeded=false) as last_error
   from public.ht_model_leases where created_at>=least(start_day,now()-interval '90 seconds') group by model_id
  ), usage as (
   select provider_id,sum(chars) as chars,sum(estimated_cost_micro_usd) as cost
   from public.ht_translation_jobs where state='succeeded' and completed_at>=start_day group by provider_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',mrow.id,'active',coalesce(a.active,0),'ok',coalesce(a.ok,0),'failed',coalesce(a.failed,0),
    'rpm',coalesce(a.rpm,0),'lastError',a.last_error,'cooldown',mrow.cooldown_until>now(),'chars',coalesce(j.chars,0),'cost',coalesce(j.cost,0),
    'latency',mrow.avg_latency_ms,'enabled',mrow.enabled)),'[]'::jsonb) into detail
  from public.ht_models mrow left join attempts a on a.model_id=mrow.id left join usage j on j.provider_id=mrow.id;
  with steps as (
   select model_id,lag(model_id) over w as previous,lag(succeeded) over w as previous_ok,created_at,succeeded
   from public.ht_model_leases where created_at>=start_day window w as(partition by request_id order by created_at,id)
  )select coalesce(jsonb_agg(x),'[]'::jsonb) into transitions from
   (select previous,model_id,created_at,succeeded from steps where previous_ok=false order by created_at desc limit 12)x;
  with d as(select generate_series(start_day-interval '6 days',start_day,interval '1 day') as day),
  o as(select date_trunc('day',credited_at,'UTC') as day,sum(usd_cents) as revenue from public.ht_orders where status='credited' and credited_at>=start_day-interval '6 days' group by 1),
  j as(select date_trunc('day',completed_at,'UTC') as day,sum(estimated_cost_micro_usd) as cost,sum(chars) as chars from public.ht_translation_jobs where state='succeeded' and completed_at>=start_day-interval '6 days' group by 1)
  select jsonb_agg(jsonb_build_object('date',to_char(d.day at time zone 'UTC','MM/DD'),'revenue',coalesce(o.revenue,0),'cost',coalesce(j.cost,0),'chars',coalesce(j.chars,0)) order by d.day)
  into history from d left join o using(day) left join j using(day);
  select value into prefs from public.ht_settings where id='console_'||u.id;
  return jsonb_build_object('lines',detail,'days',history,'events',transitions,'prefs',coalesce(prefs,'{}'::jsonb),'at',now());
 elsif p_action='pool_grant' then
  select * into m from public.ht_models where id=(p_payload->>'id')::uuid;
  if not found then raise exception 'Invalid pool';end if;
  if (p_payload->>'allowed')::boolean then
   insert into public.ht_model_grants(merchant_id,model_id) select (p_payload->>'merchant_id')::uuid,id from public.ht_models where provider=m.provider and model=m.model on conflict do nothing;
  else
   delete from public.ht_model_grants g using public.ht_models x where g.merchant_id=(p_payload->>'merchant_id')::uuid and x.id=g.model_id and x.provider=m.provider and x.model=m.model;
  end if;
  target=m.id::text||' / '||(p_payload->>'merchant_id')::uuid::text;
 elsif p_action in ('api_toggle','pool_toggle') then
  select * into m from public.ht_models where id=(p_payload->>'id')::uuid;
  if not found then raise exception 'Missing API';end if;
  update public.ht_models set enabled=(p_payload->>'enabled')::boolean where id=m.id or
    (p_action='pool_toggle' and provider=m.provider and model=m.model);
  target=m.id::text||'='||(p_payload->>'enabled');
 elsif p_action='admin_order' then
  if not exists(select 1 from public.ht_merchants where id=(p_payload->>'merchant_id')::uuid and enabled) then raise exception 'Merchant required';end if;
  insert into public.ht_orders(merchant_id,product_id,kind,usd_cents,characters,product_name,valid_days,method,request_key)
  select (p_payload->>'merchant_id')::uuid,id,kind,price_cents,characters,name,days,p_payload->>'method',(p_payload->>'request_key')::uuid
   from public.ht_plans where enabled and id=(p_payload->>'product_id')::uuid returning id::text into target;
  if not found then raise exception 'Invalid order';end if;
 elsif p_action='plan_edit' then
  update public.ht_plans set name=nullif(trim(left(p_payload->>'name',100)),''),price_cents=(p_payload->>'price_cents')::bigint,
   characters=(p_payload->>'characters')::bigint,days=(p_payload->>'days')::integer
   where id=(p_payload->>'id')::uuid returning id::text into target;
  if not found then raise exception 'Missing plan';end if;
 elsif p_action='admin_prefs' then
  prefs=jsonb_build_object('slow',greatest(50,least(60000,(p_payload->>'slow')::integer)),
   'budget',greatest(0,least(1000000,(p_payload->>'budget')::numeric)),'sound',coalesce((p_payload->>'sound')::boolean,false),
   'quota',coalesce((p_payload->>'quota')::boolean,true),'seen',case when jsonb_typeof(p_payload->'seen')='array' and length((p_payload->'seen')::text)<32000 then p_payload->'seen' else '[]'::jsonb end);
  target='console_'||u.id;
  insert into public.ht_settings(id,value,updated_by) values(target,prefs,u.id)
   on conflict(id) do update set value=excluded.value,updated_by=u.id,updated_at=now();
 else raise exception 'Invalid action';end if;
 insert into public.ht_audit(actor_id,action,target_id) values(u.id,p_action,target);
 return jsonb_build_object('ok',true);
end$$;
revoke all on function public.ht_admin_center(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.ht_admin_center(uuid,text,jsonb) to service_role;
