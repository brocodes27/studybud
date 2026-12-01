-- Run after deploying both functions and configuring these two Vault secrets:
-- visual_lessons_worker_url = https://<project-ref>.supabase.co/functions/v1/visual-lesson-worker
-- visual_lessons_worker_secret = configured by scripts/configure-visual-runtime.mjs.
-- Requires pg_cron, pg_net, and Supabase Vault. No credentials are embedded here.
do $$ begin
 if not exists(select 1 from vault.decrypted_secrets where name='visual_lessons_worker_url') or not exists(select 1 from vault.decrypted_secrets where name='visual_lessons_worker_secret') then raise exception 'Configure the two visual lesson Vault secrets first';end if;
end $$;
select cron.schedule('visual-lesson-recovery','* * * * *',$job$
 select net.http_post(
   url := (select decrypted_secret from vault.decrypted_secrets where name='visual_lessons_worker_url' limit 1),
   headers := jsonb_build_object('Content-Type','application/json','x-visual-worker-secret',(select decrypted_secret from vault.decrypted_secrets where name='visual_lessons_worker_secret' limit 1)),
   body := '{}'::jsonb,timeout_milliseconds := 60000
 );
$job$);
