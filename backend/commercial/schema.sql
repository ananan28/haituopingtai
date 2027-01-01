-- Haituo commercial integration environment. No real funds or production accounts.
create table public.ht_users(id uuid primary key references auth.users(id), name text not null, role text not null check(role in ('admin','merchant','agent','support','finance','ops')), merchant_id uuid, agent_id uuid, enabled boolean not null default true, created_at timestamptz not null default now());
create table public.ht_agents(id uuid primary key default gen_random_uuid(),name text not null,parent_id uuid references public.ht_agents(id),commission_bps integer not null default 500 check(commission_bps between 0 and 10000),enabled boolean not null default true);
create table public.ht_merchants(id uuid primary key default gen_random_uuid(),name text not null,agent_id uuid references public.ht_agents(id),balance_cents bigint not null default 0 check(balance_cents>=0),characters bigint not null default 0 check(characters>=0),enabled boolean not null default true,created_at timestamptz not null default now());
alter table public.ht_users add foreign key(merchant_id) references public.ht_merchants(id), add foreign key(agent_id) references public.ht_agents(id);
create table public.ht_plans(id uuid primary key default gen_random_uuid(),name text not null,kind text not null check(kind in ('plan','characters')),price_cents bigint not null check(price_cents>0),characters bigint not null check(characters>=0),days integer not null default 30 check(days between 1 and 3650),enabled boolean not null default true);
create table public.ht_orders(id uuid primary key default gen_random_uuid(),merchant_id uuid not null references public.ht_merchants(id),product_id uuid references public.ht_plans(id),kind text not null check(kind in ('balance','plan','characters')),usd_cents bigint not null check(usd_cents>0),characters bigint not null default 0,product_name text,valid_days integer,method text not null check(method in ('TRC20','ERC20','BTC','ALIPAY')),status text not null default 'pending' check(status in ('pending','credited','cancelled')),mode text not null default 'test' check(mode='test'),request_key uuid not null unique,created_at timestamptz not null default now(),credited_at timestamptz);
create table public.ht_ledger(id uuid primary key default gen_random_uuid(),order_id uuid not null unique references public.ht_orders(id),merchant_id uuid not null references public.ht_merchants(id),usd_cents bigint not null check(usd_cents>0),debit_account text not null default 'test_receipts',credit_account text not null default 'merchant_liability',mode text not null default 'test' check(mode='test'),created_at timestamptz not null default now());
create table public.ht_entitlements(id uuid primary key default gen_random_uuid(),merchant_id uuid not null references public.ht_merchants(id),order_id uuid not null unique references public.ht_orders(id),name text not null,characters bigint not null,expires_at timestamptz not null);
create table public.ht_commissions(id uuid primary key default gen_random_uuid(),order_id uuid not null unique references public.ht_orders(id),agent_id uuid not null references public.ht_agents(id),usd_cents bigint not null check(usd_cents>=0),status text not null default 'test_accrued');
create table public.ht_threads(id uuid primary key default gen_random_uuid(),merchant_id uuid not null references public.ht_merchants(id),subject text not null check(length(subject) between 1 and 200),status text not null default 'open' check(status in ('open','active','closed')),assigned_to uuid references public.ht_users(id),created_at timestamptz not null default now());
create table public.ht_messages(id uuid primary key default gen_random_uuid(),thread_id uuid not null references public.ht_threads(id),sender_id uuid not null references public.ht_users(id),sender_role text not null,body text not null check(length(body) between 1 and 4000),created_at timestamptz not null default now());
create table public.ht_collections(id text primary key check(id in ('TRC20','ERC20','BTC','ALIPAY')),label text not null,address text not null default '',enabled boolean not null default false,updated_at timestamptz not null default now());
create table public.ht_operations(id uuid primary key default gen_random_uuid(),title text not null,status text not null check(status in ('planned','active','done')),note text not null default '',created_at timestamptz not null default now());
create table public.ht_audit(id bigint generated always as identity primary key,actor_id uuid references public.ht_users(id),action text not null,target_id text,created_at timestamptz not null default now());
create table public.ht_bootstrap(id integer primary key check(id=1),token_hash text not null,claimed_at timestamptz);
do $$declare t text;begin foreach t in array array['ht_users','ht_agents','ht_merchants','ht_plans','ht_orders','ht_ledger','ht_entitlements','ht_commissions','ht_threads','ht_messages','ht_collections','ht_operations','ht_audit','ht_bootstrap'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon, authenticated',t);execute format('grant all on public.%I to service_role',t);end loop;end$$;
grant usage,select on sequence public.ht_audit_id_seq to service_role;
create function public.ht_claim_bootstrap(p_hash text) returns boolean language plpgsql security invoker set search_path='' as $$begin update public.ht_bootstrap set claimed_at=now() where id=1 and token_hash=p_hash and claimed_at is null;return found;end$$;
revoke all on function public.ht_claim_bootstrap(text) from public,anon,authenticated;grant execute on function public.ht_claim_bootstrap(text) to service_role;
create function public.ht_dispatch(p_actor uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare u public.ht_users; o public.ht_orders; p public.ht_plans; m public.ht_merchants; a public.ht_agents; t public.ht_threads; v_id uuid; amount bigint; result jsonb;begin
select * into u from public.ht_users where id=p_actor and enabled;if not found then raise exception 'Access denied';end if;
if p_action='snapshot' then
return jsonb_build_object('me',to_jsonb(u),'mode','test','currency','USD','serverTime',now(),
'merchants',coalesce((select jsonb_agg(x) from(select * from public.ht_merchants where u.role in ('admin','finance','support') or (u.role='merchant' and id=u.merchant_id) or (u.role='agent' and agent_id in(with recursive tree as(select id from public.ht_agents where id=u.agent_id union all select g.id from public.ht_agents g join tree on g.parent_id=tree.id)select id from tree)))x),'[]'::jsonb),
'agents',coalesce((select jsonb_agg(x) from(select * from public.ht_agents where u.role='admin' or (u.role='agent' and id in(with recursive tree as(select id from public.ht_agents where id=u.agent_id union all select g.id from public.ht_agents g join tree on g.parent_id=tree.id)select id from tree)))x),'[]'::jsonb),
'plans',coalesce((select jsonb_agg(x) from(select * from public.ht_plans where enabled or u.role='admin')x),'[]'::jsonb),
'orders',coalesce((select jsonb_agg(x) from(select * from public.ht_orders where u.role in('admin','finance') or(u.role='merchant' and merchant_id=u.merchant_id) or(u.role='agent' and merchant_id in(select id from public.ht_merchants where agent_id in(with recursive tree as(select id from public.ht_agents where id=u.agent_id union all select g.id from public.ht_agents g join tree on g.parent_id=tree.id)select id from tree))) order by created_at desc limit 200)x),'[]'::jsonb),
'ledger',coalesce((select jsonb_agg(x) from(select * from public.ht_ledger where u.role in('admin','finance') or(u.role='merchant' and merchant_id=u.merchant_id) order by created_at desc limit 200)x),'[]'::jsonb),
'entitlements',coalesce((select jsonb_agg(x) from(select * from public.ht_entitlements where u.role in('admin','finance') or(u.role='merchant' and merchant_id=u.merchant_id))x),'[]'::jsonb),
'commissions',coalesce((select jsonb_agg(x) from(select * from public.ht_commissions where u.role in('admin','finance') or(u.role='agent' and agent_id=u.agent_id))x),'[]'::jsonb),
'users',coalesce((select jsonb_agg(x) from(select id,name,role,merchant_id,agent_id,enabled,created_at from public.ht_users where u.role='admin' or id=u.id)x),'[]'::jsonb),
'threads',coalesce((select jsonb_agg(x) from(select * from public.ht_threads where u.role in('admin','support') or(u.role='merchant' and merchant_id=u.merchant_id) order by created_at desc limit 200)x),'[]'::jsonb),
'messages',coalesce((select jsonb_agg(x) from(select z.* from public.ht_messages z join public.ht_threads h on h.id=z.thread_id where u.role in('admin','support') or(u.role='merchant' and h.merchant_id=u.merchant_id) order by z.created_at limit 1000)x),'[]'::jsonb),
'collections',coalesce((select jsonb_agg(x) from(select * from public.ht_collections where u.role in('admin','finance'))x),'[]'::jsonb),
'operations',coalesce((select jsonb_agg(x) from(select * from public.ht_operations where u.role in('admin','ops') order by created_at desc limit 100)x),'[]'::jsonb),
'audit',coalesce((select jsonb_agg(x) from(select * from public.ht_audit where u.role in('admin','ops') order by id desc limit 100)x),'[]'::jsonb));end if;
if p_action='merchant_save' then
if u.role not in('admin','agent') then raise exception 'Forbidden';end if;
if length(trim(p_payload->>'name')) not between 1 and 100 then raise exception 'Invalid name';end if;
insert into public.ht_merchants(name,agent_id) values(trim(p_payload->>'name'),case when u.role='agent' then u.agent_id else nullif(p_payload->>'agent_id','')::uuid end) returning id into v_id;
elsif p_action='agent_save' then
if u.role not in('admin','agent') then raise exception 'Forbidden';end if;
insert into public.ht_agents(name,parent_id,commission_bps) values(trim(p_payload->>'name'),case when u.role='agent' then u.agent_id else nullif(p_payload->>'parent_id','')::uuid end,(p_payload->>'commission_bps')::integer) returning id into v_id;
elsif p_action='plan_save' then
if u.role<>'admin' then raise exception 'Forbidden';end if;
insert into public.ht_plans(name,kind,price_cents,characters,days) values(trim(p_payload->>'name'),p_payload->>'kind',(p_payload->>'price_cents')::bigint,(p_payload->>'characters')::bigint,(p_payload->>'days')::integer) returning id into v_id;
elsif p_action='order_create' then
if u.role<>'merchant' then raise exception 'Merchant required';end if;
select * into m from public.ht_merchants where id=u.merchant_id and enabled;if not found then raise exception 'Merchant disabled';end if;
select * into o from public.ht_orders where request_key=(p_payload->>'request_key')::uuid;
if found then if o.merchant_id<>u.merchant_id then raise exception 'Idempotency conflict';end if;return to_jsonb(o);end if;
if p_payload->>'kind'='balance' then amount=(p_payload->>'usd_cents')::bigint;if amount<100 or amount>10000000 then raise exception 'Amount out of range';end if;
else select * into p from public.ht_plans where id=(p_payload->>'product_id')::uuid and enabled;if not found then raise exception 'Unknown product';end if;amount=p.price_cents;end if;
insert into public.ht_orders(merchant_id,product_id,kind,usd_cents,characters,product_name,valid_days,method,request_key) values(u.merchant_id,p.id,coalesce(p.kind,'balance'),amount,coalesce(p.characters,0),p.name,p.days,p_payload->>'method',(p_payload->>'request_key')::uuid) returning * into o;v_id=o.id;result=to_jsonb(o);
elsif p_action='order_credit_test' then
if u.role not in('admin','finance') then raise exception 'Finance required';end if;
select * into o from public.ht_orders where id=(p_payload->>'id')::uuid for update;if not found then raise exception 'Unknown order';end if;
if o.status='credited' then return jsonb_build_object('id',o.id,'alreadyApplied',true);end if;
if o.status<>'pending' or o.mode<>'test' then raise exception 'Order not payable';end if;
select * into m from public.ht_merchants where id=o.merchant_id and enabled for update;if not found then raise exception 'Merchant disabled';end if;
insert into public.ht_ledger(order_id,merchant_id,usd_cents,credit_account) values(o.id,o.merchant_id,o.usd_cents,case when o.kind='balance' then 'merchant_liability' else 'test_product_revenue' end);
if o.kind='balance' then update public.ht_merchants set balance_cents=balance_cents+o.usd_cents where id=o.merchant_id;
else update public.ht_merchants set characters=characters+o.characters where id=o.merchant_id;insert into public.ht_entitlements(merchant_id,order_id,name,characters,expires_at) values(o.merchant_id,o.id,o.product_name,o.characters,now()+make_interval(days=>o.valid_days));end if;
if m.agent_id is not null and o.kind<>'balance' then select * into a from public.ht_agents where id=m.agent_id;insert into public.ht_commissions(order_id,agent_id,usd_cents) values(o.id,m.agent_id,(o.usd_cents*a.commission_bps)/10000);end if;
update public.ht_orders set status='credited',credited_at=now() where id=o.id;v_id=o.id;
elsif p_action='thread_create' then
if u.role<>'merchant' then raise exception 'Merchant required';end if;
insert into public.ht_threads(merchant_id,subject) values(u.merchant_id,trim(p_payload->>'subject')) returning id into v_id;
insert into public.ht_messages(thread_id,sender_id,sender_role,body) values(v_id,u.id,u.role,trim(p_payload->>'body'));
elsif p_action='message_send' then
select * into t from public.ht_threads where id=(p_payload->>'thread_id')::uuid for update;
if not found or t.status='closed' or not(u.role in('admin','support') or(u.role='merchant' and t.merchant_id=u.merchant_id)) then raise exception 'Forbidden';end if;
insert into public.ht_messages(thread_id,sender_id,sender_role,body) values(t.id,u.id,u.role,trim(p_payload->>'body')) returning id into v_id;
elsif p_action='thread_update' then
if u.role not in('admin','support') then raise exception 'Forbidden';end if;
update public.ht_threads set status=p_payload->>'status',assigned_to=case when p_payload->>'status'='active' then u.id else assigned_to end where id=(p_payload->>'id')::uuid returning id into v_id;
elsif p_action='collection_save' then
if u.role not in('admin','finance') then raise exception 'Forbidden';end if;
-- These are configuration drafts. Live receipt acceptance is never enabled by this console.
update public.ht_collections set address=left(trim(p_payload->>'address'),300),enabled=false,updated_at=now() where id=p_payload->>'id';
elsif p_action='operation_save' then
if u.role not in('admin','ops') then raise exception 'Forbidden';end if;
insert into public.ht_operations(title,status,note) values(left(trim(p_payload->>'title'),200),p_payload->>'status',left(coalesce(p_payload->>'note',''),2000)) returning id into v_id;
elsif p_action='user_profile_create' then
if u.role<>'admin' then raise exception 'Forbidden';end if;
insert into public.ht_users(id,name,role,merchant_id,agent_id) values((p_payload->>'id')::uuid,p_payload->>'name',p_payload->>'role',nullif(p_payload->>'merchant_id','')::uuid,nullif(p_payload->>'agent_id','')::uuid) returning id into v_id;
elsif p_action='user_toggle' then
if u.role<>'admin' or (p_payload->>'id')::uuid=u.id then raise exception 'Forbidden';end if;
update public.ht_users set enabled=(p_payload->>'enabled')::boolean where id=(p_payload->>'id')::uuid returning id into v_id;
else raise exception 'Unknown action';end if;
insert into public.ht_audit(actor_id,action,target_id) values(u.id,p_action,v_id::text);return coalesce(result,jsonb_build_object('ok',true,'id',v_id));end$$;
revoke all on function public.ht_dispatch(uuid,text,jsonb) from public,anon,authenticated;grant execute on function public.ht_dispatch(uuid,text,jsonb) to service_role;
insert into public.ht_agents(name,commission_bps) values('测试代理 · 总部',800);
insert into public.ht_merchants(name,agent_id) select '测试商户 · 海风',id from public.ht_agents limit 1;
insert into public.ht_merchants(name) values('隔离测试商户 · 远山');
insert into public.ht_plans(name,kind,price_cents,characters,days) values('起航套餐','plan',2900,500000,30),('协作套餐','plan',9900,2000000,30),('100 万字符加油包','characters',1500,1000000,90);
insert into public.ht_collections(id,label) values('TRC20','USDT · TRON'),('ERC20','USDT · Ethereum'),('BTC','Bitcoin'),('ALIPAY','支付宝');
insert into public.ht_operations(title,status,note) values('链上收款配置','planned','尚未配置收款地址与节点凭据，真实监听未启动。'),('客户端额度接口联调','planned','待与桌面客户端接通，不代表已经消耗真实字符。');
