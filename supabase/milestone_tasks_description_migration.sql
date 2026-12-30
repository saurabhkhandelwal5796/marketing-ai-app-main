-- Add task-level description column to milestone_tasks
alter table if exists public.milestone_tasks
  add column if not exists description text not null default '';
