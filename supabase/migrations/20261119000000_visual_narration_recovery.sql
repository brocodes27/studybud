-- The app-wide rolling limit counts ElevenLabs chapter requests, including retries.
create or replace function public.reserve_visual_speech_slot() returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('curve_visual_speech_slots', 0));
  delete from public.curve_visual_speech_slots where reserved_at <= now() - interval '24 hours';
  if exists (select 1 from public.curve_visual_speech_slots where reserved_at > now() - interval '7 seconds')
    or (select count(*) from public.curve_visual_speech_slots) >= 500 then return false; end if;
  insert into public.curve_visual_speech_slots default values;
  return true;
end $$;

-- Ready jobs retain their synthesis checkpoint, even if their revision published without audio.
-- A separate lease leaves the lesson available and does not occupy a generation slot.
create function public.claim_visual_narration_repair() returns setof public.curve_visual_jobs
language plpgsql security definer set search_path=public,pg_temp as $$
declare chosen uuid;
begin
  select j.id into chosen from public.curve_visual_jobs j
  join public.curve_visual_chats c on c.id=j.chat_id and c.user_id=j.user_id and not c.archived
  join public.curve_visual_lessons l on l.chat_id=c.id and l.id::text=j.checkpoint->'lesson'->>'id'
  where j.status='ready' and j.checkpoint ? 'audioUnavailable' and j.next_run_at<=now()
    and (j.lease_until is null or j.lease_until<=now())
    and not exists (select 1 from public.curve_workspace_threads t where t.user_id=j.user_id and t.state->>'checkpointId' is not null)
  order by j.next_run_at, j.created_at for update of j skip locked limit 1;
  if found then
    return query update public.curve_visual_jobs set lease_id=gen_random_uuid(), lease_until=now()+interval '90 seconds'
      where id=chosen returning *;
  end if;
end $$;
revoke all on function public.claim_visual_narration_repair() from public,anon,authenticated;
grant execute on function public.claim_visual_narration_repair() to service_role;

-- Attach verified audio to this existing revision. Preserve chapter timing, learner
-- progress, questions, answers and chat history. Completion and lease release are atomic.
create function public.finish_visual_narration_repair(p_job uuid, p_lease uuid, p_checkpoint jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare j public.curve_visual_jobs; l public.curve_visual_lessons; i integer; b jsonb; recorded jsonb;
begin
  select * into strict j from public.curve_visual_jobs where id=p_job and status='ready'
    and lease_id=p_lease and lease_until>now() for update;
  select * into strict l from public.curve_visual_lessons where chat_id=j.chat_id
    and id=(j.checkpoint->'lesson'->>'id')::uuid for update;
  for i in 0..jsonb_array_length(l.document->'beats')-1 loop
    b:=l.document->'beats'->i;
    recorded:=p_checkpoint->'lesson'->'beats'->i;
    if recorded->>'id' is distinct from b->>'id' or recorded->>'narration' is distinct from b->>'narration'
      or coalesce(recorded->>'audioPath','') !~ ('^'||j.user_id::text||'/[a-f0-9]{64}\.wav$')
      then raise exception 'Invalid chapter recording'; end if;
    l.document:=jsonb_set(l.document,array['beats',i::text,'audioPath'],recorded->'audioPath');
  end loop;
  update public.curve_visual_lessons set document=l.document where id=l.id;
  update public.curve_visual_jobs set checkpoint=p_checkpoint-'audioUnavailable',lease_id=null,lease_until=null,
    updated_at=now() where id=j.id;
end $$;
revoke all on function public.finish_visual_narration_repair(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.finish_visual_narration_repair(uuid,uuid,jsonb) to service_role;
