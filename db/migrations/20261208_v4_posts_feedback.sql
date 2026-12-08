-- RPL-069: public post URL and private feedback for selected applications.
-- Additive only. Raw feedback text lives only here and is never logged.
begin;

create table public.published_posts (
  id bigint generated always as identity primary key,
  application_id bigint not null unique
    references public.applications(id) on delete restrict,
  blog_id text not null,
  log_no text not null,
  -- Canonical form only, assembled on the server from blog_id and log_no.
  post_url text not null,
  disclosure_ok boolean not null,
  submitted_at timestamptz not null default now(),
  constraint published_posts_blog_id_check check (blog_id ~ '^[a-z0-9_-]{2,40}$'),
  constraint published_posts_log_no_check check (log_no ~ '^[0-9]{5,20}$'),
  constraint published_posts_url_check
    check (post_url = 'https://blog.naver.com/' || blog_id || '/' || log_no),
  -- The economic-benefit disclosure must be confirmed to submit.
  constraint published_posts_disclosure_check check (disclosure_ok = true)
);

create table public.private_feedback (
  id bigint generated always as identity primary key,
  application_id bigint not null unique
    references public.applications(id) on delete restrict,
  ratings jsonb not null,
  answers jsonb not null default '[]'::jsonb,
  keep_text text not null,
  improve_text text not null,
  submitted_at timestamptz not null default now(),
  constraint private_feedback_ratings_check check (jsonb_typeof(ratings) = 'object'),
  constraint private_feedback_answers_check check (jsonb_typeof(answers) = 'array'),
  constraint private_feedback_keep_check check (char_length(keep_text) between 10 and 1000),
  constraint private_feedback_improve_check check (char_length(improve_text) between 10 and 1000)
);

commit;
