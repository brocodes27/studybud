-- Additive intelligent onboarding, adaptive placement quiz, personalized learning paths, and Auto-Adapt storage.
-- Preserves existing curve_study_preferences and visual lesson tables.

create table if not exists public.curve_learner_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  onboarding jsonb not null default '{}'::jsonb check (
    jsonb_typeof(onboarding) = 'object'
    and octet_length(onboarding::text) <= 32768
  ),
  quiz_draft jsonb check (
    quiz_draft is null
    or (
      jsonb_typeof(quiz_draft) = 'object'
      and octet_length(quiz_draft::text) <= 49152
    )
  ),
  auto_adapt jsonb not null default '{"enabled":true,"globalScore":30,"globalTier":2,"subjects":{},"history":[]}'::jsonb check (
    jsonb_typeof(auto_adapt) = 'object'
    and octet_length(auto_adapt::text) <= 65536
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.curve_learning_paths (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 1 and 120),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  status text not null default 'active' check (status in ('provisional', 'active', 'completed', 'archived')),
  target_tier smallint not null default 3 check (target_tier between 1 and 5),
  current_tier smallint not null default 1 check (current_tier between 1 and 5),
  document jsonb not null check (
    jsonb_typeof(document) = 'object'
    and octet_length(document::text) <= 131072
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists curve_learning_paths_owner_idx
  on public.curve_learning_paths (user_id, updated_at desc);

alter table public.curve_learner_profiles enable row level security;
alter table public.curve_learning_paths enable row level security;

revoke all on public.curve_learner_profiles, public.curve_learning_paths from public, anon, authenticated;
grant select, insert, update on public.curve_learner_profiles, public.curve_learning_paths to authenticated;
grant all on public.curve_learner_profiles, public.curve_learning_paths to service_role;

drop policy if exists "curve_learner_profiles_own" on public.curve_learner_profiles;
create policy "curve_learner_profiles_own"
  on public.curve_learner_profiles
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "curve_learning_paths_own" on public.curve_learning_paths;
create policy "curve_learning_paths_own"
  on public.curve_learning_paths
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
