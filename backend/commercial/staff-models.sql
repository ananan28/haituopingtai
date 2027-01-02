alter table public.ht_users add column allowed_model_ids uuid[];
create or replace function public.ht_translation_control(p_actor uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.ht_users;m public.ht_models;v_id uuid;cfg jsonb;begin
select * into u from public.ht_users where id=p_actor and enabled;if not found then raise exception 'Actor denied';end if;
if p_action='client_context' then
select value into cfg from public.ht_settings where id='translation';return jsonb_build_object('ok',true,'role',u.role,'merchantId',u.merchant_id,'charLimit',u.char_limit,'charUsed',u.char_used,'characters',(select characters from public.ht_merchants where id=u.merchant_id),'policy',coalesce(cfg,'{}'::jsonb),'languageFreedom',true,
'ports',coalesce((select jsonb_agg(x) from(select p.* from public.ht_ports p where p.enabled and (u.role='admin' or p.merchant_id=u.merchant_id and(u.role='merchant' or(u.role='staff' and exists(select 1 from public.ht_port_staff s where s.port_id=p.id and s.user_id=u.id)))))x),'[]'::jsonb),
'models',coalesce((select jsonb_agg(x) from(select p.id,p.name,p.provider,p.model,p.enabled,p.priority,false as configured from public.ht_models p where u.role='admin' or p.enabled and (u.role<>'staff' or u.allowed_model_ids is null or p.id=any(u.allowed_model_ids)) and exists(select 1 from public.ht_model_grants g where g.model_id=p.id and g.merchant_id=u.merchant_id) order by p.priority,p.created_at)x),'[]'::jsonb),
'staff',coalesce((select jsonb_agg(x) from(select id,name,role,merchant_id,char_limit,char_used,allowed_model_ids,enabled from public.ht_users where role='staff' and(u.role='admin' or u.role='merchant' and merchant_id=u.merchant_id))x),'[]'::jsonb));
elsif p_action='model_save' then
if u.role<>'admin' then raise exception 'Admin required';end if;
if length(trim(p_payload->>'name')) not between 1 and 100 or length(trim(p_payload->>'model')) not between 1 and 120 then raise exception 'Invalid model';end if;
v_id=nullif(p_payload->>'id','')::uuid;if v_id is not null then select * into m from public.ht_models where id=v_id;if not found then raise exception 'Unknown model';end if;end if;
insert into public.ht_models(id,name,provider,model,enabled,priority) values(coalesce(v_id,gen_random_uuid()),trim(p_payload->>'name'),p_payload->>'provider',trim(p_payload->>'model'),coalesce((p_payload->>'enabled')::boolean,false),coalesce((p_payload->>'priority')::integer,1)) on conflict(id) do update set name=excluded.name,provider=excluded.provider,model=excluded.model,enabled=excluded.enabled,priority=excluded.priority returning id into v_id;
elsif p_action='model_grant' then
if u.role<>'admin' then raise exception 'Admin required';end if;
if(p_payload->>'allowed')::boolean then insert into public.ht_model_grants values((p_payload->>'merchant_id')::uuid,(p_payload->>'model_id')::uuid) on conflict do nothing;else delete from public.ht_model_grants where merchant_id=(p_payload->>'merchant_id')::uuid and model_id=(p_payload->>'model_id')::uuid;end if;
elsif p_action='staff_quota' then
if u.role not in('admin','merchant') then raise exception 'Merchant required';end if;
if(p_payload->>'limit')::bigint<0 then raise exception 'Invalid limit';end if;
if p_payload ? 'allowedModels' and exists(select 1 from jsonb_array_elements_text(p_payload->'allowedModels') x where not exists(select 1 from public.ht_model_grants g join public.ht_users s on s.merchant_id=g.merchant_id where s.id=(p_payload->>'id')::uuid and g.model_id=x.value::uuid)) then raise exception 'Model grant exceeded';end if;
update public.ht_users set allowed_model_ids=case when p_payload ? 'allowedModels' then array(select x.value::uuid from jsonb_array_elements_text(p_payload->'allowedModels') x) else allowed_model_ids end,char_limit=(p_payload->>'limit')::bigint where id=(p_payload->>'id')::uuid and role='staff' and (u.role='admin' or merchant_id=u.merchant_id) returning id into v_id;if not found then raise exception 'Staff denied';end if;
elsif p_action='port_save' then
if u.role not in('admin','merchant') then raise exception 'Merchant required';end if;
insert into public.ht_ports(merchant_id,name,channel) values(case when u.role='merchant' then u.merchant_id else(p_payload->>'merchant_id')::uuid end,left(trim(p_payload->>'name'),100),p_payload->>'channel') returning id into v_id;
elsif p_action='port_assign' then
if u.role not in('admin','merchant') or not exists(select 1 from public.ht_ports p join public.ht_users s on s.merchant_id=p.merchant_id where p.id=(p_payload->>'port_id')::uuid and s.id=(p_payload->>'user_id')::uuid and s.role='staff' and(u.role='admin' or p.merchant_id=u.merchant_id)) then raise exception 'Assignment denied';end if;
insert into public.ht_port_staff values((p_payload->>'port_id')::uuid,(p_payload->>'user_id')::uuid) on conflict do nothing;
else raise exception 'Unknown action';end if;
insert into public.ht_audit(actor_id,action,target_id)values(u.id,p_action,v_id::text);return jsonb_build_object('ok',true,'id',v_id);end$$;
create or replace function public.ht_models_execution(p_actor uuid) returns jsonb language sql security invoker set search_path='' as $$select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'provider',m.provider,'model',m.model) order by m.priority,m.created_at),'[]'::jsonb) from public.ht_models m join public.ht_model_grants g on g.model_id=m.id join public.ht_users u on u.merchant_id=g.merchant_id and u.id=p_actor and u.enabled where m.enabled and (u.role='merchant' or(u.role='staff' and(u.allowed_model_ids is null or m.id=any(u.allowed_model_ids))))$$;