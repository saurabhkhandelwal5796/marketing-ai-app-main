-- Upgrade the existing Marketing AI installation. Run once as the project owner.
-- The app uses signed sessions and authenticated server routes for these tables.
-- Existing social posts and manager flags stay in create_post_history.
begin;
set local lock_timeout = '5s';

alter table public.connected_accounts add column if not exists instagram_config_id text;

create table if not exists public.user_workspace_data (
  user_id uuid not null references public.users(id) on delete cascade,
  scope text not null check (scope in ('audience', 'learning')),
  revision integer not null check (revision > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, scope)
);
alter table public.user_workspace_data enable row level security;
revoke all on public.user_workspace_data from public, anon, authenticated;
grant select, insert, update, delete on public.user_workspace_data to service_role;

-- Create missing Create & Post tables only. Leave existing tables and their grants alone.
do $upgrade$
begin
  if to_regclass('public.drafts') is null then
    create table public.drafts (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references public.users(id) on delete cascade,
      name text not null, type_id text not null, type_label text, subject text, content text,
      image_url text, attachments jsonb default '[]'::jsonb,
      to_address text, cc_address text, bcc_address text, email_list jsonb default '[]'::jsonb,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
      created_by text, status text not null default 'Draft', favorite boolean not null default false
    );
    create index drafts_owner_updated on public.drafts (user_id, updated_at desc);
    alter table public.drafts enable row level security;
    revoke all on public.drafts from public, anon, authenticated;
    grant select, insert, update, delete on public.drafts to service_role;
  end if;

  if to_regclass('public.create_post_contacts') is null then
    create table public.create_post_contacts (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references public.users(id) on delete cascade,
      name text, email text not null, company text, status text default 'valid',
      created_at timestamptz default now(), updated_at timestamptz default now(),
      unique(user_id, email)
    );
    alter table public.create_post_contacts enable row level security;
    revoke all on public.create_post_contacts from public, anon, authenticated;
    grant select, insert, update, delete on public.create_post_contacts to service_role;
  end if;

  if to_regclass('public.create_post_email_history') is null then
    create table public.create_post_email_history (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references public.users(id) on delete cascade,
      recipient text not null, recipient_name text, company text, subject text, email_body text,
      sent_timestamp timestamptz default now(), status text not null, sent_via text not null
    );
    create index email_history_owner_sent on public.create_post_email_history (user_id, sent_timestamp desc);
    alter table public.create_post_email_history enable row level security;
    revoke all on public.create_post_email_history from public, anon, authenticated;
    grant select, insert, update, delete on public.create_post_email_history to service_role;
  end if;

  if to_regclass('public.campaign_emails') is null then
    create table public.campaign_emails (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references public.users(id) on delete cascade,
      campaign_id text not null, recipient_email text not null, recipient_name text,
      company text, subject text, body text, send_status text default 'Pending',
      created_at timestamptz default now(), updated_at timestamptz default now()
    );
    create index campaign_email_owner_campaign on public.campaign_emails (user_id, campaign_id);
    alter table public.campaign_emails enable row level security;
    revoke all on public.campaign_emails from public, anon, authenticated;
    grant select, insert, update, delete on public.campaign_emails to service_role;
  end if;
end;
$upgrade$;
notify pgrst, 'reload schema';
commit;
