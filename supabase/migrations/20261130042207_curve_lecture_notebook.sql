create table public.curve_lecture_subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now(),
  sprint_start_on date,
  exam_on date,
  daily_minutes smallint not null default 30 check (daily_minutes between 5 and 240),
  exam_topics text[] not null default '{}' check (
    cardinality(exam_topics) <= 80 and char_length(array_to_string(exam_topics, ',')) <= 12880
  ),
  unique (id, user_id),
  check (
    (exam_on is null and sprint_start_on is null) or
    (exam_on is not null and sprint_start_on is not null and exam_on > sprint_start_on and cardinality(exam_topics) > 0)
  )
);

create unique index curve_lecture_subject_name_idx
  on public.curve_lecture_subjects (user_id, lower(btrim(name)));

create table public.curve_lecture_lessons (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null,
  user_id uuid not null default auth.uid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  transcript text not null check (char_length(btrim(transcript)) between 1 and 200000),
  topics text[] not null check (
    cardinality(topics) between 1 and 12 and char_length(array_to_string(topics, ',')) <= 1932
  ),
  slide_name text check (char_length(slide_name) between 1 and 255),
  created_at timestamptz not null default now(),
  foreign key (subject_id, user_id)
    references public.curve_lecture_subjects (id, user_id) on delete cascade
);

create index curve_lecture_lesson_subject_idx
  on public.curve_lecture_lessons (user_id, subject_id, created_at, id);

alter table public.curve_lecture_subjects enable row level security;
alter table public.curve_lecture_lessons enable row level security;

revoke all on public.curve_lecture_subjects, public.curve_lecture_lessons from anon, authenticated;
grant select, insert on public.curve_lecture_subjects, public.curve_lecture_lessons to authenticated;
grant update (exam_on, sprint_start_on, daily_minutes, exam_topics) on public.curve_lecture_subjects to authenticated;
grant update (id, subject_id, title, transcript, topics, slide_name) on public.curve_lecture_lessons to authenticated;

create policy "Read own lecture subjects" on public.curve_lecture_subjects
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Create own lecture subjects" on public.curve_lecture_subjects
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Update own revision sprint" on public.curve_lecture_subjects
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Read own lecture lessons" on public.curve_lecture_lessons
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Create own lecture lessons" on public.curve_lecture_lessons
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Update own lecture lessons" on public.curve_lecture_lessons
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('curve-lecture-slides', 'curve-lecture-slides', false, 6000000, array['application/pdf']);

create policy "Manage own lecture slides" on storage.objects
  for all to authenticated
  using (bucket_id = 'curve-lecture-slides' and (storage.foldername(name))[1] = (select auth.uid()::text))
  with check (bucket_id = 'curve-lecture-slides' and (storage.foldername(name))[1] = (select auth.uid()::text));
