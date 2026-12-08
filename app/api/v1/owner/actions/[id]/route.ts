import { withDbTransaction } from "../../../../../../lib/db";
import { currentOwnerId } from "../../../../../../lib/workspace-api";
import {
  APPLIED_NOTIFICATION_TITLE,
  validateActionNote,
} from "../../../../../../lib/feedback-report.mjs";
import { apiError, apiOk, readJson, routeId } from "../../../../../../lib/v4-api";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

type ActionRow = {
  id: number;
  item: string;
  status: string;
  source_feedback_ids: Array<number | string>;
  campaign_id: number;
  store_name: string;
};

/** Mark an improvement as done and notify, in-app, the bloggers it came from. */
export async function PATCH(request: Request, context: RouteContext) {
  const owner = await currentOwnerId();
  if (!owner) return apiError("UNAUTHORIZED");
  const id = routeId((await context.params).id);
  if (!id) return apiError("NOT_FOUND");
  const body = await readJson(request);
  if (body?.status !== "done") return apiError("INVALID_INPUT", "status");
  const note = validateActionNote(body?.note);
  if ("error" in note) return apiError("INVALID_INPUT", note.error);

  const outcome = await withDbTransaction(async (client) => {
    const found = await client.query<ActionRow>(
      `select i.id, i.item, i.status, i.source_feedback_ids, c.id as campaign_id, s.name as store_name
         from improvement_actions i
         join feedback_reports r on r.id = i.report_id
         join store_campaigns c on c.id = r.campaign_id
         join stores s on s.id = c.store_id
        where s.owner_user_id = $1
          and i.id = $2
        for update of i`,
      [owner, id],
    );
    const action = found.rows[0];
    if (!action) return { error: "NOT_FOUND" as const };
    if (action.status === "done") return { error: "CONFLICT" as const };

    await client.query(
      `update improvement_actions
          set status = 'done', done_at = now(), note = $2, updated_at = now()
        where id = $1`,
      [id, note.note],
    );
    // Recipients come from the cited feedback, limited to this campaign.
    const notified = await client.query(
      `insert into notifications (auth_user_id, kind, title, body, link, source_action_id)
       select distinct a.blogger_user_id, 'feedback_applied', $2::text, $3::text, $4::text, $1::bigint
         from private_feedback f
         join applications a on a.id = f.application_id
        where f.id = any($5::bigint[])
          and a.campaign_id = $6
       on conflict do nothing
       returning id`,
      [
        id,
        APPLIED_NOTIFICATION_TITLE,
        `[${action.store_name}] ${action.item}`.slice(0, 500),
        `/campaigns/${action.campaign_id}`,
        action.source_feedback_ids.map(Number),
        action.campaign_id,
      ],
    );
    return { error: null, notified: notified.rows.length };
  });

  if (outcome.error) return apiError(outcome.error);
  return apiOk({ actionId: id, status: "done", notified: outcome.notified });
}
