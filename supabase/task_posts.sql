-- Create task_posts table for task-linked AI/manual social drafts, finalized posts, and scheduled publishing
create table if not exists public.task_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  task_id text not null,
  task_auto_number text,
  task_title text,
  campaign_id uuid,
  milestone_id uuid,
  platform text not null default 'LinkedIn',
  title text not null default '',
  content text not null default '',
  image_url text not null default '',
  hashtags jsonb not null default '[]'::jsonb,
  ai_prompt text not null default '',
  chat_history jsonb not null default '[]'::jsonb,
  status text not null default 'Draft',
  scheduled_at timestamptz,
  published_at timestamptz,
  error_message text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_task_posts_task_id on public.task_posts(task_id);
create index if not exists idx_task_posts_user_id on public.task_posts(user_id);
create index if not exists idx_task_posts_status_scheduled on public.task_posts(status, scheduled_at);

-- Keep new task installations aligned with platform_integration.sql.
alter table public.task_posts
  add column if not exists approval_status text default 'None',
  add column if not exists requested_action text default '',
  add column if not exists requested_by_id text default '',
  add column if not exists requested_by_name text default '',
  add column if not exists requested_at timestamptz,
  add column if not exists reviewed_by_id text default '',
  add column if not exists reviewed_by_name text default '',
  add column if not exists reviewed_at timestamptz,
  add column if not exists rejection_reason text default '',
  add column if not exists account_id text default '',
  add column if not exists account_name text default '',
  add column if not exists external_id text default '';
