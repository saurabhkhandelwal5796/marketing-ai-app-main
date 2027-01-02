-- Apply after connected_accounts.sql and create_post_history.sql.
-- Leave history-only installations on their existing storage path.
begin;
alter table public.connected_accounts
  add column if not exists instagram_config_id text,
  add column if not exists provider_user_id text,
  add column if not exists expires_at timestamptz;
alter table if exists public.task_posts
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

-- Only publishable JPEG photos are stored here. Keep attachment permissions unchanged.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social-images', 'social-images', true, 8388608, array['image/jpeg'])
on conflict (id) do nothing;

-- App sessions are verified on the Next.js server. Only its private service role needs access.
alter table public.connected_accounts enable row level security;
alter table public.create_post_history enable row level security;
revoke all on public.connected_accounts, public.create_post_history from public, anon, authenticated;
grant select, insert, update, delete on public.connected_accounts, public.create_post_history to service_role;
do $$
begin
  if to_regclass('public.task_posts') is not null then
    revoke all on public.task_posts from anon, authenticated;
  end if;
end $$;
commit;
