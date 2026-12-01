-- Credentials are encrypted by Vault. Only the backend service role can rotate/read them.
create or replace function public.configure_visual_ai_secret(p_name text,p_value text) returns void
language plpgsql security definer set search_path='' as $$
declare secret_id uuid;begin
 if p_name not in ('MUSE_API_KEY','ELEVENLABS_API_KEY','ELEVENLABS_VOICE_ID','visual_lessons_worker_secret','visual_lessons_worker_url') or p_name is null then raise exception 'Unsupported runtime credential';end if;
 if p_value is null or length(trim(p_value))=0 or length(p_value)>8000 then raise exception 'Invalid runtime credential';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('visual_ai_runtime_config',0));
 select id into secret_id from vault.secrets where name=p_name;
 if secret_id is null then perform vault.create_secret(p_value,p_name,'Visual lesson runtime');
 else perform vault.update_secret(secret_id,p_value,p_name,'Visual lesson runtime');end if;
end $$;
revoke all on function public.configure_visual_ai_secret(text,text) from public,anon,authenticated;
grant execute on function public.configure_visual_ai_secret(text,text) to service_role;

create or replace function public.visual_ai_runtime_config() returns jsonb
language sql security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(case when name='visual_lessons_worker_secret' then 'VISUAL_LESSON_WORKER_SECRET' else name end,decrypted_secret),'{}'::jsonb)
 from vault.decrypted_secrets where name in ('MUSE_API_KEY','ELEVENLABS_API_KEY','ELEVENLABS_VOICE_ID','visual_lessons_worker_secret');
$$;
revoke all on function public.visual_ai_runtime_config() from public,anon,authenticated;
grant execute on function public.visual_ai_runtime_config() to service_role;
