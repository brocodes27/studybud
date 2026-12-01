insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('visual-lesson-pdfs','visual-lesson-pdfs',false,20971520,array['application/pdf'])
on conflict (id) do nothing;

-- Store the source passages in the same transaction that makes the job claimable.
create function public.enqueue_pdf_lecture(p_chat uuid,p_request uuid,p_prompt text,p_base uuid,p_source jsonb,p_passages jsonb,p_focused boolean)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare j jsonb; path text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if jsonb_typeof(p_passages) is distinct from 'array' or jsonb_typeof(p_source) is distinct from 'object'
    or octet_length(p_passages::text)>250000 or octet_length(p_source::text)>1024 then raise exception 'Invalid PDF selection'; end if;
  if jsonb_array_length(p_passages) not between 1 and 64 then raise exception 'Invalid PDF selection'; end if;
  path := auth.uid()::text||'/'||p_chat::text||'/'||((p_source->>'fileId')::uuid)::text||'.pdf';
  if not exists (select 1 from storage.objects where bucket_id='visual-lesson-pdfs' and name=path)
    then raise exception 'PDF upload missing'; end if;
  j := public.enqueue_visual_lesson(p_chat,p_request,p_prompt,p_base,jsonb_build_object('pdf',p_source));
  if (j->'config'->'pdf') is distinct from p_source then raise exception 'Request conflict'; end if;
  if j->>'status'='queued' and (j->>'attempts')::int=0 and not (j->'checkpoint' ? 'pdfPassages') then
    update public.curve_visual_jobs set checkpoint=checkpoint||jsonb_build_object('pdfPassages',p_passages,'pdfFocused',p_focused)
      where id=(j->>'id')::uuid;
  end if;
  return jsonb_build_object('id',j->'id','status',j->'status');
end $$;
revoke all on function public.enqueue_pdf_lecture(uuid,uuid,text,uuid,jsonb,jsonb,boolean) from public,anon;
grant execute on function public.enqueue_pdf_lecture(uuid,uuid,text,uuid,jsonb,jsonb,boolean) to authenticated;
