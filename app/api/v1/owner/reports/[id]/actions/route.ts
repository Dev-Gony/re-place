import { queryDb } from "../../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../../lib/workspace-api";
import { validateActionInput } from "../../../../../../../lib/feedback-report.mjs";
import { apiError, apiOk, readJson, routeId } from "../../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");

  const report = await queryDb<{ id: number; source_feedback_ids: Array<number | string> }>(
    `select r.id, r.source_feedback_ids
       from feedback_reports r
       join store_campaigns c on c.id = r.campaign_id
       join stores s on s.id = c.store_id
      where s.owner_user_id = $1
        and r.id = $2`,
    [owner, id],
  );
  const row = report.rows[0];
  if (!row) return apiError("NOT_FOUND");

  const input = validateActionInput(await readJson(request), row.source_feedback_ids.map(Number));
  if ("error" in input) return apiError("INVALID_INPUT", input.error);

  const created = await queryDb(
    `insert into improvement_actions (report_id, item, source_feedback_ids)
     values ($1, $2, $3::bigint[])
     returning id, item, source_feedback_ids, status, note, done_at, created_at`,
    [id, input.item, input.sourceFeedbackIds],
  );
  return apiOk({ action: created.rows[0] }, 201);
}
