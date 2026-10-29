-- Retain the student's original action so interrupted preparation can be retried.
alter table public.curve_workspace_actions add column if not exists args jsonb;

-- Keep daily idempotency in the student's calendar, with the existing bounded retry lease.
create or replace function public.claim_workspace_research()
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  t public.curve_workspace_threads%rowtype;
  j public.curve_workspace_research%rowtype;
  local_day date;
  routine_zone text;
  lease_at timestamptz := now() + interval '16 minutes';
begin
  select w.* into t from public.curve_workspace_threads w
  cross join lateral (
    select coalesce((select name from pg_catalog.pg_timezone_names
      where name = w.state->'studyRoutine'->>'timezone' limit 1), 'UTC') as name
  ) zone
  cross join lateral (select now() at time zone zone.name as local_now) calendar
  where w.research_enabled and w.research_next_at <= now()
    and coalesce(w.state->'studyRoutine'->>'enabled', 'true') = 'true'
    and (w.state->'studyRoutine' is null or exists (
      select 1 from public.curve_workspace_research retry
      where retry.user_id=w.user_id and retry.status='failed' and retry.attempts=0
        and retry.updated_at > now()-interval '10 minutes'
    ) or (
      coalesce(w.state->'studyRoutine'->'days', '[]'::jsonb) @>
        jsonb_build_array(extract(dow from calendar.local_now)::integer)
      and to_char(calendar.local_now, 'HH24:MI') >= coalesce(w.state->'studyRoutine'->>'time', '18:00')
    ))
    and not exists (
      select 1 from public.curve_workspace_research r
      where r.user_id = w.user_id and r.day = calendar.local_now::date
        and (r.status = 'ready' or r.attempts >= 3 or
          (r.status = 'running' and r.updated_at > now() - interval '15 minutes'))
    )
  order by w.research_next_at for update of w skip locked limit 1;
  if not found then return null; end if;
  select coalesce((select name from pg_catalog.pg_timezone_names
    where name = t.state->'studyRoutine'->>'timezone' limit 1), 'UTC') into routine_zone;
  local_day := (now() at time zone routine_zone)::date;
  insert into public.curve_workspace_research(user_id, day, status)
    values(t.user_id, local_day, 'running')
    on conflict(user_id, day) do update set status = 'running',
      attempts = curve_workspace_research.attempts + 1, error = null, updated_at = now()
    returning * into j;
  update public.curve_workspace_threads set research_next_at = lease_at where id = t.id;
  return to_jsonb(j) || jsonb_build_object('claim_next_at', lease_at, 'studyRoutine', t.state->'studyRoutine');
end; $$;
revoke all on function public.claim_workspace_research() from public, anon, authenticated;
grant execute on function public.claim_workspace_research() to service_role;
