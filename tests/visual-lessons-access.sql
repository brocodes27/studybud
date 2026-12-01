-- Run after the visual lesson migration on a local test database.
-- Read-only catalog assertions; fail rather than silently skip a missing migration.
begin;
do $$
declare t text;begin
 foreach t in array array['curve_visual_chats','curve_visual_lessons','curve_visual_jobs','curve_visual_messages','curve_visual_progress','curve_visual_speech_slots'] loop
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then raise exception 'Missing RLS: %',t;end if;
  if has_table_privilege('authenticated','public.'||t,'INSERT') or has_table_privilege('authenticated','public.'||t,'UPDATE') or has_table_privilege('anon','public.'||t,'SELECT') or has_table_privilege('authenticated','public.'||t,'SELECT') then raise exception 'Unexpected direct access: %',t;end if;
 end loop;
 if has_function_privilege('authenticated','public.claim_visual_job()','EXECUTE') or has_function_privilege('anon','public.enqueue_visual_lesson(uuid,uuid,text,uuid,jsonb)','EXECUTE') then raise exception 'Worker or enqueue ACL is open';end if;
 if has_function_privilege('authenticated','public.publish_visual_lesson(uuid,uuid,jsonb)','EXECUTE') or has_function_privilege('authenticated','public.reserve_visual_speech_slot()','EXECUTE') then raise exception 'Worker publication ACL is open';end if;
 if not has_function_privilege('authenticated','public.enqueue_visual_lesson(uuid,uuid,text,uuid,jsonb)','EXECUTE') then raise exception 'Authenticated enqueue unavailable';end if;
 if not exists(select 1 from storage.buckets where id='visual-lesson-audio' and not public) then raise exception 'Audio bucket must be private';end if;
end $$;
rollback;
