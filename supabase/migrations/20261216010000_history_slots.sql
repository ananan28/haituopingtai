-- Server-owned capacity across edge workers. Only opaque digests and leases.
begin;
create table public.history_slots (
  lease uuid primary key default gen_random_uuid(),
  endpoint_hash text not null,
  expires_at timestamptz not null,
  cooling boolean not null default false
);
alter table public.history_slots enable row level security;
revoke all on public.history_slots from public, anon, authenticated;
create function public.take_history_slot(options jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare selected record; token uuid;
begin
  perform pg_advisory_xact_lock(792604215);
  delete from public.history_slots where expires_at<=clock_timestamp();
  if (select count(*) from public.history_slots where not cooling)>=12 then return null; end if;
  select o.idx, o.item->>'key' as k into selected
    from jsonb_array_elements(options) with ordinality as o(item,idx)
    left join public.history_slots s on s.endpoint_hash=o.item->>'key'
    where o.item->>'key' ~ '^[a-f0-9]{64}$'
    group by o.idx,o.item
    having not coalesce(bool_or(s.cooling),false)
       and count(s.lease)<case when o.item->>'capacity'='2' then 2 else 1 end
    order by count(s.lease), (o.item->>'capacity')::int desc,o.idx limit 1;
  if not found then
    if not exists (select 1 from jsonb_array_elements(options) o where not exists
      (select 1 from public.history_slots s where s.cooling and s.endpoint_hash=o->>'key'))
      then return jsonb_build_object('exhausted',true); end if;
    return null;
  end if;
  insert into public.history_slots(endpoint_hash,expires_at) values(selected.k,clock_timestamp()+interval '45 seconds')
    returning lease into token;
  return jsonb_build_object('index',selected.idx-1,'lease',token);
end;$$;
create function public.release_history_slot(token uuid, delay_ms integer) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform pg_advisory_xact_lock(792604215);
  if delay_ms>0 then
    update public.history_slots set cooling=true,expires_at=clock_timestamp()+least(delay_ms,300000)*interval '1 millisecond'
      where lease=token and not cooling;
  else
    delete from public.history_slots where lease=token and not cooling;
  end if;
end;$$;
revoke all on function public.take_history_slot(jsonb),public.release_history_slot(uuid,integer) from public,anon,authenticated;
grant execute on function public.take_history_slot(jsonb),public.release_history_slot(uuid,integer) to service_role;
commit;
