# Re:Place Authentication & Ownership Boundary

Updated: 2026-09-29

## Identity

Re:Place uses Neon Auth (Managed Better Auth).

Every private row added in RPL-013 and later must be owned by the authenticated Neon Auth user ID.

Canonical owner column:

```sql
auth_user_id uuid not null
```

Do not accept an owner ID from URL params, request JSON, query strings, or form input.

The owner ID must come from the validated server session only.

## Server access rule

Private route/query sequence:

1. Read the server session with `auth.getSession()`.
2. Reject when `session.user` is missing.
3. Bind `session.user.id` as the first ownership parameter.
4. Scope every SELECT/UPDATE/DELETE to that owner.
5. Return 404 for resources that do not belong to the session user instead of revealing another user's existence.

Example query shape:

```sql
select *
from user_campaign_records
where auth_user_id = $1
  and id = $2
```

`$1` must always be the authenticated session user ID.

## Cache boundary

Public campaign discovery may use the existing campaign cache.

Private/user-specific data must never be placed in `lib/campaign-cache.ts` or any process-global cache keyed without user identity.

Private HTTP responses use:

```
Cache-Control: private, no-store
```

## Environment boundary

- Production Auth belongs to the production Neon branch.
- Preview Auth belongs to the preview Neon branch.
- CI Auth belongs to the CI Neon branch.
- Cookie secrets must be different per environment.
- Never reuse production auth URLs or cookie secrets in Preview/CI.

## OAuth

Initial integration supports the Neon Auth built-in email flow.

Google can be added after Google OAuth credentials are configured per environment.

Naver is not exposed by the current Neon Auth provider management API and is deferred rather than implemented through a fragile custom bypass.


## Current Neon Auth endpoints

Production:
- `NEON_AUTH_BASE_URL=https://ep-morning-rain-b5o8puxr.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth`
- trusted origin: `https://re-place.devgony.com`

Preview:
- `NEON_AUTH_BASE_URL=https://ep-long-dream-b5wthfmt.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth`
- localhost is currently trusted
- add the exact Vercel Preview origin after the next Preview deployment URL is available

CI:
- Managed Better Auth is provisioned on the CI branch.
- CI builds use non-secret placeholder auth values and do not perform live sign-in.

## Vercel runtime wiring

Before the auth PR can be deployed, Vercel needs two server-only variables in each runtime environment:

- `NEON_AUTH_BASE_URL`
- `NEON_AUTH_COOKIE_SECRET`

`NEON_AUTH_COOKIE_SECRET` must be a unique random value of at least 32 characters per environment. Do not reuse Production in Preview.

The cookie secret is intentionally not stored in GitHub, docs, or chat.

## V4 roles and blogger verification (RPL-067)

- `user_roles(auth_user_id, role)` holds `blogger`, `owner`, `admin`. One account can hold several roles. Roles are granted by the server only: `blogger` on a successful RSS verification, `owner` from store registration (RPL-068), `admin` by a separately approved operation.
- `blogger_verifications` rows are owned by `auth_user_id`. Every read and update binds the session user ID first; another account's verification ID returns 404 before any external request.
- A blog can be verified by one account only (partial unique index on `blog_id where status = 'verified'`). A second account gets `409 BLOG_ALREADY_LINKED`, including when it loses a race.
- `blog_snapshots` stores derived public RSS signals per blog, not per user, and contains no private data.

## V4 stores, campaigns and applications (RPL-068)

- `stores.owner_user_id`, `applications.blogger_user_id` come from the session only. Owner routes join `store_campaigns` to `stores` and bind `owner_user_id = session user` first; another owner's store, campaign, applicant list or application is a 404.
- Applicant cards expose the public blog ID, message, verification badge and the stored public blog snapshot only. No account ID or email.
- Admin APIs check `user_roles.role = 'admin'` and answer 404 to everyone else.
- Public campaign reads (`lib/store-campaign-data.ts`) only include approved stores and never select owner or applicant account IDs.

## V4 public posts and private feedback (RPL-069)

- Bloggers submit a post URL or feedback only for their own application (`applications.blogger_user_id = session user`, row locked); anyone else gets 404. Submission requires a selected-or-later status and happens once.
- `private_feedback` is readable only through `GET /api/v1/owner/campaigns/{id}/feedback`, which first binds `stores.owner_user_id = session user` (other owners, bloggers and admins get 404). Feedback columns are `null` in SQL until a `published_posts` row exists for that application, and score averages count only those released rows.
- Feedback text is never logged or echoed in submission responses. No admin view of feedback exists yet.

## V4 reports, improvement actions and notifications (RPL-070)

- Report, action and action-update routes bind `stores.owner_user_id = session user` through the campaign before anything else; anyone else gets 404. Report generation reads only released feedback (post URL submitted) and only after ownership, closed status, provider configuration and the per-campaign cap pass.
- Model input is masked and anonymous ("블로거 A"); blog IDs, account IDs and scores are never sent. Stored reports keep guarded sentences, cited feedback IDs, model and prompt version, not raw feedback.
- Notifications are in-app rows owned by `auth_user_id`. Recipients are the authors of the feedback an action cites, restricted to that campaign's applications.
