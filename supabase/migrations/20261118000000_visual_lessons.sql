-- Additive visual lesson storage. Existing workspace state stays authoritative for checks.
create table public.curve_visual_chats (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
 title text not null check(length(title) between 1 and 160), active_revision_id uuid, archived boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.curve_visual_lessons (
 id uuid primary key, chat_id uuid not null references public.curve_visual_chats on delete cascade,
 parent_revision_id uuid references public.curve_visual_lessons, document jsonb not null check(octet_length(document::text)<=262144),created_at timestamptz not null default now()
);
alter table public.curve_visual_chats add constraint visual_active_revision foreign key(active_revision_id) references public.curve_visual_lessons deferrable initially deferred;
create table public.curve_visual_messages (
 id uuid primary key default gen_random_uuid(),chat_id uuid not null references public.curve_visual_chats on delete cascade,
 role text not null check(role in ('user','assistant')),content text not null check(length(content)<=4000), request_id uuid not null,
 revision_id uuid references public.curve_visual_lessons,created_at timestamptz not null default now(),unique(chat_id,request_id,role)
);
create table public.curve_visual_jobs (
 id uuid primary key default gen_random_uuid(),chat_id uuid not null references public.curve_visual_chats on delete cascade,
 user_id uuid not null references auth.users on delete cascade,request_id uuid not null,prompt text not null check(length(prompt) between 1 and 2000),
 base_revision_id uuid references public.curve_visual_lessons,config jsonb,status text not null default 'queued' check(status in ('queued','running','ready','failed','cancelled')),
 stage text not null default 'planning',checkpoint jsonb not null default '{}',lease_id uuid,lease_until timestamptz,attempts integer not null default 0,error text,
 next_run_at timestamptz not null default now(),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(user_id,request_id)
);
create table public.curve_visual_progress (
 user_id uuid not null references auth.users on delete cascade, revision_id uuid not null references public.curve_visual_lessons on delete cascade,
 position_ms double precision not null default 0 check(position_ms>=0 and position_ms<=2160000),answers jsonb not null default '{}',updated_at timestamptz not null default now(), primary key(user_id,revision_id)
);
create index visual_chats_owner on public.curve_visual_chats(user_id,updated_at desc);
create index visual_messages_chat on public.curve_visual_messages(chat_id,created_at);
create index visual_lessons_chat on public.curve_visual_lessons(chat_id,created_at desc);
create index visual_jobs_due on public.curve_visual_jobs(status,next_run_at);
create index visual_jobs_owner on public.curve_visual_jobs(user_id,created_at desc);
alter table public.curve_visual_chats enable row level security;
alter table public.curve_visual_lessons enable row level security;
alter table public.curve_visual_messages enable row level security;
alter table public.curve_visual_jobs enable row level security;
alter table public.curve_visual_progress enable row level security;
revoke all on public.curve_visual_chats,public.curve_visual_lessons,public.curve_visual_messages,public.curve_visual_jobs,public.curve_visual_progress from anon,authenticated;
-- All reads go through the owned API so independent-check gates also protect job checkpoints.
grant all on public.curve_visual_chats,public.curve_visual_lessons,public.curve_visual_messages,public.curve_visual_jobs,public.curve_visual_progress to service_role;
create policy visual_chats_read on public.curve_visual_chats for select to authenticated using(user_id=(select auth.uid()));
create policy visual_lessons_read on public.curve_visual_lessons for select to authenticated using(exists(select 1 from public.curve_visual_chats c where c.id=chat_id and c.user_id=(select auth.uid())) and not exists(select 1 from public.curve_workspace_threads w where w.user_id=(select auth.uid()) and w.state->>'checkpointId' is not null));
create policy visual_messages_read on public.curve_visual_messages for select to authenticated using(exists(select 1 from public.curve_visual_chats c where c.id=chat_id and c.user_id=(select auth.uid())) and not exists(select 1 from public.curve_workspace_threads w where w.user_id=(select auth.uid()) and w.state->>'checkpointId' is not null));
create policy visual_jobs_read on public.curve_visual_jobs for select to authenticated using(user_id=(select auth.uid()));
create policy visual_progress_read on public.curve_visual_progress for select to authenticated using(user_id=(select auth.uid()));

create function public.enqueue_visual_lesson(p_chat uuid,p_request uuid,p_prompt text,p_base uuid default null,p_config jsonb default null) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.curve_visual_chats; j public.curve_visual_jobs; begin
 if auth.uid() is null then raise exception 'Sign in required';end if;
 if public.curve_has_paid_access() is distinct from true then raise exception 'Paid access required';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select * into c from public.curve_visual_chats where id=p_chat and user_id=auth.uid() and not archived for update;
 if not found then raise exception 'Chat unavailable';end if;
 if exists(select 1 from public.curve_workspace_threads where user_id=auth.uid() and state->>'checkpointId' is not null) then raise exception 'Finish your independent check first';end if;
 select * into j from public.curve_visual_jobs where user_id=auth.uid() and request_id=p_request;
 if found then if j.chat_id<>p_chat then raise exception 'Request conflict';end if;return to_jsonb(j);end if;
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
revoke all on function public.enqueue_visual_lesson(uuid,uuid,text,uuid,jsonb) from public,anon;
grant execute on function public.enqueue_visual_lesson(uuid,uuid,text,uuid,jsonb) to authenticated;

create function public.claim_visual_job() returns setof public.curve_visual_jobs language plpgsql security definer set search_path=public,pg_temp as $$
declare chosen uuid;begin
 update public.curve_visual_jobs set status='failed',error='Generation timed out. Please retry.',lease_id=null,lease_until=null where status in ('queued','running') and (created_at<now()-interval '30 minutes' or attempts>=400);
 select id into chosen from public.curve_visual_jobs where attempts<400 and ((status='queued' and next_run_at<=now()) or (status='running' and lease_until<now())) order by next_run_at for update skip locked limit 1;
 if chosen is not null then return query update public.curve_visual_jobs set status='running',lease_id=gen_random_uuid(),lease_until=now()+interval '90 seconds',attempts=attempts+1,updated_at=now() where id=chosen returning *;end if;
end $$;
revoke all on function public.claim_visual_job() from public,anon,authenticated;
grant execute on function public.claim_visual_job() to service_role;

create function public.publish_visual_lesson(p_job uuid,p_lease uuid,p_document jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare j public.curve_visual_jobs;c public.curve_visual_chats;revision uuid;begin
 select * into j from public.curve_visual_jobs where id=p_job and status='running' and lease_id=p_lease and lease_until>now() for update;
 if not found then raise exception 'Worker lease expired';end if;
 select * into c from public.curve_visual_chats where id=j.chat_id and user_id=j.user_id for update;
 if not found or c.archived then raise exception 'Chat unavailable';end if;
 if exists(select 1 from public.curve_workspace_threads where user_id=j.user_id and state->>'checkpointId' is not null) then raise exception 'Finish your independent check first';end if;
 revision:=(p_document->>'id')::uuid;
 insert into public.curve_visual_lessons(id,chat_id,parent_revision_id,document) values(revision,j.chat_id,j.base_revision_id,p_document);
 if c.active_revision_id is not distinct from j.base_revision_id then update public.curve_visual_chats set active_revision_id=revision,title=left(p_document->>'title',160),updated_at=now() where id=c.id;end if;
 insert into public.curve_visual_messages(chat_id,role,content,request_id,revision_id) values(j.chat_id,'assistant',left(p_document->>'title',4000),j.request_id,revision) on conflict do nothing;
 update public.curve_visual_jobs set status='ready',stage='ready',lease_id=null,lease_until=null,updated_at=now() where id=j.id;
 return jsonb_build_object('id',revision);
end $$;
revoke all on function public.publish_visual_lesson(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.publish_visual_lesson(uuid,uuid,jsonb) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('visual-lesson-audio','visual-lesson-audio',false,10000000,array['audio/wav']) on conflict(id) do nothing;
create policy visual_audio_read on storage.objects for select to authenticated using(bucket_id='visual-lesson-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);
-- Schedule the worker only after configuring URL and secret in Vault; see release instructions.

-- Organization-wide reservation ledger. This does not change the provider billing tier.
create table public.curve_visual_speech_slots (reserved_at timestamptz not null default now());
alter table public.curve_visual_speech_slots enable row level security;
revoke all on public.curve_visual_speech_slots from anon,authenticated;
grant all on public.curve_visual_speech_slots to service_role;
create function public.reserve_visual_speech_slot() returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('curve_visual_speech_slots',0));
 delete from public.curve_visual_speech_slots where reserved_at<now()-interval '1 day';
 if exists(select 1 from public.curve_visual_speech_slots where reserved_at>now()-interval '7 seconds') or (select count(*) from public.curve_visual_speech_slots)>=100 then return false;end if;
 insert into public.curve_visual_speech_slots default values;return true;
end $$;
revoke all on function public.reserve_visual_speech_slot() from public,anon,authenticated;
grant execute on function public.reserve_visual_speech_slot() to service_role;
