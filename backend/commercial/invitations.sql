create table public.ht_invites(id uuid primary key default gen_random_uuid(),agent_id uuid not null references public.ht_agents(id),created_by uuid not null references public.ht_users(id),expires_at timestamptz not null default now()+interval '7 days',max_uses integer not null default 100 check(max_uses between 1 and 1000),uses integer not null default 0,enabled boolean not null default true,created_at timestamptz not null default now());
create table public.ht_commission_requests(id uuid primary key default gen_random_uuid(),agent_id uuid not null references public.ht_agents(id),usd_cents bigint not null check(usd_cents>0),status text not null default 'requested' check(status in('requested','approved','test_settled','rejected')),reference text not null default '',created_at timestamptz not null default now());
alter table public.ht_commissions add column request_id uuid references public.ht_commission_requests(id);
alter table public.ht_invites enable row level security;alter table public.ht_commission_requests enable row level security;revoke all on public.ht_invites,public.ht_commission_requests from anon,authenticated;grant all on public.ht_invites,public.ht_commission_requests to service_role;
create function public.ht_invitation_action(p_actor uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$declare u public.ht_users;i public.ht_invites;mid uuid;result jsonb;request public.ht_commission_requests;amount bigint;aid uuid;begin
if p_action='join_invite' then
if exists(select 1 from public.ht_users where id=p_actor) then raise exception 'Account already assigned';end if;
if not exists(select 1 from auth.users where id=p_actor and email_confirmed_at is not null) then raise exception 'Email verification required';end if;
select * into i from public.ht_invites where id=(p_payload->>'token')::uuid and enabled and expires_at>now() and uses<max_uses for update;if not found then raise exception 'Invitation expired or unavailable';end if;
if not exists(select 1 from public.ht_agents where id=i.agent_id and enabled) then raise exception 'Agent disabled';end if;
if length(trim(p_payload->>'name')) not between 1 and 100 then raise exception 'Invalid merchant name';end if;
insert into public.ht_merchants(name,agent_id)values(trim(p_payload->>'name'),i.agent_id) returning id into mid;
insert into public.ht_users(id,name,role,merchant_id)values(p_actor,trim(p_payload->>'name'),'merchant',mid);update public.ht_invites set uses=uses+1 where id=i.id;
insert into public.ht_audit(actor_id,action,target_id)values(p_actor,'invitation_join',i.id::text);return jsonb_build_object('ok',true,'merchantId',mid,'agentId',i.agent_id);end if;
select * into u from public.ht_users where id=p_actor and enabled;if not found then raise exception 'Actor denied';end if;
if p_action='invitation_snapshot' then return jsonb_build_object('invites',coalesce((select jsonb_agg(x) from(select * from public.ht_invites where u.role='admin' or(u.role='agent' and agent_id=u.agent_id) order by created_at desc)x),'[]'::jsonb),'requests',coalesce((select jsonb_agg(x) from(select * from public.ht_commission_requests where u.role in('admin','finance')or(u.role='agent' and agent_id=u.agent_id) order by created_at desc)x),'[]'::jsonb));
elsif p_action='invite_create' then
if u.role not in('admin','agent')then raise exception 'Agent required';end if;
aid=case when u.role='agent' then u.agent_id else(p_payload->>'agent_id')::uuid end;
insert into public.ht_invites(agent_id,created_by,max_uses)values(aid,u.id,coalesce((p_payload->>'max_uses')::integer,100)) returning * into i;result=to_jsonb(i);
elsif p_action='invite_toggle' then
update public.ht_invites set enabled=(p_payload->>'enabled')::boolean where id=(p_payload->>'id')::uuid and(u.role='admin'or(u.role='agent'and agent_id=u.agent_id));if not found then raise exception 'Invite denied';end if;
elsif p_action='commission_request' then
if u.role<>'agent' then raise exception 'Agent required';end if;
perform 1 from public.ht_agents where id=u.agent_id for update;
select coalesce(sum(usd_cents),0)into amount from public.ht_commissions where agent_id=u.agent_id and status='test_accrued' and request_id is null;
if amount<=0 then raise exception 'No eligible commission';end if;
insert into public.ht_commission_requests(agent_id,usd_cents)values(u.agent_id,amount) returning * into request;
update public.ht_commissions set request_id=request.id,status='test_requested' where agent_id=u.agent_id and status='test_accrued' and request_id is null;result=to_jsonb(request);
elsif p_action='commission_review' then
if u.role not in('admin','finance')then raise exception 'Finance required';end if;
select * into request from public.ht_commission_requests where id=(p_payload->>'id')::uuid for update;if not found then raise exception 'Request not found';end if;
if p_payload->>'status'='approved' and request.status='requested' then update public.ht_commission_requests set status='approved' where id=request.id;
elsif p_payload->>'status'='test_settled' and request.status='approved' and length(trim(p_payload->>'reference')) between 1 and 200 then update public.ht_commission_requests set status='test_settled',reference=trim(p_payload->>'reference') where id=request.id;update public.ht_commissions set status='test_settled' where request_id=request.id;
else raise exception 'Invalid review transition';end if;
else raise exception 'Unknown action';end if;
insert into public.ht_audit(actor_id,action,target_id)values(u.id,p_action,coalesce(i.id,request.id)::text);return coalesce(result,jsonb_build_object('ok',true));end$$;
revoke all on function public.ht_invitation_action(uuid,text,jsonb)from public,anon,authenticated;grant execute on function public.ht_invitation_action(uuid,text,jsonb)to service_role;
