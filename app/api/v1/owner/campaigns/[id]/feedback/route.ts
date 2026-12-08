import { queryDb } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import { RATING_ITEMS } from "../../../../../../../lib/private-feedback.mjs";
import { apiError, apiOk, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");

  // Only the store's own owner; anyone else gets 404 and no further query runs.
  const campaign = await queryDb<{ id: number; feedback_questions: unknown }>(
    `select c.id, c.feedback_questions
       from store_campaigns c
       join stores s on s.id = c.store_id
      where s.owner_user_id = $1
        and c.id = $2`,
    [owner, id],
  );
  if (!campaign.rows[0]) return apiError("NOT_FOUND");

  // Private feedback is released to the owner only after the public post URL
  // is in: until then every feedback column is null (gated in SQL).
  const result = await queryDb(
    `select a.id as application_id, a.blog_id, a.status,
            p.post_url, p.submitted_at as posted_at,
            (f.id is not null) as feedback_submitted,
            (f.id is not null and p.id is null) as feedback_locked,
            case when p.id is not null then f.id end as feedback_id,
            case when p.id is not null then f.ratings end as ratings,
            case when p.id is not null then f.answers end as answers,
            case when p.id is not null then f.keep_text end as keep_text,
            case when p.id is not null then f.improve_text end as improve_text,
            case when p.id is not null then f.submitted_at end as feedback_submitted_at
       from applications a
       left join published_posts p on p.application_id = a.id
       left join private_feedback f on f.application_id = a.id
      where a.campaign_id = $1
        and a.status in ('selected', 'visited', 'posted', 'completed')
      order by a.selected_at asc nulls last, a.id asc`,
    [id],
  );

  // Scores are aggregated in SQL over released feedback only.
  const scores = await queryDb<{ item: string; average: string; count: number }>(
    `select r.key as item, round(avg(r.value::numeric), 2)::text as average,
            count(*)::int as count
       from applications a
       join published_posts p on p.application_id = a.id
       join private_feedback f on f.application_id = a.id
       cross join lateral jsonb_each_text(f.ratings) as r(key, value)
      where a.campaign_id = $1
      group by r.key`,
    [id],
  );

  return apiOk({
    questions: campaign.rows[0].feedback_questions,
    ratingItems: RATING_ITEMS,
    scores: scores.rows,
    participants: result.rows,
  });
}
