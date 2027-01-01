alter table public.ht_users drop constraint ht_users_role_check;
alter table public.ht_users add constraint ht_users_role_check check(role in('admin','merchant','staff','agent','support','finance','ops'));
alter table public.ht_users add column char_limit bigint not null default 100000 check(char_limit>=0),add column char_used bigint not null default 0 check(char_used>=0);
alter table public.ht_users add constraint ht_staff_scope check(role<>'staff' or merchant_id is not null);
create table public.ht_models(id uuid primary key default gen_random_uuid(),name text not null,provider text not null check(provider in('openai','deepseek','qwen')),model text not null,enabled boolean not null default false,priority integer not null default 1 check(priority between 1 and 20),created_at timestamptz not null default now());
create table public.ht_model_grants(merchant_id uuid not null references public.ht_merchants(id),model_id uuid not null references public.ht_models(id),primary key(merchant_id,model_id));
create table public.ht_ports(id uuid primary key default gen_random_uuid(),merchant_id uuid not null references public.ht_merchants(id),name text not null,channel text not null check(channel in('whatsapp','telegram-k','telegram-a','signal')),enabled boolean not null default true);
create table public.ht_port_staff(port_id uuid not null references public.ht_ports(id),user_id uuid not null references public.ht_users(id),primary key(port_id,user_id));
create table public.ht_translation_jobs(id uuid primary key,actor_id uuid not null references public.ht_users(id),merchant_id uuid not null references public.ht_merchants(id),port_id uuid not null references public.ht_ports(id),fingerprint text not null,chars integer not null check(chars between 1 and 20000),state text not null check(state in('pending','succeeded','failed')),lease uuid,expires_at timestamptz,attempts integer not null default 1,created_at timestamptz not null default now(),completed_at timestamptz,provider_id uuid references public.ht_models(id));
create index ht_jobs_actor_created on public.ht_translation_jobs(actor_id,created_at);
do $$declare t text;begin foreach t in array array['ht_models','ht_model_grants','ht_ports','ht_port_staff','ht_translation_jobs']loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);execute format('grant all on public.%I to service_role',t);end loop;end$$;
create function public.ht_translation_control(p_actor uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.ht_users;m public.ht_models;v_id uuid;cfg jsonb;begin
select * into u from public.ht_users where id=p_actor and enabled;if not found then raise exception 'Actor denied';end if;
if p_action='client_context' then
select value into cfg from public.ht_settings where id='translation';return jsonb_build_object('ok',true,'role',u.role,'merchantId',u.merchant_id,'charLimit',u.char_limit,'charUsed',u.char_used,'characters',(select characters from public.ht_merchants where id=u.merchant_id),'policy',coalesce(cfg,'{}'::jsonb),'languageFreedom',true,
'ports',coalesce((select jsonb_agg(x) from(select p.* from public.ht_ports p where p.enabled and (u.role='admin' or p.merchant_id=u.merchant_id and(u.role='merchant' or(u.role='staff' and exists(select 1 from public.ht_port_staff s where s.port_id=p.id and s.user_id=u.id)))))x),'[]'::jsonb),
'models',coalesce((select jsonb_agg(x) from(select p.id,p.name,p.provider,p.model,p.enabled,p.priority,false as configured from public.ht_models p where u.role='admin' or p.enabled and exists(select 1 from public.ht_model_grants g where g.model_id=p.id and g.merchant_id=u.merchant_id) order by p.priority,p.created_at)x),'[]'::jsonb),
'staff',coalesce((select jsonb_agg(x) from(select id,name,role,merchant_id,char_limit,char_used,enabled from public.ht_users where role='staff' and(u.role='admin' or u.role='merchant' and merchant_id=u.merchant_id))x),'[]'::jsonb));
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
update public.ht_users set char_limit=(p_payload->>'limit')::bigint where id=(p_payload->>'id')::uuid and role='staff' and (u.role='admin' or merchant_id=u.merchant_id) returning id into v_id;if not found then raise exception 'Staff denied';end if;
elsif p_action='port_save' then
if u.role not in('admin','merchant') then raise exception 'Merchant required';end if;
insert into public.ht_ports(merchant_id,name,channel) values(case when u.role='merchant' then u.merchant_id else(p_payload->>'merchant_id')::uuid end,left(trim(p_payload->>'name'),100),p_payload->>'channel') returning id into v_id;
elsif p_action='port_assign' then
if u.role not in('admin','merchant') or not exists(select 1 from public.ht_ports p join public.ht_users s on s.merchant_id=p.merchant_id where p.id=(p_payload->>'port_id')::uuid and s.id=(p_payload->>'user_id')::uuid and s.role='staff' and(u.role='admin' or p.merchant_id=u.merchant_id)) then raise exception 'Assignment denied';end if;
insert into public.ht_port_staff values((p_payload->>'port_id')::uuid,(p_payload->>'user_id')::uuid) on conflict do nothing;
else raise exception 'Unknown action';end if;
insert into public.ht_audit(actor_id,action,target_id)values(u.id,p_action,v_id::text);return jsonb_build_object('ok',true,'id',v_id);end$$;
create function public.ht_translation_reserve(p_actor uuid,p_request uuid,p_port uuid,p_fingerprint text,p_chars integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.ht_users;j public.ht_translation_jobs;mer public.ht_merchants;held bigint;lease uuid:=gen_random_uuid();expired public.ht_translation_jobs;begin
select * into u from public.ht_users where id=p_actor and enabled;if not found or u.role not in('merchant','staff') then raise exception 'Translation role denied';end if;
-- Merchant row serializes all its quota reservations and recoveries.
select * into mer from public.ht_merchants where id=u.merchant_id and enabled for update;if not found then raise exception 'Merchant disabled';end if;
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
create function public.ht_translation_finish(p_actor uuid,p_request uuid,p_lease uuid,p_success boolean,p_provider uuid default null) returns jsonb language plpgsql security invoker set search_path='' as $$declare j public.ht_translation_jobs;u public.ht_users;begin
select * into u from public.ht_users where id=p_actor;
perform 1 from public.ht_merchants where id=u.merchant_id for update;
select * into j from public.ht_translation_jobs where id=p_request and actor_id=p_actor for update;if not found then raise exception 'Request missing';end if;
if j.state='succeeded' then return jsonb_build_object('state','succeeded');end if;
if j.state<>'pending' or j.lease is distinct from p_lease then raise exception 'Lease mismatch';end if;
if not p_success or j.expires_at<now() or not u.enabled or not exists(select 1 from public.ht_merchants where id=j.merchant_id and enabled) then update public.ht_merchants set characters=characters+j.chars where id=j.merchant_id;update public.ht_translation_jobs set state='failed',lease=null,completed_at=now() where id=j.id;return jsonb_build_object('state','failed');end if;
update public.ht_translation_jobs set state='succeeded',completed_at=now(),provider_id=p_provider,lease=null where id=j.id;update public.ht_users set char_used=char_used+j.chars where id=p_actor;return jsonb_build_object('state','succeeded');end$$;
create function public.ht_models_execution(p_actor uuid) returns jsonb language sql security invoker set search_path='' as $$select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'provider',m.provider,'model',m.model) order by m.priority,m.created_at),'[]'::jsonb) from public.ht_models m join public.ht_model_grants g on g.model_id=m.id join public.ht_users u on u.merchant_id=g.merchant_id and u.id=p_actor and u.enabled where m.enabled$$;
do $$declare sig text;begin foreach sig in array array['ht_translation_control(uuid,text,jsonb)','ht_translation_reserve(uuid,uuid,uuid,text,integer)','ht_translation_finish(uuid,uuid,uuid,boolean,uuid)','ht_models_execution(uuid)']loop execute 'revoke all on function public.'||sig||' from public,anon,authenticated';execute 'grant execute on function public.'||sig||' to service_role';end loop;end$$;
insert into public.ht_ports(merchant_id,name,channel) select id,'WhatsApp · 测试端口','whatsapp' from public.ht_merchants where name='测试商户 · 海风';
insert into public.ht_ports(merchant_id,name,channel) select id,'Telegram · 测试端口','telegram-k' from public.ht_merchants where name='测试商户 · 海风';
insert into public.ht_ports(merchant_id,name,channel) select id,'Signal · 测试端口','signal' from public.ht_merchants where name='测试商户 · 海风';
-- Test-only trial characters, not a paid product grant.
update public.ht_merchants set characters=characters+10000 where name in('测试商户 · 海风','隔离测试商户 · 远山');
