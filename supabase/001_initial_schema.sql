-- =============================================================================
-- REHEARSE - Supabase PostgreSQL Schema & Hardened Row-Level Security Migration
-- =============================================================================
-- Run this in your Supabase SQL Editor when enabling multi-user cloud storage.

create extension if not exists "pgcrypto";

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Candidate',
  workspace_label text not null default 'Personal workspace',
  weekly_goal int not null default 3 check (weekly_goal >= 1 and weekly_goal <= 21),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Uploaded CV Documents (with parsed candidate profile)
create table if not exists public.cv_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  filename text not null check (char_length(filename) <= 180),
  file_type text not null check (file_type in ('PDF', 'DOCX', 'TXT', 'MD', 'IMG')),
  file_size_bytes int not null default 0 check (file_size_bytes >= 0 and file_size_bytes <= 10485760),
  page_count int not null default 1 check (page_count >= 1 and page_count <= 50),
  storage_path text,
  raw_text text not null check (char_length(raw_text) <= 60000),
  candidate_profile jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. Cached Company Interview Research (read-only to clients; written by service role)
create table if not exists public.company_research_cache (
  company_key text primary key,
  company_name text not null,
  archetype_id text not null,
  shared_with_companies jsonb not null default '[]'::jsonb,
  process_summary text not null,
  rounds jsonb not null default '[]'::jsonb,
  company_nuances jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4. Interview Sessions
create table if not exists public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cv_document_id uuid references public.cv_documents(id) on delete set null,
  company_name text not null check (char_length(company_name) <= 120),
  target_role text not null check (char_length(target_role) <= 120),
  round_focus text not null default 'full_loop',
  job_description text not null check (char_length(job_description) <= 15000),
  jd_signals jsonb not null default '[]'::jsonb,
  company_research jsonb not null default '{}'::jsonb,
  candidate_profile jsonb not null default '{}'::jsonb,
  explore_pillars jsonb not null default '[]'::jsonb,
  status text not null default 'in_progress' check (status in ('setup', 'in_progress', 'completed')),
  current_question_index int not null default 0 check (current_question_index >= 0),
  overall_score int check (overall_score is null or (overall_score >= 0 and overall_score <= 100)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Session Questions
create table if not exists public.session_questions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  order_index int not null,
  short_title text not null,
  category text not null,
  question_text text not null,
  source_attribution text not null,
  guidance_cues jsonb not null default '[]'::jsonb,
  evaluation_focus jsonb not null default '[]'::jsonb,
  status text not null default 'up_next' check (status in ('up_next', 'in_progress', 'completed')),
  created_at timestamptz not null default now(),
  unique(session_id, order_index)
);

-- 6. Recorded Attempts & Multi-Dimensional Evaluations
create table if not exists public.question_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  question_id uuid not null references public.session_questions(id) on delete cascade,
  attempt_number int not null default 1,
  audio_storage_path text,
  duration_seconds numeric(8,2) not null default 0,
  stt_provider text not null default 'browser',
  transcript_verbatim text not null,
  transcript_clean text not null,
  word_timestamps jsonb not null default '[]'::jsonb,
  delivery_metrics jsonb not null default '{}'::jsonb,
  evaluation jsonb not null default '{}'::jsonb,
  llm_provider text not null default 'fallback',
  created_at timestamptz not null default now()
);

-- 7. Personal Study Plan Items
create table if not exists public.study_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid references public.interview_sessions(id) on delete cascade,
  question_id uuid references public.session_questions(id) on delete set null,
  company_name text not null default '',
  target_role text not null default '',
  topic text not null,
  subtitle text not null default '',
  why text not null,
  search_query_or_resource text not null,
  resource_url text not null check (resource_url = '' or resource_url ~* '^https?://'),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

-- Row Level Security: every user accesses and mutates only their own records
alter table public.profiles enable row level security;
alter table public.cv_documents enable row level security;
alter table public.company_research_cache enable row level security;
alter table public.interview_sessions enable row level security;
alter table public.session_questions enable row level security;
alter table public.question_attempts enable row level security;
alter table public.study_items enable row level security;

drop policy if exists "Users manage own profile" on public.profiles;
create policy "Users manage own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users manage own CVs" on public.cv_documents;
create policy "Users manage own CVs" on public.cv_documents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Public read research cache" on public.company_research_cache;
create policy "Public read research cache" on public.company_research_cache
  for select using (true);

drop policy if exists "Users manage own sessions" on public.interview_sessions;
create policy "Users manage own sessions" on public.interview_sessions
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      cv_document_id is null
      or exists (
        select 1 from public.cv_documents c
        where c.id = cv_document_id and c.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users manage own session questions" on public.session_questions;
create policy "Users manage own session questions" on public.session_questions
  for all using (
    exists (
      select 1 from public.interview_sessions s
      where s.id = session_id and s.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.interview_sessions s
      where s.id = session_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "Users manage own question attempts" on public.question_attempts;
create policy "Users manage own question attempts" on public.question_attempts
  for all using (
    exists (
      select 1 from public.interview_sessions s
      where s.id = session_id and s.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.interview_sessions s
      where s.id = session_id and s.user_id = auth.uid()
    )
    and exists (
      select 1 from public.session_questions q
      where q.id = question_id and q.session_id = session_id
    )
  );

drop policy if exists "Users manage own study items" on public.study_items;
create policy "Users manage own study items" on public.study_items
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      session_id is null
      or exists (
        select 1 from public.interview_sessions s
        where s.id = session_id and s.user_id = auth.uid()
      )
    )
  );

-- Private Storage bucket + per-user folder isolation policies
insert into storage.buckets (id, name, public)
values ('rehearse-cvs', 'rehearse-cvs', false)
on conflict (id) do nothing;

drop policy if exists "Users read own CV objects" on storage.objects;
create policy "Users read own CV objects" on storage.objects
  for select using (
    bucket_id = 'rehearse-cvs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users upload own CV objects" on storage.objects;
create policy "Users upload own CV objects" on storage.objects
  for insert with check (
    bucket_id = 'rehearse-cvs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update own CV objects" on storage.objects;
create policy "Users update own CV objects" on storage.objects
  for update using (
    bucket_id = 'rehearse-cvs'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'rehearse-cvs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own CV objects" on storage.objects;
create policy "Users delete own CV objects" on storage.objects
  for delete using (
    bucket_id = 'rehearse-cvs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
