import { queryDb } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import { apiError, apiOk, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");

  const campaign = await queryDb<{ id: number }>(
    `select c.id
       from store_campaigns c
       join stores s on s.id = c.store_id
      where s.owner_user_id = $1
        and c.id = $2`,
    [owner, id],
  );
  if (!campaign.rows[0]) return apiError("NOT_FOUND");

  // Applicant cards show public blog data only: no account ID or email.
  const result = await queryDb(
    `select a.id, a.blog_id, a.message, a.status, a.created_at, a.selected_at,
            exists (
              select 1 from blogger_verifications v
               where v.auth_user_id = a.blogger_user_id
                 and v.blog_id = a.blog_id
                 and v.status = 'verified'
            ) as verified,
            snap.score as snapshot_score,
            snap.coverage as snapshot_coverage,
            snap.signals -> 'postsLast30Days' ->> 'value' as posts_last_30_days,
            snap.signals -> 'daysSinceLastPost' ->> 'value' as days_since_last_post,
            snap.observed_at as snapshot_observed_at
       from applications a
       left join lateral (
         select score, coverage, signals, observed_at
           from blog_snapshots b
          where b.blog_id = a.blog_id
          order by observed_at desc
          limit 1
       ) snap on true
      where a.campaign_id = $1
        and a.status <> 'canceled'
      order by a.created_at asc`,
    [id],
  );
  return apiOk({ applications: result.rows });
}
