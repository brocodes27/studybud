-- Provider lifecycle records are server-owned. Legacy one-time passes keep their terms.
create table public.curve_lecture_memberships (
  subscription_id text primary key, user_id uuid not null references auth.users on delete cascade,
  customer_id text not null, plan text not null check (plan in ('monthly','semester')),
  status text not null, period_end timestamptz not null, trial_end timestamptz,
  cancelling boolean not null, activated boolean not null, observed_at timestamptz not null
);
create index curve_lecture_memberships_owner on public.curve_lecture_memberships(user_id, observed_at desc);
alter table public.curve_lecture_memberships enable row level security;
revoke all on public.curve_lecture_memberships from public, anon, authenticated;
grant all on public.curve_lecture_memberships to service_role;

create function public.curve_lecture_access() returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare uid uuid := auth.uid(); m curve_lecture_memberships; legacy_end timestamptz;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 select coalesce(subscription_end,current_period_end) into legacy_end from subscriptions
 where user_id=uid and status='active' and coalesce(subscription_end,current_period_end)>now()
 and coalesce(subscription_start,current_period_start,created_at)<=now();
 select * into m from curve_lecture_memberships where user_id=uid
 order by (status='active' and period_end>now()) desc, activated desc, observed_at desc limit 1;
 return jsonb_build_object(
   'member', coalesce(m.status='active' and m.period_end>now(), false) or legacy_end is not null,
   'legacy', legacy_end is not null, 'plan', m.plan, 'status', m.status, 'portal', m.activated is true,
   'periodEnd', case when m.status='active' and m.period_end>now() then m.period_end else legacy_end end,
   'trialEnd', m.trial_end, 'cancelling', m.cancelling is true,
   'trialUsed', exists(select 1 from curve_lecture_memberships where user_id=uid and activated),
   'firstUsed', exists(select 1 from curve_visual_jobs where user_id=uid and status='ready'));
end $$;
revoke all on function public.curve_lecture_access() from public,anon;
grant execute on function public.curve_lecture_access() to authenticated;

-- Authoritative snapshots tolerate retried and out-of-order webhook deliveries.
create function public.sync_lecture_membership(p_user uuid,p_id text,p_customer text,p_plan text,p_status text,
 p_end timestamptz,p_trial_end timestamptz,p_cancelling boolean,p_observed timestamptz) returns text
language plpgsql security invoker set search_path=public,pg_temp as $$
declare prior curve_lecture_memberships;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select * into prior from curve_lecture_memberships where subscription_id=p_id;
 if found and (prior.user_id<>p_user or prior.observed_at>p_observed) then return 'ignored'; end if;
 if p_status='active' and prior.activated is not true and exists (
   select 1 from curve_lecture_memberships where user_id=p_user and subscription_id<>p_id and activated
     and ((status='active' and period_end>now()) or (p_trial_end is not null and p_trial_end>now()))
 ) then return 'duplicate'; end if;
 insert into curve_lecture_memberships values (p_id,p_user,p_customer,p_plan,p_status,p_end,p_trial_end,p_cancelling,
   p_status='active' or coalesce(prior.activated,false),p_observed)
 on conflict(subscription_id) do update set plan=excluded.plan,status=excluded.status,period_end=excluded.period_end,
 trial_end=excluded.trial_end,cancelling=excluded.cancelling,activated=excluded.activated,observed_at=excluded.observed_at;
 return 'saved';
end $$;
revoke all on function public.sync_lecture_membership(uuid,text,text,text,text,timestamptz,timestamptz,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.sync_lecture_membership(uuid,text,text,text,text,timestamptz,timestamptz,boolean,timestamptz) to service_role;

create or replace function public.enqueue_visual_lesson(p_chat uuid,p_request uuid,p_prompt text,p_base uuid default null,p_config jsonb default null) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.curve_visual_chats; j public.curve_visual_jobs; access jsonb; begin
 if auth.uid() is null then raise exception 'Sign in required';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select * into c from public.curve_visual_chats where id=p_chat and user_id=auth.uid() and not archived for update;
 if not found then raise exception 'Chat unavailable';end if;
 if exists(select 1 from public.curve_workspace_threads where user_id=auth.uid() and state->>'checkpointId' is not null) then raise exception 'Finish your independent check first';end if;
 select * into j from public.curve_visual_jobs where user_id=auth.uid() and request_id=p_request;
 if found then if j.chat_id<>p_chat then raise exception 'Request conflict';end if;return to_jsonb(j);end if;
 access := public.curve_lecture_access();
 if not (access->>'member')::boolean then
   if (access->>'firstUsed')::boolean or (access->>'trialUsed')::boolean then raise exception 'Lecture subscription required'; end if;
   if exists(select 1 from public.curve_visual_jobs where user_id=auth.uid() and status in ('queued','running')) then
     raise exception 'First lesson in progress';
   end if;
 end if;
 if p_base is distinct from c.active_revision_id then raise exception 'Revision conflict';end if;
 if p_prompt is null or length(trim(p_prompt)) not between 1 and 2000 then raise exception 'Prompt must contain 1–2000 characters';end if;
 if (select count(*) from public.curve_visual_jobs where user_id=auth.uid() and status in ('queued','running'))>=2 then raise exception 'Two lessons are already generating';end if;
 if exists(select 1 from public.curve_visual_jobs where chat_id=p_chat and status in ('queued','running')) then raise exception 'This chat already has a running lesson';end if;
 if (select count(*) from public.curve_visual_jobs where user_id=auth.uid() and created_at>now()-interval '1 day')>=40 then raise exception 'Daily lesson limit reached';end if;
 if p_config is not null and (jsonb_typeof(p_config)<>'object' or octet_length(p_config::text)>16384) then raise exception 'Invalid controls';end if;
 insert into public.curve_visual_jobs(chat_id,user_id,request_id,prompt,base_revision_id,config) values(p_chat,auth.uid(),p_request,trim(p_prompt),p_base,p_config) returning * into j;
 insert into public.curve_visual_messages(chat_id,role,content,request_id) values(p_chat,'user',trim(p_prompt),p_request);
 return to_jsonb(j);
end $$;

create or replace function public.curve_has_paid_access() returns boolean
language sql stable security invoker set search_path=public,pg_temp as $$
 select case when auth.uid() is null then false else (public.curve_lecture_access()->>'member')::boolean end;
$$;
grant execute on function public.curve_lecture_access() to service_role;
