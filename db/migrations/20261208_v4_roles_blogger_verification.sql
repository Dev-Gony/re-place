-- RPL-067: V4 roles and blogger verification by RSS code.
-- Additive only: no existing table is changed.
begin;

create table public.user_roles (
  auth_user_id uuid not null,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (auth_user_id, role),
  constraint user_roles_role_check
    check (role in ('blogger', 'owner', 'admin'))
);

create table public.blogger_verifications (
  id bigint generated always as identity primary key,
  auth_user_id uuid not null,
  blog_id text not null,
  code text not null,
  status text not null default 'pending',
  attempt_count integer not null default 0,
  last_checked_at timestamptz,
  code_expires_at timestamptz not null,
  verified_at timestamptz,
  verified_post_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint blogger_verifications_blog_id_check
    check (blog_id ~ '^[a-z0-9_-]{2,40}$'),
  constraint blogger_verifications_code_check
    check (code ~ '^RP-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$'),
  constraint blogger_verifications_status_check
    check (status in ('pending', 'verified', 'revoked')),
  constraint blogger_verifications_attempt_count_check
    check (attempt_count >= 0),
  constraint blogger_verifications_verified_at_check
    check ((status = 'verified') = (verified_at is not null))
);

-- One blog can be linked to only one account.
create unique index blogger_verifications_verified_blog_uidx
  on public.blogger_verifications (blog_id)
  where status = 'verified';

-- One open (pending or verified) row per account and blog.
create unique index blogger_verifications_open_owner_blog_uidx
  on public.blogger_verifications (auth_user_id, blog_id)
  where status in ('pending', 'verified');

create index blogger_verifications_owner_created_idx
  on public.blogger_verifications (auth_user_id, created_at desc);

create table public.blog_snapshots (
  id bigint generated always as identity primary key,
  blog_id text not null,
  score integer,
  coverage numeric(3, 2),
  signals jsonb not null,
  observed_at timestamptz not null default now(),
  constraint blog_snapshots_blog_id_check
    check (blog_id ~ '^[a-z0-9_-]{2,40}$'),
  constraint blog_snapshots_score_check
    check (score is null or (score >= 0 and score <= 100)),
  constraint blog_snapshots_coverage_check
    check (coverage is null or (coverage >= 0 and coverage <= 1))
);

create index blog_snapshots_blog_observed_idx
  on public.blog_snapshots (blog_id, observed_at desc);

commit;
