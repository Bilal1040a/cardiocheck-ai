-- CardioCheck AI schema for Supabase / PostgreSQL.
-- Run in the Supabase SQL editor. The FastAPI backend connects with the database owner role
-- (DATABASE_URL), which bypasses RLS, and checks ownership in code. The policies below protect the
-- same rows if anyone queries them directly with the public anon key through PostgREST.

create extension if not exists "pgcrypto";

create table if not exists public.users (
  id uuid primary key,                       -- equals auth.users.id when Supabase Auth is used
  name varchar(120) not null default '',
  email varchar(255) not null unique,
  password_hash varchar(255),                -- only used by the local development auth mode
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.password_resets (
  token_hash varchar(64) primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  used boolean not null default false
);

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  assessment_date timestamptz not null default now(),
  health_parameters jsonb not null,
  status varchar(20) not null default 'queued'
    check (status in ('queued','running','completed','failed','needs_correction')),
  threshold double precision not null default 0.5,
  selected_model varchar(60) not null default 'Logistic Regression',
  run_number integer not null default 0,
  urgent_symptoms jsonb not null default '[]'::jsonb,
  validation jsonb, analysis jsonb, summary jsonb, explanation jsonb, research jsonb, failure jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists ix_assessments_user_date on public.assessments (user_id, assessment_date);

create table if not exists public.predictions (
  id serial primary key,
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  run integer not null default 1,
  model_name varchar(60) not null,
  predicted_class integer not null check (predicted_class in (0,1)),
  estimated_probability double precision not null check (estimated_probability between 0 and 1)
);
create index if not exists ix_predictions_assessment on public.predictions (assessment_id);

create table if not exists public.agent_executions (
  id serial primary key,
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  run integer not null default 1,
  agent_name varchar(60) not null,
  status varchar(20) not null,
  input_summary text not null default '',
  output_summary text not null default '',
  execution_time double precision not null default 0,   -- milliseconds
  tool_calls jsonb not null default '[]'::jsonb,
  llm jsonb, error text,
  created_at timestamptz not null default now()
);
create index if not exists ix_agent_executions_assessment on public.agent_executions (assessment_id);

create table if not exists public.agent_events (
  id serial primary key,
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  run integer not null default 1,
  seq integer not null,
  agent_name varchar(60) not null,
  event_type varchar(20) not null,
  message text not null,
  data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ix_events_assessment_seq on public.agent_events (assessment_id, seq);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  report_url varchar(300) not null default '',
  file_path varchar(500) not null default '',
  size_bytes integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ix_reports_assessment on public.reports (assessment_id);

create table if not exists public.feedback (
  id serial primary key,
  user_id uuid, name varchar(120) not null default '', email varchar(255) not null default '',
  message text not null, created_at timestamptz not null default now()
);

-- ---------- row level security ----------
alter table public.users enable row level security;
alter table public.password_resets enable row level security;
alter table public.assessments enable row level security;
alter table public.predictions enable row level security;
alter table public.agent_executions enable row level security;
alter table public.agent_events enable row level security;
alter table public.reports enable row level security;
alter table public.feedback enable row level security;
-- password_resets and feedback get no policy: nobody except the backend role can read them.

create policy users_select_own on public.users for select using (id = auth.uid());
create policy users_update_own on public.users for update using (id = auth.uid()) with check (id = auth.uid());

create policy assessments_own on public.assessments for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy predictions_own on public.predictions for select
  using (exists (select 1 from public.assessments a where a.id = assessment_id and a.user_id = auth.uid()));
create policy executions_own on public.agent_executions for select
  using (exists (select 1 from public.assessments a where a.id = assessment_id and a.user_id = auth.uid()));
create policy events_own on public.agent_events for select
  using (exists (select 1 from public.assessments a where a.id = assessment_id and a.user_id = auth.uid()));
create policy reports_own on public.reports for select
  using (exists (select 1 from public.assessments a where a.id = assessment_id and a.user_id = auth.uid()));
-- Predictions, executions, events and reports are written only by the backend, never by the browser.
