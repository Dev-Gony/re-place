import { withDbTransaction } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import { InputError } from "../../../../../../../lib/store-campaigns.mjs";
import {
  WORK_OPEN_STATUSES,
  statusAfterSubmission,
  validatePostSubmission,
} from "../../../../../../../lib/private-feedback.mjs";
import { apiError, apiOk, readJson, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

type Row = {
  status: string;
  blog_id: string;
  campaign_id: number;
  has_post: boolean;
  has_feedback: boolean;
};

export async function POST(request: Request, context: RouteContext) {
  const me = await currentOwnerId();
  if (!me) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");
  const body = await readJson(request);

  const outcome = await withDbTransaction(async (client) => {
    const found = await client.query<Row>(
      `select a.status, a.blog_id, a.campaign_id,
              exists (select 1 from published_posts p where p.application_id = a.id) as has_post,
              exists (select 1 from private_feedback f where f.application_id = a.id) as has_feedback
         from applications a
        where a.blogger_user_id = $1 and a.id = $2
        for update`,
      [me, id],
    );
    const row = found.rows[0];
    if (!row) return { error: "NOT_FOUND" as const };
    if (!WORK_OPEN_STATUSES.includes(row.status) || row.has_post) {
      return { error: "CONFLICT" as const };
    }

    let post: { blogId: string; logNo: string; postUrl: string };
    try {
      post = validatePostSubmission(body, row.blog_id);
    } catch (error) {
      if (error instanceof InputError) return { error: "INVALID_INPUT" as const, field: error.field };
      throw error;
    }

    await client.query(
      `insert into published_posts (application_id, blog_id, log_no, post_url, disclosure_ok)
       values ($1, $2, $3, $4, true)`,
      [id, post.blogId, post.logNo, post.postUrl],
    );
    const status = statusAfterSubmission({
      hasPost: true,
      hasFeedback: row.has_feedback,
      current: row.status,
    });
    await client.query(
      `update applications set status = $3, updated_at = now()
        where blogger_user_id = $1 and id = $2`,
      [me, id, status],
    );
    if (status === "completed") {
      await client.query(
        `update user_campaign_records set status = 'completed', updated_at = now()
          where auth_user_id = $1 and store_campaign_id = $2`,
        [me, row.campaign_id],
      );
    }
    return { error: null, status, postUrl: post.postUrl };
  });

  if (outcome.error) return apiError(outcome.error, "field" in outcome ? outcome.field : undefined);
  return apiOk({ applicationId: id, status: outcome.status, postUrl: outcome.postUrl }, 201);
}
