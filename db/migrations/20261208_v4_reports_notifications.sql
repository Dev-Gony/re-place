-- RPL-070: feedback reports, improvement actions and in-app notifications.
-- Additive only. Reports hold masked, ID-cited summaries, never raw feedback.
begin;

create table public.feedback_reports (
  id bigint generated always as identity primary key,
  campaign_id bigint not null references public.store_campaigns(id) on delete restrict,
  -- { "items": [{ "kind": "keep"|"improve", "text": "...", "sourceIds": [1, 2] }] }
  summary jsonb not null,
  source_feedback_ids bigint[] not null,
  model text not null,
  prompt_version text not null,
  dropped_items integer not null default 0,
  created_at timestamptz not null default now(),
  constraint feedback_reports_summary_check check (jsonb_typeof(summary -> 'items') = 'array'),
  constraint feedback_reports_sources_check check (cardinality(source_feedback_ids) > 0),
  constraint feedback_reports_model_check check (char_length(model) between 1 and 100),
  constraint feedback_reports_prompt_check check (char_length(prompt_version) between 1 and 40)
);

create index feedback_reports_campaign_idx on public.feedback_reports (campaign_id, created_at desc);

create table public.improvement_actions (
  id bigint generated always as identity primary key,
  report_id bigint not null references public.feedback_reports(id) on delete restrict,
  item text not null,
  source_feedback_ids bigint[] not null,
  status text not null default 'planned',
  note text,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint improvement_actions_item_check check (char_length(item) between 2 and 200),
  constraint improvement_actions_sources_check check (cardinality(source_feedback_ids) > 0),
  constraint improvement_actions_status_check check (status in ('planned', 'done')),
  constraint improvement_actions_note_check check (note is null or char_length(note) <= 300),
  constraint improvement_actions_done_check check ((status = 'done') = (done_at is not null))
);

create index improvement_actions_report_idx on public.improvement_actions (report_id, created_at);

-- In-app notifications only (no SMS / paid channels).
create table public.notifications (
  id bigint generated always as identity primary key,
  auth_user_id uuid not null,
  kind text not null,
  title text not null,
  body text,
  link text,
  source_action_id bigint references public.improvement_actions(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_kind_check check (kind in ('feedback_applied')),
  constraint notifications_title_check check (char_length(title) between 1 and 120),
  constraint notifications_body_check check (body is null or char_length(body) <= 500),
  constraint notifications_link_check check (link is null or link ~ '^/[A-Za-z0-9/_?=&%.-]*$')
);

create index notifications_user_idx on public.notifications (auth_user_id, created_at desc);
create unique index notifications_action_user_uidx
  on public.notifications (source_action_id, auth_user_id)
  where source_action_id is not null;

commit;
