-- RPL-068: V4 stores, owner campaigns, applications and the V2 record link.
-- Additive only. The V1 collected `campaigns` table is not touched.
begin;

create table public.stores (
  id bigint generated always as identity primary key,
  owner_user_id uuid not null,
  name text not null,
  region text not null,
  category text not null,
  -- Kakao Local: only the place ID and place URL are stored (no name/address/coordinates).
  kakao_place_id text,
  kakao_place_url text,
  approved_at timestamptz,
  approved_by uuid,
  rejected_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stores_name_check check (char_length(name) between 1 and 60),
  constraint stores_region_check check (char_length(region) between 1 and 40),
  constraint stores_category_check check (char_length(category) between 1 and 30),
  constraint stores_kakao_place_id_check
    check (kakao_place_id is null or kakao_place_id ~ '^[0-9]{1,20}$'),
  constraint stores_kakao_place_url_check
    check (
      (kakao_place_id is null and kakao_place_url is null)
      or kakao_place_url = 'https://place.map.kakao.com/' || kakao_place_id
    ),
  constraint stores_review_state_check
    check (not (approved_at is not null and rejected_at is not null)),
  constraint stores_review_note_check
    check (review_note is null or char_length(review_note) <= 200)
);

create index stores_owner_idx on public.stores (owner_user_id, created_at desc);
create index stores_pending_idx on public.stores (created_at)
  where approved_at is null and rejected_at is null;

create table public.store_campaigns (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.stores(id) on delete restrict,
  title text not null,
  offer text not null,
  slots integer not null,
  visit_from date not null,
  visit_to date not null,
  apply_deadline timestamptz not null,
  post_rules jsonb not null default '[]'::jsonb,
  feedback_questions jsonb not null default '[]'::jsonb,
  status text not null default 'recruiting',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_campaigns_title_check check (char_length(title) between 1 and 80),
  constraint store_campaigns_offer_check check (char_length(offer) between 1 and 300),
  constraint store_campaigns_slots_check check (slots between 1 and 20),
  constraint store_campaigns_visit_check check (visit_to >= visit_from),
  constraint store_campaigns_post_rules_check check (jsonb_typeof(post_rules) = 'array'),
  constraint store_campaigns_feedback_questions_check
    check (jsonb_typeof(feedback_questions) = 'array'),
  constraint store_campaigns_status_check
    check (status in ('recruiting', 'closed', 'completed', 'canceled'))
);

create index store_campaigns_store_idx on public.store_campaigns (store_id, created_at desc);
create index store_campaigns_recruiting_idx on public.store_campaigns (apply_deadline)
  where status = 'recruiting';

create table public.applications (
  id bigint generated always as identity primary key,
  campaign_id bigint not null references public.store_campaigns(id) on delete restrict,
  blogger_user_id uuid not null,
  blog_id text not null,
  message text,
  status text not null default 'applied',
  visit_at timestamptz,
  selected_at timestamptz,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, blogger_user_id),
  constraint applications_blog_id_check check (blog_id ~ '^[a-z0-9_-]{2,40}$'),
  constraint applications_message_check
    check (message is null or char_length(message) <= 500),
  constraint applications_status_check
    check (status in ('applied', 'selected', 'visited', 'posted', 'completed', 'canceled'))
);

create index applications_blogger_idx on public.applications (blogger_user_id, created_at desc);
create index applications_campaign_status_idx on public.applications (campaign_id, status);

-- V2 link: a selected application appears in the blogger's own workspace.
alter table public.user_campaign_records
  add column if not exists store_campaign_id bigint null
    references public.store_campaigns(id) on delete set null;

create unique index if not exists user_campaign_records_owner_store_campaign_uidx
  on public.user_campaign_records (auth_user_id, store_campaign_id)
  where store_campaign_id is not null;

-- Bootstrap V4 admins from the existing, already-approved admin role table.
insert into public.user_roles (auth_user_id, role)
select auth_user_id, 'admin'
  from public.campaign_admin_roles
 where active = true
on conflict (auth_user_id, role) do nothing;

commit;
